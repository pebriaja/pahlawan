// Dadu 3D (CSS) dengan animasi kocok: melambung, berputar, lalu berhenti di angka dari server.
import { sleep, reduceMotion } from './util.js';

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// putaran (derajat) agar sisi n menghadap ke depan
const FACE = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };

export class Dice {
  constructor(host) {
    host.innerHTML = '<div class="dice-scene"><div class="dice-shadow"></div><div class="tilt"><div class="cube"></div></div></div>';
    this.scene = host.firstElementChild;
    this.cube = host.querySelector('.cube');
    this.shadow = host.querySelector('.dice-shadow');
    for (let n = 1; n <= 6; n++) {
      const f = document.createElement('div');
      f.className = 'face f' + n;
      f.innerHTML = Array.from({ length: 9 }, (_, i) => (PIPS[n].includes(i) ? `<i class="pip${n === 1 ? ' red' : ''}"></i>` : '<i></i>')).join('');
      this.cube.appendChild(f);
    }
    this.value = 1;
    this.set(1);
  }

  set(n) {
    this.value = n;
    const [x, y] = FACE[n];
    this.cube.style.transform = `translateY(0px) rotateX(${x}deg) rotateY(${y}deg)`;
  }

  async roll(n, ms = 1400) {
    const [x, y] = FACE[n];
    this.scene.classList.add('rolling');
    if (reduceMotion() || !this.cube.animate) { await sleep(ms * 0.4); this.set(n); this.scene.classList.remove('rolling'); return; }
    const sx = 360 * (2 + Math.floor(Math.random() * 2)), sy = 360 * (2 + Math.floor(Math.random() * 2));
    const kf = (ty, fx, fy) => ({ transform: `translateY(${ty}px) rotateX(${fx}deg) rotateY(${fy}deg)` });
    const a = this.cube.animate([
      { ...kf(0, 0, 0), offset: 0 },
      { ...kf(-46, x + sx * 0.4 + 180, y + sy * 0.35), offset: 0.28 },
      { ...kf(0, x + sx * 0.8, y + sy * 0.8), offset: 0.55 },
      { ...kf(-16, x + sx * 0.95, y + sy * 0.95), offset: 0.75 },
      { ...kf(0, x + sx, y + sy), offset: 0.9 },
      { ...kf(0, x + sx, y + sy), offset: 1 },
    ], { duration: ms, easing: 'cubic-bezier(.25,.6,.3,1)', fill: 'forwards' });
    this.shadow.animate([
      { transform: 'translateX(-50%) scale(1)', opacity: 0.35, offset: 0 },
      { transform: 'translateX(-50%) scale(.6)', opacity: 0.15, offset: 0.28 },
      { transform: 'translateX(-50%) scale(1)', opacity: 0.35, offset: 0.55 },
      { transform: 'translateX(-50%) scale(.8)', opacity: 0.22, offset: 0.75 },
      { transform: 'translateX(-50%) scale(1)', opacity: 0.35, offset: 1 },
    ], { duration: ms });
    try { await a.finished; } catch (e) { /* dibatalkan */ }
    a.cancel();
    this.set(n);
    this.scene.classList.remove('rolling');
  }
}
