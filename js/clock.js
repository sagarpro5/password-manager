import { $, esc, pref, refreshIcons } from './util.js';

const POPULAR = [
  ['Asia/Kolkata', 'Mumbai', 'Mumbai, India'],
  ['Europe/London', 'London', 'London, UK'],
  ['America/New_York', 'New York', 'New York, USA'],
  ['Asia/Dubai', 'Dubai', 'Dubai, UAE'],
  ['Asia/Tokyo', 'Tokyo', 'Tokyo, Japan'],
  ['Australia/Sydney', 'Sydney', 'Sydney, Australia'],
  ['America/Los_Angeles', 'Los Angeles', 'Los Angeles, USA'],
  ['Asia/Singapore', 'Singapore', 'Singapore']
];
const LOCAL = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
let zone = pref.get('zone', 'Asia/Kolkata');
let h24 = pref.get('h24', false);

const fmtCache = {};
function parts(tz, date = new Date()) {
  const f = fmtCache[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'short', day: '2-digit', weekday: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o = {};
  f.formatToParts(date).forEach(p => o[p.type] = p.value);
  return { h: +o.hour % 24, m: +o.minute, s: +o.second, weekday: o.weekday, month: o.month, day: o.day, year: o.year };
}
function offsetLabel(tz) {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find(x => x.type === 'timeZoneName');
    return p ? p.value : '';
  } catch { return ''; }
}
function timeStr(p, withSec = true) {
  const pad = n => String(n).padStart(2, '0');
  if (h24) return { t: `${pad(p.h)}:${pad(p.m)}${withSec ? ':' + pad(p.s) : ''}`, ap: '' };
  const h = p.h % 12 || 12;
  return { t: `${pad(h)}:${pad(p.m)}${withSec ? ':' + pad(p.s) : ''}`, ap: p.h >= 12 ? 'PM' : 'AM' };
}
function nameOf(tz) {
  const pop = POPULAR.find(x => x[0] === tz);
  if (pop) return pop[2];
  return tz.replace(/_/g, ' ').split('/').reverse().join(', ');
}
function shortOf(tz) {
  const pop = POPULAR.find(x => x[0] === tz);
  return pop ? pop[1] : tz.split('/').pop().replace(/_/g, ' ');
}

/* ---------- analog face ---------- */
function buildFace() {
  const svg = $('#clock-svg');
  let ticks = '';
  for (let i = 0; i < 60; i++) {
    const a = i * 6 * Math.PI / 180, major = i % 5 === 0;
    const r1 = major ? 80 : 86, r2 = 92;
    ticks += `<line x1="${100 + Math.sin(a) * r1}" y1="${100 - Math.cos(a) * r1}" x2="${100 + Math.sin(a) * r2}" y2="${100 - Math.cos(a) * r2}" stroke="${major ? 'var(--text)' : 'var(--border)'}" stroke-width="${major ? 2.2 : 1}" stroke-linecap="round"/>`;
  }
  let nums = '';
  [12, 3, 6, 9].forEach(n => {
    const a = (n % 12) * 30 * Math.PI / 180;
    nums += `<text x="${100 + Math.sin(a) * 66}" y="${100 - Math.cos(a) * 66 + 4.5}" text-anchor="middle" font-size="13" font-weight="700" fill="var(--muted)" font-family="Inter,system-ui,sans-serif">${n}</text>`;
  });
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.innerHTML = `
    <circle cx="100" cy="100" r="98" fill="var(--surface2)" stroke="var(--border)" stroke-width="2"/>
    <circle cx="100" cy="100" r="94" fill="none" stroke="var(--accent)" stroke-width="1" opacity=".35"/>
    ${ticks}${nums}
    <line id="h-hour" x1="100" y1="100" x2="100" y2="58" stroke="var(--text)" stroke-width="5" stroke-linecap="round"/>
    <line id="h-min" x1="100" y1="100" x2="100" y2="38" stroke="var(--text)" stroke-width="3.5" stroke-linecap="round"/>
    <line id="h-sec" x1="100" y1="112" x2="100" y2="30" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="100" cy="100" r="5" fill="var(--accent)"/><circle cx="100" cy="100" r="2" fill="var(--surface2)"/>`;
}
function rot(id, deg) { const el = document.getElementById(id); if (el) el.setAttribute('transform', `rotate(${deg} 100 100)`); }

