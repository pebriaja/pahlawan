// Musik latar & efek suara memakai Web Audio API (tanpa berkas audio, jadi ringan dan bisa offline).
// Pemain dapat memilih lagu, mengatur volume musik/efek, dan membisukan semuanya.
import { store } from './util.js';

export const TRACKS = [
  { id: 'gamelan', name: 'Gamelan Slendro', desc: 'Tenang, dengan saron dan gong' },
  { id: 'ceria', name: 'Petualangan Ceria', desc: 'Riang dan bersemangat' },
  { id: 'pantai', name: 'Pantai Tenang', desc: 'Lembut, enak untuk fokus' },
  { id: 'hening', name: 'Tanpa musik', desc: 'Hanya efek suara' },
];

const st = {
  track: store.get('psa.track', 'gamelan'),
  mv: parseFloat(store.get('psa.mv', '0.45')),
  sv: parseFloat(store.get('psa.sv', '0.8')),
  muted: store.get('psa.mute', '0') === '1',
};
if (!TRACKS.some((t) => t.id === st.track)) st.track = 'gamelan';

let ctx = null, musicBus = null, sfxBus = null, noiseBuf = null, timer = null, nextT = 0, stepI = 0, impl = null;

export const getState = () => ({ ...st });

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  musicBus = ctx.createGain(); sfxBus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  musicBus.connect(comp); sfxBus.connect(comp); comp.connect(ctx.destination);
  applyVolumes();
  const len = ctx.sampleRate;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return true;
}

function applyVolumes() {
  if (!ctx) return;
  musicBus.gain.value = st.muted ? 0 : st.mv;
  sfxBus.gain.value = st.muted ? 0 : st.sv;
}

// ---------------------------------------------------------------- pembangun suara
function tone(freq, t, dur, o = {}) {
  const { type = 'sine', gain = 0.2, attack = 0.01, bus = musicBus, lp = 0, slideTo = 0 } = o;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out = osc;
  if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; osc.connect(f); out = f; }
  out.connect(g); g.connect(bus);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function noise(t, dur, o = {}) {
  const { gain = 0.1, hp = 0, bp = 0, bus = musicBus } = o;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = noiseBuf;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = src;
  if (hp || bp) {
    const f = ctx.createBiquadFilter();
    f.type = bp ? 'bandpass' : 'highpass'; f.frequency.value = bp || hp;
    src.connect(f); node = f;
  }
  node.connect(g); g.connect(bus);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}

const bell = (f, t, dur, gain, bus) => {
  tone(f, t, dur, { gain, bus });
  tone(f * 2.76, t, dur * 0.45, { gain: gain * 0.3, bus });
  tone(f * 5.4, t, dur * 0.2, { gain: gain * 0.12, bus });
};

// ---------------------------------------------------------------- lagu
const SLENDRO = (k) => 196 * Math.pow(2, k / 5); // 5 nada per oktaf, mirip laras slendro
const PHRASES = [
  [2, 3, 5, 3, 2, 3, 1, 2, 3, 5, 6, 5, 3, 2, 1, 2],
  [5, 6, 5, 3, 2, 3, 2, 1, 2, 3, 5, 6, 5, 3, 2, 3],
  [1, 2, 3, 5, 3, 2, 1, 0, 2, 3, 5, 3, 2, 1, 2, 1],
];
const PENT = [0, 2, 4, 7, 9];
const C4 = 261.63;
const semi = (s) => C4 * Math.pow(2, s / 12);

const IMPL = {
  gamelan: {
    dur: 0.43,
    step(i, t) {
      const ph = PHRASES[Math.floor(i / 16) % PHRASES.length];
      const n = ph[i % 16];
      bell(SLENDRO(n), t, 1.3, 0.2, musicBus);
      if (i % 2 === 1 && Math.random() < 0.45) bell(SLENDRO(n + 5), t + 0.215, 0.7, 0.07, musicBus);
      if (i % 8 === 4) bell(SLENDRO(n % 5) / 2, t, 2.2, 0.16, musicBus);       // kenong
      if (i % 16 === 8) tone(SLENDRO(2) / 4, t, 2.8, { gain: 0.2 });           // kempul
      if (i % 32 === 0) {                                                        // gong ageng
        tone(SLENDRO(0) / 4, t, 5.5, { gain: 0.34, attack: 0.02 });
        tone(SLENDRO(0) / 4 * 1.5, t, 4, { gain: 0.1 });
      }
    },
  },
  ceria: {
    dur: 60 / 132 / 4,
    idx: 4,
    step(i, t) {
      const bar = Math.floor(i / 16) % 4, s = i % 16;
      const roots = [130.81, 110.0, 87.31, 98.0];
      if ([0, 3, 6, 8, 11, 14].includes(s)) {
        this.idx = Math.max(0, Math.min(9, this.idx + [-2, -1, 1, 2][Math.floor(Math.random() * 4)]));
        const o = Math.floor(this.idx / 5), n = PENT[this.idx % 5];
        tone(semi(n + 12 * o + 12), t, 0.22, { type: 'square', gain: 0.07, lp: 2600 });
      }
      if ([0, 6, 8, 14].includes(s)) tone(roots[bar], t, 0.26, { type: 'triangle', gain: 0.26 });
      if (s % 4 === 2) noise(t, 0.05, { gain: 0.05, hp: 6500 });
      if (s === 0 || s === 8) tone(130, t, 0.18, { gain: 0.3, slideTo: 42 });   // kick
    },
  },
  pantai: {
    dur: 0.5,
    chords: [[130.81, 196.0, 246.94, 329.63], [110.0, 164.81, 196.0, 261.63], [87.31, 174.61, 220.0, 261.63], [98.0, 196.0, 246.94, 329.63]],
    step(i, t) {
      const ch = this.chords[Math.floor(i / 8) % 4];
      if (i % 8 === 0) ch.forEach((f, k) => tone(f, t, 4.3, { gain: 0.09, attack: 0.9, type: k % 2 ? 'triangle' : 'sine' }));
      if (Math.random() < 0.38) {
        const f = semi(PENT[Math.floor(Math.random() * 5)] + 12);
        tone(f, t, 1.8, { type: 'triangle', gain: 0.09, attack: 0.012 });
      }
    },
  },
};

