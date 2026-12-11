// A quiet visit to Hinamizawa, with time to hear the silence between cicadas.
import { getPrefs, on } from './store.js';

export function isWatanagashi(date = new Date()) {
  return date.getMonth() === 5;
}

export function createCicadaLoop(audio, {
  random = Math.random,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  let enabled = false;
  let blocked = false;
  let breakTimer = null;
  let generation = 0;
  audio.loop = false;
  audio.volume = 0.25;

  async function play() {
    if (!enabled) return;
    blocked = false;
    const attempt = generation;
    try {
      audio.currentTime = 0;
      await audio.play();
      if (!enabled) audio.pause();
    } catch {
      // Browsers may require another user gesture before allowing ambient audio.
      if (enabled && attempt === generation) blocked = true;
    }
  }

  function ended() {
    if (!enabled) return;
    clearTimer(breakTimer);
    breakTimer = setTimer(() => {
      breakTimer = null;
      play();
    }, 60000 + random() * 90000);
  }
  audio.addEventListener('ended', ended);

  return {
    setEnabled(next) {
      if (enabled === next) return;
      enabled = next;
      generation++;
      if (enabled) {
        play();
      } else {
        blocked = false;
        clearTimer(breakTimer);
        breakTimer = null;
        audio.pause();
        audio.currentTime = 0;
      }
    },
    retry() {
      if (enabled && blocked) play();
    },
    destroy() {
      this.setEnabled(false);
      audio.removeEventListener('ended', ended);
    },
  };
}

export function initHigurashi() {
  const desktop = document.getElementById('xp-desktop');
  const tint = document.createElement('div');
  tint.className = 'higurashi-tint';
  tint.setAttribute('aria-hidden', 'true');
  document.body.append(tint);

  const audio = new Audio('assets/sounds/higurashi.mp3');
  audio.preload = 'none';
  const cicadas = createCicadaLoop(audio);
  let active = false;
  let due = false;
  let manual = false;

  function syncAudio() {
    cicadas.setEnabled(active && !document.hidden && getPrefs().soundEnabled !== false);
  }
  function start(manually = true) {
    clearTimeout(onset);
    if (!manually && !isWatanagashi()) {
      due = false;
      return;
    }
    manual = manually;
    due = true;
    if (active || document.hidden) return;
    active = true;
    desktop?.classList.add('higurashi-active');
    tint.classList.add('higurashi-active');
    syncAudio();
  }
  function stop() {
    clearTimeout(onset);
    due = false;
    active = false;
    desktop?.classList.remove('higurashi-active');
    tint.classList.remove('higurashi-active');
    syncAudio();
  }
  function visibilityChanged() {
    if (due && !active && !document.hidden) start(manual);
    syncAudio();
  }
  function keydown(event) {
    if (event.key === 'Escape' && active) stop();
    else cicadas.retry();
  }
  const retryAudio = () => cicadas.retry();
  const unsubscribe = on('sound-change', syncAudio);
  const onset = isWatanagashi()
    ? setTimeout(() => start(false), 120000 + Math.random() * 120000)
    : null;
  document.addEventListener('visibilitychange', visibilityChanged);
  window.addEventListener('pointerdown', retryAudio);
  window.addEventListener('keydown', keydown);
  // pagehide also covers pages kept alive in the back/forward cache.
  window.addEventListener('pagehide', stop);

  return {
    start,
    stop,
    destroy() {
      stop();
      cicadas.destroy();
      unsubscribe();
      tint.remove();
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('pointerdown', retryAudio);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('pagehide', stop);
    },
  };
}
