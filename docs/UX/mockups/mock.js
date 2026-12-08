/* Tiny helpers shared by the UX-review mock-ups (icons, HUD, tab bar, star map). */
const P = {
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  hold: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  jobs: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  comms: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4.5"/><path d="M12 7v1.5M12 15.5V17"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  skull:
    '<path d="m12.5 17-.5-1-.5 1h1z"/><path d="M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="12" r="1"/>',
  alert:
    '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  chevD: '<path d="m6 9 6 6 6-6"/>',
  chevU: '<path d="m18 15-6-6-6 6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  gem: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  nav: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
  trophy:
    '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  store:
    '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M2 7h20"/>',
  scan: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8" stroke-dasharray="2 3"/>',
  rocket:
    '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  planet:
    '<circle cx="12" cy="12" r="6"/><path d="M3.5 17.5C1.8 16 2.2 13.6 5 11.4c3-2.4 8.2-4 12.2-4.6 2.5-.4 4 .2 4.3 1.4.4 1.6-1.6 3.9-5 5.8-4.6 2.5-10.7 3.5-13 2.5z"/>',
  bolt2: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  sliders:
    '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  share:
    '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
};
const ic = (n, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n] ?? ''}</svg>`;

/** Phone HUD v2: stable two-row height, labelled chips, energy shows time-to-full. */
const hud = ({
  title,
  sub = '',
  credits = '3,425',
  energy = '58',
  energyNote = '42m to full',
  codex = '47/118',
  warnEnergy = false,
  extra = '',
}) => `
<div class="hud">
  <div class="hud-top"><div class="hud-title">${title}</div><div class="hud-sub">${sub}<span class="menu">${ic('more')}</span></div></div>
  <div class="chips">
    <span class="chip">${ic('coin')}${credits} <small>CR</small></span>
    <span class="chip ${warnEnergy ? 'warn' : ''}">${ic('zap')}${energy}<small>/100 · ${energyNote}</small></span>
    <span class="chip cyan">${ic('grid')}${codex}</span>${extra}
  </div>
