"""Uji mesin game & alur ruangan.  Jalankan:  python -m unittest tests.test_game -v"""
import asyncio
import os
import random
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("PSA_DATA_DIR", tempfile.mkdtemp())

from server import config as C          # noqa: E402
from server import db                   # noqa: E402
from server.game import Game, GameError # noqa: E402
from server.rooms import Conn, Manager  # noqa: E402


class Scripted(random.Random):
    """RNG yang dadunya bisa diatur: Scripted([6, 3, ...])."""
    def __init__(self, dice):
        super().__init__(1)
        self.dice = list(dice)

    def randint(self, a, b):
        return self.dice.pop(0) if self.dice else super().randint(a, b)


def fake_question(subjects, level, exclude):
    return {"id": 1, "subject": "math", "level": level, "text": "2+2=?",
            "options": ["3", "4", "5", "6"], "answer": 1, "explanation": "2+2=4"}


def new_game(dice=(), players=2):
    g = Game("TEST", rng=Scripted(dice), question_source=fake_question)
    for i in range(players):
        g.add_player(f"P{i + 1}")
    g.start()
    return g


class BoardTests(unittest.TestCase):
    def test_layout_valid(self):
        starts = list(C.LADDERS) + list(C.SNAKES) + list(C.DOWN_LADDERS)
        ends = list(C.LADDERS.values()) + list(C.SNAKES.values()) + list(C.DOWN_LADDERS.values())
        self.assertEqual(len(starts), len(set(starts)))
        self.assertFalse(set(starts) & set(ends), "ada rantai ular/tangga")
        for s in starts + ends:
            self.assertTrue(2 <= s <= 99, s)
        for a, b in C.LADDERS.items():
            self.assertLess(a, b)
        for a, b in list(C.SNAKES.items()) + list(C.DOWN_LADDERS.items()):
            self.assertGreater(a, b)


class EngineTests(unittest.TestCase):
    def test_normal_move_and_turns(self):
        g = new_game([3, 2])
        plan = g.plan_roll(3)
        self.assertEqual((plan["from"], plan["to"], plan["path"]), (0, 3, [1, 2, 3]))
        self.assertIsNone(plan["effect"])
        g.commit_move(plan)
        g.advance(False)
        self.assertEqual(g.current().name, "P2")

    def test_ladder_up_no_quiz(self):
        g = new_game()
        g.current().pos = 1
        plan = g.plan_roll(3)  # 4 -> 27
        self.assertEqual(plan["effect"], {"type": "ladder", "from": 4, "to": 27})
        g.commit_move(plan)
        g.apply_ladder(plan)
        self.assertEqual(g.current().pos, 27)

    def test_snake_and_down_ladder_trigger_quiz(self):
        for head, kind in ((32, "snake"), (38, "down")):
            g = new_game()
            g.current().pos = head - 2
            plan = g.plan_roll(2)
            self.assertEqual(plan["effect"]["type"], "quiz")
            self.assertEqual(plan["effect"]["kind"], kind)
            g.commit_move(plan)
            pub = g.make_quiz(plan)
            self.assertNotIn("answer", pub)            # kunci jawaban tidak bocor
            self.assertEqual(sorted(pub["options"]), ["3", "4", "5", "6"])

    def test_quiz_correct_keeps_position_wrong_slides(self):
        g = new_game()
        p = g.current()
        p.pos = 30
        plan = g.plan_roll(2)  # 32 = kepala ular -> 7
        g.commit_move(plan)
        g.make_quiz(plan)
        right = g.quiz["answer"]
        res = g.answer_quiz(right)
        self.assertTrue(res["correct"] and not res["slide"])
        self.assertEqual(p.pos, 32)
        self.assertEqual(p.score, C.SCORE_CORRECT * 1)

        p.pos = 30
        plan = g.plan_roll(2)
        g.commit_move(plan)
        g.make_quiz(plan)
        wrong = (g.quiz["answer"] + 1) % 4
        res = g.answer_quiz(wrong)
        self.assertFalse(res["correct"])
        self.assertEqual(p.pos, 7)
        # timeout (None) juga dianggap salah
        p.pos = 30
        plan = g.plan_roll(2)
        g.commit_move(plan)
        g.make_quiz(plan)
        res = g.answer_quiz(None)
        self.assertTrue(res["timeout"] and p.pos == 7)

    def test_overshoot_stays_and_exact_wins(self):
        g = new_game()
        p = g.current()
        p.pos = 98
        plan = g.plan_roll(5)
        self.assertTrue(plan["blocked"] and plan["to"] == 98 and plan["path"] == [])
        plan = g.plan_roll(2)
        self.assertEqual(plan["effect"], {"type": "win"})

    def test_extra_turn_on_six(self):
        g = new_game()
        g.advance(extra=True)
        self.assertEqual(g.current().name, "P1")
        g.advance(extra=False)
        self.assertEqual(g.current().name, "P2")

    def test_lobby_rules(self):
        g = Game("T", question_source=fake_question)
        a = g.add_player("A", "kartini")
        b = g.add_player("B", "kartini")        # bentrok -> otomatis diganti
        self.assertNotEqual(a.hero, b.hero)
        g2 = Game("T2", question_source=fake_question)
        g2.add_player("Solo")
        with self.assertRaises(GameError):
            g2.start()                           # 1 pemain tidak boleh mulai
        for i in range(3):
            if len(g.players) < 4:
                g.add_player(f"X{i}")
        with self.assertRaises(GameError):
            g.add_player("Kelima")               # maksimal 4


