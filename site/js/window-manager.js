// Authentic Windows XP Window Manager (drag, 8-dir resize, focus, minimize, maximize, taskbar sync).
import { playClick, playMinimize, playOpen } from './sound.js';

const RESIZE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

function createGlyphSpan(className) {
  const span = document.createElement('span');
  span.className = className;
  span.setAttribute('aria-hidden', 'true');
  return span;
}

export class WindowManager {
  constructor(layerEl, taskbarEl) {
    this.layerEl = layerEl;
    this.taskbarEl = taskbarEl;
    this.windows = new Map();
    this.apps = new Map();
    this.zCounter = 20;
    this.activeId = null;
    this.cascadeOffset = 0;

    document.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.xp-menu-wrap')) {
        document.querySelectorAll('.xp-menu-wrap.open').forEach((m) => m.classList.remove('open'));
      }
    });
  }

  registerApp(id, definition) {
    this.apps.set(id, definition);
  }

  openApp(id, params = {}) {
    // Desktop companions and other windowless actions use the same launch routes.
    const launcher = this.apps.get(id)?.launch;
    if (typeof launcher === 'function') return launcher(params);

    const existing = this.windows.get(id);
    if (existing) {
      if (existing.minimized) this.restoreFromMinimize(id);
      this.focusWindow(id);
      if (typeof existing.api?.onReopen === 'function') {
        existing.api.onReopen(params);
      }
      return existing;
    }

    const def = this.apps.get(id);
    if (!def) {
      console.warn(`Unknown app id: ${id}`);
      return null;
    }

    if (!params.silent) playOpen();

    const winEl = document.createElement('section');
    winEl.className = 'xp-window';
    if (def.resizable === false) winEl.classList.add('no-resize');
    winEl.dataset.windowId = id;
    winEl.setAttribute('role', 'dialog');
    winEl.setAttribute('aria-label', def.title);

    const desktopRect = this.layerEl.getBoundingClientRect();
    const maxW = Math.max(320, desktopRect.width - 24);
    const maxH = Math.max(240, desktopRect.height - 24);
    const width = Math.min(def.width || 640, maxW);
    const height = Math.min(def.height || 460, maxH);

    let left;
    let top;
    if (typeof params.left === 'number' && typeof params.top === 'number') {
      left = Math.max(8, Math.min(params.left, Math.max(8, desktopRect.width - width - 8)));
      top = Math.max(8, Math.min(params.top, Math.max(8, desktopRect.height - height - 8)));
    } else if (typeof def.defaultLeft === 'number' && typeof def.defaultTop === 'number') {
      left = Math.max(8, Math.min(def.defaultLeft, Math.max(8, desktopRect.width - width - 8)));
      top = Math.max(8, Math.min(def.defaultTop, Math.max(8, desktopRect.height - height - 8)));
    } else {
      const step = (this.cascadeOffset++ % 7) * 26;
      left = Math.max(14, Math.min(110 + step, Math.max(14, desktopRect.width - width - 16)));
      top = Math.max(14, Math.min(36 + step, Math.max(14, desktopRect.height - height - 16)));
    }

    winEl.style.left = `${Math.round(left)}px`;
    winEl.style.top = `${Math.round(top)}px`;
    winEl.style.width = `${Math.round(width)}px`;
    winEl.style.height = `${Math.round(height)}px`;

    // Titlebar
    const titlebar = document.createElement('header');
    titlebar.className = 'xp-titlebar';

    const iconImg = document.createElement('img');
    iconImg.className = 'xp-titlebar-icon';
    iconImg.src = def.icon;
    iconImg.alt = '';
    iconImg.width = 16;
    iconImg.height = 16;

    const titleText = document.createElement('span');
    titleText.className = 'xp-titlebar-text';
    titleText.textContent = def.title;

    const controls = document.createElement('div');
    controls.className = 'xp-titlebar-controls';

    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.className = 'xp-win-btn';
    minBtn.title = 'Minimize';
    minBtn.setAttribute('aria-label', `Minimize ${def.title}`);
    minBtn.appendChild(createGlyphSpan('xp-glyph-min'));

    const maxBtn = document.createElement('button');
    maxBtn.type = 'button';
    maxBtn.className = 'xp-win-btn';
    maxBtn.title = 'Maximize';
    maxBtn.setAttribute('aria-label', `Maximize ${def.title}`);
    maxBtn.appendChild(createGlyphSpan('xp-glyph-max'));

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'xp-win-btn xp-win-btn-close';
    closeBtn.title = 'Close';
    closeBtn.setAttribute('aria-label', `Close ${def.title}`);
    closeBtn.appendChild(createGlyphSpan('xp-glyph-close'));

    controls.appendChild(minBtn);
    if (def.resizable !== false) controls.appendChild(maxBtn);
    controls.appendChild(closeBtn);

    titlebar.append(iconImg, titleText, controls);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'xp-window-body';

    winEl.append(titlebar, bodyEl);

    if (def.resizable !== false) {
      for (const dir of RESIZE_DIRS) {
        const handle = document.createElement('span');
        handle.className = `xp-resize ${dir}`;
        handle.dataset.dir = dir;
        winEl.appendChild(handle);
        this._bindResize(handle, winEl, id, def.minWidth || 300, def.minHeight || 210);
      }
    }

    // Taskbar button
    const taskBtn = document.createElement('button');
    taskBtn.type = 'button';
    taskBtn.className = 'taskbar-btn';
    taskBtn.setAttribute('role', 'tab');
    const tbIcon = document.createElement('img');
    tbIcon.src = def.icon;
    tbIcon.alt = '';
    const tbLabel = document.createElement('span');
    tbLabel.className = 'taskbar-btn-label';
    tbLabel.textContent = def.taskTitle || def.title;
    taskBtn.append(tbIcon, tbLabel);
    this.taskbarEl.appendChild(taskBtn);

    const record = {
      id,
      def,
      el: winEl,
      bodyEl,
      titleText,
      taskBtn,
      tbLabel,
      minimized: false,
      maximized: false,
      prevBounds: null,
      api: null,
    };
    this.windows.set(id, record);
    this.layerEl.appendChild(winEl);

    // Events
    winEl.addEventListener('pointerdown', () => this.focusWindow(id));

    minBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.minimizeWindow(id);
    });

    maxBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playClick();
      this.toggleMaximize(id);
    });

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playClick();
      this.closeWindow(id);
    });

    titlebar.addEventListener('dblclick', (e) => {
      if (e.target.closest('.xp-titlebar-controls')) return;
      if (def.resizable !== false) this.toggleMaximize(id);
    });

    taskBtn.addEventListener('click', () => {
      if (record.minimized) {
        this.restoreFromMinimize(id);
        this.focusWindow(id);
      } else if (this.activeId === id) {
        this.minimizeWindow(id);
      } else {
        playClick();
        this.focusWindow(id);
      }
    });

    this._bindDrag(titlebar, winEl, id);

    // Mount app content
    const ctx = {
      id,
      wm: this,
      params,
      setTitle: (newTitle, taskTitle) => {
        titleText.textContent = newTitle;
        tbLabel.textContent = taskTitle || newTitle;
        winEl.setAttribute('aria-label', newTitle);
      },
      close: () => this.closeWindow(id),
    };
    record.api = def.mount(bodyEl, ctx) || {};

    this.focusWindow(id);
    return record;
  }

  focusWindow(id) {
    const rec = this.windows.get(id);
    if (!rec || rec.minimized) return;
    this.activeId = id;
    rec.el.style.zIndex = String(++this.zCounter);

    for (const [wid, item] of this.windows.entries()) {
      const isFocused = wid === id && !item.minimized;
      item.el.classList.toggle('inactive', !isFocused);
      item.taskBtn.classList.toggle('active', isFocused);
      item.taskBtn.setAttribute('aria-selected', String(isFocused));
    }

    if (typeof rec.api?.onFocus === 'function') rec.api.onFocus();
  }

  minimizeWindow(id, silent = false) {
    const rec = this.windows.get(id);
    if (!rec) return;
    if (!rec.minimized && !silent) playMinimize();
    rec.minimized = true;
    rec.el.classList.add('minimized');
    rec.taskBtn.classList.add('minimized');
    rec.taskBtn.classList.remove('active');
    if (this.activeId === id) {
      this.activeId = null;
      this._focusTopVisible();
    }
  }

  restoreFromMinimize(id, silent = false) {
    const rec = this.windows.get(id);
    if (!rec) return;
    if (rec.minimized && !silent) playOpen();
    rec.minimized = false;
    rec.el.classList.remove('minimized');
    rec.taskBtn.classList.remove('minimized');
  }

  toggleMaximize(id) {
    const rec = this.windows.get(id);
    if (!rec || rec.def.resizable === false) return;
    if (!rec.maximized) {
      rec.prevBounds = {
        left: rec.el.style.left,
        top: rec.el.style.top,
        width: rec.el.style.width,
        height: rec.el.style.height,
      };
      rec.maximized = true;
      rec.el.classList.add('maximized');
    } else {
      rec.maximized = false;
      rec.el.classList.remove('maximized');
      if (rec.prevBounds) {
        Object.assign(rec.el.style, rec.prevBounds);
      }
    }
    this.focusWindow(id);
  }

  closeWindow(id) {
    const rec = this.windows.get(id);
    if (!rec) return;
    if (typeof rec.api?.onClose === 'function') {
      try {
        rec.api.onClose();
      } catch (err) {
        console.error(err);
      }
    }
    rec.el.remove();
    rec.taskBtn.remove();
    this.windows.delete(id);
    if (this.activeId === id) {
      this.activeId = null;
      this._focusTopVisible();
    }
  }

  minimizeAll() {
    let anyVisible = false;
    for (const rec of this.windows.values()) {
      if (!rec.minimized) {
        anyVisible = true;
        break;
      }
    }
    if (anyVisible) {
      playMinimize();
      for (const id of this.windows.keys()) this.minimizeWindow(id, true);
    } else {
      playOpen();
      for (const id of this.windows.keys()) this.restoreFromMinimize(id, true);
      this._focusTopVisible();
    }
  }

  _focusTopVisible() {
    let best = null;
    let bestZ = -1;
    for (const rec of this.windows.values()) {
      if (rec.minimized) continue;
      const z = parseInt(rec.el.style.zIndex || '0', 10);
      if (z > bestZ) {
        bestZ = z;
        best = rec;
      }
    }
    if (best) this.focusWindow(best.id);
  }

  _bindDrag(titlebar, winEl, id) {
    titlebar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.xp-titlebar-controls')) return;
      const rec = this.windows.get(id);
      if (!rec || rec.maximized || window.innerWidth <= 780) return;

      e.preventDefault();
      this.focusWindow(id);
      winEl.classList.add('dragging');
      document.body.classList.add('xp-pointer-busy');
      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = winEl.offsetLeft;
      const origTop = winEl.offsetTop;
      const layerRect = this.layerEl.getBoundingClientRect();

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const minLeft = -(winEl.offsetWidth - 90);
        const maxLeft = layerRect.width - 90;
        const maxTop = layerRect.height - 32;
        const nextLeft = Math.max(minLeft, Math.min(maxLeft, origLeft + dx));
        const nextTop = Math.max(0, Math.min(maxTop, origTop + dy));
        winEl.style.left = `${Math.round(nextLeft)}px`;
        winEl.style.top = `${Math.round(nextTop)}px`;
      };

      const onUp = () => {
        winEl.classList.remove('dragging');
        document.body.classList.remove('xp-pointer-busy');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  _bindResize(handle, winEl, id, minW, minH) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const rec = this.windows.get(id);
      if (!rec || rec.maximized || window.innerWidth <= 780) return;

      e.preventDefault();
      e.stopPropagation();
      this.focusWindow(id);
      document.body.classList.add('xp-pointer-busy');
      const dir = handle.dataset.dir;
      const startX = e.clientX;
      const startY = e.clientY;
      const startLeft = winEl.offsetLeft;
      const startTop = winEl.offsetTop;
      const startW = winEl.offsetWidth;
      const startH = winEl.offsetHeight;
      const layerRect = this.layerEl.getBoundingClientRect();

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        let left = startLeft;
        let top = startTop;
        let width = startW;
        let height = startH;

        if (dir.includes('e')) {
          width = Math.max(minW, Math.min(layerRect.width - startLeft, startW + dx));
        }
        if (dir.includes('s')) {
          height = Math.max(minH, Math.min(layerRect.height - startTop, startH + dy));
        }
        if (dir.includes('w')) {
          const proposedW = startW - dx;
          if (proposedW >= minW) {
            left = Math.max(0, startLeft + dx);
            width = startW + (startLeft - left);
          }
        }
        if (dir.includes('n')) {
          const proposedH = startH - dy;
          if (proposedH >= minH) {
            top = Math.max(0, startTop + dy);
            height = startH + (startTop - top);
          }
        }

        winEl.style.left = `${Math.round(left)}px`;
        winEl.style.top = `${Math.round(top)}px`;
        winEl.style.width = `${Math.round(width)}px`;
        winEl.style.height = `${Math.round(height)}px`;
      };

      const onUp = () => {
        document.body.classList.remove('xp-pointer-busy');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }
}
