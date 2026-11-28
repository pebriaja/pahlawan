"""Bungkus game menjadi aplikasi desktop dengan PyInstaller.

    pip install -r requirements.txt pyinstaller
    python build_desktop.py

Hasil ada di folder dist/. Jalankan di tiap OS target (Windows -> .exe, macOS -> .app, Linux -> biner).
"""
import os
import subprocess
import sys

sep = ";" if os.name == "nt" else ":"
cmd = [
    sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--name", "PahlawanSmartAdventure",
    "--add-data", f"web{sep}web",
    "--collect-submodules", "uvicorn", "--collect-submodules", "websockets",
    "--hidden-import", "server.main",
    "desktop.py",
]
if "--onefile" in sys.argv:
    cmd.insert(5, "--onefile")
print(" ".join(cmd))
subprocess.check_call(cmd)
