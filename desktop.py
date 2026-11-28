"""Peluncur desktop (Windows / macOS / Linux).

Menjalankan server di latar belakang lalu membuka game di jendela sendiri
(pywebview, jika terpasang) atau di browser bawaan. Dipakai juga oleh PyInstaller
(lihat build_desktop.py).
"""
import socket
import threading
import time
import webbrowser

import uvicorn

from server.main import app

HOST, PORT = "127.0.0.1", 8000


def port_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex((HOST, port)) != 0


def main() -> None:
    port = PORT
    while not port_free(port):
        port += 1
    config = uvicorn.Config(app, host="0.0.0.0", port=port, log_level="warning")
    server = uvicorn.Server(config)
    threading.Thread(target=server.run, daemon=True).start()
    while not server.started:
        time.sleep(0.1)
    url = f"http://localhost:{port}"
    try:
        import webview  # pip install pywebview
        webview.create_window("Pahlawan Smart Adventure", url, width=1180, height=820, min_size=(360, 560))
        webview.start()
    except Exception:
        print(f"Game berjalan di {url} - tutup jendela ini untuk berhenti.")
        webbrowser.open(url)
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            pass
    server.should_exit = True


if __name__ == "__main__":
    main()
