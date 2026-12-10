// Shared desktop state, wallpaper catalog, localStorage persistence, and event bus.

export const WALLPAPERS = [
  { id: 'higurashi', name: 'Higurashi', src: 'assets/wallpapers/higurashi.png' },
  { id: 'littlebusters', name: 'Little Busters', src: 'assets/wallpapers/littlebusters.png' },
  { id: 'bliss', name: 'Bliss', src: 'assets/wallpapers/bliss.jpg' },
  { id: 'ascent', name: 'Ascent', src: 'assets/wallpapers/ascent.jpg' },
  { id: 'autumn', name: 'Autumn', src: 'assets/wallpapers/autumn.jpg' },
  { id: 'azul', name: 'Azul', src: 'assets/wallpapers/azul.jpg' },
  { id: 'windows-xp-pro', name: 'Windows XP Professional', src: 'assets/wallpapers/windows-xp-pro.jpg' },
  { id: 'codegeass', name: 'Code Geass', src: 'assets/wallpapers/codegeass.png' },
  { id: 'umineko', name: 'Umineko', src: 'assets/wallpapers/umineko.png' },
  { id: 'subahibi', name: 'Subahibi', src: 'assets/wallpapers/subahibi.png' },
  { id: 'saber', name: 'Saber', src: 'assets/wallpapers/saber.png' },
  { id: 'none', name: '(None)', src: null },
];

export const THEMES = [
  { id: 'blue', name: 'Default (blue)' },
  { id: 'olive', name: 'Olive Green' },
  { id: 'silver', name: 'Silver' },
];

const STORAGE_KEY = 'pc_starsbit_xp_prefs_v1';

const DEFAULT_PREFS = {
  wallpaperId: 'higurashi',
  customWallpaperSrc: null,
  wallpaperPosition: 'stretch', // 'stretch' | 'center' | 'tile'
  theme: 'blue',
  soundEnabled: true,
  screensaver: 'bounce', // 'none' | 'starfield' | 'pipes' | 'bounce'
  blogRead: {},
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS, blogRead: {} };
    const parsed = JSON.parse(raw);
    const prefs = {
      ...DEFAULT_PREFS,
      ...parsed,
      blogRead: parsed && typeof parsed.blogRead === 'object' && parsed.blogRead ? parsed.blogRead : {},
    };
    // Retired wallpapers fall back to the default, with a matching selected picker row.
    if (!WALLPAPERS.some((wallpaper) => wallpaper.id === prefs.wallpaperId) &&
      !(prefs.wallpaperId === 'custom' && prefs.customWallpaperSrc)) {
      prefs.wallpaperId = DEFAULT_PREFS.wallpaperId;
      prefs.customWallpaperSrc = null;
    }
    return prefs;
  } catch {
    return { ...DEFAULT_PREFS, blogRead: {} };
  }
}

const state = loadPrefs();
const listeners = new Map();

function savePrefs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

export function getPrefs() {
  return state;
}

export function on(eventName, handler) {
  if (!listeners.has(eventName)) listeners.set(eventName, new Set());
  listeners.get(eventName).add(handler);
  return () => listeners.get(eventName)?.delete(handler);
}

export function emit(eventName, detail) {
  const set = listeners.get(eventName);
  if (!set) return;
  for (const fn of set) {
    try {
      fn(detail);
    } catch (err) {
      console.error(`Event handler error for "${eventName}":`, err);
    }
  }
}

export function resolveWallpaperSrc(wallpaperId, customSrc) {
  if (wallpaperId === 'custom' && customSrc) return customSrc;
  const found = WALLPAPERS.find((w) => w.id === wallpaperId);
  return found ? found.src : WALLPAPERS[0].src;
}

export function setWallpaper({ wallpaperId, customWallpaperSrc = null, position }) {
  if (wallpaperId !== undefined) {
    state.wallpaperId = wallpaperId;
    state.customWallpaperSrc = wallpaperId === 'custom' ? customWallpaperSrc : null;
  }
  if (position !== undefined) {
    state.wallpaperPosition = position;
  }
  savePrefs();
  applyDesktopAppearance();
  emit('wallpaper-change', { ...state });
}

export function setTheme(themeId) {
  if (!THEMES.some((t) => t.id === themeId)) return;
  state.theme = themeId;
  savePrefs();
  applyDesktopAppearance();
  emit('theme-change', themeId);
}

export function setSoundEnabled(enabled) {
  state.soundEnabled = Boolean(enabled);
  savePrefs();
  emit('sound-change', state.soundEnabled);
}

export function setScreensaver(mode) {
  state.screensaver = mode;
  savePrefs();
  emit('screensaver-change', mode);
}

export function markBlogPostRead(postId) {
  if (!postId || state.blogRead[postId]) return;
  state.blogRead[postId] = true;
  savePrefs();
  emit('blog-read-change', postId);
}

export function applyDesktopAppearance() {
  document.documentElement.dataset.theme = state.theme || 'blue';
  const desktop = document.getElementById('xp-desktop');
  if (!desktop) return;

  desktop.classList.remove('wp-center', 'wp-tile', 'wp-none');
  const src = resolveWallpaperSrc(state.wallpaperId, state.customWallpaperSrc);
  if (!src || state.wallpaperId === 'none') {
    desktop.classList.add('wp-none');
    desktop.style.backgroundImage = 'none';
  } else {
    desktop.style.backgroundImage = `url("${src.replace(/"/g, '%22')}")`;
    if (state.wallpaperPosition === 'center') desktop.classList.add('wp-center');
    else if (state.wallpaperPosition === 'tile') desktop.classList.add('wp-tile');
  }
}
