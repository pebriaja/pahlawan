// Ilustrasi pahlawan nasional (kartun bergaya, digambar dengan SVG).
// Tiap bagian tubuh punya grup sendiri agar bisa dianimasikan: kaki & lengan berayun saat berjalan.
const OUT = '#1a1f3d';

const DEF = {
  soekarno:       { skin: '#DDA371', hair: '#1e1a1a', hat: 'peci', top: '#EFEAD8', detail: 'collar', pants: '#EFEAD8', shoe: '#2a2220', face: ['mustache'] },
  hatta:          { skin: '#E3AE82', hair: '#1e1a1a', hat: 'none', top: '#3C4B73', detail: 'tie', pants: '#2F3B5C', shoe: '#201a1a', face: ['glasses'] },
  kartini:        { skin: '#EDBE97', hair: '#1e1a1a', hat: 'bun', top: '#A64D79', detail: 'floral', pants: '#7A4A2A', skirt: true, shoe: '#3a2a20', face: [] },
  cut_nyak_dhien: { skin: '#E5B48C', hair: '#1e1a1a', hat: 'scarf', scarf: '#2b2220', top: '#B3261E', detail: 'gold', pants: '#2b2220', skirt: true, shoe: '#2a2220', face: [] },
  diponegoro:     { skin: '#D6A06F', hair: '#1e1a1a', hat: 'sorban', top: '#F4F2EA', detail: 'sash', sash: '#2E7D4F', pants: '#F4F2EA', shoe: '#3a2a20', face: [] },
  sudirman:       { skin: '#D6A06F', hair: '#1e1a1a', hat: 'kupluk', top: '#586B3C', detail: 'scarf', pants: '#586B3C', shoe: '#1f1f1f', face: [] },
  ki_hajar:       { skin: '#E3AE82', hair: '#B9B9BF', hat: 'none', top: '#F7F6F0', detail: 'collar', pants: '#4A5568', shoe: '#2a2220', face: ['glasses', 'beard'] },
  pattimura:      { skin: '#A9703F', hair: '#1e1a1a', hat: 'ikat', top: '#C62828', detail: 'vest', vest: '#26262b', pants: '#3b3b46', shoe: '#2a2220', face: [] },
};

const S = `stroke="${OUT}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;

function hairCap(c) {
  return `<path d="M24 40 Q22 10 50 10 Q78 10 76 40 Q68 27 50 27 Q32 27 24 40Z" fill="${c}" ${S}/>`;
}

function headgear(d) {
  switch (d.hat) {
    case 'peci':
      return hairCap(d.hair) + `<path d="M26 30 L29 6 Q50 1 71 6 L74 30 Q50 37 26 30Z" fill="#1c1c22" ${S}/>`;
    case 'bun':
      return hairCap(d.hair) + `<circle cx="50" cy="7" r="11" fill="${d.hair}" ${S}/>` +
        `<circle cx="59" cy="12" r="3.2" fill="#FFF3B8" stroke="${OUT}" stroke-width="1.4"/><circle cx="41" cy="12" r="3.2" fill="#FFF3B8" stroke="${OUT}" stroke-width="1.4"/>`;
    case 'sorban':
      return `<ellipse cx="50" cy="18" rx="31" ry="17" fill="#F7F5EC" ${S}/>` +
        `<path d="M22 25 Q50 38 78 25 L77 31 Q50 44 23 31Z" fill="${d.sash}" ${S}/>` +
        `<path d="M32 9 Q50 17 68 9" fill="none" stroke="#c9c6b8" stroke-width="2"/><path d="M28 17 Q50 25 72 17" fill="none" stroke="#c9c6b8" stroke-width="2"/>`;
    case 'kupluk':
      return hairCap(d.hair) + `<path d="M24 32 Q25 4 50 4 Q75 4 76 32Z" fill="#3a4a2a" ${S}/>` +
        `<path d="M22 31 Q50 40 78 31 L78 36 Q50 46 22 36Z" fill="#2a361e" ${S}/>`;
    case 'ikat':
      return hairCap(d.hair) + `<path d="M24 33 Q50 20 76 33 L76 41 Q50 28 24 41Z" fill="#C62828" ${S}/>` +
        `<path d="M74 34 L88 28 L84 42Z" fill="#C62828" ${S}/>`;
    default:
      return hairCap(d.hair);
  }
}

function faceExtras(d) {
  let s = '';
  if (d.face.includes('mustache')) s += `<path d="M41 52 Q50 47 59 52 Q50 56 41 52Z" fill="#1e1a1a"/>`;
  if (d.face.includes('beard')) s += `<path d="M36 55 Q50 76 64 55 Q50 63 36 55Z" fill="#cfcfd6" ${S}/>`;
  if (d.face.includes('glasses')) {
    s += `<circle cx="41" cy="43" r="8" fill="rgba(255,255,255,.35)" stroke="#2b2b34" stroke-width="2.2"/>` +
      `<circle cx="59" cy="43" r="8" fill="rgba(255,255,255,.35)" stroke="#2b2b34" stroke-width="2.2"/>` +
      `<path d="M49 43 L51 43" stroke="#2b2b34" stroke-width="2.2"/>`;
  }
  return s;
}

function detail(d) {
  switch (d.detail) {
    case 'collar':
      return `<path d="M43 62 L50 76 L57 62Z" fill="#fff" ${S}/>` +
        `<circle cx="50" cy="86" r="1.8" fill="#8b8573"/><circle cx="50" cy="96" r="1.8" fill="#8b8573"/>`;
    case 'tie':
      return `<path d="M42 62 L50 78 L58 62Z" fill="#fff" ${S}/><path d="M50 66 L46.5 74 L50 96 L53.5 74Z" fill="#B3261E" ${S}/>`;
    case 'floral':
      return ['#FFD6E8,38,72', '#FFF3B8,60,80', '#FFD6E8,44,94', '#FFF3B8,58,100', '#FFD6E8,34,100']
        .map((s) => { const [c, x, y] = s.split(','); return `<circle cx="${x}" cy="${y}" r="3.2" fill="${c}"/>`; }).join('') +
        `<path d="M42 62 Q50 72 58 62" fill="none" stroke="#FFE9A8" stroke-width="3"/>`;
    case 'gold':
      return `<path d="M50 62 V110" stroke="#E7B93A" stroke-width="3.2"/><path d="M38 66 Q50 82 62 66" fill="none" stroke="#E7B93A" stroke-width="3"/>`;
    case 'sash':
      return `<path d="M30 64 L45 64 L72 108 L56 108Z" fill="${d.sash}" ${S}/>`;
    case 'scarf':
      return `<path d="M33 62 Q50 74 67 62 L66 71 Q50 83 34 71Z" fill="#EADFC0" ${S}/>` +
        `<rect x="34" y="88" width="10" height="9" rx="2" fill="none" stroke="${OUT}" stroke-width="1.6"/><rect x="56" y="88" width="10" height="9" rx="2" fill="none" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'vest':
      return `<path d="M28 64 L43 64 L45 108 L28 108Z" fill="${d.vest}" ${S}/><path d="M72 64 L57 64 L55 108 L72 108Z" fill="${d.vest}" ${S}/>`;
    default:
      return '';
  }
}

