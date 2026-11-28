"""Aplikasi FastAPI: WebSocket multiplayer, API dashboard guru, dan penyaji frontend HTML5."""
import json
import logging
import secrets
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import config as C
from . import db
from .rooms import Conn, Manager

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("psa")

manager = Manager()
ADMIN_TOKENS: set = set()


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init()
    manager.start()
    yield
    manager.stop()


app = FastAPI(title="Pahlawan Smart Adventure", version=C.VERSION, lifespan=lifespan)


# ---------------------------------------------------------------------- WebSocket
class WSConn(Conn):
    def __init__(self, ws: WebSocket):
        super().__init__()
        self.ws = ws

    async def send_raw(self, data: dict) -> None:
        await self.ws.send_text(json.dumps(data, ensure_ascii=False))


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    conn = WSConn(ws)
    await manager.on_connect(conn)
    try:
        while True:
            raw = await ws.receive_text()
            try:
                msg = json.loads(raw)
            except ValueError:
                continue
            await manager.handle(conn, msg)
    except WebSocketDisconnect:
        pass
    except Exception:
        log.exception("WebSocket berhenti")
    finally:
        await manager.on_disconnect(conn)


# ---------------------------------------------------------------------- API umum
@app.get("/api/health")
async def health():
    return {"ok": True, "version": C.VERSION, "rooms": len(manager.rooms)}


@app.get("/api/info")
async def info():
    return {"heroes": C.HEROES, "board": C.board_payload(), "timing": C.timing_payload()}


# ---------------------------------------------------------------------- API guru (dashboard)
class LoginIn(BaseModel):
    pin: str


class QuestionIn(BaseModel):
    subject: str
    level: int = 1
    text: str
    options: List[str]
    answer: int
    explanation: str = ""
    active: bool = True


def _as_dict(model: BaseModel) -> dict:
    return model.model_dump() if hasattr(model, "model_dump") else model.dict()


def require_admin(authorization: str = Header(default="")):
    token = authorization.replace("Bearer", "", 1).strip()
    if not token or token not in ADMIN_TOKENS:
        raise HTTPException(status_code=401, detail="Belum masuk. Masukkan PIN guru.")


@app.post("/api/admin/login")
async def admin_login(body: LoginIn):
    if not secrets.compare_digest(body.pin.encode("utf-8"), C.ADMIN_PIN.encode("utf-8")):
        raise HTTPException(status_code=401, detail="PIN salah.")
    token = secrets.token_urlsafe(24)
    ADMIN_TOKENS.add(token)
    if len(ADMIN_TOKENS) > 25:
        ADMIN_TOKENS.discard(next(iter(ADMIN_TOKENS)))
    return {"token": token}


@app.get("/api/admin/questions", dependencies=[Depends(require_admin)])
async def admin_list_questions(subject: Optional[str] = None, level: Optional[int] = None,
                               q: Optional[str] = None):
    return db.list_questions(subject=subject, level=level, q=q)


@app.post("/api/admin/questions", dependencies=[Depends(require_admin)])
async def admin_create_question(body: QuestionIn):
    try:
        return db.create_question(_as_dict(body))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))


@app.put("/api/admin/questions/{qid}", dependencies=[Depends(require_admin)])
async def admin_update_question(qid: int, body: QuestionIn):
    try:
        res = db.update_question(qid, _as_dict(body))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    if res is None:
        raise HTTPException(status_code=404, detail="Soal tidak ditemukan.")
    return res


@app.delete("/api/admin/questions/{qid}", dependencies=[Depends(require_admin)])
async def admin_delete_question(qid: int):
    if not db.delete_question(qid):
        raise HTTPException(status_code=404, detail="Soal tidak ditemukan.")
    return {"ok": True}


@app.get("/api/admin/reports/summary", dependencies=[Depends(require_admin)])
async def admin_summary():
    return db.summary()


@app.get("/api/admin/reports/games", dependencies=[Depends(require_admin)])
async def admin_games(limit: int = 30):
    return db.recent_games(min(max(limit, 1), 200))


@app.get("/api/admin/reports/questions", dependencies=[Depends(require_admin)])
async def admin_question_stats(limit: int = 50):
    return db.question_stats(min(max(limit, 1), 200))


@app.get("/api/admin/export/games.csv", dependencies=[Depends(require_admin)])
async def admin_export():
    return PlainTextResponse(db.export_games_csv(), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=riwayat_game.csv"})


# ---------------------------------------------------------------------- frontend statis
@app.get("/guru")
async def guru_page():
    return FileResponse(str(C.WEB_DIR / "guru" / "index.html"))


# Harus paling akhir: melayani index.html, js, css, ikon, manifest PWA, dan service worker.
app.mount("/", StaticFiles(directory=str(C.WEB_DIR), html=True), name="web")
