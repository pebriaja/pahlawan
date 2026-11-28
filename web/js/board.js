// Papan 100 kotak zig-zag (SVG) yang ditampilkan 3D (CSS 3D), ular, tangga, pion 3D pahlawan,
// dan kamera (geser / zoom / putar). Logika koordinat kotak sama seperti sebelumnya.
import { heroSVG } from './heroes.js';
import { sleep } from './util.js';
import { sfx } from './audio.js';

export const VB_W = 1000, VB_H = 1100, DOCK_Y = 1000;

export function cell(n) {
  const r = Math.floor((n - 1) / 10);
  let c = (n - 1) % 10;
  if (r % 2 === 1) c = 9 - c;
  return { col: c, row: 9 - r };           // row 0 = baris paling atas di layar
}
export function center(n) {
  const { col, row } = cell(n);
  return { x: col * 100 + 50, y: row * 100 + 50 };
}
// Titik pijakan kaki pion pada kotak n (0 = gerbang Sabang di bawah papan)
export function anchor(n, slot = 0) {
  if (n <= 0) return { x: 92 + slot * 108, y: 1084 };
  const c = center(n);
  return { x: c.x, y: c.y + 38 };
}

const SNAKE_COLORS = [
  ['#2FA37A', '#1F7A5A', '#134735'], ['#F0A21F', '#C27A0C', '#6b4306'], ['#8E5BD0', '#6A3FA8', '#3b2166'],
  ['#E0524A', '#B03029', '#5e1511'], ['#2D9CDB', '#1F74A6', '#0f3f5a'], ['#E56BA0', '#B84A7D', '#612340'],
];

const f1 = (v) => Math.round(v * 10) / 10;
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => {
  const A = hexRGB(a), B = hexRGB(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
};

function snakeGeom(head, tail, idx) {
  const A = center(head), B = center(tail);
  const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
  const nx = -dy / L, ny = dx / L;
  const waves = Math.max(1.5, L / 190);
  const amp = Math.min(46, 22 + L * 0.04) * (idx % 2 ? -1 : 1);
  const N = 56, pts = [], left = [], right = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const off = Math.sin(t * waves * Math.PI * 2) * amp * Math.pow(Math.sin(Math.PI * t), 0.6);
    pts.push({ x: A.x + dx * t + nx * off, y: A.y + dy * t + ny * off });
  }
  for (let i = 0; i <= N; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(N, i + 1)];
    let tx = p1.x - p0.x, ty = p1.y - p0.y;
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const w = (8 + 30 * Math.pow(1 - i / N, 0.75)) / 2;
    left.push({ x: pts[i].x - ty * w, y: pts[i].y + tx * w });
    right.push({ x: pts[i].x + ty * w, y: pts[i].y - tx * w });
  }
  const face = Math.atan2(-(pts[1].y - pts[0].y), -(pts[1].x - pts[0].x)) * 180 / Math.PI;
  return { pts, left, right, face, N };
}

function snakeSVG(g, col) {
  const [c1, c2, dk] = col;
  const P = (p) => `${f1(p.x)} ${f1(p.y)}`;
  const outline = 'M' + g.left.map(P).join(' L') + ' L' + g.right.slice().reverse().map(P).join(' L') + ' Z';
  let s = `<path d="${outline}" fill="${dk}" stroke="${dk}" stroke-width="7" stroke-linejoin="round"/>`;
  for (let i = 0; i < g.N; i++) {
    const fill = Math.floor(i / 3) % 2 ? c2 : c1;
    s += `<path d="M${P(g.left[i])} L${P(g.left[i + 1])} L${P(g.right[i + 1])} L${P(g.right[i])} Z" fill="${fill}" stroke="${fill}" stroke-width=".8"/>`;
  }
  // kilau di punggung ular supaya terlihat membulat (3D)
  const hi = g.pts.slice(2, Math.floor(g.N * 0.78)).map(P).join(' L');
  s += `<path d="M${hi}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" transform="translate(-3 -5)"/>`;
  const h = g.pts[0];
  s += `<g transform="translate(${f1(h.x)} ${f1(h.y)}) rotate(${f1(g.face)})">` +
    `<path d="M26 0 L46 0 M46 0 L56 -7 M46 0 L56 7" stroke="#E0362C" stroke-width="3.6" fill="none" stroke-linecap="round"/>` +
    `<ellipse cx="0" cy="0" rx="29" ry="24" fill="${c1}" stroke="${dk}" stroke-width="4"/>` +
    `<ellipse cx="-6" cy="-9" rx="14" ry="7" fill="#fff" opacity=".28" transform="rotate(-20)"/>` +
    `<circle cx="9" cy="-12" r="7.5" fill="#fff" stroke="${dk}" stroke-width="2"/><circle cx="9" cy="12" r="7.5" fill="#fff" stroke="${dk}" stroke-width="2"/>` +
    `<circle cx="11.5" cy="-12" r="3.4" fill="#111"/><circle cx="11.5" cy="12" r="3.4" fill="#111"/></g>`;
  return s;
}

