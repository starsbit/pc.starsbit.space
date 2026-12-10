// The calendar is local to the visitor, just like the desktop clock.
export function isWatanagashi(date = new Date()) {
  return date.getMonth() === 5;
}

export function seasonalClock(date, random = Math.random) {
  const glitch = isWatanagashi(date) && random() < 0.035;
  const displayed = new Date(date);
  if (glitch) displayed.setFullYear(1983);
  return { displayed, glitch };
}

export function syncWatanagashi(date = new Date()) {
  document.getElementById('xp-desktop')?.classList.toggle('watanagashi', isWatanagashi(date));
}

export function showOyashiro() {
  if (document.querySelector('.egg-oyashiro')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'egg-oyashiro';
  dialog.setAttribute('aria-label', 'Oyashiro-sama');
  const title = document.createElement('h2');
  title.textContent = '嘘だ！';
  const text = document.createElement('p');
  text.textContent = 'You hear footsteps. One more than your own. June, 1983 — Hinamizawa.';
  const exit = document.createElement('button');
  exit.type = 'button';
  exit.textContent = 'Return to Hinamizawa (Esc)';
  exit.addEventListener('click', () => dialog.close());
  dialog.append(title, text, exit);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  exit.focus();
}
