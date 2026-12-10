// A few optional souvenirs from the family PC era.
import { playBalloon, playClick } from './sound.js';
import { showOyashiro } from './watanagashi.js';
import { initWindowsUpdate } from './windows-update.js';
import { createClippyAssistant } from './clippy-assistant.js';

const TIPS = [
  'Welcome! I’m Clippy. Click me for the next tip, or drag me somewhere comfy.',
  'Leave a message, a drawing, or both in the guestbook. Add your name and choose Post to Guestbook when you’re ready.',
  'Paint can attach your artwork to a guestbook message. Draw something, then choose Post to Guestbook… in Paint.',
  'Need more room to draw? Set Width and Height in Paint, then click Resize canvas. Undo restores the previous size and artwork.',
  'Make yourself at home: Display Properties lets you change the wallpaper, Windows theme, and screensaver.',
  'Browse My Pictures to see the gallery. Open a photo for a closer look, or start a slideshow.',
  'Windows Media Player has a playlist and visualizer. You can also play an audio file from your own computer.',
  'Outlook Express holds the blog. Choose a post in the message list to read it, and explore the folders for more.',
  'A little secret: double-click the active color in Paint to unlock its rainbow brush.',
  'For more nostalgia, open Start → Run… and try starfield, credits, or bsod. Escape gets you back from the blue screen.',
];

function button(label, action) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', () => { playClick(); action(); });
  return el;
}

function createCreditsApp() {
  return {
    title: 'C:\\WINDOWS\\nostalgia.txt', taskTitle: 'nostalgia.txt',
    icon: 'assets/icons/xp/327(16x16).png', width: 440, height: 350,
    minWidth: 280, minHeight: 250,
    mount(container) {
      const root = document.createElement('div');
      root.className = 'egg-credits';
      const title = document.createElement('h2');
      title.textContent = 'Made of pixels & nostalgia';
      const text = document.createElement('pre');
      text.textContent = [
        'A little corner of the Internet by starsbit.', '',
        'Dedicated to:',
        '  the family computer',
        '  the sound of signing in',
        '  “just five more minutes”',
        '  and everyone who still signs guestbooks.', '',
        'No installation wizard. No product key.',
        'Thanks for stopping by. :)', '',
        'P.S. The Office Assistant is hiding in Run.',
      ].join('\n');
      root.append(title, text);
      container.append(root);
      return {};
    },
  };
}

export function initEasterEggs(wm, { startScreensaver }) {
  initWindowsUpdate(wm);
  let clippy = null;
  wm.registerApp('assistant', {
    launch() {
      if (clippy) { clippy.show(); return clippy; }
      clippy = createClippyAssistant({
        tips: TIPS,
        onDismiss: () => { clippy = null; },
      });
      playBalloon();
      return clippy;
    },
  });
  wm.registerApp('credits', createCreditsApp());

  function blueScreen() {
    if (document.querySelector('.egg-bsod')) return;
    const screen = document.createElement('dialog');
    screen.className = 'egg-bsod';
    screen.setAttribute('aria-label', 'Blue screen Easter egg');
    const heading = document.createElement('h1');
    heading.textContent = 'A problem has been detected and nostalgia has taken over.';
    const text = document.createElement('p');
    text.textContent = 'TOO_MUCH_NOSTALGIA';
    const detail = document.createElement('p');
    detail.textContent = 'If this is the first time you’ve seen this screen, welcome back to 2002. Try removing the floppy disk, making a cup of tea, and remembering your MSN password.';
    const reassurance = document.createElement('p');
    reassurance.textContent = 'This is a pretend blue screen. Your windows and drawings are still right where you left them.';
    const code = document.createElement('p');
    code.textContent = '*** STOP: 0x00002001 (0xCAFEBABE, 0x000000XP)';
    const exit = button('Return to desktop (Esc)', () => screen.close());
    screen.append(heading, text, detail, reassurance, code, exit);
    screen.addEventListener('close', () => screen.remove(), { once: true });
    document.body.append(screen);
    screen.showModal();
    exit.focus();
  }

  const commands = {
    oyashiro: showOyashiro,
    oyash: showOyashiro,
    wuapp: () => wm.openApp('windows-update'),
    clippy: () => wm.openApp('assistant'),
    credits: () => wm.openApp('credits'),
    bsod: blueScreen,
    winver: () => wm.openApp('system'),
    mspaint: () => wm.openApp('paint'),
    notepad: () => wm.openApp('notepad'),
    iexplore: () => wm.openApp('guestbook'),
    bardle: () => wm.openApp('bardle'),
    aniranker: () => wm.openApp('aniranker'),
    starfield: () => startScreensaver('starfield'),
    'logon.scr': () => startScreensaver('bounce'),
  };

  wm.registerApp('run', {
    title: 'Run', taskTitle: 'Run', icon: 'assets/icons/xp/my-computer.png',
    width: 410, height: 240, minWidth: 280, minHeight: 220, resizable: false,
    mount(container, ctx) {
      const form = document.createElement('form');
      form.className = 'egg-run';
      const description = document.createElement('p');
      description.textContent = 'Type the name of a program, and Windows will open it for you.';
      const label = document.createElement('label');
      label.textContent = 'Open:';
      const input = document.createElement('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('aria-label', 'Program to run');
      label.append(input);
      const hint = document.createElement('small');
      hint.textContent = 'A familiar face is hiding here. Try “clippy”, or type “help”.';
      const feedback = document.createElement('p');
      feedback.className = 'egg-run-feedback';
      feedback.setAttribute('role', 'status');
      const actions = document.createElement('div');
      actions.className = 'egg-actions';
      const ok = document.createElement('button');
      ok.type = 'submit';
      ok.textContent = 'OK';
      actions.append(ok, button('Cancel', () => ctx.close()));
      form.append(description, label, hint, feedback, actions);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const command = input.value.trim().toLowerCase().replace(/\.exe$/, '');
        if (command === 'help') {
          feedback.textContent = Object.keys(commands).join(' · ');
          return;
        }
        if (!Object.hasOwn(commands, command)) {
          feedback.textContent = 'Windows cannot find that program. Try “help” for a few old friends.';
          input.select();
          return;
        }
        playClick();
        ctx.close();
        commands[command]();
      });
      container.append(form);
      input.focus();
      return { onFocus: () => input.focus() };
    },
  });

  // Keep the secret sequence out of text fields and application shortcuts.
  const sequence = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let position = 0;
  let lastKeyAt = 0;
  window.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), dialog') ||
      e.ctrlKey || e.metaKey || e.altKey || e.repeat ||
      document.querySelector('#xp-screensaver:not([hidden]), #xp-logoff-overlay:not([hidden]), #xp-poweroff-screen:not([hidden]), #xp-shutdown-overlay:not([hidden])')) {
      position = 0;
      return;
    }
    if (performance.now() - lastKeyAt > 2500) position = 0;
    lastKeyAt = performance.now();
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    position = key === sequence[position] ? position + 1 : (key === sequence[0] ? 1 : 0);
    if (position === sequence.length) {
      position = 0;
      wm.openApp('assistant');
    }
  });
}
