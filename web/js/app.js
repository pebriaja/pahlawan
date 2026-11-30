// Pahlawan Smart Adventure - logika antarmuka & sinkronisasi dengan server.
import { $, $$, sleep, store, esc, toast, copyText, reduceMotion } from './util.js';
import { heroSVG, heroBust, HERO_IDS } from './heroes.js';
import * as Audio from './audio.js';
import { sfx } from './audio.js';
import { buildBoard, Pawns, anchor, Camera3D } from './board.js';
import { sceneSVG } from './scene.js';
import { Dice } from './dice.js';
import { Net } from './net.js';

const SUBJ = { math: 'Matematika', english: 'Bahasa Inggris' };
const COLORS = ['#E0362C', '#2D7DD2', '#2FA37A', '#F6B91E'];

const S = {
  hello: null, heroes: {}, heroList: [], timing: { dice: 1400, step: 300, ladder: 1800, slide: 1700, feedback: 2600, quiz: 25 },
  board: null, you: null, code: null, mode: null,
  room: null, players: {}, turn: null, awaitingRoll: false, rolling: false,
  screen: 'home', prevPhase: null, built: null, pawns: null, dice: null,
  quiz: null, answered: false, quizTimer: null,
  q: [], pumping: false,
  localN: 2, localSlots: [
    { name: '', hero: 'soekarno' }, { name: '', hero: 'kartini' }, { name: '', hero: 'diponegoro' }, { name: '', hero: 'cut_nyak_dhien' }],
  onlineMode: 'create', deepRoom: null,
};
const net = new Net();

const heroName = (id) => (S.heroes[id] ? S.heroes[id].name : id);
const player = (id) => S.players[id];
const myTurnAllowed = (pid) => S.mode === 'local' || pid === S.you;
const fast = () => document.hidden || S.q.length > 3;

// ====================================================================== navigasi
function show(name) {
  S.screen = name;
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 's-' + name));
  window.scrollTo(0, 0);
}
function openModal(id) {
  const m = $('#' + id);
  m.hidden = false;
  const f = m.querySelector('button:not([disabled])');
  if (f && id !== 'quiz') f.focus({ preventScroll: true });
}
function closeModal(id) { $('#' + id).hidden = true; }
const send = (o) => { if (!net.send(o)) { toast('Belum tersambung ke server. Coba lagi sebentar.'); return false; } return true; };

// ====================================================================== beranda
function buildMenu() {
  $('#menu-bg').innerHTML = sceneSVG({ tower: true });
  $('#game-bg').innerHTML = sceneSVG({ blur: true });
  const col = (ids) => ids.map(([id, sc]) => `<div class="mh" style="--s:${sc}">${heroSVG(id, { cls: 'idle' })}</div>`).join('');
  $('#heroes-left').innerHTML = col([['soekarno', 1.08], ['hatta', 1], ['kartini', 0.92]]);
  $('#heroes-right').innerHTML = col([['sudirman', 0.95], ['diponegoro', 1.02], ['pattimura', 1.08]]);
  // parallax 3D ringan: tokoh sedikit menoleh mengikuti pointer
  const home = $('#s-home');
  let raf = 0;
  home.addEventListener('pointermove', (e) => {
    if (raf || reduceMotion()) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      home.style.setProperty('--px', ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
    });
  }, { passive: true });
  syncMenuAudio();
}
function syncMenuAudio() {
  const a = Audio.getState();
  const m = $('#m-music'), x = $('#m-sfx');
  m.setAttribute('aria-pressed', String(!a.muted && a.mv > 0 && a.track !== 'hening'));
  x.setAttribute('aria-pressed', String(!a.muted && a.sv > 0));
}

// ====================================================================== satu perangkat
function heroGrid(selected, takenByOthers, attr) {
  const ids = S.heroList.length ? S.heroList.map((h) => h.id) : HERO_IDS;
  return ids.map((id) => {
    const taken = takenByOthers.has(id);
    return `<button class="hero-btn" ${attr} data-hero="${id}" aria-pressed="${id === selected}" aria-label="${esc(heroName(id))}" title="${esc(heroName(id))}" ${taken ? 'disabled' : ''}>${heroBust(id)}</button>`;
  }).join('');
}