/* ---------- tick ---------- */
function tick() {
  const now = new Date();
  const p = parts(zone, now);
  const ms = now.getMilliseconds();
  rot('h-sec', (p.s + ms / 1000) * 6);
  rot('h-min', (p.m + p.s / 60) * 6);
  rot('h-hour', ((p.h % 12) + p.m / 60) * 30);
  const t = timeStr(p);
  $('#clock-digital').textContent = t.t;
  $('#clock-ampm').textContent = t.ap;
  $('#clock-date').textContent = `${p.weekday}, ${p.day} ${p.month} ${p.year}`;
  $('#clock-zone-label').textContent = nameOf(zone);
  $('#clock-offset').textContent = offsetLabel(zone);
  const day = p.h >= 6 && p.h < 18;
  const ic = $('#daynight');
  const want = day ? 'sun' : 'moon';
  if (ic.dataset.cur !== want) { ic.dataset.cur = want; ic.outerHTML = `<i id="daynight" data-lucide="${want}" data-cur="${want}" class="w-4 h-4"></i>`; refreshIcons(); }
  // header mini
  const m = timeStr(p, false);
  $('#mini-time').textContent = m.t + (m.ap ? ' ' + m.ap : '');
  $('#mini-zone').textContent = shortOf(zone);
  $('#header-sub').textContent = `${p.weekday}, ${p.day} ${p.month} · ${shortOf(zone)}`;
  // world clocks
  document.querySelectorAll('[data-wz]').forEach(el => {
    const wp = parts(el.dataset.wz, now), wt = timeStr(wp, false);
    $('.wt', el).textContent = wt.t + (wt.ap ? ' ' + wt.ap : '');
    $('.wd', el).textContent = `${wp.weekday.slice(0, 3)}, ${wp.day} ${wp.month}`;
  });
}

function setZone(tz) {
  zone = tz; pref.set('zone', tz);
  $('#clock-tz').value = tz;
  renderChips();
  tick();
}
function renderChips() {
  $('#clock-chips').innerHTML = [...POPULAR.map(x => [x[0], x[1]]), [LOCAL, 'My location']]
    .map(([tz, label]) => `<button class="chip ${tz === zone ? 'active' : ''}" data-tz="${esc(tz)}">${esc(label)}</button>`).join('');
}

export function initClock() {
  buildFace();
  // select
  let all = [];
  try { all = Intl.supportedValuesOf('timeZone'); } catch { all = POPULAR.map(x => x[0]); }
  if (!all.includes(LOCAL)) all.push(LOCAL);
  if (!all.includes(zone)) all.push(zone);
  const popular = POPULAR.map(([tz, , full]) => `<option value="${esc(tz)}">${esc(full)} (${esc(offsetLabel(tz))})</option>`).join('');
  const rest = all.map(tz => `<option value="${esc(tz)}">${esc(tz.replace(/_/g, ' '))} (${esc(offsetLabel(tz))})</option>`).join('');
  $('#clock-tz').innerHTML = `<optgroup label="Popular">${popular}</optgroup><optgroup label="All time zones">${rest}</optgroup>`;
  $('#clock-tz').value = zone;
  $('#clock-tz').onchange = e => setZone(e.target.value);
  $('#clock-chips').onclick = e => { const b = e.target.closest('[data-tz]'); if (b) setZone(b.dataset.tz); };
  $('#clock-24').checked = h24;
  $('#clock-24').onchange = e => { h24 = e.target.checked; pref.set('h24', h24); tick(); };
  $('#world-clocks').innerHTML = ['Asia/Kolkata', 'Europe/London', 'America/New_York', 'Asia/Tokyo'].map(tz => `
    <button data-wz="${tz}" class="panel p-4 text-left hover:border-emerald-400 transition" style="border-radius:1.6rem">
      <div class="text-xs muted">${esc(shortOf(tz))}</div>
      <div class="wt mono font-bold text-lg mt-1">--:--</div>
      <div class="wd text-xs muted mt-0.5"></div>
    </button>`).join('');
  $('#world-clocks').onclick = e => { const b = e.target.closest('[data-wz]'); if (b) setZone(b.dataset.wz); };
  renderChips();
  tick();
  setInterval(tick, 100);
}
