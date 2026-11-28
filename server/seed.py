"""Bank soal awal (Matematika & Bahasa Inggris), level 1-3.
Format: (mapel, level, soal, [4 pilihan], index_jawaban_benar, pembahasan)"""

SEED_QUESTIONS = [
    # ------------------------------------------------------------ MATEMATIKA level 1
    ("math", 1, "Hasil dari 15 + 27 adalah …", ["32", "42", "52", "41"], 1, "15 + 27 = 42."),
    ("math", 1, "9 × 8 = …", ["63", "81", "72", "64"], 2, "9 × 8 = 72."),
    ("math", 1, "100 − 37 = …", ["67", "63", "73", "53"], 1, "100 − 37 = 63."),
    ("math", 1, "144 ÷ 12 = …", ["11", "14", "12", "13"], 2, "12 × 12 = 144, jadi 144 ÷ 12 = 12."),
    ("math", 1, "1/2 + 1/4 = …", ["3/4", "2/6", "1/6", "2/4"], 0, "1/2 = 2/4, sehingga 2/4 + 1/4 = 3/4."),
    ("math", 1, "25% dari 80 adalah …", ["15", "20", "25", "30"], 1, "25% = 1/4, dan 1/4 × 80 = 20."),
    ("math", 1, "Hasil dari 7 × 6 + 8 adalah …", ["50", "98", "54", "56"], 0, "Kerjakan perkalian dahulu: 42 + 8 = 50."),
    ("math", 1, "Keliling persegi dengan sisi 9 cm adalah …", ["18 cm", "27 cm", "36 cm", "81 cm"], 2, "Keliling = 4 × 9 = 36 cm."),
    # ------------------------------------------------------------ MATEMATIKA level 2
    ("math", 2, "Nilai x pada 3x + 5 = 20 adalah …", ["3", "5", "6", "15"], 1, "3x = 15, maka x = 5."),
    ("math", 2, "Luas segitiga dengan alas 10 cm dan tinggi 6 cm adalah …", ["60 cm²", "30 cm²", "16 cm²", "36 cm²"], 1, "Luas = ½ × 10 × 6 = 30 cm²."),
    ("math", 2, "2⁵ = …", ["10", "25", "32", "64"], 2, "2 × 2 × 2 × 2 × 2 = 32."),
    ("math", 2, "Rata-rata dari 6, 8, 10, 12 adalah …", ["8", "9", "10", "11"], 1, "Jumlah = 36, dibagi 4 data = 9."),
    ("math", 2, "√169 = …", ["12", "13", "14", "15"], 1, "13 × 13 = 169."),
    ("math", 2, "Bentuk pecahan paling sederhana dari 0,75 adalah …", ["3/4", "7/5", "75/10", "1/4"], 0, "0,75 = 75/100 = 3/4."),
    ("math", 2, "Baju seharga Rp80.000 diskon 15%. Harga yang dibayar adalah …", ["Rp12.000", "Rp65.000", "Rp68.000", "Rp72.000"], 2, "Diskon 15% = Rp12.000, jadi bayar Rp68.000."),
    ("math", 2, "KPK dari 12 dan 18 adalah …", ["6", "24", "36", "72"], 2, "12 = 2² × 3 dan 18 = 2 × 3², sehingga KPK = 2² × 3² = 36."),
    # ------------------------------------------------------------ MATEMATIKA level 3
    ("math", 3, "Penyelesaian 5(x − 2) = 3x + 6 adalah x = …", ["6", "7", "8", "9"], 2, "5x − 10 = 3x + 6, maka 2x = 16 dan x = 8."),
    ("math", 3, "Jumlah besar sudut dalam segi enam adalah …", ["540°", "720°", "900°", "1080°"], 1, "(6 − 2) × 180° = 720°."),
    ("math", 3, "Jika f(x) = 2x² − 3, maka f(4) = …", ["29", "13", "61", "32"], 0, "f(4) = 2 × 16 − 3 = 29."),
    ("math", 3, "Keliling lingkaran berjari-jari 7 cm (π = 22/7) adalah …", ["22 cm", "44 cm", "88 cm", "154 cm"], 1, "K = 2πr = 2 × 22/7 × 7 = 44 cm."),
    ("math", 3, "Peluang muncul mata dadu genap pada sekali lemparan adalah …", ["1/6", "1/3", "1/2", "2/3"], 2, "Mata genap: 2, 4, 6 (3 dari 6), jadi peluangnya 1/2."),
    ("math", 3, "Suku berikutnya dari barisan 2, 6, 18, 54, … adalah …", ["108", "162", "216", "72"], 1, "Rasio 3, sehingga 54 × 3 = 162."),
    ("math", 3, "Volume kerucut berjari-jari 3 cm dan tinggi 4 cm adalah …", ["12π cm³", "36π cm³", "24π cm³", "9π cm³"], 0, "V = ⅓ × π × 3² × 4 = 12π cm³."),
    ("math", 3, "Hasil dari 3/5 ÷ 3/10 adalah …", ["1/2", "9/50", "2", "9/10"], 2, "3/5 × 10/3 = 2."),
    # ------------------------------------------------------------ ENGLISH level 1
    ("english", 1, "She ___ a student.", ["am", "is", "are", "be"], 1, "Subjek 'she' memakai 'is'."),
    ("english", 1, "What is the opposite of 'big'?", ["small", "tall", "long", "fast"], 0, "Lawan kata 'big' (besar) adalah 'small' (kecil)."),
    ("english", 1, "I ___ breakfast every morning.", ["eats", "eating", "eat", "ate"], 2, "Kebiasaan dengan subjek 'I' memakai bentuk dasar: eat."),
    ("english", 1, "The plural of 'child' is …", ["childs", "childes", "children", "childrens"], 2, "Bentuk jamak tak beraturan: child → children."),
    ("english", 1, "Which word means 'rumah'?", ["house", "horse", "hose", "hours"], 0, "'House' berarti rumah."),
    ("english", 1, "The Indonesian flag is red and ___.", ["blue", "white", "green", "yellow"], 1, "Bendera Indonesia: merah dan putih (red and white)."),
    ("english", 1, "Good ___! (said at 7 a.m.)", ["night", "afternoon", "morning", "evening"], 2, "Pukul 7 pagi: Good morning."),
    ("english", 1, "How ___ are you? — I'm twelve.", ["many", "old", "long", "much"], 1, "Menanyakan umur: How old are you?"),
    # ------------------------------------------------------------ ENGLISH level 2
    ("english", 2, "He ___ to school yesterday.", ["go", "goes", "went", "going"], 2, "'Yesterday' menandakan past tense: went."),
    ("english", 2, "Which word is closest in meaning to 'brave'?", ["scared", "courageous", "lazy", "quiet"], 1, "'Brave' bersinonim dengan 'courageous' (pemberani)."),
    ("english", 2, "Look! They are ___ football now.", ["play", "plays", "played", "playing"], 3, "'Are' + V-ing menunjukkan present continuous: playing."),
    ("english", 2, "If it rains tomorrow, we ___ at home.", ["stay", "stayed", "will stay", "staying"], 2, "Conditional type 1: if + present, will + verb."),
    ("english", 2, "'Independence' means …", ["kemerdekaan", "pendidikan", "pertahanan", "persatuan"], 0, "Independence = kemerdekaan."),
    ("english", 2, "This is the ___ building in the city.", ["tall", "taller", "tallest", "most tall"], 2, "Superlatif kata pendek: the tallest."),
    ("english", 2, "Kartini ___ born in Jepara.", ["is", "was", "were", "are"], 1, "Peristiwa lampau dengan subjek tunggal: was born."),
    ("english", 2, "She has lived here ___ 2015.", ["for", "since", "from", "at"], 1, "'Since' dipakai untuk titik waktu awal (2015)."),
    # ------------------------------------------------------------ ENGLISH level 3
    ("english", 3, "If I ___ you, I would study harder.", ["am", "was", "were", "be"], 2, "Conditional type 2 memakai 'were' untuk semua subjek."),
    ("english", 3, "The letters ___ by Kartini many years ago.", ["wrote", "were written", "was written", "are writing"], 1, "Kalimat pasif lampau, subjek jamak: were written."),
    ("english", 3, "What is the opposite of 'ancient'?", ["old", "modern", "historic", "classic"], 1, "'Ancient' (kuno) berlawanan dengan 'modern'."),
    ("english", 3, "He is very interested ___ history.", ["on", "at", "in", "with"], 2, "Kolokasi: interested in."),
    ("english", 3, "Neither Budi nor his friends ___ late yesterday.", ["was", "were", "is", "be"], 1, "Kata kerja mengikuti subjek terdekat ('his friends'): were."),
    ("english", 3, "The hero, ___ fought bravely, is remembered today.", ["whom", "which", "who", "whose"], 2, "'Who' menggantikan subjek orang."),
    ("english", 3, "I wish I ___ more time to study.", ["have", "had", "will have", "having"], 1, "Pengandaian (wish) untuk keadaan sekarang memakai past: had."),
    ("english", 3, "Choose the correct sentence.", ["She don't likes coffee.", "She doesn't like coffee.", "She not like coffee.", "She doesn't likes coffee."], 1, "Setelah 'doesn't' kata kerja kembali ke bentuk dasar: like."),
]