function renderLocal() {
  $('#local-count').innerHTML = [2, 3, 4].map((n) => `<button data-n="${n}" aria-pressed="${n === S.localN}">${n} pemain</button>`).join('');
  const slots = S.localSlots.slice(0, S.localN);
  $('#local-slots').innerHTML = slots.map((s, i) => {
    const others = new Set(slots.filter((_, j) => j !== i).map((x) => x.hero));
    return `<div class="slot" style="--pc:${COLORS[i]}"><div class="slot-top"><span class="dot"></span>` +
      `<input class="slot-name" data-i="${i}" maxlength="14" placeholder="Pemain ${i + 1}" value="${esc(s.name)}" aria-label="Nama pemain ${i + 1}">` +
      `<small class="hero-name">${esc(heroName(s.hero))}</small></div>` +
      `<div class="hero-grid small" data-slot="${i}">${heroGrid(s.hero, others, `data-slot="${i}"`)}</div></div>`;
  }).join('');
}

function startLocal() {
  const subjects = [];
  if ($('#sub-math').checked) subjects.push('math');
  if ($('#sub-english').checked) subjects.push('english');
  if (!subjects.length) { toast('Pilih minimal satu mata pelajaran.'); return; }
  const players = S.localSlots.slice(0, S.localN).map((s, i) => ({ name: s.name.trim() || `Pemain ${i + 1}`, hero: s.hero }));
  Audio.unlock();
  send({ t: 'create_local', players, subjects });
}

// ====================================================================== online
function setOnlineMode(mode) {
  S.onlineMode = mode;
  const join = mode === 'join';
  $('#tab-create').setAttribute('aria-selected', String(!join));
  $('#tab-join').setAttribute('aria-selected', String(join));
  $('#field-code').hidden = !join;
  $('#online-title').textContent = join ? 'Gabung ke ruangan' : 'Buat ruangan online';
  $('#btn-online-go').textContent = join ? 'Gabung' : 'Buat ruangan';
  $('#online-hint').textContent = join ? 'Minta kode 4 huruf dari temanmu yang membuat ruangan.' : 'Setelah ruangan dibuat, bagikan kode atau tautannya ke teman (2–4 pemain).';
}
function openOnline(mode, code) {
  setOnlineMode(mode);
  $('#in-name').value = store.get('psa.name', '');
  if (code) $('#in-code').value = code;
  show('online');
}
function submitOnline() {
  const name = $('#in-name').value.trim();
  store.set('psa.name', name);
  Audio.unlock();
  if (S.onlineMode === 'join') {
    const code = $('#in-code').value.trim().toUpperCase();
    if (code.length !== 4) { toast('Kode ruangan terdiri dari 4 huruf/angka.'); return; }
    send({ t: 'join', code, name });
  } else {
    send({ t: 'create', name });
  }
}

// ====================================================================== lobi
function renderLobby() {
  const st = S.room;
  const me = st.players.find((p) => p.id === S.you);
  const isHost = st.host === S.you;
  $('#lobby-code').textContent = st.code;
  let html = '';
  for (let i = 0; i < st.max; i++) {
    const p = st.players.find((x) => x.slot === i);
    html += p
      ? `<div class="slot filled${p.connected ? '' : ' off'}" style="--pc:${p.color}"><div class="slot-top"><span class="av">${heroBust(p.hero)}</span><div class="who"><b>${esc(p.name)}${p.id === S.you ? ' (kamu)' : ''}</b><small>${esc(heroName(p.hero))}</small></div>${p.id === st.host ? '<span class="badge">Tuan rumah</span>' : ''}${p.connected ? '' : '<span class="badge ghost">Terputus</span>'}</div></div>`
      : `<div class="slot empty"><div class="slot-top"><span class="muted">Menunggu pemain…</span></div></div>`;
  }
  $('#lobby-players').innerHTML = html;
  if (me) {
    const taken = new Set(st.players.filter((p) => p.id !== S.you).map((p) => p.hero));
    $('#lobby-heroes').innerHTML = heroGrid(me.hero, taken, 'data-lobby="1"');
    if (document.activeElement !== $('#lobby-name')) $('#lobby-name').value = me.name;
  }
  $('#lob-math').checked = st.subjects.includes('math');
  $('#lob-english').checked = st.subjects.includes('english');
  $('#lob-math').disabled = $('#lob-english').disabled = !isHost;
  const start = $('#btn-start');
  start.hidden = !isHost;
  start.disabled = st.players.length < st.min;
  $('#lobby-wait').textContent = isHost
    ? (st.players.length < st.min ? 'Butuh minimal 2 pemain untuk mulai.' : 'Semua siap? Tekan mulai.')
    : 'Menunggu tuan rumah memulai permainan…';
}

