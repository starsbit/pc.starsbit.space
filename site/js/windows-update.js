// A pretend installation: only the last viewed deployment is saved locally.
import { playBalloon } from './sound.js';

const INSTALLED_KEY = 'xp-installed-update';
const REMINDED_KEY = 'xp-update-reminded';
const DAY = 24 * 60 * 60 * 1000;
function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key, value) { try { localStorage.setItem(key, value); } catch { /* Storage is optional. */ } }

export function initWindowsUpdate(wm) {
  let release = null;
  let balloon = null;
  wm.registerApp('windows-update', {
    title: 'Windows Update', taskTitle: 'Windows Update',
    icon: 'assets/icons/xp/my-computer.png', width: 530, height: 420,
    minWidth: 280, minHeight: 280,
    mount(container) {
      balloon?.remove();
      const root = document.createElement('div');
      root.className = 'egg-update';
      const heading = document.createElement('h2');
      heading.textContent = 'Keep your nostalgia up to date';
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      const list = document.createElement('ul');
      list.className = 'egg-update-changelog';
      const progress = document.createElement('progress');
      progress.max = 100;
      progress.value = 0;
      progress.hidden = true;
      progress.setAttribute('aria-label', 'Pretend update installation');
      const install = document.createElement('button');
      install.type = 'button';
      install.textContent = 'Install updates';
      install.disabled = true;
      const notice = document.createElement('small');
      notice.textContent = 'A simulated Windows Update. These changes are already live on this website.';
      root.append(heading, status, list, progress, install, notice);
      container.append(root);
      let timer = null;
      let closed = false;
      getRelease().then((data) => {
        if (closed) return;
        for (const commit of data.commits) {
          const li = document.createElement('li');
          li.textContent = `${commit.id.slice(0, 7)} · ${commit.date} — ${commit.subject}`;
          list.append(li);
        }
        status.textContent = data.commits.length ? 'Important updates are available.' : 'No updates to display yet.';
        install.disabled = !data.commits.length;
        if (read(INSTALLED_KEY) === data.version && data.version) {
          status.textContent = 'Your nostalgia is up to date. Recent changes:';
          install.disabled = true;
        }
      }).catch(() => { if (!closed) status.textContent = 'Windows Update is unavailable. Close this window and try again later.'; });
      install.addEventListener('click', () => {
        install.disabled = true;
        progress.hidden = false;
        status.textContent = 'Installing nostalgia…';
        timer = setInterval(() => {
          progress.value = Math.min(100, progress.value + 10);
          if (progress.value < 100) return;
          clearInterval(timer);
          save(INSTALLED_KEY, release.version);
          status.textContent = 'Installation complete. No restart required. Somehow.';
          install.textContent = 'Up to date';
        }, 350);
      });
      return { onClose() { closed = true; clearInterval(timer); } };
    },
  });

  async function getRelease() {
    if (release) return release;
    const response = await fetch('/api/updates');
    if (!response.ok) throw new Error('Update service unavailable');
    const data = await response.json();
    if (!Array.isArray(data.commits) || typeof data.version !== 'string') throw new Error('Invalid release');
    release = data;
    return release;
  }

  // Check at a random point after two to five minutes; at most one reminder per day.
  setTimeout(async () => {
    if (document.hidden || document.querySelector('dialog[open], #xp-screensaver:not([hidden]), #xp-logoff-overlay:not([hidden]), #xp-poweroff-screen:not([hidden])')) return;
    const reminded = Number(read(REMINDED_KEY) || 0);
    if (Date.now() - reminded < DAY) return;
    try {
      const data = await getRelease();
      if (!data.commits.length || read(INSTALLED_KEY) === data.version) return;
      balloon = document.createElement('aside');
      balloon.className = 'egg-update-balloon';
      balloon.setAttribute('aria-label', 'Windows Update notification');
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'Important updates are available';
      open.addEventListener('click', () => wm.openApp('windows-update'));
      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.textContent = '×';
      dismiss.setAttribute('aria-label', 'Dismiss update notification');
      dismiss.addEventListener('click', () => balloon.remove());
      balloon.append(open, dismiss);
      document.body.append(balloon);
      save(REMINDED_KEY, String(Date.now()));
      playBalloon();
      setTimeout(() => balloon?.remove(), 20000);
    } catch { /* A failed check should never interrupt the desktop. */ }
  }, 120000 + Math.random() * 180000);
}
