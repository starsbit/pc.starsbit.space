// Authentic Windows XP WAV UI sound effects.
import { getPrefs } from './store.js';

const SOUND_FILES = {
  click: 'assets/sounds/xp-start.wav',
  menu: 'assets/sounds/xp-menu.wav',
  open: 'assets/sounds/xp-restore.wav',
  minimize: 'assets/sounds/xp-minimize.wav',
  balloon: 'assets/sounds/xp-balloon.wav',
  error: 'assets/sounds/xp-error.wav',
  startup: 'assets/sounds/xp-startup.wav',
  logon: 'assets/sounds/xp-logon.wav',
  logoff: 'assets/sounds/xp-logoff.wav',
  shutdown: 'assets/sounds/xp-shutdown.wav',
  ding: 'assets/sounds/xp-ding.wav',
  notify: 'assets/sounds/xp-notify.wav',
};

const pool = new Map();

function getAudio(key) {
  const src = SOUND_FILES[key];
  if (!src) return null;
  let audio = pool.get(key);
  if (!audio) {
    audio = new Audio(src);
    audio.preload = 'auto';
    pool.set(key, audio);
  }
  return audio;
}

function playSound(key, volume = 0.45) {
  if (!getPrefs().soundEnabled) return;
  const base = getAudio(key);
  if (!base) return;
  try {
    const player = base.paused || base.ended ? base : base.cloneNode(true);
    player.volume = volume;
    if (player === base) {
      player.currentTime = 0;
    }
    const p = player.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  } catch {
    // Ignore autoplay / audio playback errors silently.
  }
}

export function preloadSounds() {
  for (const key of Object.keys(SOUND_FILES)) {
    getAudio(key);
  }
}

export function playClick() {
  playSound('click', 0.35);
}

export function playMenu() {
  playSound('menu', 0.35);
}

export function playOpen() {
  playSound('open', 0.4);
}

export function playMinimize() {
  playSound('minimize', 0.4);
}

export function playBalloon() {
  playSound('balloon', 0.45);
}

export function playError() {
  playSound('error', 0.5);
}

export function playStartup() {
  playSound('startup', 0.45);
}

export function playLogon() {
  playSound('logon', 0.45);
}

export function playLogoff() {
  playSound('logoff', 0.45);
}

export function playShutdown() {
  playSound('shutdown', 0.45);
}

export function playDing() {
  playSound('ding', 0.45);
}
