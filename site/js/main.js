// Bootloader for the Windows XP Personal Desktop Portfolio (starsbit.moe).
import { createAvatarElement } from './avatars.js';
import { initDesktop } from './desktop.js';
import { higurashiClock } from './watanagashi.js';
import { initEasterEggs } from './easter-eggs.js';
import {
  playClick,
  playLogoff,
  playLogon,
  playShutdown,
  playStartup,
  preloadSounds,
} from './sound.js';
import { applyDesktopAppearance, getPrefs, on, setSoundEnabled } from './store.js';
import { WindowManager } from './window-manager.js';
import { recordPageVisit } from './visits.js';
import { createPipes } from './pipes.js';

import { createBlogOutlookApp } from './apps/blog-outlook.js';
import { createDisplayPropsApp } from './apps/display-props.js';
import { createDrawingWallApp } from './apps/drawing-wall.js';
import { createGalleryPicturesApp } from './apps/gallery-pictures.js';
import { createGuestbookIEApp } from './apps/guestbook-ie.js';
import { createMusicWmpApp } from './apps/music-wmp.js';
import { createNotepadApp } from './apps/notepad.js';
import { createPaintApp } from './apps/paint.js';
import { createSystemPropsApp } from './apps/system-props.js';
import { createIEBrowserApp } from './apps/ie-browser.js';
import { initBardleWidget } from './bardle-widget.js';

