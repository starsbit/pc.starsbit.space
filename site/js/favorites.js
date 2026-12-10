// Public favorites with server-authoritative counts and an anonymous HttpOnly cookie.
// The first favorite of a visitor needs a Turnstile pass (server answers 403 turnstile_required).
import { turnstileToken } from './turnstile.js';

export function createFavoriteControl(kind, postId, initial = null, onChange = null) {
  const root = document.createElement('div');
  root.className = 'post-favorite';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'post-favorite-button';
  const status = document.createElement('span');
  status.className = 'post-favorite-status';
  status.setAttribute('role', 'status');
  root.append(button, status);
  let state = initial;
  let busy = false;

  function render() {
    button.disabled = busy;
    button.setAttribute('aria-pressed', String(Boolean(state?.favorited)));
    button.textContent = state
      ? `${state.favorited ? '★ Favorited' : '☆ Favorite'} (${state.favorite_count})`
      : '☆ Favorite';
    button.title = state?.favorited ? 'Remove your favorite' : 'Favorite this post';
  }

  async function request(change = false) {
    if (busy) return;
    busy = true;
    status.textContent = '';
    render();
    try {
      const target = { kind, post_id: String(postId) };
      const send = (extra = {}) => fetch(change ? '/api/favorites' : `/api/favorites?${new URLSearchParams(target)}`, {
        method: change ? 'POST' : 'GET',
        credentials: 'same-origin',
        headers: change ? { 'Content-Type': 'application/json' } : { Accept: 'application/json' },
        ...(change ? { body: JSON.stringify({ ...target, favorited: !state.favorited, ...extra }) } : {}),
      });
      let response = await send();
      let data = await response.json();
      if (change && response.status === 403 && String(data.code || '').startsWith('turnstile')) {
        const token = await turnstileToken('favorite');
        if (token) {
          response = await send({ turnstile_token: token });
          data = await response.json();
        }
      }
      if (!response.ok) {
        const retry = response.headers.get('Retry-After');
        throw new Error(`${data.error || 'Could not load favorites.'}${retry ? ` Try again in ${retry}s.` : ''}`);
      }
      state = data;
      if (change) {
        status.textContent = state.favorited ? 'Favorite added.' : 'Favorite removed.';
        onChange?.(state);
      }
    } catch (error) {
      status.textContent = `${error.message} Click the star to retry.`;
    } finally {
      busy = false;
      render();
    }
  }

  button.addEventListener('click', () => request(Boolean(state)));
  render();
  if (!state) request();
  return root;
}