function shareUrl() { return `${location.origin}${location.pathname}?room=${S.code}`; }

// ====================================================================== permainan
function syncPlayers(list) {
  list.forEach((p) => { S.players[p.id] = Object.assign(S.players[p.id] || {}, p); });
}

function buildGame() {
  const st = S.room;
  S.players = {};
  syncPlayers(st.players);
  const { svg, geom } = buildBoard(S.board);
  $('#board-host').innerHTML = svg;
  S.pawns = new Pawns($('#pawn-layer'), geom);
  S.pawns.reset(st.players.slice().sort((a, b) => a.slot - b.slot));
  if (S.cam) S.cam.reset(true);
  S.dice = new Dice($('#dice'));
  S.built = st.code;
  S.turn = null; S.awaitingRoll = false; S.rolling = false;
  $('#room-chip').textContent = st.mode === 'local' ? 'Satu perangkat' : `Ruangan ${st.code}`;
  $('#log').innerHTML = '';
  renderPlayers();
  setRollUI();
}

function teardownGame() {
  S.built = null; S.pawns = null; S.dice = null;
  hideQuiz(); closeModal('win');
}

function sortedPlayers() { return Object.values(S.players).sort((a, b) => a.slot - b.slot); }

function posText(p) { return p.pos <= 0 ? 'Di Sabang' : p.pos >= 100 ? 'Merauke!' : `Kotak ${p.pos}`; }

function renderPlayers() {
  $('#players').innerHTML = sortedPlayers().map((p) =>
    `<li class="pl${p.id === S.turn ? ' turn' : ''}${p.connected === false ? ' off' : ''}" style="--pc:${p.color}" data-id="${p.id}">` +
    `<span class="av">${heroBust(p.hero)}</span><span class="pl-info"><b>${esc(p.name)}${S.mode === 'online' && p.id === S.you ? ' (kamu)' : ''}</b>` +
    `<small>${posText(p)} · ${p.score} poin</small></span></li>`).join('');
}

function logLine(text) {
  const log = $('#log');
  const d = document.createElement('div');
  d.textContent = text;
  log.prepend(d);
  while (log.children.length > 4) log.lastChild.remove();
}

function canRoll() {
  return S.room && S.room.phase === 'play' && S.awaitingRoll && !S.rolling && !S.quiz && S.turn && myTurnAllowed(S.turn);
}
function setRollUI() {
  const ok = !!canRoll();
  const cur = S.turn ? player(S.turn) : null;
  $('#btn-roll').disabled = !ok;
  $('#dice').disabled = !ok;
  $('#btn-roll').textContent = ok ? 'Kocok dadu' : 'Menunggu giliran';
  $('#turn-note').textContent = cur ? (S.mode === 'local' ? `Giliran ${cur.name}. Serahkan perangkat ke ${cur.name}.` : (ok ? 'Giliranmu! Kocok dadunya.' : `Giliran ${cur.name}`)) : '';
  $('#dice').classList.toggle('ready', ok);
}
function doRoll() {
  if (!canRoll()) return;
  Audio.unlock();
  S.awaitingRoll = false;
  setRollUI();
  send({ t: 'roll' });
}

