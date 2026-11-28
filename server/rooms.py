"""Ruangan multiplayer: pengelola koneksi, alur giliran, dan pengiriman event.

Server bersifat otoritatif: dadu dikocok & kuis dinilai di sini (kunci jawaban tidak pernah
dikirim ke klien sebelum dijawab). Transport (WebSocket FastAPI) hanya perlu mengimplementasikan
`Conn.send_raw`, sehingga lapisan ini bisa diuji tanpa jaringan.
"""
import asyncio
import logging
import random
import secrets
import time
from typing import Dict, Optional

from . import config as C
from . import db
from .game import Game, GameError

log = logging.getLogger("psa")
CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
ALLOWED = {"ping", "create", "create_local", "join", "rejoin", "hero", "name", "settings",
           "start", "roll", "answer", "rematch", "leave"}


class Conn:
    """Satu koneksi klien. Turunkan dan isi send_raw()."""

    def __init__(self):
        self.room: Optional["Room"] = None
        self.pid: Optional[str] = None
        self.alive = True

    async def send_raw(self, data: dict) -> None:  # pragma: no cover
        raise NotImplementedError

    async def send(self, data: dict) -> None:
        if not self.alive:
            return
        try:
            await self.send_raw(data)
        except Exception:
            self.alive = False


class Room:
    def __init__(self, game: Game):
        self.game = game
        self.mode = game.mode
        self.conns: Dict[str, Conn] = {}
        self.local_conn: Optional[Conn] = None
        self.local_token = secrets.token_urlsafe(12)
        self.task: Optional[asyncio.Task] = None
        self.roll_fut: Optional[asyncio.Future] = None
        self.answer_fut: Optional[asyncio.Future] = None
        self.quiz_deadline = 0.0
        self.empty_since: Optional[float] = None
        self.lost: Dict[str, float] = {}

    def all_conns(self):
        if self.mode == "local":
            return [self.local_conn] if self.local_conn else []
        return list(self.conns.values())

    async def send_all(self, msg: dict) -> None:
        conns = self.all_conns()
        if conns:
            await asyncio.gather(*(c.send(msg) for c in conns))

    def snapshot(self) -> dict:
        snap = self.game.snapshot()
        if snap["quiz"]:
            snap["quiz"]["remaining"] = max(0.0, round(self.quiz_deadline - time.monotonic(), 1))
        return snap

    async def send_state(self) -> None:
        await self.send_all({"t": "state", "state": self.snapshot()})

    def can_act(self, conn: Conn, player) -> bool:
        if player is None:
            return False
        if self.mode == "local":
            return conn is self.local_conn
        return conn.pid == player.id


