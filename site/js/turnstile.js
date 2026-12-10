// Cloudflare Turnstile anti-spam check for guestbook posts and favorites (no accounts needed).
// The site key comes from /api/config; without one (local dev) no check runs and tokens are null.
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let siteKeyPromise = null;
let scriptPromise = null;

export class TurnstileError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TurnstileError';
  }
}

function siteKey() {
  siteKeyPromise ??= fetch('/api/config', { headers: { Accept: 'application/json' } })
    .then((response) => (response.ok ? response.json() : {}))
    .then((data) => data.turnstile_site_key || null)
    .catch(() => {
      siteKeyPromise = null;
      return null;
    });
  return siteKeyPromise;
}

function loadScript() {
  scriptPromise ??= new Promise((resolve, reject) => {
    if (window.turnstile) {
      resolve(window.turnstile);
      return;
    }
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      script.remove();
      scriptPromise = null;
      reject(new TurnstileError('Could not load the anti-spam check. Please try again.'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

// Resolves to a single-use token for `action` ("guestbook" or "favorite"), or null when disabled.
export async function turnstileToken(action) {
  const key = await siteKey();
  if (!key) return null;
  const turnstile = await loadScript();

  return new Promise((resolve, reject) => {
    const dialog = document.createElement('div');
    dialog.className = 'window turnstile-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', 'Security check');

    const titleBar = document.createElement('div');
    titleBar.className = 'title-bar';
    const titleText = document.createElement('div');
    titleText.className = 'title-bar-text';
    titleText.textContent = 'Security check';
    const controls = document.createElement('div');
    controls.className = 'title-bar-controls';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close');
    controls.appendChild(closeBtn);
    titleBar.append(titleText, controls);

    const body = document.createElement('div');
    body.className = 'window-body';
    const text = document.createElement('p');
    text.textContent = 'Checking that you are human. This keeps spam out of the guestbook.';
    const slot = document.createElement('div');
    slot.className = 'turnstile-slot';
    body.append(text, slot);
    dialog.append(titleBar, body);
    document.body.appendChild(dialog);

    let widgetId = null;
    let finished = false;
    function finish(error, token) {
      if (finished) return;
      finished = true;
      try {
        if (widgetId !== null) turnstile.remove(widgetId);
      } catch {
        // widget already gone
      }
      dialog.remove();
      if (error) reject(error);
      else resolve(token);
    }

    closeBtn.addEventListener('click', () => finish(new TurnstileError('Security check cancelled.')));
    try {
      widgetId = turnstile.render(slot, {
        sitekey: key,
        action,
        appearance: 'interaction-only',
        callback: (token) => finish(null, token),
        'error-callback': () => finish(new TurnstileError('Anti-spam check failed. Please try again.')),
        'expired-callback': () => finish(new TurnstileError('Security check expired. Please try again.')),
        'timeout-callback': () => finish(new TurnstileError('Security check timed out. Please try again.')),
      });
    } catch {
      finish(new TurnstileError('Could not start the anti-spam check. Please try again.'));
    }
  });
}
