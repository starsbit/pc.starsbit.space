// Authentic Windows XP Notepad hosting about.txt
import { playClick } from '../sound.js';
import { recordPageVisit } from '../visits.js';

export function createMenu(label, items) {
  const wrap = document.createElement('div');
  wrap.className = 'xp-menu-wrap';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'xp-menu-trigger';
  trigger.textContent = label;

  const drop = document.createElement('div');
  drop.className = 'xp-menu-dropdown';

  for (const item of items) {
    if (item === 'sep') {
      const sep = document.createElement('div');
      sep.className = 'xp-menu-sep';
      drop.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'xp-menu-item';
    if (item.checked) btn.classList.add('checked');
    const lbl = document.createElement('span');
    lbl.textContent = item.label;
    btn.appendChild(lbl);
    if (item.shortcut) {
      const sc = document.createElement('span');
      sc.textContent = item.shortcut;
      sc.style.opacity = '0.7';
      btn.appendChild(sc);
    }
    btn.addEventListener('click', () => {
      wrap.classList.remove('open');
      playClick();
      item.action(btn);
    });
    drop.appendChild(btn);
  }

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasOpen = wrap.classList.contains('open');
    document.querySelectorAll('.xp-menu-wrap.open').forEach((m) => m.classList.remove('open'));
    if (!wasOpen) wrap.classList.add('open');
  });

  wrap.append(trigger, drop);
  return wrap;
}

export function createNotepadApp() {
  return {
    title: 'about.txt - Notepad',
    taskTitle: 'about.txt - Notepad',
    icon: 'assets/icons/xp/327(16x16).png',
    width: 530,
    height: 430,
    minWidth: 320,
    minHeight: 240,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'notepad-app';

      let wordWrap = true;
      let largeFont = false;
      let originalText = '';

      const textarea = document.createElement('textarea');
      textarea.className = 'notepad-textarea';
      textarea.spellcheck = false;
      textarea.setAttribute('aria-label', 'about.txt contents');
      textarea.value = 'Loading about.txt...';
      textarea.readOnly = true;

      const status = document.createElement('div');
      status.className = 'xp-statusbar';
      const statusLeft = document.createElement('span');
      statusLeft.textContent = 'C:\\Documents and Settings\\starsbit\\Desktop\\about.txt';
      const statusPos = document.createElement('span');
      statusPos.className = 'xp-statusbar-pane';
      statusPos.textContent = 'Ln 1, Col 1';
      status.append(statusLeft, statusPos);

      function updateCursorStatus() {
        const pos = textarea.selectionStart || 0;
        const before = textarea.value.slice(0, pos);
        const lines = before.split('\n');
        const ln = lines.length;
        const col = lines[lines.length - 1].length + 1;
        statusPos.textContent = `Ln ${ln}, Col ${col}`;
      }

      function downloadTxt() {
        const blob = new Blob([textarea.value], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'about.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      function insertTimeDate() {
        const stamp = new Date().toLocaleString();
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        textarea.setRangeText(stamp, start, end, 'end');
        updateCursorStatus();
      }

      const menubar = document.createElement('div');
      menubar.className = 'xp-menubar';

      menubar.append(
        createMenu('File', [
          {
            label: 'Reload about.txt',
            action: () => {
              textarea.value = originalText;
              updateCursorStatus();
            },
          },
          { label: 'Save Copy As...', shortcut: 'Ctrl+S', action: downloadTxt },
          'sep',
          { label: 'Exit', action: () => ctx.close() },
        ]),
        createMenu('Edit', [
          { label: 'Select All', shortcut: 'Ctrl+A', action: () => textarea.select() },
          { label: 'Time/Date', shortcut: 'F5', action: insertTimeDate },
        ]),
        createMenu('Format', [
          {
            label: 'Word Wrap',
            checked: true,
            action: (btn) => {
              wordWrap = !wordWrap;
              textarea.classList.toggle('nowrap', !wordWrap);
              btn.classList.toggle('checked', wordWrap);
            },
          },
          {
            label: 'Larger Font',
            checked: false,
            action: (btn) => {
              largeFont = !largeFont;
              textarea.classList.toggle('font-large', largeFont);
              btn.classList.toggle('checked', largeFont);
            },
          },
        ]),
        createMenu('Help', [
          {
            label: 'Open Guestbook',
            action: () => ctx.wm.openApp('guestbook'),
          },
          {
            label: 'About This PC',
            action: () => ctx.wm.openApp('system'),
          },
        ]),
      );

      textarea.addEventListener('keyup', updateCursorStatus);
      textarea.addEventListener('click', updateCursorStatus);
      textarea.addEventListener('keydown', (e) => {
        if (e.key === 'F5') {
          e.preventDefault();
          insertTimeDate();
        }
      });

      root.append(menubar, textarea, status);
      container.appendChild(root);

      Promise.all([
        fetch('content/about.txt')
          .then((r) => (r.ok ? r.text() : Promise.reject(new Error('Failed to load about.txt')))),
        recordPageVisit(),
      ])
        .then(([txt, visits]) => {
          const count = visits === null ? 'unavailable' : String(visits).padStart(6, '0');
          originalText = txt.replace('{{VISIT_COUNT}}', count);
          textarea.value = originalText;
          textarea.readOnly = false;
          updateCursorStatus();
        })
        .catch(() => {
          originalText = "Hi! I'm starsbit. Welcome to starsbit.moe!";
          textarea.value = originalText;
          textarea.readOnly = false;
        });

      return {
        onFocus: () => updateCursorStatus(),
      };
    },
  };
}