// ---------------------------------------------------------------- kuis
function showQuiz(q, remaining) {
  S.quiz = q; S.answered = false;
  const p = player(q.player);
  const me = myTurnAllowed(q.player);
  $('#quiz-subject').textContent = SUBJ[q.subject] || q.subject;
  $('#quiz-level').textContent = `Level ${q.level}`;
  $('#quiz-banner').textContent = me
    ? (q.kind === 'snake' ? 'Kepala ular! Jawab benar agar selamat.' : 'Tangga turun! Jawab benar agar tetap di sini.')
    : `${p ? p.name : 'Pemain'} terkena ${q.kind === 'snake' ? 'ular' : 'tangga turun'} dan sedang menjawab…`;
  $('#quiz-q').textContent = q.text;
  $('#quiz-opts').innerHTML = q.options.map((o, i) =>
    `<button class="opt" data-i="${i}" ${me ? '' : 'disabled'}><b>${'ABCD'[i]}</b><span>${esc(o)}</span></button>`).join('');
  $('#quiz-feedback').innerHTML = '';
  $('#quiz-feedback').className = 'quiz-feedback';
  const secs = remaining != null ? remaining : q.seconds;
  const bar = $('#quiz-bar');
  bar.style.animation = 'none'; void bar.offsetWidth;
  bar.style.animation = `shrink ${secs}s linear forwards`;
  const end = performance.now() + secs * 1000;
  clearInterval(S.quizTimer);
  let lastTick = -1;
  const upd = () => {
    const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
    $('#quiz-time').textContent = left;
    if (left <= 5 && left > 0 && left !== lastTick && !S.answered) { lastTick = left; sfx('tick'); }
    $('.quiz-sheet').classList.toggle('urgent', left <= 5 && !S.answered);
    if (left <= 0) clearInterval(S.quizTimer);
  };
  upd();
  S.quizTimer = setInterval(upd, 250);
  sfx('quiz');
  $('#quiz').hidden = false;
}

function hideQuiz() {
  clearInterval(S.quizTimer);
  S.quiz = null;
  $('#quiz').hidden = true;
  $('.quiz-sheet') && $('.quiz-sheet').classList.remove('urgent');
}

function answerQuiz(i) {
  if (!S.quiz || S.answered || !myTurnAllowed(S.quiz.player)) return;
  S.answered = true;
  $$('#quiz-opts .opt').forEach((b) => { b.disabled = true; b.classList.toggle('picked', +b.dataset.i === i); });
  clearInterval(S.quizTimer);
  $('.quiz-sheet').classList.remove('urgent');
  $('#quiz-bar').style.animationPlayState = 'paused';
  $('#quiz-time').textContent = '';
  send({ t: 'answer', index: i });
}

async function onQuizResult(res) {
  const p = player(res.player);
  S.answered = true;
  clearInterval(S.quizTimer);
  $('#quiz-bar').style.animationPlayState = 'paused';
  $('#quiz-time').textContent = '';
  $('.quiz-sheet').classList.remove('urgent');
  $$('#quiz-opts .opt').forEach((b) => {
    b.disabled = true;
    const i = +b.dataset.i;
    b.classList.toggle('right', i === res.answer);
    b.classList.toggle('wrong', i === res.chosen && !res.correct);
  });
  const fb = $('#quiz-feedback');
  const expl = res.explanation ? `<p class="expl"><b>Pembahasan:</b> ${esc(res.explanation)}</p>` : '';
  if (res.correct) {
    fb.className = 'quiz-feedback ok';
    fb.innerHTML = `<p class="verdict">Benar! +${res.score_delta} poin</p><p>${esc(p ? p.name : 'Pemain')} selamat dan tetap di kotak ${res.from}.</p>${expl}`;
    sfx('correct');
  } else {
    fb.className = 'quiz-feedback bad';
    fb.innerHTML = `<p class="verdict">${res.timeout ? 'Waktu habis!' : 'Belum tepat.'}</p><p>${esc(p ? p.name : 'Pemain')} meluncur turun ke kotak ${res.to}.</p>${expl}`;
    sfx('wrong');
  }
  if (p) { p.score = res.score; p.correct = res.correct_count; p.wrong = res.wrong_count; }
  renderPlayers();
  logLine(res.correct ? `${p ? p.name : ''} menjawab benar (+${res.score_delta})` : `${p ? p.name : ''} salah, turun ke kotak ${res.to}`);
  await sleep(fast() ? 200 : S.timing.feedback);
  hideQuiz();
  if (res.slide && p) {
    if (fast()) { S.pawns.place(res.player, res.to); } else {
      sfx('slide');
      const pts = res.kind === 'snake' ? S.pawns.snakePoints(res.from) : [anchorPt(res.from), anchorPt(res.to)];
      await S.pawns.travel(res.player, pts || [anchorPt(res.from), anchorPt(res.to)], S.timing.slide, res.to, true);
    }
    p.pos = res.to;
    renderPlayers();
  }
}
// titik tengah kotak (travel() menambah offset kaki sendiri)
function anchorPt(n) { const a = anchor(n); return { x: a.x, y: a.y - 38 }; }

