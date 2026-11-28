"""Mesin permainan Ular Tangga (murni Python, tanpa jaringan & tanpa database).

Aturan:
* 100 kotak zig-zag, mulai dari posisi 0 (gerbang Sabang), finis di kotak 100 (Merauke).
* Harus tepat di kotak 100. Jika dadu melebihi 100, pion diam di tempat.
* Tangga naik: langsung naik.
* Kepala ular / tangga turun: muncul KUIS (Matematika atau Bahasa Inggris).
  Benar  -> selamat, tetap di kotak itu dan dapat poin.
  Salah/habis waktu -> meluncur turun.
* Dadu 6 memberi giliran tambahan.
"""
import random
import secrets
from dataclasses import dataclass, field
from typing import Callable, List, Optional

from . import config as C


class GameError(Exception):
    """Kesalahan aturan yang pesannya aman ditampilkan ke pemain."""


@dataclass
class Player:
    id: str
    name: str
    hero: str
    slot: int
    token: str = field(default_factory=lambda: secrets.token_urlsafe(12))
    pos: int = 0
    score: int = 0
    correct: int = 0
    wrong: int = 0
    connected: bool = True
    left: bool = False

    def public(self) -> dict:
        return {"id": self.id, "name": self.name, "hero": self.hero, "color": C.PLAYER_COLORS[self.slot],
                "slot": self.slot, "pos": self.pos, "score": self.score, "correct": self.correct,
                "wrong": self.wrong, "connected": self.connected and not self.left, "left": self.left}


def level_for_square(sq: int) -> int:
    """Makin tinggi kotaknya, makin sulit soalnya."""
    return 1 if sq < 35 else 2 if sq < 70 else 3


def clean_name(name, fallback: str) -> str:
    name = " ".join(str(name or "").split())[:14]
    return name or fallback