# ====================================================================== alur ruangan
class FakeConn(Conn):
    def __init__(self):
        super().__init__()
        self.inbox = []

    async def send_raw(self, data):
        self.inbox.append(data)

    def evs(self, kind=None):
        return [m for m in self.inbox if m.get("t") == "ev" and (kind is None or m.get("k") == kind)]

    def last(self, t):
        return next((m for m in reversed(self.inbox) if m.get("t") == t), None)


async def until(pred, timeout=3.0):
    end = asyncio.get_event_loop().time() + timeout
    while asyncio.get_event_loop().time() < end:
        if pred():
            return True
        await asyncio.sleep(0.005)
    return False


class RoomFlowTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        db.init()
        self._saved = {k: getattr(C, k) for k in
                       ("DICE_MS", "STEP_MS", "LADDER_MS", "SLIDE_MS", "FEEDBACK_MS", "QUIZ_SECONDS",
                        "ABSENT_ROLL", "ABSENT_QUIZ", "ROLL_TIMEOUT")}
        C.DICE_MS = C.STEP_MS = C.LADDER_MS = C.SLIDE_MS = C.FEEDBACK_MS = 3
        C.QUIZ_SECONDS, C.ABSENT_ROLL, C.ABSENT_QUIZ, C.ROLL_TIMEOUT = 0.6, 0.03, 0.03, 0.8
        self.m = Manager()  # memakai DB sungguhan (SQLite sementara) sebagai sumber soal
        self.m.start()

    async def asyncTearDown(self):
        self.m.stop()
        for k, v in self._saved.items():
            setattr(C, k, v)

    async def two_players(self, dice):
        a, b = FakeConn(), FakeConn()
        await self.m.on_connect(a)
        await self.m.on_connect(b)
        self.assertEqual(a.last("hello")["limits"], {"min": 2, "max": 4})
        await self.m.handle(a, {"t": "create", "name": "Andi", "hero": "soekarno"})
        code = a.last("joined")["code"]
        await self.m.handle(b, {"t": "join", "code": code.lower(), "name": "Budi", "hero": "soekarno"})
        room = self.m.rooms[code]
        self.assertNotEqual(room.game.players[0].hero, room.game.players[1].hero)
        room.game.rng = Scripted(dice)
        return a, b, room

    async def test_full_turn_with_snake_quiz(self):
        a, b, room = await self.two_players([6, 6, 6, 6, 6, 2, 3])
        await self.m.handle(b, {"t": "start"})
        self.assertEqual(b.last("error")["msg"], "Hanya tuan rumah yang bisa memulai permainan.")
        await self.m.handle(a, {"t": "start"})
        self.assertTrue(await until(lambda: a.evs("turn")))
        p1, p2 = room.game.players
        # bukan giliran B
        await self.m.handle(b, {"t": "roll"})
        self.assertEqual(b.last("error")["msg"], "Bukan giliranmu.")
        # A mengocok 6 kali berturut-turut (dadu 6 = giliran tambahan) lalu 2 -> kepala ular di 32
        for _ in range(6):
            n = len(a.evs("rolled"))
            self.assertTrue(await until(lambda: room.roll_fut is not None and not room.roll_fut.done()))
            await self.m.handle(a, {"t": "roll"})
            self.assertTrue(await until(lambda: len(a.evs("rolled")) > n))
        self.assertTrue(await until(lambda: a.evs("quiz")))
        quiz = a.evs("quiz")[0]
        self.assertEqual((quiz["from"], quiz["to"], quiz["kind"]), (32, 7, "snake"))
        self.assertNotIn("answer", quiz)
        self.assertEqual(b.evs("quiz")[0]["text"], quiz["text"])  # lawan ikut melihat soalnya
        # B tidak boleh menjawab kuis milik A
        await self.m.handle(b, {"t": "answer", "index": 0})
        self.assertEqual(b.last("error")["msg"], "Kamu tidak sedang menjawab kuis.")
        right = room.game.quiz["answer"]
        await self.m.handle(a, {"t": "answer", "index": (right + 1) % 4})   # sengaja salah
        self.assertTrue(await until(lambda: a.evs("quiz_result")))
        res = a.evs("quiz_result")[0]
        self.assertFalse(res["correct"])
        self.assertTrue(res["slide"] and res["to"] == 7)
        self.assertEqual(res["answer"], right)
        self.assertTrue(await until(lambda: len(a.evs("turn")) >= 7))
        self.assertEqual(p1.pos, 7)
        self.assertEqual(a.evs("turn")[-1]["player"], p2.id)

    async def test_quiz_timeout_counts_wrong(self):
        a, b, room = await self.two_players([6, 6, 6, 6, 6, 2])
        await self.m.handle(a, {"t": "start"})
        for _ in range(6):
            n = len(a.evs("rolled"))
            self.assertTrue(await until(lambda: room.roll_fut is not None and not room.roll_fut.done()))
            await self.m.handle(a, {"t": "roll"})
            self.assertTrue(await until(lambda: len(a.evs("rolled")) > n))
        self.assertTrue(await until(lambda: a.evs("quiz_result"), timeout=3))
        r = a.evs("quiz_result")[0]
        self.assertTrue(r["timeout"] and not r["correct"] and r["pos"] == 7)

    async def test_win_records_history_and_rematch(self):
        a, b, room = await self.two_players([2])
        await self.m.handle(a, {"t": "start"})
        room.game.players[0].pos = 98
        self.assertTrue(await until(lambda: room.roll_fut is not None and not room.roll_fut.done()))
        await self.m.handle(a, {"t": "roll"})
        self.assertTrue(await until(lambda: a.evs("finished")))
        fin = a.evs("finished")[0]
        self.assertEqual(fin["winner"], room.game.players[0].id)
        self.assertEqual(fin["ranking"][0]["name"], "Andi")
        self.assertGreaterEqual(fin["ranking"][0]["score"], C.SCORE_WIN)
        self.assertTrue(await until(lambda: a.last("state")["state"]["phase"] == "finished"))
        games = db.recent_games(5)
        self.assertEqual(games[0]["winner"], "Andi")
        self.assertEqual(len(games[0]["ranking"]), 2)
        await self.m.handle(b, {"t": "rematch"})
        self.assertIn("tuan rumah", b.last("error")["msg"])
        await self.m.handle(a, {"t": "rematch"})
        self.assertEqual(a.last("state")["state"]["phase"], "lobby")
        self.assertTrue(all(p["pos"] == 0 for p in a.last("state")["state"]["players"]))

    async def test_absent_player_auto_rolls_and_can_rejoin(self):
        a, b, room = await self.two_players([3, 4])
        await self.m.handle(a, {"t": "start"})
        token_b = b.last("joined")["token"]
        code = room.game.code
        await self.m.on_disconnect(b)                       # B terputus
        self.assertFalse(room.game.players[1].connected)
        self.assertTrue(await until(lambda: room.roll_fut is not None and not room.roll_fut.done()))
        await self.m.handle(a, {"t": "roll"})               # giliran A selesai
        self.assertTrue(await until(lambda: any(e["auto"] for e in a.evs("rolled"))))  # B dikocok otomatis
        b2 = FakeConn()
        await self.m.on_connect(b2)
        await self.m.handle(b2, {"t": "rejoin", "code": code, "token": token_b})
        self.assertEqual(b2.last("joined")["you"], room.game.players[1].id)
        self.assertTrue(room.game.players[1].connected)
        await self.m.handle(b2, {"t": "rejoin", "code": code, "token": "salah"})
        self.assertEqual(b2.last("error")["code"], "no_room")

    async def test_leave_ends_game_for_last_player(self):
        a, b, room = await self.two_players([])
        await self.m.handle(a, {"t": "start"})
        await self.m.handle(b, {"t": "leave"})
        self.assertTrue(await until(lambda: a.evs("finished")))
        self.assertEqual(a.evs("finished")[0]["winner"], room.game.players[0].id)

    async def test_room_not_found_and_full(self):
        c = FakeConn()
        await self.m.on_connect(c)
        await self.m.handle(c, {"t": "join", "code": "ZZZZ", "name": "X"})
        self.assertIn("tidak ditemukan", c.last("error")["msg"])
        a, b, room = await self.two_players([])
        for i in range(2):
            x = FakeConn()
            await self.m.handle(x, {"t": "join", "code": room.game.code, "name": f"T{i}"})
        y = FakeConn()
        await self.m.handle(y, {"t": "join", "code": room.game.code, "name": "Kelima"})
        self.assertIn("penuh", y.last("error")["msg"])

    async def test_local_mode_hotseat(self):
        c = FakeConn()
        await self.m.on_connect(c)
        await self.m.handle(c, {"t": "create_local", "subjects": ["english"],
                                "players": [{"name": "Siti", "hero": "kartini"}, {"name": "Joko", "hero": "pattimura"}]})
        j = c.last("joined")
        self.assertIsNone(j["you"])
        room = self.m.rooms[j["code"]]
        room.game.rng = Scripted([1, 2])
        for i in range(2):                                   # dua giliran berbeda dikendalikan satu perangkat
            self.assertTrue(await until(lambda: room.roll_fut is not None and not room.roll_fut.done()))
            await self.m.handle(c, {"t": "roll"})
            self.assertTrue(await until(lambda: len(c.evs("rolled")) > i))
        self.assertEqual([e["player"] for e in c.evs("rolled")], ["p1", "p2"])
        self.assertEqual([p.pos for p in room.game.players], [1, 2])
        # kuis memakai mapel yang dipilih
        self.assertEqual(room.game.subjects, ["english"])


if __name__ == "__main__":
    unittest.main()
