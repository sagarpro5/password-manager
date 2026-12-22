import { $, $$, esc, toast, refreshIcons } from './util.js';

const KEY = 'sagovault_entries_v1';
let entries = [];
let editingId = null;
let query = '';
const revealed = new Set();

/* ---------- helpers ---------- */
export function strengthOf(p) {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  else if (/\d/.test(p) || /[^A-Za-z0-9]/.test(p)) s += 0.5;
  return Math.max(1, Math.min(4, Math.floor(s)));
}
const S_LABEL = ['', 'Weak', 'Fair', 'Good', 'Strong'];
const S_COLOR = ['', '#f87171', '#fbbf24', '#a3e635', '#34d399'];

export function generatePassword(len = 18, symbols = true) {
  const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789'];
  if (symbols) sets.push('!@#$%^&*-_+=?');
  const all = sets.join('');
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const out = sets.map(s => s[rnd(s.length)]);
  while (out.length < len) out.push(all[rnd(all.length)]);
  for (let i = out.length - 1; i > 0; i--) { const j = rnd(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
}

export function domainFor(name, url) {
  let d = (url || '').trim().toLowerCase();
  if (d) { d = d.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[\/?#]/)[0]; }
  else {
    const n = (name || '').trim().toLowerCase();
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(n)) d = n.replace(/^www\./, '');
    else { const slug = n.replace(/[^a-z0-9]/g, ''); d = slug ? slug + '.com' : ''; }
  }
  return d;
}

const COLORS = ['#0ea5e9', '#8b5cf6', '#ec4899', '#f97316', '#14b8a6', '#ef4444', '#6366f1', '#22a559', '#d97706'];
function colorFor(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; }

/* Fill an avatar element with a letter, then try to load the real site logo on top */
export function paintAvatar(el, name, url) {
  const letter = (name || '?').trim().charAt(0) || '?';
  el.style.background = colorFor(name || '?');
  el.innerHTML = `<span>${esc(letter)}</span>`;
  const d = domainFor(name, url);
  if (!d) return;
  const sources = [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${encodeURIComponent(d)}.ico`,
    `https://logo.clearbit.com/${encodeURIComponent(d)}`
  ];
  let i = 0;
  const img = new Image();
  img.alt = '';
  img.referrerPolicy = 'no-referrer';
  const next = () => {
    i++;
    if (i < sources.length) img.src = sources[i]; else img.remove();
  };
  img.onerror = next;
  img.onload = () => { if (img.naturalWidth <= 16 && i < sources.length - 1) next(); else if (img.naturalWidth <= 16) img.remove(); else el.style.background = '#fff'; };
  img.src = sources[0];
  el.appendChild(img);
}

/* ---------- storage ---------- */
async function load() {
  try {
    const raw = await puter.kv.get(KEY);
    entries = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
    if (!Array.isArray(entries)) entries = [];
  } catch (e) { entries = []; toast('Could not load vault'); }
}
async function save() {
  try { await puter.kv.set(KEY, JSON.stringify(entries)); }
  catch (e) { toast('Save failed — try again'); }
}

/* ---------- render ---------- */
function updateHealth() {
  const ring = $('#health-ring'), num = $('#health-num'), txt = $('#health-text');
  const n = entries.length;
  const C = 213.6;
  if (!n) { ring.style.strokeDashoffset = C; num.textContent = '0'; txt.textContent = 'Add your first password to get started.'; ring.style.stroke = 'var(--accent)'; return; }
  const counts = {};
  entries.forEach(e => counts[e.pass] = (counts[e.pass] || 0) + 1);
  const reused = entries.filter(e => counts[e.pass] > 1).length;
  const weak = entries.filter(e => strengthOf(e.pass) <= 2).length;
  const avg = entries.reduce((a, e) => a + strengthOf(e.pass), 0) / n / 4;
  let score = Math.round(avg * 100 - (reused / n) * 30);
  score = Math.max(5, Math.min(100, score));
  ring.style.strokeDashoffset = C * (1 - score / 100);
  ring.style.stroke = score >= 75 ? '#34d399' : score >= 50 ? '#fbbf24' : '#f87171';
  num.textContent = score;
  const bits = [`${n} saved`];
  if (weak) bits.push(`${weak} weak`);
  if (reused) bits.push(`${reused} reused`);
  txt.textContent = bits.join(' · ') + (weak || reused ? ' — consider updating them.' : ' — looking great.');
}

function render() {
  const list = $('#vault-list');
  const q = query.trim().toLowerCase();
  const shown = entries.filter(e => !q || e.name.toLowerCase().includes(q) || (e.user || '').toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
  list.innerHTML = shown.map(e => {
    const s = strengthOf(e.pass);
    const vis = revealed.has(e.id);
    return `<div class="entry" data-id="${e.id}">
      <div class="avatar w-12 h-12 text-lg" data-av></div>
      <div class="entry-info">
        <div class="font-semibold truncate">${esc(e.name)}</div>
        <div class="text-xs muted truncate">${esc(e.user || domainFor(e.name, e.url) || '')}</div>
      </div>
      <div class="mono text-sm px-3 py-2 rounded-full truncate max-w-[11rem]" style="background:var(--surface2);border:1px solid var(--border)">${vis ? esc(e.pass) : '•'.repeat(Math.min(10, Math.max(6, e.pass.length)))}</div>
      <div class="entry-actions">
        <span class="self-center mr-1 w-2.5 h-2.5 rounded-full" title="${S_LABEL[s]}" style="background:${S_COLOR[s]}"></span>
        <button class="icon-btn sm" data-act="eye" title="${vis ? 'Hide' : 'Show'}"><i data-lucide="${vis ? 'eye-off' : 'eye'}" class="w-4 h-4"></i></button>
        <button class="icon-btn sm" data-act="copy" title="Copy password"><i data-lucide="copy" class="w-4 h-4"></i></button>
        <button class="icon-btn sm" data-act="edit" title="Edit"><i data-lucide="pencil" class="w-4 h-4"></i></button>
        <button class="icon-btn sm danger" data-act="del" title="Delete"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
      </div>
    </div>`;
  }).join('');
  $$('.entry', list).forEach(row => {
    const e = entries.find(x => x.id === row.dataset.id);
    paintAvatar($('[data-av]', row), e.name, e.url);
  });
  const empty = $('#vault-empty');
  empty.classList.toggle('hidden', shown.length > 0);
  $('#empty-title').textContent = entries.length && !shown.length ? 'No matches' : 'No passwords yet';
  updateHealth();
  refreshIcons();
}

/* ---------- modal ---------- */
function setStrengthUI(p) {
  const s = p ? strengthOf(p) : 0;
  $$('#f-strength i').forEach((d, i) => d.style.background = i < s ? S_COLOR[s] : 'var(--border)');
  $('#f-strength-label').textContent = s ? S_LABEL[s] : '';
}
function updatePreview() {
  paintAvatar($('#preview-logo'), $('#f-name').value, $('#f-url').value);
  if (!$('#f-name').value.trim()) { $('#preview-logo').style.background = 'var(--surface2)'; $('#preview-logo').innerHTML = '<i data-lucide="globe" class="w-6 h-6 muted"></i>'; refreshIcons(); }
}
let previewTimer;
function openModal(id) {
  editingId = id || null;
  const e = entries.find(x => x.id === id);
  $('#modal-title').textContent = e ? 'Edit password' : 'Add password';
  $('#f-name').value = e?.name || '';
  $('#f-url').value = e?.url || '';
  $('#f-user').value = e?.user || '';
  $('#f-pass').value = e?.pass || '';
  $('#f-pass').type = 'password';
  setStrengthUI(e?.pass);
  updatePreview();
  $('#entry-modal').classList.remove('hidden');
  setTimeout(() => $('#f-name').focus(), 50);
}
function closeModal() { $('#entry-modal').classList.add('hidden'); }

export function initVault() {
  $('#btn-add').onclick = () => openModal();
  $('#modal-close').onclick = closeModal;
  $('#modal-cancel').onclick = closeModal;
  $('#entry-modal').addEventListener('mousedown', e => { if (e.target.id === 'entry-modal') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  $('#search').oninput = e => { query = e.target.value; render(); };
  const lazyPreview = () => { clearTimeout(previewTimer); previewTimer = setTimeout(updatePreview, 400); };
  $('#f-name').oninput = lazyPreview;
  $('#f-url').oninput = lazyPreview;
  $('#f-pass').oninput = e => setStrengthUI(e.target.value);
  $('#f-eye').onclick = () => { const p = $('#f-pass'); p.type = p.type === 'password' ? 'text' : 'password'; };
  $('#gen-len').oninput = e => $('#gen-len-val').textContent = e.target.value;
  $('#f-gen').onclick = () => {
    const p = generatePassword(+$('#gen-len').value, $('#gen-sym').checked);
    $('#f-pass').value = p; $('#f-pass').type = 'text'; setStrengthUI(p);
  };
  $('#entry-form').onsubmit = async ev => {
    ev.preventDefault();
    const name = $('#f-name').value.trim();
    const pass = $('#f-pass').value;
    if (!name || !pass) return;
    const data = { name, url: $('#f-url').value.trim(), user: $('#f-user').value.trim(), pass };
    if (editingId) {
      const i = entries.findIndex(x => x.id === editingId);
      entries[i] = { ...entries[i], ...data };
    } else {
      entries.push({ id: crypto.randomUUID(), created: Date.now(), ...data });
    }
    closeModal(); render();
    await save();
    toast(editingId ? 'Updated' : 'Saved to vault');
  };
  $('#vault-list').addEventListener('click', async ev => {
    const btn = ev.target.closest('[data-act]');
    if (!btn) return;
    const id = btn.closest('.entry').dataset.id;
    const e = entries.find(x => x.id === id);
    const act = btn.dataset.act;
    if (act === 'eye') { revealed.has(id) ? revealed.delete(id) : revealed.add(id); render(); }
    else if (act === 'copy') {
      try { await navigator.clipboard.writeText(e.pass); toast('Password copied'); } catch { toast('Copy not allowed here'); }
    }
    else if (act === 'edit') openModal(id);
    else if (act === 'del') {
      if (confirm(`Delete "${e.name}"?`)) { entries = entries.filter(x => x.id !== id); revealed.delete(id); render(); await save(); toast('Deleted'); }
    }
  });
}

export async function showVault(signedIn) {
  $('#vault-locked').classList.toggle('hidden', signedIn);
  $('#vault-main').classList.toggle('hidden', !signedIn);
  if (signedIn) { await load(); render(); }
  else { entries = []; revealed.clear(); }
}
