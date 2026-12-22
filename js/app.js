import { $, $$, refreshIcons, pref } from './util.js';
import { initVault, showVault } from './vault.js';
import { initClock } from './clock.js';
import { initGame, onGameShown, stopGame } from './game.js';

function showTab(name) {
  $$('[id^="tab-"]').forEach(s => s.classList.toggle('hidden', s.id !== 'tab-' + name));
  $$('.dock button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  pref.set('tab', name);
  if (name === 'game') onGameShown(); else stopGame();
  window.scrollTo({ top: 0 });
}

async function refreshAuth() {
  let signed = false;
  try { signed = puter.auth.isSignedIn(); } catch {}
  const box = $('#user-box');
  box.classList.toggle('hidden', !signed);
  box.classList.toggle('flex', signed);
  if (signed) {
    try {
      const u = await puter.auth.getUser();
      $('#user-initial').textContent = (u.username || 'U').charAt(0);
      $('#user-initial').title = u.username || '';
    } catch {}
  }
  await showVault(signed);
}

function boot() {
  initVault();
  initClock();
  initGame();
  $$('.dock button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  $('#mini-clock').onclick = () => showTab('clock');
  $('#btn-signin').onclick = async () => {
    try { await puter.auth.signIn(); await refreshAuth(); } catch (e) { /* cancelled */ }
  };
  $('#btn-signout').onclick = async () => {
    try { await puter.auth.signOut(); } catch {}
    await refreshAuth();
  };
  refreshIcons();
  showTab(pref.get('tab', 'vault'));
  refreshAuth();
}

if (typeof puter === 'undefined') {
  window.addEventListener('load', boot);
} else boot();