</div>`;

const objective = (label, text) =>
  `<div class="obj">${ic('star')}<span><b>${label}</b>${text}</span>${ic('chevR')}</div>`;

const tabbar = (active = 'here', badges = {}) => {
  const tabs = [
    ['here', 'Here', 'planet'],
    ['map', 'Map', 'map'],
    ['hold', 'Hold', 'hold'],
    ['jobs', 'Missions', 'jobs'],
    ['comms', 'Comms', 'comms'],
  ];
  return `<div class="tabbar">${tabs.map(([id, label, icon]) => `<div class="tab ${active === id ? 'on' : ''}">${ic(icon)}${label}${badges[id] ? `<i class="dot ${id === 'jobs' ? 'warn' : ''}">${badges[id]}</i>` : ''}</div>`).join('')}</div>`;
};

/**
 * Star map SVG. node = {id,x,y,kind:'ship'|'port'|'visited'|'frontier'|'unknown'|'target'|'dest', label, tag}
 * edge = {a,b,kind:'lane'|'route'|'pirate'|'unknown', label}
 */
const starMap = ({ w, h, nodes, edges, scale = 1, labels = true, legendDots = false }) => {
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const col = {
    ship: '#35e07a',
    port: '#37d6f5',
    visited: '#cfe8ee',
    frontier: '#f2c94c',
    unknown: '#4a5066',
    target: '#c58cff',
    dest: '#37d6f5',
  };
  const e = edges
    .map((ed) => {
      const a = by[ed.a],
        b = by[ed.b];
      const st =
        ed.kind === 'route'
          ? 'stroke="#37d6f5" stroke-width="3.5"'
          : ed.kind === 'pirate'
            ? 'stroke="#ef5350" stroke-width="2.2" stroke-dasharray="6 5"'
            : ed.kind === 'unknown'
              ? 'stroke="#3a4054" stroke-width="1.5" stroke-dasharray="2 6"'
              : 'stroke="#46506a" stroke-width="1.8"';
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      const lbl = ed.label
        ? `<g transform="translate(${mx},${my})"><rect x="-${ed.label.length * 3.7 + 7}" y="-11" rx="9" width="${ed.label.length * 7.4 + 14}" height="22" fill="#0b0e18" stroke="${ed.kind === 'pirate' ? '#ef5350' : ed.kind === 'route' ? '#37d6f5' : '#2f3650'}"/><text y="4.5" text-anchor="middle" font-size="12" font-weight="700" fill="${ed.kind === 'pirate' ? '#ff8a80' : ed.kind === 'route' ? '#7be9ff' : '#98a2bd'}">${ed.label}</text></g>`
        : '';
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" ${st} stroke-linecap="round"/>${lbl}`;
    })
    .join('');
  const n = nodes
    .map((nd) => {
      const c = col[nd.kind] ?? '#cfe8ee';
      const r = nd.kind === 'ship' ? 15 : nd.kind === 'unknown' ? 7 : 11;
      let g = '';
      if (nd.kind === 'ship')
        g += `<circle r="26" fill="${c}" opacity=".16"/><circle r="${r}" fill="${c}" opacity=".95"/><path d="M0 -8 L6 7 L0 4 L-6 7 Z" fill="#06120b"/>`;
      else if (nd.kind === 'frontier')
        g += `<circle r="${r + 4}" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="3 4"/><circle r="${r - 3}" fill="#0b0e18" stroke="#dfe9f0" stroke-width="2"/>`;
      else if (nd.kind === 'unknown')
        g += `<circle r="${r}" fill="#0b0e18" stroke="${c}" stroke-width="1.5" stroke-dasharray="2 3"/><text y="4" text-anchor="middle" font-size="11" fill="${c}">?</text>`;
      else if (nd.kind === 'target')
        g += `<circle r="${r + 6}" fill="${c}" opacity=".16"/><circle r="${r}" fill="#1a1230" stroke="${c}" stroke-width="2.5"/><path d="M0 -5 L1.6 -1.6 5 -1.2 2.5 1.2 3.1 4.8 0 3 -3.1 4.8 -2.5 1.2 -5 -1.2 -1.6 -1.6Z" fill="${c}"/>`;
      else if (nd.kind === 'dest')
        g += `<circle r="${r + 6}" fill="${c}" opacity=".2"/><circle r="${r}" fill="${c}"/><circle r="4" fill="#04222a"/>`;
      else if (nd.kind === 'port')
        g += `<circle r="${r}" fill="#0b1c28" stroke="${c}" stroke-width="2.5"/><rect x="-5" y="-4" width="10" height="8" rx="1.5" fill="${c}"/>`;
      else g += `<circle r="${r - 2}" fill="${c}"/>`;
      if (nd.warn)
        g += `<g transform="translate(13,-13)"><circle r="8" fill="#ef5350"/><text y="4" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">!</text></g>`;
      const lbl =
        labels && nd.label
          ? `<text y="${r + 18}" text-anchor="middle" font-size="13" font-weight="700" fill="${nd.kind === 'unknown' ? '#6b7390' : '#e8f4f8'}" stroke="#05070d" stroke-width="3" paint-order="stroke">${nd.label}</text>${nd.tag ? `<text y="${r + 33}" text-anchor="middle" font-size="11" font-weight="700" fill="${nd.tagColor ?? '#98a2bd'}" stroke="#05070d" stroke-width="3" paint-order="stroke">${nd.tag}</text>` : ''}`
          : '';
      return `<g transform="translate(${nd.x},${nd.y}) scale(${scale})">${g}${lbl}</g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${e}${n}</svg>`;
};

/** Render a page of cells, each: {cls, html, cap} */
const mount = (html) => {
  document.getElementById('app').innerHTML = html;
};
const caption = (tag, text) =>
  `<div class="cap"><b class="tag-${tag}">${tag === 'before' ? 'BEFORE' : 'AFTER'}</b> · ${text}</div>`;

/** Before / after columns used by every mock-up page. */
const beforeCol = (img, text, w = 390) =>
  `<div class="col"><img src="../img/before/${img}" width="${w}" style="border-radius:${w > 500 ? 6 : 28}px;outline:1px solid #2a2f3d" />${caption('before', text)}</div>`;
const afterCol = (html, text) => `<div class="col">${html}${caption('after', text)}</div>`;
/** Mini periodic-table tile used in heroes and progress strips. */
const tile = (sym, state = 'off', n = '') =>
  `<span class="el ${state === 'off' ? '' : state}" style="${state === 'off' ? 'opacity:.35;' : ''}width:36px;height:36px;font-size:14px;border-radius:9px;padding-top:7px">${n ? `<small style="font-size:7px;top:3px;left:4px">${n}</small>` : ''}${sym}</span>`;

/** Desktop top bar v2: wordmark, place, labelled meters, objective pill. */
const dtop = ({ where, sub = '', safe = true, objectiveText = '', contracts = 2 }) => `
<div class="dhud" style="height:52px;gap:14px">
  <b style="letter-spacing:.16em;font-size:13px;color:hsl(var(--primary));white-space:nowrap">SPACE EXPLORER</b>
  <span style="width:1px;height:22px;background:hsl(var(--border))"></span>
  <div class="flex gap8 center"><b style="font-size:16px;white-space:nowrap">${where}</b><span class="t13 muted">${sub}</span>${safe ? `<span class="badge ok">${ic('check')}Safe</span>` : ''}</div>
  <span class="grow"></span>
  <span class="chip">${ic('coin')}3,425 <small>CR</small></span>
  <span class="chip" style="gap:8px">${ic('zap')}58<small>/100</small><span class="meter" style="width:64px"><i style="width:58%"></i></span><small>42m to full</small></span>
  <span class="chip cyan" style="gap:8px">${ic('grid')}47<small>/118</small><span class="meter" style="width:64px"><i style="width:40%"></i></span></span>
  <span class="chip">${ic('jobs')}${contracts}<small>/4 contracts</small></span>
  ${objectiveText ? `<span class="chip" style="background:hsl(var(--primary)/.14);border-color:hsl(var(--primary)/.5);color:#fff;gap:8px">${ic('star')}<b style="color:hsl(var(--primary));font-size:12px;letter-spacing:.08em">NEXT</b>${objectiveText}</span>` : ''}
  <span class="menu" style="margin-right:0">${ic('more')}</span>
</div>`;
