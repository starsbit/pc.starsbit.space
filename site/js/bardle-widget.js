// "Daily Bardle" desktop gadget: today's status, streak and time until the next puzzle.
// Streaks live in bardle.starsbit.moe's localStorage. A hidden frame of its /en-US/streak-bridge.html
// posts them here (same site, so the frame sees the same storage as playing Bardle directly or in IE).
import { playClick } from './sound.js';

const BARDLE_ORIGIN = 'https://bardle.starsbit.moe';
const BRIDGE_URL = `${BARDLE_ORIGIN}/en-US/streak-bridge.html`;
const LISTS = [
  { key: 'global', label: 'Global' },
  { key: 'japan', label: 'Japan' },
];
const DAY_MS = 86400000;

function utcDayInfo(date = new Date()) {
  const year = date.getUTCFullYear();
  const today = Date.UTC(year, date.getUTCMonth(), date.getUTCDate());
  return { year, doy: Math.round((today - Date.UTC(year, 0, 0)) / DAY_MS) };
}

function daysInYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

// Same rules as Bardle's GameService.getCurrentStreak().
export function describeStreak(data, now = new Date()) {
  const { year, doy } = utcDayInfo(now);
  if (!data || typeof data.count !== 'number' || data.lastWinDoy < 0) return { count: 0, state: 'new' };
  const playedToday = data.lastWinYear === year && data.lastWinDoy === doy;
  if (playedToday) return { count: data.count, state: data.count > 0 ? 'won' : 'lost' };
  const yesterday = data.lastWinYear === year
    ? doy - data.lastWinDoy === 1
    : data.lastWinYear === year - 1 && doy === 1
      && data.lastWinDoy >= daysInYear(data.lastWinYear) - 1;
  return { count: yesterday ? data.count : 0, state: 'open' };
}

function countdown(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const mins = Math.max(0, Math.floor((next - now.getTime()) / 60000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

export function initBardleWidget(wm) {
  const desktop = document.getElementById('xp-desktop');
  if (!desktop) return;

  const gadget = document.createElement('aside');
  gadget.className = 'bardle-gadget';
  gadget.setAttribute('aria-label', 'Daily Bardle');

  const head = document.createElement('div');
  head.className = 'bardle-gadget-head';
  const icon = document.createElement('img');
  icon.src = 'assets/icons/games/bardle.png';
  icon.alt = '';
  icon.width = 16;
  icon.height = 16;
  const title = document.createElement('span');
  title.textContent = 'Daily Bardle';
  const hide = document.createElement('button');
  hide.type = 'button';
  hide.className = 'bardle-gadget-close';
  hide.setAttribute('aria-label', 'Hide Daily Bardle');
  hide.textContent = '×';
  head.append(icon, title, hide);

  const rows = document.createElement('div');
  rows.className = 'bardle-gadget-rows';
  rows.setAttribute('role', 'status');
  const next = document.createElement('div');
  next.className = 'bardle-gadget-next';
  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'bardle-gadget-play';
  play.textContent = "Play today's Bardle";
  gadget.append(head, rows, next, play);

  let streaks = null;

  function render() {
    rows.replaceChildren();
    const now = new Date();
    let anyPlayed = false;
    for (const list of LISTS) {
      const info = describeStreak(streaks?.[list.key], now);
      if (info.state === 'new' && streaks !== null && list.key === 'japan') continue;
      anyPlayed ||= info.state !== 'new';
      const row = document.createElement('div');
      row.className = `bardle-gadget-row is-${info.state}`;
      const name = document.createElement('span');
      name.textContent = list.label;
      const flame = document.createElement('strong');
      flame.textContent = `🔥 ${info.count}`;
      flame.title = `${info.count} day streak`;
      const state = document.createElement('small');
      state.textContent = {
        won: 'Solved today ✓', lost: 'Missed today', open: 'Not played yet', new: streaks === null ? '…' : 'No streak yet',
      }[info.state];
      row.append(name, flame, state);
      rows.appendChild(row);
    }
    next.textContent = `Next student in ${countdown(now)} (00:00 UTC)`;
    play.textContent = anyPlayed ? "Play today's Bardle" : 'Play Bardle';
  }

  // Hidden bridge frame. It answers requests and pushes updates when Bardle saves a result.
  const bridge = document.createElement('iframe');
  bridge.className = 'bardle-bridge';
  bridge.title = 'Bardle streak bridge';
  bridge.tabIndex = -1;
  bridge.setAttribute('aria-hidden', 'true');
  bridge.src = BRIDGE_URL;
  const ask = () => bridge.contentWindow?.postMessage({ type: 'bardle-streak-request' }, BARDLE_ORIGIN);
  bridge.addEventListener('load', ask);
  window.addEventListener('message', (e) => {
    if (e.origin !== BARDLE_ORIGIN || e.source !== bridge.contentWindow || e.data?.type !== 'bardle-streak') return;
    streaks = e.data.streaks && typeof e.data.streaks === 'object' ? e.data.streaks : {};
    render();
  });

  play.addEventListener('click', () => {
    playClick();
    wm.openApp('bardle');
  });
  hide.addEventListener('click', () => {
    playClick();
    gadget.hidden = true;
    try { sessionStorage.setItem('bardle-gadget-hidden', '1'); } catch { /* storage blocked */ }
  });
  try { gadget.hidden = sessionStorage.getItem('bardle-gadget-hidden') === '1'; } catch { /* storage blocked */ }

  render();
  setInterval(() => {
    render();
    ask();
  }, 60000);
  // Behind the windows layer so app windows always cover the gadget.
  desktop.insertBefore(gadget, document.getElementById('windows-layer'));
  desktop.appendChild(bridge);
}