// ---------------------------------------------------------------- event dari server
async function handleEv(ev) {
  if (!S.pawns && ev.k !== 'finished') return;
  switch (ev.k) {
    case 'turn': {
      syncPlayers(ev.players.map((x) => ({ id: x.id, pos: x.pos, score: x.score, connected: x.connected })));
      Object.values(S.players).forEach((p) => S.pawns.place(p.id, p.pos));
      S.turn = ev.player; S.awaitingRoll = true; S.pawns.setTurn(ev.player);
      renderPlayers(); setRollUI();
      const p = player(ev.player);
      if (S.mode === 'online' && ev.player === S.you && !fast()) { sfx('turn'); toast(ev.extra ? 'Angka 6! Giliran tambahan.' : 'Giliranmu!'); }
      else if (ev.extra && p) toast(`${p.name} dapat giliran tambahan`);
      break;
    }
    case 'rolled': {
      const p = player(ev.player);
      S.awaitingRoll = false; S.rolling = true; setRollUI();
      logLine(`${p.name} melempar dadu: ${ev.dice}${ev.auto ? ' (otomatis)' : ''}`);
      if (fast()) { S.dice.set(ev.dice); S.pawns.place(ev.player, ev.to); }
      else {
        sfx('dice', S.timing.dice);
        await S.dice.roll(ev.dice, S.timing.dice);
        if (ev.blocked) { toast('Butuh angka yang pas untuk finis di kotak 100.'); await sleep(300); }
        else await S.pawns.walk(ev.player, ev.path, S.timing.step);
      }
      p.pos = ev.to; S.rolling = false;
      renderPlayers();
      break;
    }
    case 'ladder': {
      const p = player(ev.player);
      logLine(`${p.name} naik tangga ke kotak ${ev.to}`);
      if (fast()) S.pawns.place(ev.player, ev.to);
      else {
        sfx('ladder'); toast(`${p.name} naik tangga!`);
        await S.pawns.travel(ev.player, [anchorPt(ev.from), anchorPt(ev.to)], S.timing.ladder, ev.to);
      }
      p.pos = ev.to; renderPlayers();
      break;
    }
    case 'quiz':
      logLine(`${player(ev.player).name} harus menjawab kuis ${SUBJ[ev.subject] || ''}`);
      showQuiz(ev);
      break;
    case 'quiz_result':
      await onQuizResult(ev);
      break;
    case 'finished': {
      if (S.pawns) { syncPlayers(ev.ranking); Object.values(S.players).forEach((p) => S.pawns.place(p.id, p.pos)); S.pawns.setTurn(null); }
      S.turn = null; S.awaitingRoll = false; setRollUI(); renderPlayers();
      showWin(ev.ranking, ev.winner);
      break;
    }
    default: break;
  }
}