function ladderGeom(from, to) {
  const A = center(from), B = center(to);
  const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
  const ux = dx / L, uy = dy / L;
  return { a: { x: A.x + ux * 12, y: A.y + uy * 12 }, b: { x: B.x - ux * 12, y: B.y - uy * 12 }, ux, uy, L };
}

function ladderSVG(from, to, down) {
  const g = ladderGeom(from, to);
  const nx = -g.uy, ny = g.ux, half = 17;
  const C = down ? { rail: '#D9453B', rung: '#F7E8D4', dark: '#6e1a14', lite: '#f27a70' } : { rail: '#A8662B', rung: '#F4C542', dark: '#4a2a0c', lite: '#d9954f' };
  const line = (p, q, w, c) => `<line x1="${f1(p.x)}" y1="${f1(p.y)}" x2="${f1(q.x)}" y2="${f1(q.y)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const at = (t, o) => ({ x: g.a.x + (g.b.x - g.a.x) * t + nx * o, y: g.a.y + (g.b.y - g.a.y) * t + ny * o });
  const n = Math.max(3, Math.floor(g.L / 46));
  let s = '';
  for (const o of [half, -half]) s += line(at(0, o), at(1, o), 13, C.dark);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; s += line(at(t, half), at(t, -half), 10, C.dark); }
  for (const o of [half, -half]) s += line(at(0, o), at(1, o), 8, C.rail);
  for (const o of [half, -half]) s += line(at(0.02, o - 1.6), at(0.98, o - 1.6), 2.2, C.lite);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    s += line(at(t, half), at(t, -half), 5.5, C.rung);
    if (!down) s += line(at(t, half + 4), at(t, half - 4), 2, C.dark) + line(at(t, -half + 4), at(t, -half - 4), 2, C.dark);
  }
  if (down) {                              // panah ▼ searah turun
    for (const t of [0.28, 0.5, 0.72]) {
      const p = at(t, 0), tipx = p.x + g.ux * 11, tipy = p.y + g.uy * 11;
      s += `<path d="M${f1(tipx)} ${f1(tipy)} L${f1(p.x - g.ux * 6 + nx * 9)} ${f1(p.y - g.uy * 6 + ny * 9)} L${f1(p.x - g.ux * 6 - nx * 9)} ${f1(p.y - g.uy * 6 - ny * 9)}Z" fill="#fff" stroke="${C.dark}" stroke-width="2.4" stroke-linejoin="round"/>`;
    }
  }
  return s;
}

// Potret pahlawan kecil di beberapa kotak (hiasan, seperti papan ular tangga bergambar).
const PORTRAITS = { 8: 'soekarno', 22: 'hatta', 35: 'kartini', 43: 'ki_hajar', 58: 'diponegoro', 69: 'sudirman', 77: 'pattimura', 94: 'cut_nyak_dhien' };
function portraitSVG(n, hero) {
  const { col, row } = cell(n);
  const cx = col * 100 + 72, cy = row * 100 + 30, r = 22;
  const face = heroSVG(hero, { bust: true }).replace('<svg class="hero ', `<svg x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" preserveAspectRatio="xMidYMid slice" class="hero `);
  const id = 'pt' + n;
  return `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r - 2}"/></clipPath>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="#8a4b1f" stroke-width="3.5"/>` +
    `<g clip-path="url(#${id})">${face}</g>`;
}

