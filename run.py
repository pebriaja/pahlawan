"""Jalankan server:  python run.py   (lalu buka alamat yang tampil di layar)."""
import os
import socket

import uvicorn


def lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return "127.0.0.1"


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    print("\n  Pahlawan Smart Adventure")
    print(f"  Di komputer ini : http://localhost:{port}")
    print(f"  Di HP / tablet  : http://{lan_ip()}:{port}   (satu Wi-Fi / hotspot yang sama)")
    print(f"  Dashboard guru  : http://localhost:{port}/guru   (PIN bawaan: guru123)\n")
    uvicorn.run("server.main:app", host="0.0.0.0", port=port, log_level="info")