function handleState(st) {
  S.room = st;
  S.code = st.code; S.mode = st.mode;
  if (st.phase === 'lobby') {
    if (S.built) teardownGame();
    show('lobby'); renderLobby();
  } else {
    const rebuild = S.built !== st.code || S.prevPhase === 'finished' || S.prevPhase === 'lobby' || S.prevPhase === null;
    if (rebuild) { closeModal('win'); buildGame(); }
    else { syncPlayers(st.players); st.players.forEach((p) => S.pawns.place(p.id, p.pos)); renderPlayers(); }
    show('game');
    if (st.phase === 'play') {
      S.turn = st.turn; S.pawns.setTurn(st.turn);
      S.awaitingRoll = !st.quiz && !S.rolling;
      setRollUI();
      if (st.quiz && (!S.quiz || S.quiz.id !== st.quiz.id)) showQuiz(st.quiz, st.quiz.remaining);
    } else if (st.phase === 'finished' && $('#win').hidden) {
      showWin(st.ranking, st.winner);
    }
  }
  S.prevPhase = st.phase;
}

// ---------------------------------------------------------------- juara
function showWin(ranking, winnerId) {
  hideQuiz();
  const w = ranking.find((p) => p.id === winnerId) || ranking[0];
  $('#win-hero').innerHTML = heroSVG(w.hero, { cls: 'idle' });
  $('#win-title').textContent = `${w.name} juara!`;
  $('#win-sub').textContent = `${heroName(w.hero)} sampai di Merauke.`;
  $('#win-fact').textContent = S.heroes[w.hero] ? S.heroes[w.hero].fact : '';
  $('#win-rank').innerHTML = ranking.map((p) =>
    `<li style="--pc:${p.color}"><span class="av">${heroBust(p.hero)}</span><span class="pl-info"><b>${esc(p.name)}</b><small>${posText(p)} · ${p.score} poin · ${p.correct} benar, ${p.wrong} salah</small></span></li>`).join('');
  const host = S.mode === 'local' || (S.room && S.room.host === S.you);
  $('#btn-rematch').hidden = !host;
  $('#win-wait').textContent = host ? '' : 'Menunggu tuan rumah untuk main lagi…';
  const c = $('#confetti');
  c.innerHTML = '';
  if (!reduceMotion()) {
    for (let i = 0; i < 36; i++) {
      const s = document.createElement('i');
      s.style.cssText = `left:${Math.random() * 100}%;background:${COLORS[i % 4]};animation-delay:${Math.random() * 1.8}s;animation-duration:${2.4 + Math.random() * 2}s`;
      c.appendChild(s);
    }
  }
  sfx('win');
  openModal('win');
}

function leave(confirmFirst) {
  if (confirmFirst && S.room && S.room.phase === 'play' && !confirm('Keluar dari permainan?')) return;
  send({ t: 'leave' });
  store.del('psa.session');
  teardownGame();
  S.room = null; S.you = null; S.code = null; S.prevPhase = null; S.q = [];
  show('home');
}

// ====================================================================== pengaturan musik
function renderSettings() {
  const a = Audio.getState();
  $('#track-list').innerHTML = Audio.TRACKS.map((t) =>
    `<button class="track" data-track="${t.id}" aria-pressed="${t.id === a.track}"><b>${t.name}</b><small>${t.desc}</small></button>`).join('');
  $('#vol-music').value = a.mv; $('#vol-sfx').value = a.sv; $('#mute-all').checked = a.muted;
  $('#in-server').value = store.get('psa.server', '');
}

