# Pahlawan Smart Adventure

Game **ular tangga multiplayer** bertema **pahlawan nasional Indonesia**, dengan **kuis Matematika & Bahasa Inggris** setiap kali pemain terkena ular atau tangga turun.
Dibangun mengikuti juknis *Paket Soal Proyek Pahlawan Smart Adventure*: **Python (FastAPI + WebSocket + SQLite)** di backend dan **HTML5/CSS/JavaScript** di frontend, sehingga satu kode dapat berjalan di Android, iOS, Windows, macOS, Linux, tablet, dan browser apa pun.

## Fitur

| Permintaan | Wujud di game |
|---|---|
| Karakter pahlawan | 8 pahlawan (Soekarno, Hatta, Kartini, Cut Nyak Dhien, Diponegoro, Sudirman, Ki Hajar Dewantara, Pattimura), digambar sebagai SVG. Tiap pahlawan punya fakta singkat yang tampil di layar juara. |
| Animasi jalan | Kaki & lengan berayun, badan naik-turun, pion melompat tiap langkah; naik tangga dan meluncur di badan ular juga beranimasi. |
| Animasi kocok dadu | Dadu 3D (CSS) melambung dan berputar ±1,4 detik, lalu berhenti di angka dari server, lengkap dengan bunyi kocokan. |
| Kuis saat ular / tangga turun | Soal Matematika atau Bahasa Inggris, 25 detik. Benar = selamat + poin. Salah / waktu habis = meluncur turun. Makin tinggi kotaknya, makin sulit soalnya (level 1–3). |
| Multiplayer | 2–4 pemain: **online** (kode ruangan 4 huruf + tautan undangan) atau **satu perangkat** (bergantian). Sambung ulang otomatis bila koneksi putus / halaman di-refresh. |
| Musik yang bisa dipilih | 4 pilihan (Gamelan Slendro, Petualangan Ceria, Pantai Tenang, Tanpa musik) + volume musik/efek + bisukan. Dibangkitkan lewat Web Audio, tanpa berkas audio. |
| Tampilan multi-platform | Responsif (ponsel potret/lanskap, tablet, desktop), mendukung *safe area* (notch), PWA yang bisa dipasang. |
| Dasbor guru (juknis) | `/guru` (HTML + Bootstrap 5 + JS): kelola bank soal, riwayat game, statistik soal tersulit, unduh CSV. |


## Tampilan 3D (papan & menu)

* **Menu utama** bergambar: latar bertema 17 Agustus, tokoh pahlawan di kiri-kanan, tombol Mulai Game / Multiplayer / Pengaturan / Keluar.
* **Papan 3D** (CSS 3D, tanpa pustaka tambahan, jadi tetap bisa offline): papan miring bermotif merah-putih dengan bingkai kayu, ular & tangga berbayang, pion bidak 3D berisi potret pahlawan.
* **Kamera**: geser papan dengan jari/mouse, cubit atau gulir untuk zoom, dua jari memutar, klik dua kali untuk mengembalikan. Shift/Alt/klik kanan + geser untuk memutar & memiringkan. Tombol + − ↺ ↻ ◎ (fokus ke pion) ada di kiri bawah; 🎥 mengembalikan sudut pandang. Papan: tombol panah, + / −, Q / E, R juga bisa.
* Berkas yang berubah: `web/index.html`, `web/css/3d.css` (baru), `web/js/board.js`, `web/js/scene.js` (baru), `web/js/app.js` (sedikit), `web/sw.js`. Mesin game, server, kuis, dan dasbor guru tidak diubah.

## Menjalankan

Butuh Python 3.9+.

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate      macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

Terminal akan menampilkan tiga alamat:

* `http://localhost:8000` — buka di komputer ini.
* `http://192.168.x.x:8000` — buka di HP/tablet/laptop lain yang **satu Wi-Fi atau hotspot** (izinkan Python di firewall bila diminta).
* `http://localhost:8000/guru` — dasbor guru (PIN bawaan `guru123`).

Port lain: `PORT=9000 python run.py`. Ganti PIN guru: `ADMIN_PIN=rahasia123 python run.py` (**wajib diganti** sebelum dipakai di kelas).

### Cara main online
1. Pemain pertama: **Buat ruangan online** → muncul kode 4 huruf.
2. Teman: **Gabung dengan kode** (atau buka tautan yang dibagikan) → ganti pahlawan di lobi.
3. Tuan rumah menekan **Mulai bermain**.

## Menjalankan di berbagai platform

| Platform | Cara |
|---|---|
| **Windows / macOS / Linux** | Buka alamat server di browser, atau jalankan `python desktop.py` (jendela sendiri bila `pywebview` terpasang). Untuk aplikasi mandiri: `pip install pyinstaller` lalu `python build_desktop.py` (jalankan di tiap OS target; tambah `--onefile` untuk satu berkas). |
| **Android** | Buka alamat server di Chrome. Agar bisa **dipasang sebagai aplikasi** (PWA), situs harus lewat **HTTPS** (lihat "Deploy"). Alternatif APK: bungkus URL HTTPS dengan Capacitor atau Bubblewrap (TWA). |
| **iOS / iPadOS** | Buka di Safari → Bagikan → **Tambah ke Layar Utama** (butuh HTTPS). Aplikasi App Store bisa dibuat dengan Capacitor. |
| **Tablet / Chromebook** | Sama seperti di atas; tata letak menyesuaikan otomatis. |

