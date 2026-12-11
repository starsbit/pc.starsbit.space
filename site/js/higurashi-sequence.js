export const HIGURASHI_FADE_MS = 60000;
export const HIGURASHI_FULL_MS = 30000;

const STAGES = {
  fading: { duration: HIGURASHI_FADE_MS, next: 'haunted' },
  haunted: { duration: HIGURASHI_FULL_MS, next: 'blackout' },
  blackout: { duration: 2400, next: 'restored' },
  restored: { duration: 6000, next: 'echo' },
  echo: { duration: 1800, next: 'idle' },
};

// One finite sequence. Idle has no timers and a new run always requires a command.
export function createHigurashiSequence(changed, {
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  let phase = 'idle';
  let timer = null;
  let generation = 0;

  function transition(next) {
    clearTimer(timer);
    timer = null;
    const token = ++generation;
    phase = next;
    changed(phase);
    const stage = STAGES[phase];
    if (stage && token === generation) {
      timer = setTimer(() => {
        if (token === generation) transition(stage.next);
      }, stage.duration);
    }
  }

  return {
    get phase() { return phase; },
    start({ immediate = false } = {}) {
      if (phase === 'idle') transition(immediate ? 'haunted' : 'fading');
    },
    returnToDesktop() {
      if (phase === 'restored') transition('echo');
    },
    stop() { transition('idle'); },
  };
}

export function createRecoveryScreen({ onReturn, onCancel }) {
  let dialog = null;
  let returnFocus = null;

  function close() {
    if (!dialog) return;
    dialog.close();
    dialog.remove();
    dialog = null;
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  return {
    show(restored) {
      if (!dialog) {
        returnFocus = document.activeElement;
        dialog = document.createElement('dialog');
        dialog.className = 'higurashi-recovery';
        dialog.setAttribute('aria-label', 'System Restore');
        const panel = document.createElement('section');
        panel.className = 'higurashi-recovery-panel';
        const logo = document.createElement('img');
        logo.src = 'assets/logos/windows-flag-small.png';
        logo.alt = '';
        logo.width = 32;
        logo.height = 26;
        const heading = document.createElement('h1');
        heading.textContent = 'System Restore';
        const status = document.createElement('h2');
        status.textContent = 'Restoration complete';
        const message = document.createElement('p');
        message.textContent = 'Your computer has been successfully restored to:';
        const date = document.createElement('strong');
        date.textContent = 'June 19, 1983';
        const reassurance = document.createElement('p');
        reassurance.className = 'higurashi-recovery-reassurance';
        reassurance.textContent = 'No further incidents are expected.';
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Return to desktop';
        button.addEventListener('click', onReturn);
        panel.append(logo, heading, status, message, date, reassurance, button);
        dialog.append(panel);
        dialog.addEventListener('cancel', event => { event.preventDefault(); onCancel(); });
        document.body.append(dialog);
        dialog.showModal();
      }
      dialog.classList.toggle('is-restored', restored);
      if (restored) dialog.querySelector('button').focus();
    },
    close,
  };
}