function tick() {
  if (!ctx || !impl) return;
  while (nextT < ctx.currentTime + 0.35) {
    impl.step(stepI, nextT);
    nextT += impl.dur;
    stepI++;
  }
}

function stopMusic() {
  if (timer) { clearInterval(timer); timer = null; }
  impl = null;
}

function startMusic() {
  stopMusic();
  if (!ctx || st.muted || !IMPL[st.track]) return;
  impl = IMPL[st.track];
  stepI = 0;
  nextT = ctx.currentTime + 0.15;
  timer = setInterval(tick, 90);
}

// ---------------------------------------------------------------- API publik
export function unlock() {
  if (!ensure()) return;
  if (ctx.state === 'suspended') ctx.resume();
  if (!timer) startMusic();
}

export function setTrack(id) {
  st.track = id; store.set('psa.track', id);
  if (ctx) startMusic();
}
export function setMusicVolume(v) { st.mv = v; store.set('psa.mv', String(v)); applyVolumes(); }
export function setSfxVolume(v) { st.sv = v; store.set('psa.sv', String(v)); applyVolumes(); }
export function setMuted(m) {
  st.muted = !!m; store.set('psa.mute', m ? '1' : '0'); applyVolumes();
  if (ctx) { if (m) stopMusic(); else startMusic(); }
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});

export function sfx(name, arg) {
  if (!ctx || st.muted || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.01, b = sfxBus;
  switch (name) {
    case 'tap': tone(660, t, 0.07, { type: 'triangle', gain: 0.18, bus: b }); break;
    case 'dice': {
      const total = (arg || 1400) / 1000;
      let x = 0, gap = 0.04;
      while (x < total - 0.2) { noise(t + x, 0.04, { gain: 0.22, bp: 1500 + Math.random() * 1800, bus: b }); x += gap; gap *= 1.09; }
      tone(150, t + total - 0.1, 0.18, { gain: 0.35, slideTo: 60, bus: b });
      break;
    }
    case 'step': tone(500 + Math.random() * 60, t, 0.09, { type: 'triangle', gain: 0.2, bus: b }); noise(t, 0.03, { gain: 0.06, hp: 3000, bus: b }); break;
    case 'ladder': [0, 2, 4, 7, 9, 12, 14, 16].forEach((n, i) => tone(semi(n), t + i * 0.16, 0.35, { type: 'triangle', gain: 0.2, bus: b })); break;
    case 'slide': tone(720, t, 1.3, { type: 'sawtooth', gain: 0.12, lp: 1400, slideTo: 110, bus: b }); break;
    case 'quiz': tone(880, t, 0.25, { type: 'triangle', gain: 0.22, bus: b }); tone(660, t + 0.2, 0.4, { type: 'triangle', gain: 0.22, bus: b }); break;
    case 'correct': [0, 4, 7, 12].forEach((n, i) => tone(semi(n + 12), t + i * 0.09, 0.4, { type: 'triangle', gain: 0.22, bus: b })); break;
    case 'wrong': tone(196, t, 0.45, { type: 'sawtooth', gain: 0.16, lp: 900, slideTo: 98, bus: b }); break;
    case 'tick': tone(1100, t, 0.04, { type: 'square', gain: 0.06, bus: b }); break;
    case 'turn': tone(784, t, 0.18, { gain: 0.2, bus: b }); tone(1175, t + 0.12, 0.3, { gain: 0.2, bus: b }); break;
    case 'join': tone(587, t, 0.15, { gain: 0.18, bus: b }); tone(880, t + 0.1, 0.25, { gain: 0.18, bus: b }); break;
    case 'win': [0, 4, 7, 12, 7, 12, 16, 19].forEach((n, i) => tone(semi(n + 12), t + i * 0.15, i === 7 ? 0.9 : 0.3, { type: 'square', gain: 0.1, lp: 3000, bus: b })); break;
    default: break;
  }
}