// Mengembalikan { svg, geom } ; geom dipakai pion untuk meluncur mengikuti badan ular.
export function buildBoard(cfg) {
  const geom = { snakes: {}, ladders: {}, down: {} };
  let cells = '';
  for (let n = 1; n <= 100; n++) {
    const { col, row } = cell(n);
    const x = col * 100, y = row * 100;
    const red = (col + row) % 2 === 0;
    const fill = n === 100 ? '#FFD23F' : n === 1 ? '#FFE9A8' : red ? '#DD3B2B' : '#FFF6E0';
    cells += `<rect x="${x}" y="${y}" width="100" height="100" fill="${fill}"/>` +
      `<rect x="${x + 2}" y="${y + 2}" width="96" height="96" fill="none" stroke="${red ? '#ff8a73' : '#ffffff'}" stroke-opacity=".55" stroke-width="3"/>` +
      `<text x="${x + 11}" y="${y + 31}" class="bn ${red && n !== 100 ? 'r' : 'c'}">${n}</text>`;
  }
  cells += `<text x="12" y="${cell(1).row * 100 + 92}" class="bl">Sabang</text>` +
    `<g transform="translate(0 ${cell(100).row * 100})"><text x="12" y="92" class="bl bl-end">Merauke</text>` +
    `<line x1="76" y1="12" x2="76" y2="58" stroke="#1a1f3d" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M78 14 H97 V26 H78Z" fill="#E0362C" stroke="#1a1f3d" stroke-width="2.4"/><path d="M78 26 H97 V38 H78Z" fill="#fff" stroke="#1a1f3d" stroke-width="2.4"/></g>`;
  let portraits = '';
  Object.entries(PORTRAITS).forEach(([n, h]) => { portraits += portraitSVG(+n, h); });

  const dock = `<rect x="0" y="${DOCK_Y}" width="1000" height="100" fill="#8a4b1f"/>` +
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<rect x="${i * 100 + 2}" y="${DOCK_Y + 8}" width="96" height="86" rx="6" fill="${i % 2 ? '#a35c27' : '#b36a30'}"/>`).join('') +
    `<path d="M0 ${DOCK_Y + 3} H1000" stroke="#F6B91E" stroke-width="6"/>` +
    `<text x="984" y="${DOCK_Y + 64}" text-anchor="end" class="dock">Dari Sabang sampai Merauke</text>`;

  let under = '', over = '';
  Object.entries(cfg.ladders).forEach(([f, t]) => { under += ladderSVG(+f, +t, false); geom.ladders[f] = { from: +f, to: +t }; });
  Object.entries(cfg.down).forEach(([f, t]) => { under += ladderSVG(+f, +t, true); geom.down[f] = { from: +f, to: +t }; });
  Object.entries(cfg.snakes).forEach(([h, t], i) => {
    const g = snakeGeom(+h, +t, i);
    geom.snakes[h] = { from: +h, to: +t, pts: g.pts };
    over += snakeSVG(g, SNAKE_COLORS[i % SNAKE_COLORS.length]);
  });
  let marks = '';
  [...Object.keys(cfg.snakes), ...Object.keys(cfg.down)].forEach((n) => {
    const { col, row } = cell(+n);
    marks += `<g transform="translate(${col * 100 + 76} ${row * 100 + 74})"><circle r="17" fill="#F6B91E" stroke="#6b4306" stroke-width="3.2"/>` +
      `<text y="9" text-anchor="middle" class="bq">?</text></g>`;
  });
  const svg = `<svg class="board-svg" viewBox="0 0 ${VB_W} ${VB_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Papan ular tangga 100 kotak">` +
    `<defs><filter id="bsh" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="5" dy="8" stdDeviation="5" flood-color="#2a0d00" flood-opacity=".38"/></filter></defs>` +
    `<rect width="1000" height="1100" fill="#FFF6E0"/>${cells}${portraits}${dock}<g class="lad" filter="url(#bsh)">${under}</g><g class="snk" filter="url(#bsh)">${over}</g>${marks}</svg>`;
  return { svg, geom };
}

// ------------------------------------------------------------------ pion 3D
let pawnUid = 0;

// Pion bidak: dasar, badan kerucut berkilau, kerah, dan kepala bulat berisi potret pahlawan.
function pawnSVG(color, hero) {
  const u = ++pawnUid;
  const hi = mix(color, '#ffffff', 0.5), lo = mix(color, '#000000', 0.45);
  const face = heroSVG(hero, { bust: true }).replace('<svg class="hero ', '<svg x="19" y="9" width="62" height="62" preserveAspectRatio="xMidYMid slice" class="hero ');
  return `<svg class="pawn-svg" viewBox="0 0 100 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">` +
    `<defs><linearGradient id="pb${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${hi}"/><stop offset=".4" stop-color="${color}"/><stop offset="1" stop-color="${lo}"/></linearGradient>` +
    `<radialGradient id="ph${u}" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cdd7f3"/></radialGradient>` +
    `<clipPath id="pc${u}"><circle cx="50" cy="40" r="31"/></clipPath></defs>` +
    `<ellipse cx="50" cy="139" rx="43" ry="10" fill="${lo}"/>` +
    `<ellipse cx="50" cy="133" rx="43" ry="10" fill="url(#pb${u})" stroke="${lo}" stroke-width="2"/>` +
    `<path d="M24 132 Q36 100 42 74 L58 74 Q64 100 76 132Z" fill="url(#pb${u})" stroke="${lo}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M33 124 Q41 100 45 78" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="4" stroke-linecap="round"/>` +
    `<ellipse cx="50" cy="75" rx="21" ry="7" fill="url(#pb${u})" stroke="${lo}" stroke-width="2"/>` +
    `<circle cx="50" cy="40" r="35" fill="url(#pb${u})" stroke="${lo}" stroke-width="2"/>` +
    `<circle cx="50" cy="40" r="31" fill="url(#ph${u})"/>` +
    `<g clip-path="url(#pc${u})">${face}</g>` +
    `<ellipse cx="38" cy="19" rx="15" ry="7" fill="#fff" opacity=".4" transform="rotate(-28 38 19)"/></svg>`;
}