export function heroSVG(id, opts = {}) {
  const d = DEF[id] || DEF.soekarno;
  const leg = (x, c) => `<g transform="translate(${x} 102)"><g class="leg ${c}">` +
    `<rect x="-5.5" y="0" width="11" height="32" rx="5.5" fill="${d.pants}" ${S}/>` +
    `<ellipse cx="0" cy="33" rx="9" ry="5.5" fill="${d.shoe}" ${S}/></g></g>`;
  const arm = (x, c) => `<g transform="translate(${x} 70)"><g class="arm ${c}">` +
    `<rect x="-5" y="-4" width="10" height="32" rx="5" fill="${d.top}" ${S}/>` +
    `<circle cx="0" cy="29" r="5.4" fill="${d.skin}" ${S}/></g></g>`;
  const skirt = d.skirt ? `<path d="M27 102 Q50 109 73 102 L80 134 Q50 141 20 134Z" fill="${d.pants}" ${S}/>` : '';
  const scarfBack = d.hat === 'scarf'
    ? `<path d="M17 46 Q15 6 50 6 Q85 6 83 46 Q86 68 70 76 L30 76 Q14 68 17 46Z" fill="${d.scarf}" ${S}/>` : '';
  const faceR = d.hat === 'scarf' ? 22 : 26;
  const scarfFront = d.hat === 'scarf'
    ? `<path d="M27 33 Q50 12 73 33 L73 25 Q50 4 27 25Z" fill="${d.scarf}" ${S}/>` : '';
  const view = opts.bust ? '10 2 80 86' : '0 0 100 150';
  return `<svg class="hero ${opts.cls || ''}" viewBox="${view}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">` +
    `<ellipse cx="50" cy="143" rx="24" ry="5" fill="#000" opacity=".22"/>` +
    `<g class="body">` +
    leg(41, 'l') + leg(59, 'r') + skirt +
    `<rect x="28" y="62" width="44" height="48" rx="15" fill="${d.top}" ${S}/>` + detail(d) +
    arm(26, 'l') + arm(74, 'r') +
    scarfBack +
    `<circle cx="27" cy="42" r="5" fill="${d.skin}" ${S}/><circle cx="73" cy="42" r="5" fill="${d.skin}" ${S}/>` +
    `<circle cx="50" cy="40" r="${faceR}" fill="${d.skin}" ${S}/>` +
    headgear(d) + scarfFront +
    `<ellipse cx="41" cy="43" rx="3.1" ry="3.7" fill="#1a1a22"/><ellipse cx="59" cy="43" rx="3.1" ry="3.7" fill="#1a1a22"/>` +
    `<circle cx="42" cy="41.6" r="1.1" fill="#fff"/><circle cx="60" cy="41.6" r="1.1" fill="#fff"/>` +
    `<circle cx="35.5" cy="51" r="4" fill="#ff8a8a" opacity=".35"/><circle cx="64.5" cy="51" r="4" fill="#ff8a8a" opacity=".35"/>` +
    `<path d="M44 53 Q50 59 56 53" fill="none" stroke="#3a1f1f" stroke-width="2.2" stroke-linecap="round"/>` +
    faceExtras(d) +
    `</g></svg>`;
}

export const heroBust = (id, cls = '') => heroSVG(id, { bust: true, cls });

export const HERO_IDS = Object.keys(DEF);