class Game:
    def __init__(self, code: str, mode: str = "online", rng: Optional[random.Random] = None,
                 question_source: Optional[Callable] = None):
        self.code = code
        self.mode = mode                    # 'online' | 'local'
        self.rng = rng or random.Random()
        self.question_source = question_source
        self.players: List[Player] = []
        self.host_id: Optional[str] = None
        self.phase = "lobby"                # lobby | play | finished
        self.turn = 0
        self.subjects = ["math", "english"]
        self.quiz: Optional[dict] = None    # kuis aktif (berisi kunci jawaban, JANGAN dikirim ke klien)
        self.winner_id: Optional[str] = None
        self.used_questions: set = set()
        self.db_game_id: Optional[int] = None
        self._counter = 0

    # ------------------------------------------------------------ pemain & lobi
    def _free_slot(self) -> int:
        used = {p.slot for p in self.players}
        for i in range(C.MAX_PLAYERS):
            if i not in used:
                return i
        raise GameError("Ruangan penuh (maksimal 4 pemain).")

    def add_player(self, name, hero: Optional[str] = None) -> Player:
        if self.phase != "lobby":
            raise GameError("Permainan sudah dimulai.")
        if len(self.players) >= C.MAX_PLAYERS:
            raise GameError("Ruangan penuh (maksimal 4 pemain).")
        taken = {p.hero for p in self.players}
        if hero not in C.HERO_IDS or hero in taken:
            hero = next(h for h in C.HERO_IDS if h not in taken)
        slot = self._free_slot()
        self._counter += 1
        p = Player(id=f"p{self._counter}", name=clean_name(name, f"Pemain {slot + 1}"), hero=hero, slot=slot)
        self.players.append(p)
        if self.host_id is None:
            self.host_id = p.id
        return p

    def get(self, pid: Optional[str]) -> Optional[Player]:
        return next((p for p in self.players if p.id == pid), None)

    def by_token(self, token: str) -> Optional[Player]:
        return next((p for p in self.players if p.token == token and not p.left), None)

    def set_hero(self, pid: str, hero: str) -> None:
        if self.phase != "lobby":
            raise GameError("Pahlawan hanya bisa diganti di lobi.")
        p = self.get(pid)
        if p is None or hero not in C.HERO_IDS:
            raise GameError("Pahlawan tidak dikenal.")
        if any(o.hero == hero and o.id != pid for o in self.players):
            raise GameError("Pahlawan itu sudah dipilih pemain lain.")
        p.hero = hero

    def set_name(self, pid: str, name) -> None:
        p = self.get(pid)
        if p:
            p.name = clean_name(name, p.name)

    def remove_player(self, pid: str) -> None:
        """Hapus pemain di lobi; saat bermain, tandai 'left' agar urutan giliran tidak rusak."""
        p = self.get(pid)
        if p is None:
            return
        if self.phase == "lobby":
            self.players.remove(p)
            if self.host_id == pid:
                self.host_id = self.players[0].id if self.players else None
        else:
            p.left = True
            p.connected = False

    def set_subjects(self, subjects) -> None:
        subs = [s for s in ("math", "english") if s in (subjects or [])]
        if not subs:
            raise GameError("Pilih minimal satu mata pelajaran.")
        self.subjects = subs

    def active_players(self) -> List[Player]:
        return [p for p in self.players if not p.left]

    # ------------------------------------------------------------ mulai & giliran
    def can_start(self) -> bool:
        return self.phase == "lobby" and C.MIN_PLAYERS <= len(self.players) <= C.MAX_PLAYERS

    def start(self) -> None:
        if self.phase != "lobby":
            raise GameError("Permainan sudah berjalan.")
        if not self.can_start():
            raise GameError("Butuh 2-4 pemain untuk memulai.")
        for p in self.players:
            p.pos, p.score, p.correct, p.wrong = 0, 0, 0, 0
        self.turn, self.winner_id, self.quiz = 0, None, None
        self.used_questions = set()
        self.phase = "play"

    def current(self) -> Optional[Player]:
        if self.phase != "play" or not self.players:
            return None
        return self.players[self.turn % len(self.players)]

    def advance(self, extra: bool = False) -> None:
        """Pindah ke pemain berikutnya (lewati yang sudah keluar), kecuali dapat giliran tambahan."""
        if self.phase != "play":
            return
        cur = self.current()
        if extra and cur and not cur.left:
            return
        for _ in range(len(self.players)):
            self.turn = (self.turn + 1) % len(self.players)
            if not self.players[self.turn].left:
                return

    def reset_to_lobby(self) -> None:
        for p in self.players:
            p.pos, p.score, p.correct, p.wrong = 0, 0, 0, 0
        self.players = [p for p in self.players if not p.left]
        if self.players and self.host_id not in [p.id for p in self.players]:
            self.host_id = self.players[0].id
        self.phase, self.turn, self.quiz, self.winner_id = "lobby", 0, None, None

    # ------------------------------------------------------------ lemparan dadu
    def plan_roll(self, dice: int) -> dict:
        """Hitung hasil lemparan: lintasan langkah & efek di kotak tujuan (belum mengubah state)."""
        p = self.current()
        if p is None:
            raise GameError("Permainan belum berjalan.")
        start, target = p.pos, p.pos + dice
        blocked = target > C.BOARD_SIZE
        end = start if blocked else target
        path = [] if blocked else list(range(start + 1, end + 1))
        effect = None
        if not blocked:
            if end == C.BOARD_SIZE:
                effect = {"type": "win"}
            elif end in C.LADDERS:
                effect = {"type": "ladder", "from": end, "to": C.LADDERS[end]}
            elif end in C.SNAKES:
                effect = {"type": "quiz", "kind": "snake", "from": end, "to": C.SNAKES[end]}
            elif end in C.DOWN_LADDERS:
                effect = {"type": "quiz", "kind": "down", "from": end, "to": C.DOWN_LADDERS[end]}
        return {"player": p.id, "dice": dice, "from": start, "to": end, "path": path,
                "blocked": blocked, "effect": effect}

    def commit_move(self, plan: dict) -> None:
        self.get(plan["player"]).pos = plan["to"]

    def apply_ladder(self, plan: dict) -> None:
        self.get(plan["player"]).pos = plan["effect"]["to"]

    # ------------------------------------------------------------ kuis
    def make_quiz(self, plan: dict) -> dict:
        p = self.get(plan["player"])
        eff = plan["effect"]
        level = level_for_square(eff["from"])
        q = self.question_source(self.subjects, level, self.used_questions) if self.question_source else None
        if q is None:
            q = self._fallback_question()
        self.used_questions.add(q.get("id"))
        order = list(range(4))
        self.rng.shuffle(order)
        options = [q["options"][i] for i in order]
        correct_index = order.index(q["answer"])
        self.quiz = {"player": p.id, "kind": eff["kind"], "from": eff["from"], "to": eff["to"],
                     "qid": q.get("id"), "subject": q["subject"], "level": q.get("level", level),
                     "text": q["text"], "options": options, "answer": correct_index,
                     "explanation": q.get("explanation", "")}
        return self.public_quiz()

    def public_quiz(self) -> Optional[dict]:
        if not self.quiz:
            return None
        q = self.quiz
        return {"player": q["player"], "kind": q["kind"], "from": q["from"], "to": q["to"],
                "id": q["qid"], "subject": q["subject"], "level": q["level"], "text": q["text"],
                "options": q["options"], "seconds": C.QUIZ_SECONDS}

    def answer_quiz(self, index: Optional[int]) -> dict:
        """Nilai jawaban (None = habis waktu). Mengubah posisi/skor pemain."""
        q = self.quiz
        if q is None:
            raise GameError("Tidak ada kuis aktif.")
        p = self.get(q["player"])
        correct = index == q["answer"]
        delta = 0
        if correct:
            p.correct += 1
            delta = C.SCORE_CORRECT * q["level"]
            p.score += delta
        else:
            p.wrong += 1
            p.pos = q["to"]
        res = {"player": p.id, "correct": correct, "timeout": index is None, "chosen": index,
               "answer": q["answer"], "explanation": q["explanation"], "from": q["from"],
               "to": q["to"], "slide": not correct, "kind": q["kind"], "qid": q["qid"],
               "score_delta": delta, "score": p.score, "pos": p.pos,
               "correct_count": p.correct, "wrong_count": p.wrong}
        self.quiz = None
        return res

    def _fallback_question(self) -> dict:
        a, b = self.rng.randint(6, 12), self.rng.randint(6, 12)
        ans = a * b
        opts = [ans, ans + 6, ans - 4, ans + 10]
        return {"id": None, "subject": "math", "level": 1, "text": f"{a} × {b} = …",
                "options": [str(o) for o in opts], "answer": 0, "explanation": f"{a} × {b} = {ans}."}

    # ------------------------------------------------------------ selesai
    def finish(self, winner_id: str) -> None:
        w = self.get(winner_id)
        w.score += C.SCORE_WIN
        self.winner_id = winner_id
        self.phase = "finished"
        self.quiz = None

    def ranking(self) -> List[dict]:
        def key(p: Player):
            return (p.id == self.winner_id, p.pos, p.score)
        return [p.public() for p in sorted(self.players, key=key, reverse=True)]

    def snapshot(self) -> dict:
        cur = self.current()
        return {"code": self.code, "mode": self.mode, "phase": self.phase, "host": self.host_id,
                "turn": cur.id if cur else None, "subjects": list(self.subjects),
                "players": [p.public() for p in self.players], "winner": self.winner_id,
                "ranking": self.ranking() if self.phase == "finished" else None,
                "quiz": self.public_quiz(), "min": C.MIN_PLAYERS, "max": C.MAX_PLAYERS}