const OFFS = [[0], [-24, 24], [-32, 0, 32], [-36, -12, 12, 36]];

export class Pawns {
  constructor(layer, geom) { this.layer = layer; this.geom = geom; this.map = new Map(); this.stepSfx = true; }

  reset(players) {
    this.layer.innerHTML = '';
    this.map.clear();
    players.forEach((pl) => {
      const el = document.createElement('div');
      el.className = 'pawn';
      el.style.setProperty('--pc', pl.color);
      el.dataset.id = pl.id;
      el.innerHTML = `<div class="pawn-ring"></div><div class="pawn-bill"><div class="pawn-tag"></div><div class="pawn-hop"><div class="pawn-body">${pawnSVG(pl.color, pl.hero)}</div></div></div>`;
      el.querySelector('.pawn-tag').textContent = pl.name;
      this.layer.appendChild(el);
      this.map.set(pl.id, { el, hop: el.querySelector('.pawn-hop'), pos: pl.pos || 0, slot: pl.slot, x: 0, y: 0 });
    });
    this.layout(true);
  }

  place(id, pos) { const p = this.map.get(id); if (p) { p.pos = pos; this.layout(true); } }
  setTurn(id) { this.map.forEach((p, k) => p.el.classList.toggle('turn', k === id)); }

  apply(p, x, y, stepMs = 0) {
    p.x = x; p.y = y;
    p.el.style.setProperty('--step', stepMs + 'ms');
    p.el.style.left = (x / 10) + '%';
    p.el.style.top = (y / 11) + '%';
  }

  layout(instant = false) {
    const groups = new Map();
    this.map.forEach((p) => { if (!groups.has(p.pos)) groups.set(p.pos, []); groups.get(p.pos).push(p); });
    groups.forEach((list, pos) => {
      list.sort((a, b) => a.slot - b.slot);
      const offs = OFFS[list.length - 1];
      list.forEach((p, i) => {
        const a = anchor(pos, p.slot);
        const dock = pos <= 0;
        this.apply(p, a.x + (dock ? 0 : offs[i]), a.y + (!dock && list.length > 1 && i % 2 ? 5 : 0), instant ? 0 : 220);
      });
    });
  }

