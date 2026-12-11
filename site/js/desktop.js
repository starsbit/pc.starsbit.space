// Windows XP Desktop Icon Grid, Rubber-Band Marquee Selection, and Context Menu.
import { playClick } from './sound.js';

const INITIAL_ICONS = [
  { id: 'clippy-help', label: 'Clippy Help', icon: 'assets/icons/xp/info-32.png', app: 'assistant' },
  { id: 'my-computer', label: 'My Computer', icon: 'assets/icons/xp/my-computer.png', app: 'system' },
  { id: 'about-txt', label: 'about.txt', icon: 'assets/icons/xp/327(32x32).png', app: 'notepad' },
  { id: 'ie', label: 'Internet Explorer', icon: 'assets/icons/xp/ie-e.png', app: 'guestbook' },
  { id: 'outlook', label: 'Outlook Express', icon: 'assets/icons/xp/mail.png', app: 'blog' },
  { id: 'drawing-wall', label: 'Drawing Wall', icon: 'assets/icons/xp/289(32x32).png', app: 'drawing-wall' },
  { id: 'pictures', label: 'My Pictures', icon: 'assets/icons/xp/289(32x32).png', app: 'gallery' },
  { id: 'wmp', label: 'Windows Media Player', icon: 'assets/icons/xp/846(32x32).png', app: 'music' },
  { id: 'paint', label: 'Paint', icon: 'assets/icons/xp/680(32x32).png', app: 'paint' },
  { id: 'display', label: 'Display Properties', icon: 'assets/icons/xp/display.png', app: 'display' },
  {
    id: 'bardle',
    label: 'Bardle',
    icon: 'assets/icons/games/bardle.png',
    app: 'bardle',
    description: 'Daily Blue Archive student guessing game',
  },
  {
    id: 'aniranker',
    label: 'AniRanker',
    icon: 'assets/icons/games/aniranker.png',
    app: 'aniranker',
    description: 'Rank your anime head to head',
  },
  {
    id: 'starsbit-moe',
    label: 'starsbit.moe',
    icon: 'assets/icons/xp/309(32x32).png',
    url: 'https://starsbit.moe/',
    shortcut: true,
  },
  {
    id: 'zukan',
    label: 'zukan.starsbit.moe',
    icon: 'assets/icons/xp/299(32x32).png',
    url: 'https://zukan.starsbit.moe/',
    shortcut: true,
  },
  {
    id: 'higurashi',
    label: 'higurashi.moe',
    icon: 'assets/icons/xp/299(32x32).png',
    url: 'https://higurashi.moe/',
    description: 'When They Cry reading and watching order guide',
    shortcut: true,
  },
];

