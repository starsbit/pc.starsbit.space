// A quiet visit to Hinamizawa, with time to hear the silence between cicadas.
import { emit, getPrefs, on } from './store.js';
import { createContentCorruption } from './higurashi-corruption.js';

export function isWatanagashi(date = new Date()) {
  return date.getMonth() === 5;
}

// A display-only date: the real clock, app state, and saved preferences stay intact.
export function higurashiClock(date, disturbed = false) {
  const displayed = new Date(date);
  if (disturbed) displayed.setFullYear(1983, 5, 19);
  return {
    date: displayed,
    text: disturbed ? '1983' : displayed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

export function createDesktopHaunting(surface, changed, {
  random = Math.random,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  let enabled = false;
  let nextDisturbance = null;
  let settle = null;

  function schedule() {
    nextDisturbance = setTimer(() => {
      nextDisturbance = null;
      if (!enabled) return;
      surface.classList.add('higurashi-disturbance');
      changed();
      settle = setTimer(() => {
        settle = null;
        surface.classList.remove('higurashi-disturbance');
        changed();
        if (enabled) schedule();
      }, 4200 + random() * 2200);
    }, 7000 + random() * 9000);
  }

  return {
    setEnabled(next) {
      if (enabled === next) return;
      enabled = next;
      surface.classList.toggle('higurashi-haunted', enabled);
      if (enabled) schedule();
      else {
        clearTimer(nextDisturbance);
        clearTimer(settle);
        nextDisturbance = null;
        settle = null;
        surface.classList.remove('higurashi-disturbance');
      }
      changed();
    },
  };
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
  const corruption = createContentCorruption();
  const haunting = createDesktopHaunting(document.documentElement, () => {
    corruption.setEnabled(document.documentElement.classList.contains('higurashi-disturbance'));
    emit('higurashi-change');
  });
  let active = false;
  let due = false;
  let manual = false;

  function syncEffects() {
    haunting.setEnabled(active && !document.hidden);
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
    syncEffects();
  }
  function stop() {
    clearTimeout(onset);
    due = false;
    active = false;
    desktop?.classList.remove('higurashi-active');
    tint.classList.remove('higurashi-active');
    syncEffects();
  }
  function visibilityChanged() {
    if (due && !active && !document.hidden) start(manual);
    syncEffects();
  }
  function keydown(event) {
    if (event.key === 'Escape' && active) stop();
    else cicadas.retry();
  }
  const retryAudio = () => cicadas.retry();
  const unsubscribe = on('sound-change', syncEffects);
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
      corruption.destroy();
      unsubscribe();
      tint.remove();
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('pointerdown', retryAudio);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('pagehide', stop);
    },
  };
}