Catatan: juknis menyebut Kivy untuk Android/iOS *dan* menyarankan frontend HTML5/JS yang berkomunikasi dengan backend Python. Proyek ini memakai jalur kedua; satu kode antarmuka untuk semua perangkat. Bila dibungkus sebagai aplikasi native (Capacitor/Kivy WebView), isi **Musik & suara → Alamat server** dengan alamat server game.

### Deploy agar bisa diakses lewat internet (HTTPS)
Sertakan `Dockerfile` — contoh:
```bash
docker build -t pahlawan .
docker run -p 8000:8000 -e ADMIN_PIN=rahasia123 -v psa-data:/data pahlawan
```
Letakkan di belakang HTTPS (Caddy/Nginx, atau layanan seperti Render, Railway, Fly.io; WebSocket harus diizinkan). `PSA_DATA_DIR` menentukan lokasi database SQLite.

## Aturan permainan

* Papan 100 kotak zig-zag, mulai dari **Sabang** (di bawah kotak 1) hingga **Merauke** (kotak 100).
* **Tangga naik** (bambu): langsung naik, tanpa kuis.
* **Ular** (kepala = kotak bertanda ?) dan **tangga turun** (tali merah, bertanda ?): muncul **kuis**.
* Dadu **6** memberi giliran tambahan. Untuk menang harus **pas** di kotak 100; jika dadu melebihi, pion diam.
* Poin: benar = 10 × level soal; menang = +50.
* Pemain yang tidak mengocok dalam 40 detik dikocokkan otomatis; pemain yang terputus dikocokkan otomatis lebih cepat dan dapat bergabung kembali.

> **Tafsiran:** pada permintaan "terkena ular dan kena tangga turun", saya menafsirkan *tangga turun* sebagai tangga yang menurunkan pemain (jenis rintangan kedua selain ular). Bila yang dimaksud berbeda (misalnya kuis juga muncul di tangga naik), ubah di `server/game.py` → `plan_roll()`.

## Struktur proyek

```
server/   config.py (papan, waktu, pahlawan) · game.py (aturan) · rooms.py (multiplayer & alur giliran)
          db.py + seed.py (SQLite, 48 soal awal) · main.py (FastAPI: WebSocket, API guru, file statis)
web/      index.html · css/style.css · js/{app,board,heroes,dice,audio,net,util}.js
          guru/ (dasbor) · manifest.webmanifest · sw.js · icons/
tests/    test_game.py (aturan + alur ruangan multiplayer)
run.py · desktop.py · build_desktop.py · Dockerfile · requirements.txt
```

## Kustomisasi cepat

* **Posisi ular/tangga:** `LADDERS`, `SNAKES`, `DOWN_LADDERS` di `server/config.py` (papan digambar otomatis; `python -m unittest tests.test_game.BoardTests` memeriksa layout tidak bentrok).
* **Durasi kuis, poin, animasi:** konstanta di `server/config.py` (nilai animasi otomatis dikirim ke klien).
* **Soal:** lewat dasbor guru, atau edit `server/seed.py` sebelum database pertama dibuat (hapus `data/pahlawan.db` untuk memuat ulang).
* **Pahlawan baru:** tambah entri di `HEROES` (`server/config.py`) dan gambarannya di `DEF` (`web/js/heroes.js`).

## Pengujian

```bash
python -m unittest tests.test_game -v      # 15 tes: aturan, kuis, menang, putus-sambung, mode lokal
```

Yang sudah saya uji: seluruh logika server (unit test di atas), alur UI di Chromium (beranda, setup, lobi, dua pemain online dengan penonton kuis, refresh di tengah kuis, kuis → meluncur, menang → juara → main lagi, dasbor guru dengan CRUD soal dan unduh CSV), serta tampilan pada ukuran ponsel potret/lanskap, ponsel kecil, tablet, dan desktop.

Yang **belum** teruji (tidak tersedia di lingkungan pengembangan saya): menjalankan `server/main.py` di atas **FastAPI/uvicorn asli** (saya mengujinya dengan stub FastAPI sederhana, jadi jalankan `python run.py` dan laporkan bila ada galat impor), bunyi musik/efek di perangkat sungguhan, Safari/iOS, pemasangan PWA, build PyInstaller, dan pembungkusan APK/iOS. Bootstrap (dasbor) dan Google Fonts dimuat dari CDN; tanpa internet, tampilan tetap berfungsi dengan gaya cadangan dan font sistem.

## Catatan keamanan (prototipe kelas)

PIN guru bawaan harus diganti; token sesi guru disimpan di memori (hilang saat server restart); tidak ada akun pemain (hanya nama panggilan); gunakan HTTPS bila dibuka ke internet.
