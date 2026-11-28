"""Lapisan database SQLite (stdlib sqlite3): bank soal, riwayat game, statistik."""
import csv
import io
import json
import random
import sqlite3
from contextlib import contextmanager

from . import config as C
from .seed import SEED_QUESTIONS

SUBJECTS = ("math", "english")

SCHEMA = """
CREATE TABLE IF NOT EXISTS questions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject TEXT NOT NULL CHECK(subject IN ('math','english')),
  level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 3),
  text TEXT NOT NULL,
  options TEXT NOT NULL,
  answer INTEGER NOT NULL CHECK(answer BETWEEN 0 AND 3),
  explanation TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS games(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL,
  mode TEXT NOT NULL,
  player_count INTEGER NOT NULL,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT,
  winner TEXT
);
CREATE TABLE IF NOT EXISTS game_players(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  hero TEXT NOT NULL,
  final_pos INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  rank INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS answers(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER,
  question_id INTEGER,
  player TEXT NOT NULL,
  correct INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""


@contextmanager
def connect():
    c = sqlite3.connect(str(C.DB_PATH), timeout=10)
    c.row_factory = sqlite3.Row
    try:
        yield c
        c.commit()
    finally:
        c.close()


def init(seed: bool = True) -> None:
    with connect() as c:
        c.executescript(SCHEMA)
        if seed:
            n = c.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
            if n == 0:
                for subj, lvl, text, opts, ans, expl in SEED_QUESTIONS:
                    c.execute(
                        "INSERT INTO questions(subject,level,text,options,answer,explanation) VALUES(?,?,?,?,?,?)",
                        (subj, lvl, text, json.dumps(opts, ensure_ascii=False), ans, expl),
                    )


# ------------------------------------------------------------------ soal
def validate_question(d: dict) -> dict:
    """Validasi & normalisasi data soal; melempar ValueError berisi pesan Indonesia."""
    subject = str(d.get("subject", "")).strip()
    if subject not in SUBJECTS:
        raise ValueError("Mata pelajaran harus 'math' atau 'english'.")
    try:
        level = int(d.get("level", 1))
    except (TypeError, ValueError):
        raise ValueError("Level harus berupa angka 1-3.")
    if level not in (1, 2, 3):
        raise ValueError("Level harus 1, 2, atau 3.")
    text = str(d.get("text", "")).strip()
    if not text or len(text) > 500:
        raise ValueError("Teks soal wajib diisi (maksimal 500 karakter).")
    options = d.get("options")
    if not isinstance(options, (list, tuple)) or len(options) != 4:
        raise ValueError("Pilihan jawaban harus tepat 4 buah.")
    options = [str(o).strip() for o in options]
    if any((not o or len(o) > 200) for o in options):
        raise ValueError("Setiap pilihan wajib diisi (maksimal 200 karakter).")
    if len(set(o.lower() for o in options)) != 4:
        raise ValueError("Pilihan jawaban tidak boleh ada yang sama.")
    try:
        answer = int(d.get("answer"))
    except (TypeError, ValueError):
        raise ValueError("Kunci jawaban harus berupa angka 0-3.")
    if answer not in (0, 1, 2, 3):
        raise ValueError("Kunci jawaban harus 0-3.")
    explanation = str(d.get("explanation", "") or "").strip()
    if len(explanation) > 500:
        raise ValueError("Pembahasan maksimal 500 karakter.")
    return {"subject": subject, "level": level, "text": text, "options": options,
            "answer": answer, "explanation": explanation, "active": 1 if d.get("active", True) else 0}


def _row_q(r) -> dict:
    return {"id": r["id"], "subject": r["subject"], "level": r["level"], "text": r["text"],
            "options": json.loads(r["options"]), "answer": r["answer"],
            "explanation": r["explanation"], "active": bool(r["active"]), "created_at": r["created_at"]}


def list_questions(subject=None, level=None, q=None, limit=500) -> list:
    sql, args = "SELECT * FROM questions WHERE 1=1", []
    if subject in SUBJECTS:
        sql += " AND subject=?"
        args.append(subject)
    if level in (1, 2, 3):
        sql += " AND level=?"
        args.append(level)
    if q:
        sql += " AND text LIKE ?"
        args.append("%" + q + "%")
    sql += " ORDER BY id DESC LIMIT ?"
    args.append(int(limit))
    with connect() as c:
        return [_row_q(r) for r in c.execute(sql, args).fetchall()]


def get_question(qid: int):
    with connect() as c:
        r = c.execute("SELECT * FROM questions WHERE id=?", (qid,)).fetchone()
        return _row_q(r) if r else None


def create_question(d: dict) -> dict:
    v = validate_question(d)
    with connect() as c:
        cur = c.execute(
            "INSERT INTO questions(subject,level,text,options,answer,explanation,active) VALUES(?,?,?,?,?,?,?)",
            (v["subject"], v["level"], v["text"], json.dumps(v["options"], ensure_ascii=False),
             v["answer"], v["explanation"], v["active"]))
        qid = cur.lastrowid
    return get_question(qid)


def update_question(qid: int, d: dict):
    v = validate_question(d)
    with connect() as c:
        cur = c.execute(
            "UPDATE questions SET subject=?,level=?,text=?,options=?,answer=?,explanation=?,active=? WHERE id=?",
            (v["subject"], v["level"], v["text"], json.dumps(v["options"], ensure_ascii=False),
             v["answer"], v["explanation"], v["active"], qid))
        if cur.rowcount == 0:
            return None
    return get_question(qid)


def delete_question(qid: int) -> bool:
    with connect() as c:
        return c.execute("DELETE FROM questions WHERE id=?", (qid,)).rowcount > 0


def pick_question(subjects, level, exclude=()):
    """Ambil satu soal acak. Prioritas: level sama & belum pernah keluar; lalu level lain."""
    subjects = [s for s in subjects if s in SUBJECTS] or list(SUBJECTS)
    marks = ",".join("?" * len(subjects))
    with connect() as c:
        rows = c.execute(
            f"SELECT * FROM questions WHERE active=1 AND subject IN ({marks})", subjects).fetchall()
    pool = [_row_q(r) for r in rows]
    if not pool:
        return None
    exclude = set(exclude)
    for cond in (
        lambda q: q["level"] == level and q["id"] not in exclude,
        lambda q: q["id"] not in exclude,
        lambda q: q["level"] == level,
        lambda q: True,
    ):
        cand = [q for q in pool if cond(q)]
        if cand:
            return random.choice(cand)
    return None


# ------------------------------------------------------------------ riwayat
def start_game(room: str, mode: str, player_count: int) -> int:
    with connect() as c:
        return c.execute("INSERT INTO games(room,mode,player_count) VALUES(?,?,?)",
                         (room, mode, player_count)).lastrowid


def log_answer(game_id, question_id, player: str, correct: bool) -> None:
    with connect() as c:
        c.execute("INSERT INTO answers(game_id,question_id,player,correct) VALUES(?,?,?,?)",
                  (game_id, question_id, player, 1 if correct else 0))


def finish_game(game_id: int, winner: str, ranking: list) -> None:
    with connect() as c:
        c.execute("UPDATE games SET ended_at=datetime('now'), winner=? WHERE id=?", (winner, game_id))
        for i, p in enumerate(ranking, 1):
            c.execute(
                "INSERT INTO game_players(game_id,name,hero,final_pos,score,correct,wrong,rank) VALUES(?,?,?,?,?,?,?,?)",
                (game_id, p["name"], p["hero"], p["pos"], p["score"], p["correct"], p["wrong"], i))


# ------------------------------------------------------------------ laporan
def summary() -> dict:
    with connect() as c:
        g = c.execute("SELECT COUNT(*) n, SUM(ended_at IS NOT NULL) done FROM games").fetchone()
        a = c.execute("SELECT COUNT(*) n, COALESCE(SUM(correct),0) ok FROM answers").fetchone()
        qn = c.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
        per_subject = []
        for s in SUBJECTS:
            r = c.execute(
                "SELECT COUNT(*) n, COALESCE(SUM(a.correct),0) ok FROM answers a "
                "JOIN questions q ON q.id=a.question_id WHERE q.subject=?", (s,)).fetchone()
            qc = c.execute("SELECT COUNT(*) FROM questions WHERE subject=?", (s,)).fetchone()[0]
            per_subject.append({"subject": s, "questions": qc, "answered": r["n"], "correct": r["ok"]})
    return {"games": g["n"] or 0, "finished": g["done"] or 0, "questions": qn,
            "answers": a["n"], "correct": a["ok"], "per_subject": per_subject}


def recent_games(limit=30) -> list:
    out = []
    with connect() as c:
        games = c.execute("SELECT * FROM games ORDER BY id DESC LIMIT ?", (int(limit),)).fetchall()
        for g in games:
            players = c.execute("SELECT name,hero,final_pos,score,correct,wrong,rank FROM game_players "
                                "WHERE game_id=? ORDER BY rank", (g["id"],)).fetchall()
            out.append({"id": g["id"], "room": g["room"], "mode": g["mode"], "players": g["player_count"],
                        "started_at": g["started_at"], "ended_at": g["ended_at"], "winner": g["winner"],
                        "ranking": [dict(p) for p in players]})
    return out


def question_stats(limit=50) -> list:
    with connect() as c:
        rows = c.execute(
            "SELECT q.id, q.subject, q.level, q.text, COUNT(a.id) n, COALESCE(SUM(a.correct),0) ok "
            "FROM questions q JOIN answers a ON a.question_id=q.id GROUP BY q.id "
            "ORDER BY (1.0*COALESCE(SUM(a.correct),0)/COUNT(a.id)) ASC, n DESC LIMIT ?", (int(limit),)).fetchall()
    return [{"id": r["id"], "subject": r["subject"], "level": r["level"], "text": r["text"],
             "answered": r["n"], "correct": r["ok"]} for r in rows]


def export_games_csv() -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["game_id", "ruangan", "mode", "mulai", "selesai", "juara", "peringkat", "nama", "pahlawan",
                "kotak_akhir", "skor", "benar", "salah"])
    for g in recent_games(10000):
        if not g["ranking"]:
            w.writerow([g["id"], g["room"], g["mode"], g["started_at"], g["ended_at"], g["winner"]])
        for p in g["ranking"]:
            w.writerow([g["id"], g["room"], g["mode"], g["started_at"], g["ended_at"], g["winner"],
                        p["rank"], p["name"], p["hero"], p["final_pos"], p["score"], p["correct"], p["wrong"]])
    return buf.getvalue()
