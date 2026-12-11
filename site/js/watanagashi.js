// A quiet visit to Hinamizawa, with time to hear the silence between cicadas.
import { emit, getPrefs, on } from './store.js';
import { createContentCorruption } from './higurashi-corruption.js';
import { createHigurashiSequence, createRecoveryScreen } from './higurashi-sequence.js';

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
  const haunting = createDesktopHaunting(document.documentElement, () => emit('higurashi-change'));
  const recovery = createRecoveryScreen({
    onReturn: () => sequence.returnToDesktop(),
    onCancel: () => stop(),
  });
  const sequence = createHigurashiSequence(renderPhase);
  let requested = false;

  function syncEffects(phase = sequence.phase) {
    // CRT/icon/clock loops begin only once the wallpaper transition is complete.
    haunting.setEnabled(phase === 'haunted' && !document.hidden);
    const audible = ['fading', 'haunted', 'echo'].includes(phase);
    audio.volume = phase === 'echo' ? 0.08 : 0.25;
    cicadas.setEnabled(audible && !document.hidden && getPrefs().soundEnabled !== false);
  }
  function renderPhase(phase) {
    const eerie = phase === 'fading' || phase === 'haunted';
    desktop?.classList.toggle('higurashi-active', eerie);
    tint.classList.toggle('higurashi-active', eerie);
    corruption.setEnabled(phase === 'haunted');
    document.documentElement.classList.toggle('higurashi-echo', phase === 'echo');
    syncEffects(phase);
    if (phase === 'blackout' || phase === 'restored') recovery.show(phase === 'restored');
    else recovery.close();
    emit('higurashi-change');
  }
  function start() {
    if (document.hidden) { requested = true; return; }
    requested = false;
    sequence.start({ immediate: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
  }
  function stop() {
    requested = false;
    sequence.stop();
  }
  function visibilityChanged() {
    if (requested && !document.hidden) start();
    syncEffects();
  }
  function keydown(event) {
    if (event.key === 'Escape' && sequence.phase !== 'idle') stop();
    else cicadas.retry();
  }
  const retryAudio = () => cicadas.retry();
  const unsubscribe = on('sound-change', () => syncEffects());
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
