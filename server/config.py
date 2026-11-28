"""Konfigurasi, papan permainan, dan data pahlawan."""
import os
import sys
from pathlib import Path

VERSION = "1.0.0"


def resource_dir() -> Path:
    """Folder proyek (atau folder sementara PyInstaller bila sudah dibungkus)."""
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
    return Path(__file__).resolve().parent.parent


def data_dir() -> Path:
    """Folder data yang bisa ditulis (database SQLite)."""
    custom = os.environ.get("PSA_DATA_DIR")
    if custom:
        p = Path(custom)
    elif getattr(sys, "frozen", False):
        p = Path(sys.executable).resolve().parent / "data"
    else:
        p = resource_dir() / "data"
    p.mkdir(parents=True, exist_ok=True)
    return p


WEB_DIR = resource_dir() / "web"
DB_PATH = data_dir() / "pahlawan.db"

# PIN dashboard guru. GANTI lewat variabel lingkungan ADMIN_PIN sebelum dipakai di kelas.
ADMIN_PIN = os.environ.get("ADMIN_PIN", "guru123")

# ---------------------------------------------------------------- papan 100 kotak
BOARD_SIZE = 100
MIN_PLAYERS = 2
MAX_PLAYERS = 4

# Tangga naik (tanpa kuis): kotak bawah -> kotak atas
LADDERS = {4: 27, 13: 34, 21: 42, 36: 58, 62: 83, 75: 96}
# Ular (kuis): kepala (kotak atas) -> ekor (kotak bawah)
SNAKES = {97: 55, 89: 68, 73: 52, 49: 11, 32: 7, 64: 45}
# Tangga turun (kuis): kotak atas -> kotak bawah
DOWN_LADDERS = {85: 66, 38: 17, 80: 59}

# ---------------------------------------------------------------- waktu (ms) - dibagikan ke klien
DICE_MS = 1400       # animasi kocok dadu
STEP_MS = 300        # satu langkah pion
LADDER_MS = 1800     # naik tangga
SLIDE_MS = 1700      # meluncur turun
FEEDBACK_MS = 2600   # tampilan hasil kuis

# ---------------------------------------------------------------- waktu (detik) - server
QUIZ_SECONDS = 25
ROLL_TIMEOUT = 40    # pemain online diam -> dadu dikocok otomatis
ABSENT_ROLL = 2.5    # pemain terputus -> dikocok otomatis lebih cepat
ABSENT_QUIZ = 2.0
ROOM_IDLE_SECONDS = 300

SCORE_CORRECT = 10   # dikali level soal (1-3)
SCORE_WIN = 50

PLAYER_COLORS = ["#E0362C", "#2D7DD2", "#2FA37A", "#F6B91E"]

HEROES = [
    {"id": "soekarno", "name": "Ir. Soekarno", "title": "Proklamator & Presiden pertama RI",
     "fact": "Bersama Mohammad Hatta, membacakan Proklamasi Kemerdekaan Indonesia pada 17 Agustus 1945."},
    {"id": "hatta", "name": "Mohammad Hatta", "title": "Proklamator & Wakil Presiden pertama RI",
     "fact": "Dikenal sebagai Bapak Koperasi Indonesia dan sangat gemar membaca buku."},
    {"id": "kartini", "name": "R.A. Kartini", "title": "Pelopor pendidikan perempuan",
     "fact": "Surat-suratnya dibukukan dengan judul Habis Gelap Terbitlah Terang. Hari lahirnya, 21 April, diperingati sebagai Hari Kartini."},
    {"id": "cut_nyak_dhien", "name": "Cut Nyak Dhien", "title": "Pejuang perempuan dari Aceh",
     "fact": "Memimpin perlawanan rakyat Aceh melawan Belanda dan ditetapkan sebagai Pahlawan Nasional pada 1964."},
    {"id": "diponegoro", "name": "Pangeran Diponegoro", "title": "Pemimpin Perang Jawa",
     "fact": "Memimpin Perang Jawa (1825-1830), salah satu perlawanan terbesar melawan Belanda di Pulau Jawa."},
    {"id": "sudirman", "name": "Jenderal Sudirman", "title": "Panglima Besar TNI",
     "fact": "Memimpin perang gerilya melawan Belanda meskipun dalam keadaan sakit."},
    {"id": "ki_hajar", "name": "Ki Hajar Dewantara", "title": "Bapak Pendidikan Nasional",
     "fact": "Mendirikan Taman Siswa. Hari lahirnya, 2 Mei, diperingati sebagai Hari Pendidikan Nasional."},
    {"id": "pattimura", "name": "Kapitan Pattimura", "title": "Pemimpin perlawanan rakyat Maluku",
     "fact": "Memimpin perlawanan rakyat Maluku melawan Belanda pada tahun 1817."},
]
HERO_IDS = [h["id"] for h in HEROES]


def board_payload() -> dict:
    """Konfigurasi papan yang dikirim ke klien (JSON memakai kunci string)."""
    return {
        "size": BOARD_SIZE,
        "ladders": {str(k): v for k, v in LADDERS.items()},
        "snakes": {str(k): v for k, v in SNAKES.items()},
        "down": {str(k): v for k, v in DOWN_LADDERS.items()},
    }


def timing_payload() -> dict:
    return {"dice": DICE_MS, "step": STEP_MS, "ladder": LADDER_MS,
            "slide": SLIDE_MS, "feedback": FEEDBACK_MS, "quiz": QUIZ_SECONDS}