  hop(p, ms) {
    if (p.hop.animate) p.hop.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-24%)' }, { transform: 'translateY(0)' }], { duration: ms, easing: 'ease-out' });
  }

  async walk(id, path, stepMs) {
    const p = this.map.get(id);
    if (!p) return;
    p.el.classList.remove('free');
    p.el.classList.add('walking');
    for (const sq of path) {
      p.pos = sq;
      const a = anchor(sq, p.slot);
      p.el.style.setProperty('--lean', (a.x > p.x + 1 ? 7 : a.x < p.x - 1 ? -7 : 0) + 'deg');
      this.apply(p, a.x, a.y, stepMs);
      this.hop(p, stepMs);
      if (this.stepSfx) sfx('step');
      await sleep(stepMs);
    }
    p.el.classList.remove('walking');
    p.el.style.setProperty('--lean', '0deg');
    this.layout();
  }

  // Bergerak mengikuti garis titik (tangga naik/turun atau badan ular).
  async travel(id, pts, ms, finalPos, wobble = false) {
    const p = this.map.get(id);
    if (!p) return;
    const feet = pts.map((q) => ({ x: q.x, y: q.y + 38 }));
    const cum = [0];
    for (let i = 1; i < feet.length; i++) cum.push(cum[i - 1] + Math.hypot(feet[i].x - feet[i - 1].x, feet[i].y - feet[i - 1].y));
    const total = cum[cum.length - 1] || 1;
    p.el.classList.add('free', 'walking');
    const run = new Promise((res) => {
      const t0 = performance.now();
      const frame = (now) => {
        const t = Math.min(1, (now - t0) / ms);
        const e = wobble ? t * t * (3 - 2 * t) : t;
        const d = e * total;
        let i = 1;
        while (i < cum.length - 1 && cum[i] < d) i++;
        const seg = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
        const x = feet[i - 1].x + (feet[i].x - feet[i - 1].x) * seg;
        const y = feet[i - 1].y + (feet[i].y - feet[i - 1].y) * seg;
        this.apply(p, x, y, 0);
        p.el.style.setProperty('--lean', (wobble ? Math.sin(t * 22) * 12 : 0) + 'deg');
        if (t < 1) requestAnimationFrame(frame); else res();
      };
      requestAnimationFrame(frame);
    });
    await Promise.race([run, sleep(ms + 600)]);
    p.el.classList.remove('free', 'walking');
    p.el.style.setProperty('--lean', '0deg');
    p.pos = finalPos;
    this.layout();
  }

  snakePoints(head) { const g = this.geom.snakes[String(head)]; return g ? g.pts : null; }
}

// ------------------------------------------------------------------ kamera 3D
// Satu jari / mouse: geser papan. Dua jari: cubit = zoom, putar = memutar. Roda mouse: zoom.
// Shift / Alt / klik kanan + geser: memutar & memiringkan. Klik dua kali: kembali ke posisi awal.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);

export class Camera3D {
  constructor(wrap, cam, plane) {
    this.wrap = wrap; this.cam = cam; this.plane = plane;
    this.ptrs = new Map(); this.pinch = null; this.anim = 0; this.inertia = 0; this.vx = 0; this.vy = 0;
    Object.assign(this, this.home());
    this.bind();
    this.apply();
  }

  home() { return { tilt: window.innerHeight > window.innerWidth * 1.1 ? 40 : 52, yaw: 0, zoom: 1, x: 0, y: 0 }; }

  apply() {
    this.zoom = clamp(this.zoom, 0.55, 3);
    this.tilt = clamp(this.tilt, 18, 72);
    const lx = this.wrap.clientWidth * 0.8, ly = this.wrap.clientHeight * 0.8;
    this.x = clamp(this.x, -lx, lx); this.y = clamp(this.y, -ly, ly);
    const s = this.cam.style;
    s.setProperty('--tilt', this.tilt.toFixed(2) + 'deg');
    s.setProperty('--yaw', this.yaw.toFixed(2) + 'deg');
    s.transform = `translate3d(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px, 0) rotateX(${this.tilt.toFixed(2)}deg) rotateZ(${this.yaw.toFixed(2)}deg) scale(${this.zoom.toFixed(3)})`;
  }

  stop() { cancelAnimationFrame(this.anim); cancelAnimationFrame(this.inertia); this.anim = this.inertia = 0; }

  animateTo(to, ms = 450) {
    this.stop();
    const from = { tilt: this.tilt, yaw: this.yaw, zoom: this.zoom, x: this.x, y: this.y };
    let dyaw = ((to.yaw - from.yaw + 540) % 360) - 180;           // putar lewat jalur terpendek
    if (ms <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(this, to, { yaw: from.yaw + dyaw }); this.yaw = to.yaw; this.apply(); return;
    }
    const t0 = performance.now();
    const step = (now) => {
      const k = ease(Math.min(1, (now - t0) / ms));
      this.tilt = from.tilt + (to.tilt - from.tilt) * k;
      this.zoom = from.zoom + (to.zoom - from.zoom) * k;
      this.x = from.x + (to.x - from.x) * k;
      this.y = from.y + (to.y - from.y) * k;
      this.yaw = from.yaw + dyaw * k;
      this.apply();
      if (k < 1) this.anim = requestAnimationFrame(step); else { this.yaw = to.yaw; this.apply(); }
    };
    this.anim = requestAnimationFrame(step);
  }