// ====================================================================== pemasangan event
function bind() {
  document.addEventListener('pointerdown', () => Audio.unlock(), { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') ['settings', 'help'].forEach((id) => closeModal(id));
  });
  $('#in-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, [data-act]');
    if (!t) return;
    if (t.matches('button:not([disabled])') && !t.matches('.opt, .dice-btn, #btn-roll')) sfx('tap');
    const act = t.dataset.act;
    if (act === 'home') show('home');
    else if (act === 'local') { renderLocal(); show('local'); }
    else if (act === 'create') openOnline('create');
    else if (act === 'join') openOnline('join');
    else if (act === 'howto') openModal('help');
    else if (act === 'settings') { renderSettings(); openModal('settings'); }
    else if (act === 'quit') { if (confirm('Keluar dari permainan?')) { window.close(); toast('Tutup tab atau jendela ini untuk keluar.', 3600); } }
    if (t.hasAttribute('data-close')) t.closest('.modal').hidden = true;
  });

  // satu perangkat
  $('#local-count').addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) { S.localN = +b.dataset.n; renderLocal(); } });
  $('#local-slots').addEventListener('input', (e) => { if (e.target.matches('.slot-name')) S.localSlots[+e.target.dataset.i].name = e.target.value; });
  $('#local-slots').addEventListener('click', (e) => {
    const b = e.target.closest('.hero-btn');
    if (b && !b.disabled) { S.localSlots[+b.dataset.slot].hero = b.dataset.hero; renderLocal(); }
  });
  $('#btn-local-start').addEventListener('click', startLocal);

  // online
  $('#tab-create').addEventListener('click', () => setOnlineMode('create'));
  $('#tab-join').addEventListener('click', () => setOnlineMode('join'));
  $('#btn-online-go').addEventListener('click', submitOnline);
  ['in-name', 'in-code'].forEach((id) => $('#' + id).addEventListener('keydown', (e) => { if (e.key === 'Enter') submitOnline(); }));

  // lobi
  $('#lobby-heroes').addEventListener('click', (e) => {
    const b = e.target.closest('.hero-btn');
    if (b && !b.disabled) send({ t: 'hero', hero: b.dataset.hero });
  });
  $('#lobby-name').addEventListener('change', (e) => { store.set('psa.name', e.target.value.trim()); send({ t: 'name', name: e.target.value }); });
  const subs = () => send({ t: 'settings', subjects: [$('#lob-math').checked && 'math', $('#lob-english').checked && 'english'].filter(Boolean) });
  $('#lob-math').addEventListener('change', subs);
  $('#lob-english').addEventListener('change', subs);
  $('#btn-start').addEventListener('click', () => { Audio.unlock(); send({ t: 'start' }); });
  $('#btn-lobby-leave').addEventListener('click', () => leave(false));
  $('#btn-copy-code').addEventListener('click', async () => toast((await copyText(S.code)) ? 'Kode disalin.' : 'Gagal menyalin kode.'));
  $('#btn-share').addEventListener('click', async () => {
    const data = { title: 'Pahlawan Smart Adventure', text: `Ayo main ular tangga pahlawan! Kode ruangan: ${S.code}`, url: shareUrl() };
    if (navigator.share) { try { await navigator.share(data); return; } catch (e) { return; } }
    toast((await copyText(shareUrl())) ? 'Tautan disalin.' : 'Gagal menyalin tautan.');
  });

  // kamera 3D
  S.cam = new Camera3D($('#board'), $('#cam'), $('#plane'));
  $('#btn-cam').addEventListener('click', () => S.cam.reset());
  $('#cam-in').addEventListener('click', () => S.cam.zoomBy(1.25));
  $('#cam-out').addEventListener('click', () => S.cam.zoomBy(0.8));
  $('#cam-left').addEventListener('click', () => S.cam.rotateBy(-30));
  $('#cam-right').addEventListener('click', () => S.cam.rotateBy(30));
  $('#cam-focus').addEventListener('click', () => {
    const p = S.pawns && S.pawns.map.get(S.turn || (S.room && S.room.players[0] && S.room.players[0].id));
    if (p) S.cam.focus(p.x, p.y - 50); else S.cam.reset();
  });

  // tombol suara di menu utama
  $('#m-music').addEventListener('click', () => {
    const a = Audio.getState();
    const on = !a.muted && a.mv > 0 && a.track !== 'hening';
    Audio.unlock();
    if (on) { S.prevTrack = a.track; Audio.setTrack('hening'); }
    else { Audio.setMuted(false); if (a.mv <= 0) Audio.setMusicVolume(0.45); Audio.setTrack(S.prevTrack || (a.track === 'hening' ? 'gamelan' : a.track)); }
    syncMenuAudio();
  });
  $('#m-sfx').addEventListener('click', () => {
    const a = Audio.getState();
    Audio.unlock();
    Audio.setMuted(!a.muted);
    syncMenuAudio();
  });

  // permainan
  $('#btn-roll').addEventListener('click', doRoll);
  $('#dice').addEventListener('click', doRoll);
  $('#btn-leave').addEventListener('click', () => leave(true));
  $('#btn-help2').addEventListener('click', () => openModal('help'));
  $('#btn-music').addEventListener('click', () => { renderSettings(); openModal('settings'); });
  $('#quiz-opts').addEventListener('click', (e) => { const b = e.target.closest('.opt'); if (b) answerQuiz(+b.dataset.i); });
  $('#btn-rematch').addEventListener('click', () => send({ t: 'rematch' }));
  $('#btn-win-leave').addEventListener('click', () => leave(false));

  // pengaturan
  $('#track-list').addEventListener('click', (e) => {
    const b = e.target.closest('.track');
    if (!b) return;
    Audio.unlock(); Audio.setTrack(b.dataset.track);
    $$('#track-list .track').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  });
  $('#vol-music').addEventListener('input', (e) => { Audio.unlock(); Audio.setMusicVolume(+e.target.value); });
  $('#vol-sfx').addEventListener('input', (e) => Audio.setSfxVolume(+e.target.value));
  $('#vol-sfx').addEventListener('change', () => { Audio.unlock(); sfx('correct'); });
  $('#mute-all').addEventListener('change', (e) => { Audio.unlock(); Audio.setMuted(e.target.checked); });
  $('#in-server').addEventListener('change', (e) => { store.set('psa.server', e.target.value.trim()); toast('Menyambung ke server baru…'); net.reconnect(); });

  // pasang sebagai aplikasi (PWA)
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('#btn-install').hidden = false; });
  $('#btn-install').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#btn-install').hidden = true; });
}