function boot() {
  recordPageVisit();
  applyDesktopAppearance();
  preloadSounds();

  // Populate user tile avatars (Start Menu & Log Off screen)
  const startAvatarEl = document.getElementById('start-user-avatar');
  const loginAvatarEl = document.getElementById('xp-login-avatar');
  if (startAvatarEl) startAvatarEl.replaceChildren(createAvatarElement('astronaut'));
  if (loginAvatarEl) loginAvatarEl.replaceChildren(createAvatarElement('astronaut'));

  // Window Manager & App Registry
  const layerEl = document.getElementById('windows-layer');
  const taskbarTasksEl = document.getElementById('taskbar-tasks');
  const wm = new WindowManager(layerEl, taskbarTasksEl);

  wm.registerApp('notepad', createNotepadApp());
  wm.registerApp('guestbook', createGuestbookIEApp());
  wm.registerApp('blog', createBlogOutlookApp());
  wm.registerApp('gallery', createGalleryPicturesApp());
  wm.registerApp('drawing-wall', createDrawingWallApp());
  wm.registerApp('music', createMusicWmpApp());
  wm.registerApp('paint', createPaintApp());
  wm.registerApp('display', createDisplayPropsApp());
  wm.registerApp('system', createSystemPropsApp());
  wm.registerApp('bardle', createIEBrowserApp({
    url: 'https://bardle.starsbit.moe/en-US/',
    displayUrl: 'http://bardle.starsbit.moe/',
    title: 'Bardle',
    taskTitle: 'Bardle - IE',
    icon: 'assets/icons/games/bardle.png',
    width: 820,
    height: 680,
    links: [
      { label: 'English', url: 'https://bardle.starsbit.moe/en-US/' },
      { label: '日本語', url: 'https://bardle.starsbit.moe/ja/' },
      { label: '한국어', url: 'https://bardle.starsbit.moe/ko/' },
      { label: '中文', url: 'https://bardle.starsbit.moe/zh/' },
    ],
  }));
  wm.registerApp('aniranker', createIEBrowserApp({
    url: 'https://aniranker.starsbit.moe/',
    displayUrl: 'http://aniranker.starsbit.moe/',
    title: 'AniRanker',
    taskTitle: 'AniRanker - IE',
    icon: 'assets/icons/games/aniranker.png',
    width: 900,
    height: 640,
  }));

  const desktop = initDesktop(wm);
  initBardleWidget(wm);

  // Start Menu
  const startBtn = document.getElementById('start-button');
  const startMenu = document.getElementById('start-menu');

  function setStartMenuOpen(open) {
    if (!startMenu || !startBtn) return;
    startMenu.hidden = !open;
    startBtn.classList.toggle('open', open);
    startBtn.setAttribute('aria-expanded', String(open));
  }

  startBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    playClick();
    setStartMenuOpen(startMenu.hidden);
  });

  startMenu?.addEventListener('click', (e) => {
    const launchBtn = e.target.closest('[data-launch]');
    if (launchBtn) {
      const appId = launchBtn.dataset.launch;
      setStartMenuOpen(false);
      wm.openApp(appId);
      return;
    }
    if (e.target.closest('a.start-item')) {
      setStartMenuOpen(false);
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (startMenu && !startMenu.hidden && !e.target.closest('#start-menu') && !e.target.closest('#start-button')) {
      setStartMenuOpen(false);
    }
  });

  // Quick Launch
  document.getElementById('ql-show-desktop')?.addEventListener('click', () => {
    setStartMenuOpen(false);
    wm.minimizeAll();
  });

  document.querySelectorAll('.taskbar-quicklaunch [data-launch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setStartMenuOpen(false);
      playClick();
      wm.openApp(btn.dataset.launch);
    });
  });

  // System Tray: Wallpaper shortcut, Sound Toggle, Live Clock
  document.getElementById('tray-wallpaper')?.addEventListener('click', () => {
    setStartMenuOpen(false);
    playClick();
    wm.openApp('display');
  });

  const soundBtn = document.getElementById('tray-sound');
  function syncSoundButton() {
    if (!soundBtn) return;
    const enabled = getPrefs().soundEnabled !== false;
    soundBtn.classList.toggle('muted', !enabled);
    soundBtn.setAttribute('aria-pressed', String(enabled));
    soundBtn.title = enabled ? 'Mute UI Sounds' : 'Unmute UI Sounds';
  }
  syncSoundButton();

  soundBtn?.addEventListener('click', () => {
    const next = !(getPrefs().soundEnabled !== false);
    setSoundEnabled(next);
    syncSoundButton();
    if (next) playClick();
  });
  on('sound-change', syncSoundButton);

  const clockEl = document.getElementById('tray-clock');
  function updateClock() {
    if (!clockEl) return;
    const { date: now, text } = higurashiClock(
      new Date(), document.documentElement.classList.contains('higurashi-disturbance') ||
        document.documentElement.classList.contains('higurashi-echo'),
    );
    clockEl.textContent = text;
    clockEl.title = now.toLocaleDateString([], {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
  updateClock();
  setInterval(updateClock, 1000);
  on('higurashi-change', updateClock);

  // Clippy tips are available from the Help shortcuts.

  // Log Off / Welcome Screen
  const logoffOverlay = document.getElementById('xp-logoff-overlay');
  const loginUserBtn = document.getElementById('xp-login-user');

  document.getElementById('btn-logoff')?.addEventListener('click', () => {
    setStartMenuOpen(false);
    playLogoff();
    if (logoffOverlay) logoffOverlay.hidden = false;
  });

  loginUserBtn?.addEventListener('click', () => {
    playLogon();
    if (logoffOverlay) logoffOverlay.hidden = true;
  });

  // Turn Off Computer Dialog
  const shutdownOverlay = document.getElementById('xp-shutdown-overlay');
  const poweroffScreen = document.getElementById('xp-poweroff-screen');

  document.getElementById('btn-shutdown')?.addEventListener('click', () => {
    setStartMenuOpen(false);
    playClick();
    if (shutdownOverlay) shutdownOverlay.hidden = false;
  });

  document.getElementById('power-cancel')?.addEventListener('click', () => {
    playClick();
    if (shutdownOverlay) shutdownOverlay.hidden = true;
  });

  document.getElementById('power-turnoff')?.addEventListener('click', () => {
    playShutdown();
    if (shutdownOverlay) shutdownOverlay.hidden = true;
    if (poweroffScreen) poweroffScreen.hidden = false;
  });

  document.getElementById('xp-poweron-btn')?.addEventListener('click', () => {
    if (poweroffScreen) poweroffScreen.hidden = true;
    playStartup();
  });

  document.getElementById('power-restart')?.addEventListener('click', () => {
    playLogoff();
    setTimeout(() => {
      window.location.reload();
    }, 350);
  });

  // Screensaver Canvas Runner (3D Pipes, Starfield & Bouncing Windows XP Logo)
  const ssOverlay = document.getElementById('xp-screensaver');
  const ssCanvas = document.getElementById('xp-screensaver-canvas');
  let ssRaf = 0;
  let ssArmedAt = 0;
  let idleTimer = null;

  const ssLogoImg = new Image();
  ssLogoImg.src = 'assets/logos/windows-xp-logo-light.png';

  function stopScreensaver() {
    if (!ssOverlay || ssOverlay.hidden) return;
    cancelAnimationFrame(ssRaf);
    ssRaf = 0;
    ssOverlay.hidden = true;
    resetIdleTimer();
  }

  function startScreensaver(modeOverride) {
    if (!ssOverlay || !ssCanvas) return;
    const mode = modeOverride || getPrefs().screensaver || 'bounce';
    if (mode === 'none') return;

    ssOverlay.hidden = false;
    ssArmedAt = performance.now() + 350;
    const sctx = ssCanvas.getContext('2d');
    const pipes = mode === 'pipes' ? createPipes() : null;
    let lastFrameTime = 0;

    const stars = Array.from({ length: 160 }, () => ({
      x: (Math.random() - 0.5) * 2,
      y: (Math.random() - 0.5) * 2,
      z: Math.random() * 0.95 + 0.05,
    }));

    let bx = 80;
    let by = 80;
    let vx = 2.4;
    let vy = 1.9;

    const frame = (now) => {
      ssRaf = requestAnimationFrame(frame);
      const dt = lastFrameTime ? (now - lastFrameTime) / 1000 : 1 / 60;
      lastFrameTime = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (ssCanvas.width !== w || ssCanvas.height !== h) {
        ssCanvas.width = w;
        ssCanvas.height = h;
      }

      sctx.fillStyle = '#000000';
      sctx.fillRect(0, 0, w, h);

      if (mode === 'pipes') {
        pipes.draw(sctx, w, h, dt);
      } else if (mode === 'bounce') {
        const logoW = Math.min(240, Math.max(130, w * 0.22));
        const ratio = ssLogoImg.naturalWidth ? ssLogoImg.naturalHeight / ssLogoImg.naturalWidth : 0.6;
        const logoH = logoW * ratio;

        bx += vx;
        by += vy;
        if (bx <= 0) {
          bx = 0;
          vx = Math.abs(vx);
        } else if (bx + logoW >= w) {
          bx = Math.max(0, w - logoW);
          vx = -Math.abs(vx);
        }
        if (by <= 0) {
          by = 0;
          vy = Math.abs(vy);
        } else if (by + logoH >= h) {
          by = Math.max(0, h - logoH);
          vy = -Math.abs(vy);
        }

        if (ssLogoImg.complete && ssLogoImg.naturalWidth > 0) {
          sctx.drawImage(ssLogoImg, bx, by, logoW, logoH);
        }
      } else {
        const cx = w / 2;
        const cy = h / 2;
        for (const s of stars) {
          s.z -= 0.011;
          if (s.z <= 0.01) {
            s.x = (Math.random() - 0.5) * 2;
            s.y = (Math.random() - 0.5) * 2;
            s.z = 1;
          }
          const px = cx + (s.x / s.z) * (w * 0.48);
          const py = cy + (s.y / s.z) * (h * 0.48);
          const size = Math.max(1, (1 - s.z) * 3.8);
          const alpha = Math.min(1, (1 - s.z) * 1.25);
          sctx.fillStyle = `rgba(235, 244, 255, ${alpha.toFixed(2)})`;
          sctx.fillRect(px, py, size, size);
        }
      }
    };

    cancelAnimationFrame(ssRaf);
    ssRaf = requestAnimationFrame(frame);
  }

  document.getElementById('power-screensaver')?.addEventListener('click', () => {
    playClick();
    if (shutdownOverlay) shutdownOverlay.hidden = true;
    const prefMode = getPrefs().screensaver;
    startScreensaver(prefMode === 'none' ? 'bounce' : prefMode);
  });

  on('preview-screensaver', (mode) => {
    startScreensaver(mode === 'none' ? 'bounce' : mode);
  });

  function resetIdleTimer() {
    clearTimeout(idleTimer);
    if (!ssOverlay?.hidden) return;
    if (getPrefs().screensaver === 'none') return;
    idleTimer = setTimeout(() => {
      if (logoffOverlay?.hidden && shutdownOverlay?.hidden && poweroffScreen?.hidden) {
        startScreensaver();
      }
    }, 180000);
  }

  const dismissIfArmed = () => {
    if (ssOverlay && !ssOverlay.hidden && performance.now() > ssArmedAt) {
      stopScreensaver();
    } else {
      resetIdleTimer();
    }
  };
  window.addEventListener('pointermove', dismissIfArmed);
  window.addEventListener('pointerdown', dismissIfArmed);
  window.addEventListener('keydown', dismissIfArmed);
  resetIdleTimer();

  // Keyboard Escape closes Start Menu, Context Menu, App Menus, or Shutdown Dialog
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setStartMenuOpen(false);
      desktop.hideContextMenu();
      document.querySelectorAll('.xp-menu-wrap.open').forEach((m) => m.classList.remove('open'));
      if (shutdownOverlay && !shutdownOverlay.hidden) shutdownOverlay.hidden = true;
    }
  });

  initEasterEggs(wm, { startScreensaver });

  // Lived-in Initial Layout on wide screens (> 900px)
  if (window.innerWidth > 900) {
    wm.openApp('notepad', { left: 112, top: 28, silent: true });
    wm.openApp('blog', {
      left: Math.max(360, window.innerWidth - 810),
      top: 52,
      silent: true,
    });
  }
  // Keep the guestbook visible, toward the lower right of the desktop so
  // about.txt remains readable on the left. Narrow screens keep their layout.
  const guestbookPosition = window.innerWidth > 900 ? {
    left: Math.max(14, window.innerWidth - 744),
    top: Math.max(80, Math.min(220, window.innerHeight - 580)),
  } : {};
  wm.openApp('guestbook', { ...guestbookPosition, silent: true });
}

boot();