class Manager:
    def __init__(self, question_source=None, use_db: bool = True):
        self.rooms: Dict[str, Room] = {}
        self.use_db = use_db
        self.question_source = question_source if question_source is not None else db.pick_question
        self._reaper: Optional[asyncio.Task] = None

    # ------------------------------------------------------------------ siklus hidup
    def start(self) -> None:
        self._reaper = asyncio.get_running_loop().create_task(self._reap())

    def stop(self) -> None:
        if self._reaper:
            self._reaper.cancel()
        for room in list(self.rooms.values()):
            self._destroy(room)

    def hello(self) -> dict:
        return {"t": "hello", "version": C.VERSION, "heroes": C.HEROES, "board": C.board_payload(),
                "timing": C.timing_payload(), "colors": C.PLAYER_COLORS,
                "limits": {"min": C.MIN_PLAYERS, "max": C.MAX_PLAYERS}}

    async def on_connect(self, conn: Conn) -> None:
        await conn.send(self.hello())

    async def on_disconnect(self, conn: Conn) -> None:
        conn.alive = False
        await self._leave(conn, explicit=False)

    # ------------------------------------------------------------------ pesan masuk
    async def handle(self, conn: Conn, msg) -> None:
        if not isinstance(msg, dict):
            return
        t = msg.get("t")
        try:
            if t not in ALLOWED:
                raise GameError("Perintah tidak dikenal.")
            await getattr(self, "_on_" + t)(conn, msg)
        except GameError as e:
            await conn.send({"t": "error", "msg": str(e), "code": getattr(e, "code", None)})
        except Exception:
            log.exception("Kesalahan memproses pesan %s", t)
            await conn.send({"t": "error", "msg": "Terjadi kesalahan di server."})

    def _new_room(self, mode: str) -> Room:
        while True:
            code = "".join(random.choices(CODE_CHARS, k=4))
            if code not in self.rooms:
                break
        room = Room(Game(code, mode=mode, question_source=self.question_source))
        self.rooms[code] = room
        return room

    @staticmethod
    def _attach(room: Room, conn: Conn, player) -> None:
        conn.room, conn.pid = room, player.id
        room.conns[player.id] = conn
        room.lost.pop(player.id, None)
        room.empty_since = None
        player.connected = True

    @staticmethod
    def _joined(room: Room, you, token: str) -> dict:
        return {"t": "joined", "code": room.game.code, "mode": room.mode, "you": you, "token": token}

    async def _on_ping(self, conn, msg):
        await conn.send({"t": "pong"})

    async def _on_create(self, conn, msg):
        await self._leave(conn, explicit=True)
        room = self._new_room("online")
        p = room.game.add_player(msg.get("name"), msg.get("hero"))
        self._attach(room, conn, p)
        await conn.send(self._joined(room, p.id, p.token))
        await room.send_state()

    async def _on_create_local(self, conn, msg):
        specs = msg.get("players")
        if not isinstance(specs, list) or not (C.MIN_PLAYERS <= len(specs) <= C.MAX_PLAYERS):
            raise GameError("Pilih 2 sampai 4 pemain.")
        await self._leave(conn, explicit=True)
        room = self._new_room("local")
        try:
            for s in specs:
                s = s if isinstance(s, dict) else {}
                room.game.add_player(s.get("name"), s.get("hero"))
            if msg.get("subjects"):
                room.game.set_subjects(msg.get("subjects"))
        except GameError:
            self._destroy(room)
            raise
        room.local_conn = conn
        conn.room, conn.pid = room, None
        await conn.send(self._joined(room, None, room.local_token))
        await self._start(room)

    async def _on_join(self, conn, msg):
        code = str(msg.get("code", "")).strip().upper()
        room = self.rooms.get(code)
        if room is None or room.mode != "online":
            raise GameError("Ruangan tidak ditemukan. Periksa kembali kodenya.")
        if room.game.phase != "lobby":
            raise GameError("Permainan di ruangan itu sudah dimulai.")
        await self._leave(conn, explicit=True)
        p = room.game.add_player(msg.get("name"), msg.get("hero"))
        self._attach(room, conn, p)
        await conn.send(self._joined(room, p.id, p.token))
        await room.send_state()

    async def _on_rejoin(self, conn, msg):
        code = str(msg.get("code", "")).strip().upper()
        token = str(msg.get("token", ""))
        room = self.rooms.get(code)
        if room is None:
            err = GameError("Ruangan sudah tidak ada.")
            err.code = "no_room"
            raise err
        if room.mode == "local":
            if token != room.local_token:
                err = GameError("Sesi tidak valid.")
                err.code = "no_room"
                raise err
            old = room.local_conn
            if old is not None and old is not conn:
                old.room = None
            room.local_conn = conn
            conn.room, conn.pid = room, None
            room.empty_since = None
            await conn.send(self._joined(room, None, token))
            await room.send_state()
            return
        p = room.game.by_token(token)
        if p is None:
            err = GameError("Sesi tidak valid.")
            err.code = "no_room"
            raise err
        old = room.conns.get(p.id)
        if old is not None and old is not conn:
            old.room = None
        self._attach(room, conn, p)
        await conn.send(self._joined(room, p.id, p.token))
        await room.send_state()

    def _need_room(self, conn: Conn) -> Room:
        if conn.room is None:
            raise GameError("Kamu belum berada di ruangan.")
        return conn.room

    def _is_host(self, room: Room, conn: Conn) -> bool:
        return room.mode == "local" or conn.pid == room.game.host_id

    async def _on_hero(self, conn, msg):
        room = self._need_room(conn)
        if room.mode == "local":
            raise GameError("Mode satu perangkat tidak memakai lobi.")
        room.game.set_hero(conn.pid, str(msg.get("hero", "")))
        await room.send_state()

    async def _on_name(self, conn, msg):
        room = self._need_room(conn)
        if room.game.phase == "lobby" and conn.pid:
            room.game.set_name(conn.pid, msg.get("name"))
            await room.send_state()

    async def _on_settings(self, conn, msg):
        room = self._need_room(conn)
        if not self._is_host(room, conn):
            raise GameError("Hanya tuan rumah yang bisa mengubah pengaturan.")
        if room.game.phase != "lobby":
            raise GameError("Pengaturan hanya bisa diubah di lobi.")
        room.game.set_subjects(msg.get("subjects"))
        await room.send_state()

    async def _on_start(self, conn, msg):
        room = self._need_room(conn)
        if not self._is_host(room, conn):
            raise GameError("Hanya tuan rumah yang bisa memulai permainan.")
        await self._start(room)

    async def _on_roll(self, conn, msg):
        room = self._need_room(conn)
        g = room.game
        p = g.current()
        if g.phase != "play" or not room.can_act(conn, p):
            raise GameError("Bukan giliranmu.")
        if room.roll_fut is None or room.roll_fut.done():
            return  # dadu sedang berjalan; abaikan ketukan ganda
        room.roll_fut.set_result(True)

    async def _on_answer(self, conn, msg):
        room = self._need_room(conn)
        g = room.game
        p = g.current()
        if g.quiz is None or not room.can_act(conn, p):
            raise GameError("Kamu tidak sedang menjawab kuis.")
        try:
            idx = int(msg.get("index"))
        except (TypeError, ValueError):
            raise GameError("Jawaban tidak valid.")
        if idx not in (0, 1, 2, 3):
            raise GameError("Jawaban tidak valid.")
        if room.answer_fut is not None and not room.answer_fut.done():
            room.answer_fut.set_result(idx)

    async def _on_rematch(self, conn, msg):
        room = self._need_room(conn)
        if not self._is_host(room, conn):
            raise GameError("Hanya tuan rumah yang bisa mengulang permainan.")
        if room.game.phase != "finished":
            raise GameError("Permainan belum selesai.")
        room.game.reset_to_lobby()
        if room.mode == "local":
            await self._start(room)
        else:
            await room.send_state()

    async def _on_leave(self, conn, msg):
        await self._leave(conn, explicit=True)

    # ------------------------------------------------------------------ keluar / putus
    async def _leave(self, conn: Conn, explicit: bool) -> None:
        room = conn.room
        if room is None:
            return
        conn.room = None
        g = room.game
        if room.mode == "local":
            if room.local_conn is conn:
                room.local_conn = None
                room.empty_since = time.time()
                if explicit:
                    self._destroy(room)
            return
        pid = conn.pid
        conn.pid = None
        if room.conns.get(pid) is conn:
            del room.conns[pid]
        p = g.get(pid)
        if p is None:
            return
        if g.phase == "lobby":
            if explicit:
                g.remove_player(pid)
                if not g.players:
                    self._destroy(room)
                    return
            else:
                p.connected = False
                room.lost[pid] = time.time()
            await room.send_state()
            return
        if explicit:
            g.remove_player(pid)
        else:
            p.connected = False
        self._poke(room, pid)
        if g.phase == "play" and explicit and len(g.active_players()) < 2:
            await self._abandon(room)
            return
        await room.send_state()

    def _poke(self, room: Room, pid: str) -> None:
        """Pemain yang giliran/kuisnya sedang ditunggu terputus -> lanjutkan otomatis."""
        cur = room.game.current()
        if cur is None or cur.id != pid:
            return
        if room.roll_fut is not None and not room.roll_fut.done():
            room.roll_fut.set_result("absent")
        if room.answer_fut is not None and not room.answer_fut.done():
            room.answer_fut.set_result(None)

    async def _abandon(self, room: Room) -> None:
        """Pemain lain semuanya keluar: sisa pemain menang."""
        g = room.game
        remaining = g.active_players()
        if room.task:
            room.task.cancel()
            room.task = None
        if remaining:
            await self._finish(room, remaining[0])
        else:
            self._destroy(room)

    def _destroy(self, room: Room) -> None:
        if room.task:
            room.task.cancel()
            room.task = None
        for fut in (room.roll_fut, room.answer_fut):
            if fut is not None and not fut.done():
                fut.cancel()
        self.rooms.pop(room.game.code, None)

    async def _reap(self) -> None:
        while True:
            await asyncio.sleep(5)
            now = time.time()
            for room in list(self.rooms.values()):
                g = room.game
                if g.phase == "lobby" and room.lost:
                    changed = False
                    for pid, ts in list(room.lost.items()):
                        if now - ts > 45:
                            room.lost.pop(pid, None)
                            g.remove_player(pid)
                            changed = True
                    if changed:
                        if not g.players:
                            self._destroy(room)
                            continue
                        await room.send_state()
                if not room.all_conns():
                    if room.empty_since is None:
                        room.empty_since = now
                    elif now - room.empty_since > C.ROOM_IDLE_SECONDS:
                        self._destroy(room)
                else:
                    room.empty_since = None

    # ------------------------------------------------------------------ alur permainan
    async def _start(self, room: Room) -> None:
        g = room.game
        g.start()
        if self.use_db:
            try:
                g.db_game_id = db.start_game(g.code, g.mode, len(g.players))
            except Exception:
                log.exception("Gagal mencatat awal game")
        await room.send_state()
        room.task = asyncio.get_running_loop().create_task(self._run(room))

    @staticmethod
    def _absent(room: Room, p) -> bool:
        return room.mode == "online" and (p.left or not p.connected)

    async def _run(self, room: Room) -> None:
        g = room.game
        loop = asyncio.get_running_loop()
        extra = False
        try:
            while g.phase == "play":
                p = g.current()
                room.roll_fut = loop.create_future()
                await room.send_all({
                    "t": "ev", "k": "turn", "player": p.id, "extra": extra,
                    "players": [{"id": x.id, "pos": x.pos, "score": x.score,
                                 "connected": x.connected and not x.left} for x in g.players]})
                if self._absent(room, p):
                    timeout = C.ABSENT_ROLL
                elif room.mode == "local":
                    timeout = None
                else:
                    timeout = C.ROLL_TIMEOUT
                auto = False
                try:
                    res = await asyncio.wait_for(room.roll_fut, timeout)
                    auto = res == "absent"
                except asyncio.TimeoutError:
                    auto = True
                room.roll_fut = None

                dice = g.rng.randint(1, 6)
                plan = g.plan_roll(dice)
                g.commit_move(plan)
                await room.send_all({"t": "ev", "k": "rolled", **plan, "auto": auto})
                await asyncio.sleep((C.DICE_MS + C.STEP_MS * len(plan["path"]) + 350) / 1000)

                eff = plan["effect"]
                if eff and eff["type"] == "win":
                    await self._finish(room, p)
                    return
                if eff and eff["type"] == "ladder":
                    g.apply_ladder(plan)
                    await room.send_all({"t": "ev", "k": "ladder", "player": p.id,
                                         "from": eff["from"], "to": eff["to"], "pos": p.pos})
                    await asyncio.sleep((C.LADDER_MS + 400) / 1000)
                elif eff and eff["type"] == "quiz":
                    await self._quiz(room, plan, p)
                extra = dice == 6
                g.advance(extra)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Alur permainan ruangan %s berhenti tak terduga", g.code)
            await room.send_all({"t": "error", "msg": "Permainan berhenti karena kesalahan server."})

    async def _quiz(self, room: Room, plan: dict, p) -> None:
        g = room.game
        loop = asyncio.get_running_loop()
        quiz = g.make_quiz(plan)
        absent = self._absent(room, p)
        seconds = C.ABSENT_QUIZ if absent else C.QUIZ_SECONDS
        room.answer_fut = loop.create_future()
        room.quiz_deadline = time.monotonic() + seconds
        await room.send_all({"t": "ev", "k": "quiz", **quiz})
        try:
            idx = await asyncio.wait_for(room.answer_fut, seconds + (0 if absent else 1.5))
        except asyncio.TimeoutError:
            idx = None
        room.answer_fut = None
        res = g.answer_quiz(idx)
        if self.use_db and g.db_game_id and res["qid"] is not None:
            try:
                db.log_answer(g.db_game_id, res["qid"], p.name, res["correct"])
            except Exception:
                log.exception("Gagal mencatat jawaban")
        await room.send_all({"t": "ev", "k": "quiz_result", **res})
        await asyncio.sleep((C.FEEDBACK_MS + (C.SLIDE_MS if res["slide"] else 0) + 300) / 1000)

    async def _finish(self, room: Room, winner) -> None:
        g = room.game
        g.finish(winner.id)
        ranking = g.ranking()
        if self.use_db and g.db_game_id:
            try:
                db.finish_game(g.db_game_id, winner.name, ranking)
            except Exception:
                log.exception("Gagal mencatat hasil game")
        await room.send_all({"t": "ev", "k": "finished", "winner": winner.id, "ranking": ranking})
        await room.send_state()
