// Authentic Windows XP Display Properties (Wallpapers, Screen Saver, Appearance Themes).
import {
  THEMES,
  WALLPAPERS,
  emit,
  getPrefs,
  resolveWallpaperSrc,
  setScreensaver,
  setTheme,
  setWallpaper,
} from '../store.js';
import { playClick } from '../sound.js';

const THEME_PREVIEW_STYLES = {
  blue: {
    title: 'linear-gradient(180deg, #0997ff 0%, #0053ee 50%, #003dd7 100%)',
    frame: '#0054e3',
    bar: 'linear-gradient(180deg, #3168d5 0%, #245edb 50%, #1941a5 100%)',
  },
  olive: {
    title: 'linear-gradient(180deg, #c6d49f 0%, #8fa65a 50%, #778c46 100%)',
    frame: '#7f944e',
    bar: 'linear-gradient(180deg, #b6c48c 0%, #8da059 50%, #798c48 100%)',
  },
  silver: {
    title: 'linear-gradient(180deg, #f6f7fb 0%, #b6b9ca 50%, #9fa3b8 100%)',
    frame: '#8f93a8',
    bar: 'linear-gradient(180deg, #f0f1f6 0%, #b5b8c9 50%, #9fa3b6 100%)',
  },
};

export function createDisplayPropsApp() {
  return {
    title: 'Display Properties',
    taskTitle: 'Display Properties',
    icon: 'assets/icons/xp/display.png',
    width: 430,
    height: 495,
    minWidth: 360,
    minHeight: 410,
    resizable: false,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'dp-app';

      const initial = getPrefs();
      const draft = {
        wallpaperId: initial.wallpaperId,
        customWallpaperSrc: initial.customWallpaperSrc,
        wallpaperPosition: initial.wallpaperPosition,
        theme: initial.theme,
        screensaver: initial.screensaver,
      };

      let activeTab = 'desktop'; // 'desktop' | 'screensaver' | 'appearance'

      // Tabs
      const tabsEl = document.createElement('div');
      tabsEl.className = 'dp-tabs';
      const tabDefs = [
        { id: 'desktop', label: 'Desktop' },
        { id: 'screensaver', label: 'Screen Saver' },
        { id: 'appearance', label: 'Appearance' },
      ];
      const tabBtns = new Map();
      for (const td of tabDefs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dp-tab';
        b.textContent = td.label;
        b.addEventListener('click', () => {
          playClick();
          activeTab = td.id;
          render();
        });
        tabBtns.set(td.id, b);
        tabsEl.appendChild(b);
      }

      // Panel
      const panelEl = document.createElement('div');
      panelEl.className = 'dp-panel';

      // CRT Monitor Preview (shared across tabs)
      const monitorWrap = document.createElement('div');
      monitorWrap.className = 'dp-monitor-wrap';
      const monitor = document.createElement('div');
      monitor.className = 'dp-monitor';
      const bezel = document.createElement('div');
      bezel.className = 'dp-monitor-bezel';
      const screen = document.createElement('div');
      screen.className = 'dp-monitor-screen';
      const miniWin = document.createElement('div');
      miniWin.className = 'dp-monitor-mini-win';
      const miniTitle = document.createElement('div');
      miniTitle.className = 'dp-monitor-mini-title';
      miniWin.appendChild(miniTitle);
      const miniBar = document.createElement('div');
      miniBar.className = 'dp-monitor-mini-bar';
      screen.append(miniWin, miniBar);
      bezel.appendChild(screen);
      const neck = document.createElement('div');
      neck.className = 'dp-monitor-neck';
      const stand = document.createElement('div');
      stand.className = 'dp-monitor-stand';
      monitor.append(bezel, neck, stand);
      monitorWrap.appendChild(monitor);

      const tabBody = document.createElement('div');
      tabBody.style.display = 'flex';
      tabBody.style.flexDirection = 'column';
      tabBody.style.gap = '10px';
      panelEl.append(monitorWrap, tabBody);

      // Hidden file picker for custom wallpaper
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.hidden = true;

      // Actions
      const actions = document.createElement('div');
      actions.className = 'dp-actions';
      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.textContent = 'OK';
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.textContent = 'Cancel';
      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.textContent = 'Apply';
      actions.append(okBtn, cancelBtn, applyBtn);

      root.append(tabsEl, panelEl, actions, fileInput);
      container.appendChild(root);

      function updateMonitorPreview() {
        const src = resolveWallpaperSrc(draft.wallpaperId, draft.customWallpaperSrc);
        if (activeTab === 'screensaver' && draft.screensaver !== 'none') {
          screen.style.backgroundImage = 'none';
          screen.style.backgroundColor = '#050814';
          miniWin.hidden = true;
          miniBar.hidden = true;
          return;
        }
        miniWin.hidden = false;
        miniBar.hidden = false;

        if (!src || draft.wallpaperId === 'none') {
          screen.style.backgroundImage = 'none';
          screen.style.backgroundColor = '#004e98';
        } else {
          screen.style.backgroundImage = `url("${src.replace(/"/g, '%22')}")`;
          if (draft.wallpaperPosition === 'center') {
            screen.style.backgroundSize = 'contain';
            screen.style.backgroundRepeat = 'no-repeat';
          } else if (draft.wallpaperPosition === 'tile') {
            screen.style.backgroundSize = '48px auto';
            screen.style.backgroundRepeat = 'repeat';
          } else {
            screen.style.backgroundSize = 'cover';
            screen.style.backgroundRepeat = 'no-repeat';
          }
        }

        const tStyle = THEME_PREVIEW_STYLES[draft.theme] || THEME_PREVIEW_STYLES.blue;
        miniWin.style.borderColor = tStyle.frame;
        miniTitle.style.background = tStyle.title;
        miniBar.style.background = tStyle.bar;
      }

      function applyDraft() {
        setWallpaper({
          wallpaperId: draft.wallpaperId,
          customWallpaperSrc: draft.customWallpaperSrc,
          position: draft.wallpaperPosition,
        });
        setTheme(draft.theme);
        setScreensaver(draft.screensaver);
      }

      function renderDesktopTab() {
        const row = document.createElement('div');
        row.className = 'dp-wallpaper-row';

        const list = document.createElement('div');
        list.className = 'dp-wallpaper-list';
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-label', 'Background wallpapers');

        const catalog = [...WALLPAPERS];
        if (draft.wallpaperId === 'custom' && draft.customWallpaperSrc) {
          catalog.unshift({ id: 'custom', name: 'Custom Image', src: draft.customWallpaperSrc });
        }

        for (const wp of catalog) {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'dp-wp-item';
          if (wp.id === draft.wallpaperId) item.classList.add('selected');

          const thumb = document.createElement('img');
          thumb.className = 'dp-wp-thumb';
          if (wp.src) {
            thumb.src = wp.src;
            thumb.alt = '';
            thumb.loading = 'lazy';
          } else {
            thumb.alt = '';
          }

          const lbl = document.createElement('span');
          lbl.textContent = wp.name;

          item.append(thumb, lbl);
          item.addEventListener('click', () => {
            playClick();
            draft.wallpaperId = wp.id;
            if (wp.id !== 'custom') draft.customWallpaperSrc = null;
            render();
          });
          list.appendChild(item);
        }

        const side = document.createElement('div');
        side.className = 'dp-side-controls';

        const browseBtn = document.createElement('button');
        browseBtn.type = 'button';
        browseBtn.textContent = 'Browse...';
        browseBtn.addEventListener('click', () => {
          playClick();
          fileInput.value = '';
          fileInput.click();
        });

        const posLabel = document.createElement('label');
        posLabel.htmlFor = 'dp-position-select';
        posLabel.textContent = 'Position:';

        const posSelect = document.createElement('select');
        posSelect.id = 'dp-position-select';
        for (const [val, lbl] of [
          ['stretch', 'Stretch'],
          ['center', 'Center'],
          ['tile', 'Tile'],
        ]) {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = lbl;
          posSelect.appendChild(opt);
        }
        posSelect.value = draft.wallpaperPosition;
        posSelect.addEventListener('change', () => {
          draft.wallpaperPosition = posSelect.value;
          updateMonitorPreview();
        });

        const countHint = document.createElement('p');
        countHint.className = 'dp-hint';
        countHint.textContent = `${WALLPAPERS.length - 1} classic XP wallpapers included.`;

        side.append(browseBtn, posLabel, posSelect, countHint);
        row.append(list, side);
        tabBody.appendChild(row);
      }

      function renderScreensaverTab() {
        const row = document.createElement('div');
        row.className = 'dp-field-row';

        const lbl = document.createElement('label');
        lbl.htmlFor = 'dp-screensaver-select';
        lbl.textContent = 'Screen saver:';

        const sel = document.createElement('select');
        sel.id = 'dp-screensaver-select';
        for (const [val, text] of [
          ['none', '(None)'],
          ['starfield', 'Starfield'],
          ['pipes', '3D Pipes'],
          ['bounce', 'Windows XP Logo'],
        ]) {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = text;
          sel.appendChild(opt);
        }
        sel.value = draft.screensaver;
        sel.addEventListener('change', () => {
          draft.screensaver = sel.value;
          updateMonitorPreview();
        });

        row.append(lbl, sel);

        const previewRow = document.createElement('div');
        previewRow.className = 'dp-field-row';
        const hint = document.createElement('p');
        hint.className = 'dp-hint';
        hint.textContent = 'Click Preview to launch the full-screen XP screensaver immediately.';
        const previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.textContent = 'Preview';
        previewBtn.disabled = draft.screensaver === 'none';
        previewBtn.addEventListener('click', () => {
          playClick();
          const mode = draft.screensaver === 'none' ? 'bounce' : draft.screensaver;
          emit('preview-screensaver', mode);
        });

        sel.addEventListener('change', () => {
          previewBtn.disabled = draft.screensaver === 'none';
        });

        previewRow.append(hint, previewBtn);
        tabBody.append(row, previewRow);
      }

      function renderAppearanceTab() {
        const row = document.createElement('div');
        row.className = 'dp-field-row';

        const lbl = document.createElement('label');
        lbl.htmlFor = 'dp-theme-select';
        lbl.textContent = 'Color scheme:';

        const sel = document.createElement('select');
        sel.id = 'dp-theme-select';
        for (const t of THEMES) {
          const opt = document.createElement('option');
          opt.value = t.id;
          opt.textContent = t.name;
          sel.appendChild(opt);
        }
        sel.value = draft.theme;
        sel.addEventListener('change', () => {
          draft.theme = sel.value;
          updateMonitorPreview();
        });

        row.append(lbl, sel);

        const note = document.createElement('p');
        note.className = 'dp-hint';
        note.textContent =
          'Switches the Windows XP Luna visual style across taskbars, window titlebars, and Start Menu.';

        tabBody.append(row, note);
      }

      function render() {
        for (const [id, btn] of tabBtns.entries()) {
          btn.classList.toggle('active', id === activeTab);
        }
        tabBody.replaceChildren();
        if (activeTab === 'desktop') renderDesktopTab();
        else if (activeTab === 'screensaver') renderScreensaverTab();
        else renderAppearanceTab();
        updateMonitorPreview();
      }

      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            draft.wallpaperId = 'custom';
            draft.customWallpaperSrc = reader.result;
            render();
          }
        };
        reader.readAsDataURL(file);
      });

      okBtn.addEventListener('click', () => {
        playClick();
        applyDraft();
        ctx.close();
      });

      applyBtn.addEventListener('click', () => {
        playClick();
        applyDraft();
      });

      cancelBtn.addEventListener('click', () => {
        playClick();
        ctx.close();
      });

      render();
      return {};
    },
  };
}
