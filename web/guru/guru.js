// Dasbor guru: kelola bank soal & lihat laporan permainan (memakai API /api/admin/*).
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const SUBJ = { math: 'Matematika', english: 'Bahasa Inggris' };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let token = sessionStorage.getItem('psa.admin') || '';
  let editingId = null;

  function toast(msg) { const t = $('#gtoast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); }

  async function api(path, opts = {}) {
    const res = await fetch('/api/admin' + path, Object.assign({}, opts, {
      headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, opts.headers || {}),
    }));
    if (res.status === 401) { logout(); throw new Error('Sesi berakhir. Masuk kembali.'); }
    if (!res.ok) {
      let d = 'Terjadi kesalahan.';
      try { const j = await res.json(); d = typeof j.detail === 'string' ? j.detail : 'Data tidak valid.'; } catch (e) { /* */ }
      throw new Error(d);
    }
    return res;
  }

  // ------------------------------------------------------------ login
  function showApp() { $('#login').hidden = true; $('#app').hidden = false; loadTab('summary'); }
  function logout() { token = ''; sessionStorage.removeItem('psa.admin'); $('#app').hidden = true; $('#login').hidden = false; $('#pin').value = ''; }

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#login-err'); err.hidden = true;
    try {
      const res = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('#pin').value }) });
      if (!res.ok) throw new Error('PIN salah.');
      token = (await res.json()).token; sessionStorage.setItem('psa.admin', token); showApp();
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  });
  $('#btn-logout').addEventListener('click', logout);

  // ------------------------------------------------------------ tab
  $$('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => loadTab(b.dataset.tab)));
  function loadTab(name) {
    $$('.tabs [data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    $$('.tabpane').forEach((p) => { p.hidden = p.id !== 'tab-' + name; });
    ({ summary: loadSummary, questions: loadQuestions, games: loadGames, stats: loadStats }[name])().catch((e) => toast(e.message));
  }
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const barHtml = (p) => `<div class="bar ${p < 40 ? 'low' : p < 70 ? 'mid' : ''}"><i style="width:${p}%"></i></div>`;

  // ------------------------------------------------------------ ringkasan
  async function loadSummary() {
    const s = await (await api('/reports/summary')).json();
    const acc = pct(s.correct, s.answers);
    $('#stat-cards').innerHTML = [
      ['Game dimainkan', s.games], ['Game selesai', s.finished], ['Jumlah soal', s.questions],
      ['Jawaban kuis', s.answers], ['Akurasi', s.answers ? acc + '%' : '-'],
    ].map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
    $('#tbl-subject').innerHTML = '<thead><tr><th>Mata pelajaran</th><th>Soal</th><th>Dijawab</th><th>Benar</th><th>Akurasi</th></tr></thead><tbody>' +
      s.per_subject.map((r) => { const p = pct(r.correct, r.answered); return `<tr><td>${SUBJ[r.subject]}</td><td>${r.questions}</td><td>${r.answered}</td><td>${r.correct}</td><td>${barHtml(p)}<small>${r.answered ? p + '%' : '-'}</small></td></tr>`; }).join('') + '</tbody>';
  }

  // ------------------------------------------------------------ bank soal
  let qTimer = null;
  ['f-subject', 'f-level'].forEach((id) => $('#' + id).addEventListener('change', () => loadQuestions().catch((e) => toast(e.message))));
  $('#f-q').addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(() => loadQuestions().catch((e) => toast(e.message)), 250); });

  async function loadQuestions() {
    const p = new URLSearchParams();
    if ($('#f-subject').value) p.set('subject', $('#f-subject').value);
    if ($('#f-level').value) p.set('level', $('#f-level').value);
    if ($('#f-q').value.trim()) p.set('q', $('#f-q').value.trim());
    const list = await (await api('/questions?' + p)).json();
    $('#q-count').textContent = `${list.length} soal ditampilkan`;
    $('#tbl-q').innerHTML = '<thead><tr><th>ID</th><th>Mapel</th><th>Lv</th><th>Soal</th><th>Kunci</th><th>Status</th><th></th></tr></thead><tbody>' +
      list.map((q) => `<tr data-id="${q.id}"><td>${q.id}</td><td><span class="badge text-bg-${q.subject === 'math' ? 'info' : 'warning'}">${SUBJ[q.subject]}</span></td><td>${q.level}</td>` +
        `<td class="qtext">${esc(q.text)}</td><td>${'ABCD'[q.answer]}. ${esc(q.options[q.answer])}</td>` +
        `<td><span class="badge text-bg-${q.active ? 'success' : 'secondary'}">${q.active ? 'Aktif' : 'Nonaktif'}</span></td>` +
        `<td style="white-space:nowrap"><button class="btn btn-outline-secondary btn-sm" data-edit="${q.id}">Ubah</button><button class="btn btn-danger btn-sm" data-del="${q.id}">Hapus</button></td></tr>`).join('') + '</tbody>';
    $('#tbl-q')._data = Object.fromEntries(list.map((q) => [q.id, q]));
  }

  $('#tbl-q').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) openForm($('#tbl-q')._data[ed.dataset.edit]);
    if (del && confirm('Hapus soal ini? Riwayat jawabannya tetap tersimpan.')) {
      try { await api('/questions/' + del.dataset.del, { method: 'DELETE' }); toast('Soal dihapus.'); loadQuestions(); } catch (ex) { toast(ex.message); }
    }
  });

  function openForm(q) {
    editingId = q ? q.id : null;
    $('#dlg-title').textContent = q ? `Ubah soal #${q.id}` : 'Tambah soal';
    $('#q-subject').value = q ? q.subject : $('#f-subject').value || 'math';
    $('#q-level').value = q ? q.level : 1;
    $('#q-text').value = q ? q.text : '';
    for (let i = 0; i < 4; i++) $('#q-o' + i).value = q ? q.options[i] : '';
    $$('input[name=ans]').forEach((r) => { r.checked = +r.value === (q ? q.answer : 0); });
    $('#q-expl').value = q ? q.explanation : '';
    $('#q-active').checked = q ? q.active : true;
    $('#q-err').hidden = true;
    $('#dlg').showModal();
  }
  $('#btn-add').addEventListener('click', () => openForm(null));
  $('#q-cancel').addEventListener('click', () => $('#dlg').close());

  $('#q-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      subject: $('#q-subject').value, level: +$('#q-level').value, text: $('#q-text').value,
      options: [0, 1, 2, 3].map((i) => $('#q-o' + i).value), answer: +($$('input[name=ans]').find((r) => r.checked) || { value: 0 }).value,
      explanation: $('#q-expl').value, active: $('#q-active').checked,
    };
    try {
      await api(editingId ? '/questions/' + editingId : '/questions', { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(body) });
      $('#dlg').close(); toast('Soal disimpan.'); loadQuestions();
    } catch (ex) { const er = $('#q-err'); er.textContent = ex.message; er.hidden = false; }
  });

  // ------------------------------------------------------------ riwayat
  async function loadGames() {
    const list = await (await api('/reports/games?limit=60')).json();
    $('#tbl-games').innerHTML = '<thead><tr><th>#</th><th>Ruangan</th><th>Mode</th><th>Mulai</th><th>Juara</th><th>Peringkat</th></tr></thead><tbody>' +
      (list.length ? list.map((g) => `<tr><td>${g.id}</td><td>${esc(g.room)}</td><td>${g.mode === 'local' ? 'Satu perangkat' : 'Online'}</td><td>${esc(g.started_at)}</td>` +
        `<td>${g.winner ? '<b>' + esc(g.winner) + '</b>' : '<span class="badge text-bg-secondary">Belum selesai</span>'}</td>` +
        `<td class="rank-mini">${g.ranking.map((p) => `${p.rank}. ${esc(p.name)} (${p.score} poin, ${p.correct}✓ ${p.wrong}✗)`).join('<br>')}</td></tr>`).join('')
        : '<tr><td colspan="6" class="text-muted">Belum ada permainan tercatat.</td></tr>') + '</tbody>';
  }
  $('#btn-csv').addEventListener('click', async () => {
    try {
      const blob = await (await api('/export/games.csv')).blob();
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'riwayat_game.csv'; a.click(); URL.revokeObjectURL(a.href);
    } catch (ex) { toast(ex.message); }
  });

  // ------------------------------------------------------------ statistik soal
  async function loadStats() {
    const list = await (await api('/reports/questions?limit=60')).json();
    $('#tbl-stats').innerHTML = '<thead><tr><th>ID</th><th>Mapel</th><th>Lv</th><th>Soal</th><th>Dijawab</th><th>Benar</th></tr></thead><tbody>' +
      (list.length ? list.map((q) => { const p = pct(q.correct, q.answered); return `<tr><td>${q.id}</td><td>${SUBJ[q.subject]}</td><td>${q.level}</td><td class="qtext">${esc(q.text)}</td><td>${q.answered}</td><td>${barHtml(p)}<small>${p}%</small></td></tr>`; }).join('')
        : '<tr><td colspan="6" class="text-muted">Belum ada jawaban kuis yang tercatat.</td></tr>') + '</tbody>';
  }

  if (token) { showApp(); }
})();