function bindNet() {
  const enqueue = (fn) => { S.q.push(fn); pump(); };
  net.on('hello', (m) => {
    S.hello = m;
    S.heroList = m.heroes; S.heroes = Object.fromEntries(m.heroes.map((h) => [h.id, h]));
    S.board = m.board; S.timing = m.timing;
    const raw = store.get('psa.session');
    if (raw) { try { const s = JSON.parse(raw); net.send({ t: 'rejoin', code: s.code, token: s.token }); } catch (e) { store.del('psa.session'); } }
    else if (S.deepRoom && S.screen === 'home') { openOnline('join', S.deepRoom); S.deepRoom = null; }
  });
  net.on('joined', (m) => {
    S.you = m.you; S.code = m.code; S.mode = m.mode;
    store.set('psa.session', JSON.stringify({ code: m.code, token: m.token }));
    if (m.mode === 'online') { sfx('join'); history.replaceState(null, '', location.pathname); }
  });
  net.on('state', (m) => enqueue(() => handleState(m.state)));
  net.on('ev', (m) => enqueue(() => handleEv(m)));
  net.on('error', (m) => {
    toast(m.msg, 3200);
    if (m.code === 'no_room') { store.del('psa.session'); if (S.screen !== 'home') { teardownGame(); show('home'); } }
  });
  net.on('status', (s) => { $('#conn').hidden = s === 'open'; $('#conn').textContent = s === 'connecting' ? 'Menyambung ke server…' : 'Terputus. Menyambung ulang…'; });
  net.on('nourl', () => { toast('Alamat server belum diatur. Buka Musik & suara → Alamat server.', 5000); });
}

async function pump() {
  if (S.pumping) return;
  S.pumping = true;
  while (S.q.length) {
    const fn = S.q.shift();
    try { await fn(); } catch (e) { console.error(e); }
  }
  S.pumping = false;
}

// ====================================================================== mulai
buildMenu();
bind();
bindNet();
const qs = new URLSearchParams(location.search);
if (qs.get('room')) S.deepRoom = qs.get('room').toUpperCase().slice(0, 4);
net.connect();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* abaikan */ });
}