function rectsIntersect(a, b) {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

export function initDesktop(wm) {
  const desktopEl = document.getElementById('xp-desktop');
  const iconsEl = document.getElementById('desktop-icons');
  const marqueeEl = document.getElementById('selection-marquee');
  const ctxMenuEl = document.getElementById('desktop-context-menu');

  let icons = [...INITIAL_ICONS];
  const selectedIds = new Set();
  const iconButtons = new Map();

  function launchIcon(item) {
    if (item.app) {
      wm.openApp(item.app);
    } else if (item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    }
  }

  function syncSelection() {
    for (const [id, btn] of iconButtons.entries()) {
      btn.classList.toggle('selected', selectedIds.has(id));
    }
  }

  function renderIcons() {
    iconsEl.replaceChildren();
    iconButtons.clear();

    for (const item of icons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'desktop-icon';
      btn.dataset.iconId = item.id;
      if (item.description) btn.title = item.description;
      btn.setAttribute('role', 'listitem');

      const wrap = document.createElement('span');
      wrap.className = 'desktop-icon-img-wrap';

      const img = document.createElement('img');
      img.className = 'desktop-icon-img';
      img.src = item.icon;
      img.alt = '';
      img.width = 32;
      img.height = 32;
      img.draggable = false;
      wrap.appendChild(img);

      if (item.shortcut) {
        const badge = document.createElement('img');
        badge.className = 'shortcut-badge';
        badge.src = 'assets/icons/xp/shortcut-overlay.png';
        badge.alt = '';
        badge.width = 16;
        badge.height = 16;
        badge.draggable = false;
        wrap.appendChild(badge);
      }

      const label = document.createElement('span');
      label.className = 'desktop-icon-label';
      label.textContent = item.label;

      btn.append(wrap, label);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        hideContextMenu();
        const isNarrowOrTouch = window.innerWidth <= 780 || e.pointerType === 'touch';
        if (isNarrowOrTouch) {
          selectedIds.clear();
          selectedIds.add(item.id);
          syncSelection();
          playClick();
          launchIcon(item);
          return;
        }
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
          selectedIds.clear();
        }
        selectedIds.add(item.id);
        syncSelection();
      });

      btn.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (window.innerWidth <= 780) return;
        playClick();
        launchIcon(item);
      });

      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          playClick();
          launchIcon(item);
        }
      });

      iconButtons.set(item.id, btn);
      iconsEl.appendChild(btn);
    }
    syncSelection();
  }

  function hideContextMenu() {
    if (ctxMenuEl) ctxMenuEl.hidden = true;
  }

  function showContextMenu(clientX, clientY) {
    if (!ctxMenuEl) return;
    ctxMenuEl.hidden = false;
    const menuW = ctxMenuEl.offsetWidth || 195;
    const menuH = ctxMenuEl.offsetHeight || 200;
    const maxX = Math.max(4, window.innerWidth - menuW - 4);
    const maxY = Math.max(4, window.innerHeight - 34 - menuH);
    ctxMenuEl.style.left = `${Math.min(clientX, maxX)}px`;
    ctxMenuEl.style.top = `${Math.min(clientY, maxY)}px`;
  }

  // Rubber-band marquee drag on empty desktop
  desktopEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.xp-window') || e.target.closest('.desktop-icon')) return;
    hideContextMenu();

    if (!e.ctrlKey && !e.metaKey) {
      selectedIds.clear();
      syncSelection();
    }

    if (window.innerWidth <= 780) return;

    const dRect = desktopEl.getBoundingClientRect();
    const startX = e.clientX - dRect.left;
    const startY = e.clientY - dRect.top;
    let moved = false;

    const onMove = (ev) => {
      const curX = Math.max(0, Math.min(dRect.width, ev.clientX - dRect.left));
      const curY = Math.max(0, Math.min(dRect.height, ev.clientY - dRect.top));
      const left = Math.min(startX, curX);
      const top = Math.min(startY, curY);
      const width = Math.abs(curX - startX);
      const height = Math.abs(curY - startY);

      if (!moved && (width > 4 || height > 4)) {
        moved = true;
        marqueeEl.hidden = false;
      }
      if (!moved) return;

      marqueeEl.style.left = `${Math.round(left)}px`;
      marqueeEl.style.top = `${Math.round(top)}px`;
      marqueeEl.style.width = `${Math.round(width)}px`;
      marqueeEl.style.height = `${Math.round(height)}px`;

      const mBox = {
        left: dRect.left + left,
        top: dRect.top + top,
        right: dRect.left + left + width,
        bottom: dRect.top + top + height,
      };
      selectedIds.clear();
      for (const [id, btn] of iconButtons.entries()) {
        if (rectsIntersect(mBox, btn.getBoundingClientRect())) {
          selectedIds.add(id);
        }
      }
      syncSelection();
    };

    const onUp = () => {
      marqueeEl.hidden = true;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  // Desktop context menu
  desktopEl.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.xp-window')) return;
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY);
  });

  if (ctxMenuEl) {
    ctxMenuEl.addEventListener('click', (e) => {
      const item = e.target.closest('.ctx-item');
      if (!item) return;
      const action = item.dataset.action;
      hideContextMenu();
      playClick();

      if (action === 'arrange') {
        icons.sort((a, b) => a.label.localeCompare(b.label));
        renderIcons();
      } else if (action === 'refresh') {
        desktopEl.classList.add('refreshing');
        setTimeout(() => desktopEl.classList.remove('refreshing'), 110);
      } else if (action === 'open-about') {
        wm.openApp('notepad');
      } else if (action === 'open-guestbook') {
        wm.openApp('guestbook');
      } else if (action === 'open-paint') {
        wm.openApp('paint');
      } else if (action === 'open-system') {
        wm.openApp('system');
      } else if (action === 'open-display') {
        wm.openApp('display');
      }
    });
  }

  document.addEventListener('pointerdown', (e) => {
    if (ctxMenuEl && !ctxMenuEl.hidden && !e.target.closest('#desktop-context-menu')) {
      hideContextMenu();
    }
  });

  renderIcons();

  return {
    hideContextMenu,
  };
}
