// Old-school odometer hit counter (from the shared /api/visits total) and a row of 88x31 badges.
import { recordPageVisit } from './visits.js';

const DIGITS = 7;

const BADGES = [
  { src: 'assets/badges/starsbit.svg', alt: 'starsbit.moe', href: 'https://starsbit.moe/' },
  { src: 'assets/badges/ie6.svg', alt: 'Best viewed with Internet Explorer 6 at 1024x768' },
  { src: 'assets/badges/notepad.svg', alt: 'Made with Notepad' },
  { src: 'assets/badges/python.svg', alt: 'Powered by Python' },
  { src: 'assets/badges/k3s.svg', alt: 'Self-hosted on k3s' },
  { src: 'assets/badges/bardle.svg', alt: 'Play Bardle', app: 'bardle' },
  { src: 'assets/badges/aniranker.svg', alt: 'AniRanker', app: 'aniranker' },
  { src: 'assets/badges/higurashi.svg', alt: 'When They Cry: higurashi.moe', href: 'https://higurashi.moe/' },
  { src: 'assets/badges/zukan.svg', alt: 'zukan.starsbit.moe', href: 'https://zukan.starsbit.moe/' },
  { src: 'assets/badges/noai.svg', alt: 'No AI training' },
];

export function createHitCounter() {
  const box = document.createElement('div');
  box.className = 'hit-counter';
  const label = document.createElement('span');
  label.className = 'hit-counter-label';
  label.textContent = 'You are visitor';
  const odo = document.createElement('span');
  odo.className = 'hit-counter-odometer';
  odo.setAttribute('aria-hidden', 'true');
  const sr = document.createElement('span');
  sr.className = 'visually-hidden';
  const wheels = [];
  for (let i = 0; i < DIGITS; i += 1) {
    const wheel = document.createElement('span');
    wheel.className = 'odo-digit';
    const strip = document.createElement('span');
    strip.className = 'odo-strip';
    strip.textContent = '0123456789';
    wheel.appendChild(strip);
    odo.appendChild(wheel);
    wheels.push(strip);
  }
  box.append(label, odo, sr);

  recordPageVisit().then((visits) => {
    if (visits === null) {
      label.textContent = 'Visitor counter offline';
      return;
    }
    const digits = String(visits).padStart(DIGITS, '0').slice(-DIGITS);
    sr.textContent = `You are visitor number ${visits}`;
    // Roll every wheel up to its digit, left wheels last like a real odometer.
    wheels.forEach((strip, i) => {
      strip.style.transitionDelay = `${(DIGITS - i) * 90}ms`;
      requestAnimationFrame(() => {
        strip.style.transform = `translateY(-${Number(digits[i]) * 10}%)`;
      });
    });
  });
  return box;
}

export function createBadgeRow(wm) {
  const row = document.createElement('div');
  row.className = 'badge-row';
  for (const badge of BADGES) {
    const img = document.createElement('img');
    img.src = badge.src;
    img.alt = badge.alt;
    img.title = badge.alt;
    img.width = 88;
    img.height = 31;
    img.loading = 'lazy';
    let el = img;
    if (badge.href) {
      el = document.createElement('a');
      el.href = badge.href;
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
      el.appendChild(img);
    } else if (badge.app) {
      el = document.createElement('button');
      el.type = 'button';
      el.className = 'badge-button';
      el.addEventListener('click', () => wm.openApp(badge.app));
      el.appendChild(img);
    }
    row.appendChild(el);
  }
  return row;
}

export function createRetroFooter(wm) {
  const footer = document.createElement('footer');
  footer.className = 'retro-footer';
  footer.append(createHitCounter(), createBadgeRow(wm));
  return footer;
}