  reset(instant = false) { this.animateTo(this.home(), instant ? 0 : 450); }
  zoomBy(f) { this.animateTo({ tilt: this.tilt, yaw: this.yaw, zoom: clamp(this.zoom * f, 0.55, 3), x: this.x * f, y: this.y * f }, 220); }
  rotateBy(deg) { this.animateTo({ tilt: this.tilt, yaw: this.yaw + deg, zoom: this.zoom, x: this.x, y: this.y }, 320); }

  // Arahkan kamera ke titik (px, py) pada papan (satuan viewBox 1000x1100).
  focus(px, py, zoom = Math.max(this.zoom, 1.35)) {
    const sc = this.plane.offsetWidth / VB_W;
    const vx = (px - VB_W / 2) * sc, vy = (py - VB_H / 2) * sc;
    const a = this.yaw * Math.PI / 180, t = this.tilt * Math.PI / 180;
    const rx = vx * Math.cos(a) - vy * Math.sin(a);
    const ry = (vx * Math.sin(a) + vy * Math.cos(a)) * Math.cos(t);
    this.animateTo({ tilt: this.tilt, yaw: this.yaw, zoom, x: -rx * zoom, y: -ry * zoom }, 500);
  }

  pinchInfo() {
    const [a, b] = [...this.ptrs.values()];
    return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  bind() {
    const w = this.wrap;
    w.addEventListener('pointerdown', (e) => {
      this.stop();
      try { w.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, rot: e.button === 2 || e.shiftKey || e.altKey });
      w.classList.add('grabbing');
      this.vx = this.vy = 0;
      if (this.ptrs.size === 2) this.pinch = this.pinchInfo();
    });
    w.addEventListener('pointermove', (e) => {
      const p = this.ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (this.ptrs.size === 1) {
        if (p.rot) { this.yaw += dx * 0.35; this.tilt -= dy * 0.2; }
        else { this.x += dx; this.y += dy; this.vx = dx; this.vy = dy; }
      } else if (this.pinch) {
        const n = this.pinchInfo();
        this.zoom *= n.d / this.pinch.d;
        this.yaw += n.a - this.pinch.a;
        this.x += n.cx - this.pinch.cx; this.y += n.cy - this.pinch.cy;
        this.pinch = n;
      }
      this.apply();
    });
    const up = (e) => {
      if (!this.ptrs.delete(e.pointerId)) return;
      this.pinch = null;
      if (!this.ptrs.size) {
        w.classList.remove('grabbing');
        if (Math.hypot(this.vx, this.vy) > 3) this.glide();
      }
    };
    w.addEventListener('pointerup', up);
    w.addEventListener('pointercancel', up);
    w.addEventListener('wheel', (e) => {
      e.preventDefault(); this.stop();
      this.zoom *= Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014));
      this.apply();
    }, { passive: false });
    w.addEventListener('dblclick', () => this.reset());
    w.addEventListener('contextmenu', (e) => e.preventDefault());
    w.addEventListener('keydown', (e) => {
      const k = e.key;
      if (k === 'ArrowLeft') this.x += 40; else if (k === 'ArrowRight') this.x -= 40;
      else if (k === 'ArrowUp') this.y += 40; else if (k === 'ArrowDown') this.y -= 40;
      else if (k === '+' || k === '=') this.zoom *= 1.15; else if (k === '-') this.zoom /= 1.15;
      else if (k === 'q' || k === 'Q') this.yaw -= 15; else if (k === 'e' || k === 'E') this.yaw += 15;
      else if (k === '0' || k === 'r' || k === 'R') return this.reset();
      else return;
      e.preventDefault(); this.apply();
    });
    window.addEventListener('resize', () => this.apply());
  }

  // Geser dengan sisa tenaga setelah jari dilepas.
  glide() {
    const loop = () => {
      this.vx *= 0.92; this.vy *= 0.92;
      this.x += this.vx; this.y += this.vy;
      this.apply();
      if (Math.hypot(this.vx, this.vy) > 0.4 && !this.ptrs.size) this.inertia = requestAnimationFrame(loop);
    };
    this.inertia = requestAnimationFrame(loop);
  }
}
