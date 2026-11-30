// Latar ilustrasi bertema 17 Agustus (SVG): langit, awan, gunung, pohon kelapa, umbul-umbul, dan Tugu.
// Dipakai di menu utama (dengan tugu) dan di layar permainan (diburamkan lewat CSS).

const RED = '#E0362C';

function cloud(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".95">` +
    `<ellipse cx="0" cy="0" rx="90" ry="30"/><ellipse cx="-50" cy="8" rx="50" ry="24"/>` +
    `<ellipse cx="55" cy="6" rx="55" ry="26"/><ellipse cx="14" cy="-22" rx="46" ry="28"/></g>`;
}

function palm(x, y, s, flip = 1) {
  const leaves = [-70, -35, 0, 35, 70, -105, 105]
    .map((a) => `<path d="M0 0 Q${28 * Math.sign(a || 1)} -40 ${74 * Math.sin(a * Math.PI / 180)} ${-6 + 34 * Math.cos(a * Math.PI / 180)}" ` +
      `stroke="#1d6b3a" stroke-width="13" fill="none" stroke-linecap="round" transform="rotate(${a} 0 0)"/>`)
    .join('');
  return `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})">` +
    `<path d="M-6 0 Q-14 -120 4 -230 L14 -230 Q4 -120 10 0Z" fill="#8a5a2b"/>` +
    `<g transform="translate(9 -232)">${leaves}<circle cx="-6" cy="8" r="9" fill="#5b3a1a"/><circle cx="8" cy="10" r="9" fill="#5b3a1a"/></g></g>`;
}

function bunting(x1, y1, x2, y2, sag, n) {
  const cx = (x1 + x2) / 2, cy = Math.max(y1, y2) + sag;
  let s = `<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" stroke="#6b4a2b" stroke-width="2.5" fill="none"/>`;
  for (let i = 1; i < n; i++) {
    const t = i / n, mt = 1 - t;
    const px = mt * mt * x1 + 2 * mt * t * cx + t * t * x2;
    const py = mt * mt * y1 + 2 * mt * t * cy + t * t * y2;
    s += `<path d="M${(px - 11).toFixed(1)} ${py.toFixed(1)} L${(px + 11).toFixed(1)} ${py.toFixed(1)} L${px.toFixed(1)} ${(py + 26).toFixed(1)}Z" fill="${i % 2 ? RED : '#fff'}" stroke="#b9b2a4" stroke-width="1"/>`;
  }
  return s;
}

function flag(x, y, s, rot = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">` +
    `<rect x="-3" y="0" width="6" height="190" rx="3" fill="#7a5a36"/>` +
    `<path d="M3 6 Q70 -8 140 8 L140 50 Q70 34 3 50Z" fill="${RED}"/>` +
    `<path d="M3 50 Q70 34 140 50 L140 92 Q70 76 3 92Z" fill="#fff" stroke="#e5e0d6" stroke-width="1"/></g>`;
}

function monument() {
  return `<g transform="translate(800 690)">` +
    `<path d="M-34 0 L-20 -520 L20 -520 L34 0Z" fill="#f4efe3"/><path d="M0 0 L0 -520 L20 -520 L34 0Z" fill="#dcd5c4"/>` +
    `<path d="M-60 0 L-46 -34 L46 -34 L60 0Z" fill="#e6dfce"/>` +
    `<path d="M-240 20 L-200 -26 L200 -26 L240 20Z" fill="#efe9da"/>` +
    `<path d="M-250 40 L250 40 L270 20 L-270 20Z" fill="#cfc7b3"/>` +
    [0, 1, 2, 3, 4].map((i) => `<rect x="${-215 + i * 4}" y="${-6 + i * 11}" width="${430 - i * 8}" height="11" fill="${i % 2 ? '#e0d8c5' : '#f2ecdd'}"/>`).join('') +
    `</g>`;
}

export function sceneSVG({ tower = false, blur = false } = {}) {
  const w = 1600, h = 900;
  let s = `<svg class="scene-svg${blur ? ' blur' : ''}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">` +
    `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f8fe0"/><stop offset=".55" stop-color="#7cc6f4"/><stop offset="1" stop-color="#cdeefc"/></linearGradient>` +
    `<linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5cb85c"/><stop offset="1" stop-color="#2f8a3c"/></linearGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#sk)"/>` +
    cloud(250, 150, 1.3) + cloud(760, 90, 0.9) + cloud(1230, 190, 1.4) + cloud(1500, 80, 0.8) +
    `<path d="M0 560 L180 400 L330 520 L470 380 L640 560Z" fill="#5a86c4" opacity=".85"/>` +
    `<path d="M1000 560 L1180 420 L1320 520 L1470 390 L1620 540 L1620 600 L1000 600Z" fill="#5a86c4" opacity=".85"/>` +
    `<path d="M0 640 Q300 560 620 630 T1240 620 T1600 640 L1600 900 L0 900Z" fill="#3f9a4c"/>`;
  if (tower) s += monument();
  s += `<path d="M0 720 Q400 670 800 720 T1600 700 L1600 900 L0 900Z" fill="url(#gr)"/>` +
    palm(90, 760, 1.5) + palm(1510, 770, 1.6, -1) + palm(300, 730, 1.0) + palm(1330, 735, 1.05, -1) +
    bunting(-20, 40, 560, 70, 70, 14) + bunting(1040, 70, 1620, 40, 70, 14) +
    (tower ? flag(120, 0, 1.15, -4) + flag(1380, 0, 1.15, 4) : bunting(500, 200, 1100, 190, 60, 16)) +
    `</svg>`;
  return s;
}
