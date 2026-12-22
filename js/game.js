import { $, pref } from './util.js';

/* Orb Pop — tap each orb just as its ring closes in on it. */
const canvas = $('#game-canvas');
const ctx = canvas.getContext('2d');
let W = 300, H = 400, dpr = 1;
let running = false, raf = 0, last = 0;
let orbs = [], bursts = [], floats = [];
let score = 0, combo = 1, lives = 3, spawnT = 0, elapsed = 0;
let best = pref.get('best', 0);

const COLS = ['#34d399', '#60a5fa', '#f472b6', '#fbbf24', '#a78bfa'];

function resize() {
  const r = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function hud() {
  $('#g-score').textContent = score;
  $('#g-combo').textContent = 'x' + combo;
  $('#g-lives').textContent = lives;
  $('#g-best').textContent = best;
}

function spawn() {
  const r = 26 + Math.random() * 10;
  const life = Math.max(0.9, 1.9 - elapsed * 0.012);
  orbs.push({
    x: r + 10 + Math.random() * (W - 2 * r - 20),
    y: r + 10 + Math.random() * (H - 2 * r - 20),
    r, t: 0, life, c: COLS[Math.floor(Math.random() * COLS.length)], dead: false
  });
}

function burst(x, y, c) {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 120;
    bursts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, c });
  }
}
function floatText(x, y, text, c) { floats.push({ x, y, text, c, t: 0 }); }

function miss(o) {
  lives--; combo = 1;
  floatText(o.x, o.y, 'miss', '#f87171');
  burst(o.x, o.y, '#f87171');
  hud();
  if (lives <= 0) end();
}

function hit(o) {
  // timing: ring radius vs orb radius
  const ringR = o.r + (1 - o.t / o.life) * 70;
  const diff = Math.abs(ringR - o.r);
  let pts, label;
  if (diff < 9) { pts = 30; label = 'perfect'; combo++; }
  else if (diff < 26) { pts = 15; label = 'good'; combo++; }
  else { pts = 5; label = 'early'; combo = 1; }
  const gain = pts * Math.min(combo, 10);
  score += gain;
  o.dead = true;
  burst(o.x, o.y, o.c);
  floatText(o.x, o.y - o.r - 6, `${label} +${gain}`, o.c);
  hud();
}

function onPointer(e) {
  if (!running) return;
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  let target = null, bd = 1e9;
  for (const o of orbs) {
    if (o.dead) continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d <= o.r + 12 && d < bd) { bd = d; target = o; }
  }
  if (target) hit(target);
  else { combo = 1; hud(); floatText(x, y, 'x', '#8a9bad'); }
}

function frame(ts) {
  if (!running) return;
  const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
  last = ts; elapsed += dt;
  spawnT -= dt;
  if (spawnT <= 0) { spawn(); spawnT = Math.max(0.35, 1.05 - elapsed * 0.01) * (0.8 + Math.random() * 0.5); }

  for (const o of orbs) {
    o.t += dt;
    if (!o.dead && o.t >= o.life) { o.dead = true; miss(o); }
  }
  orbs = orbs.filter(o => !o.dead);
  bursts.forEach(b => { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.96; b.vy *= 0.96; });
  bursts = bursts.filter(b => b.t < 0.6);
  floats.forEach(f => { f.t += dt; f.y -= 26 * dt; });
  floats = floats.filter(f => f.t < 0.9);

  draw();
  raf = requestAnimationFrame(frame);
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  // faint concentric backdrop
  ctx.strokeStyle = 'rgba(35,50,67,.7)'; ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(W / 2, H / 2, i * Math.min(W, H) * 0.14, 0, 7); ctx.stroke(); }

  for (const o of orbs) {
    const p = o.t / o.life;
    const appear = Math.min(1, o.t / 0.15);
    ctx.globalAlpha = appear;
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (0.7 + 0.3 * appear), 0, 7);
    ctx.fillStyle = o.c; ctx.fill();
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.4, 0, 7);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
    const ringR = o.r + (1 - p) * 70;
    ctx.beginPath(); ctx.arc(o.x, o.y, ringR, 0, 7);
    ctx.lineWidth = 3; ctx.strokeStyle = o.c; ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const b of bursts) {
    ctx.globalAlpha = 1 - b.t / 0.6;
    ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, 7); ctx.fillStyle = b.c; ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = '700 14px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
  for (const f of floats) {
    ctx.globalAlpha = 1 - f.t / 0.9; ctx.fillStyle = f.c; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function start() {
  resize();
  orbs = []; bursts = []; floats = [];
  score = 0; combo = 1; lives = 3; elapsed = 0; spawnT = 0.3;
  hud();
  $('#game-overlay').classList.add('hidden');
  running = true; last = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

function end() {
  running = false;
  cancelAnimationFrame(raf);
  const isBest = score > best;
  if (isBest) { best = score; pref.set('best', best); }
  hud();
  draw();
  $('#go-title').textContent = isBest && score > 0 ? 'New best!' : 'Game over';
  $('#go-text').textContent = `You scored ${score}.`;
  $('#go-hint').textContent = `Best: ${best}`;
  $('#start-label').textContent = 'Play again';
  $('#game-overlay').classList.remove('hidden');
}

export function stopGame() {
  if (running) { running = false; cancelAnimationFrame(raf); $('#game-overlay').classList.remove('hidden'); $('#go-title').textContent = 'Paused'; $('#go-text').textContent = 'Your run was paused when you left.'; $('#start-label').textContent = 'New game'; }
}

export function initGame() {
  hud();
  $('#btn-start').onclick = start;
  canvas.addEventListener('pointerdown', onPointer);
  window.addEventListener('resize', () => { if (!$('#tab-game').classList.contains('hidden')) { resize(); if (!running) draw(); } });
}
export function onGameShown() { resize(); draw(); }
