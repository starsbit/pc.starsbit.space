import test from 'node:test';
import assert from 'node:assert/strict';
import { createCicadaLoop, createDesktopHaunting, createCorruptionReveal, HIGURASHI_FADE_MS, higurashiClock } from '../site/js/watanagashi.js';

class AudioStub extends EventTarget {
  plays = 0;
  pauses = 0;
  currentTime = 0;
  rejected = false;
  async play() {
    this.plays++;
    if (this.rejected) throw new Error('Autoplay blocked');
  }
  pause() { this.pauses++; }
}
function setup(random = 0) {
  const audio = new AudioStub();
  const timers = new Map();
  let id = 0;
  const loop = createCicadaLoop(audio, {
    random: () => random,
    setTimer(fn, delay) { timers.set(++id, { fn, delay }); return id; },
    clearTimer(key) { timers.delete(key); },
  });
  return { audio, loop, timers };
}

test('each clip finishes before scheduling a long silent break, without overlapping audio', () => {
  const { audio, loop, timers } = setup(0.5);
  loop.setEnabled(true);
  loop.setEnabled(true);
  assert.equal(audio.plays, 1);
  assert.equal(audio.loop, false);
  assert.equal(timers.size, 0);
  audio.dispatchEvent(new Event('ended'));
  assert.equal(audio.plays, 1);
  const [key, timer] = [...timers][0];
  assert.equal(timer.delay, 105000);
  loop.retry();
  assert.equal(audio.plays, 1, 'user gestures do not shorten a scheduled break');
  timers.delete(key);
  timer.fn();
  assert.equal(audio.plays, 2);
  loop.destroy();
});

test('muting or hiding stops playback and cancels the next repeat', () => {
  const { audio, loop, timers } = setup();
  loop.setEnabled(true);
  audio.dispatchEvent(new Event('ended'));
  assert.equal(timers.size, 1);
  loop.setEnabled(false);
  assert.equal(audio.pauses, 1);
  assert.equal(audio.currentTime, 0);
  assert.equal(timers.size, 0);
  loop.retry();
  audio.dispatchEvent(new Event('ended'));
  assert.equal(audio.plays, 1);
  assert.equal(timers.size, 0);
  loop.setEnabled(true);
  assert.equal(audio.plays, 2);
  loop.destroy();
  audio.dispatchEvent(new Event('ended'));
  assert.equal(timers.size, 0);
});

test('autoplay rejection waits for a gesture and does not create a retry timer', async () => {
  const { audio, loop, timers } = setup();
  audio.rejected = true;
  loop.setEnabled(true);
  await Promise.resolve();
  assert.equal(timers.size, 0);
  audio.rejected = false;
  loop.retry();
  await Promise.resolve();
  assert.equal(audio.plays, 2);
  loop.retry();
  assert.equal(audio.plays, 2);
  loop.destroy();
});

test('a rejected play attempt cannot restart audio after the effect has stopped', async () => {
  const { audio, loop } = setup();
  audio.rejected = true;
  loop.setEnabled(true);
  loop.setEnabled(false);
  await Promise.resolve();
  loop.retry();
  assert.equal(audio.plays, 1);
  loop.destroy();
});


test('clock disturbances display June 1983 without changing the real date', () => {
  const real = new Date(2026, 11, 11, 14, 37);
  const normal = higurashiClock(real);
  const disturbed = higurashiClock(real, true);
  assert.equal(disturbed.text, '1983');
  assert.equal(disturbed.date.getFullYear(), 1983);
  assert.equal(disturbed.date.getMonth(), 5);
  assert.equal(disturbed.date.getDate(), 19);
  assert.equal(disturbed.date.getHours(), 14);
  assert.equal(normal.date.getTime(), real.getTime());
  assert.equal(real.getFullYear(), 2026);
  assert.equal(real.getMonth(), 11);
  assert.equal(higurashiClock(real).text, normal.text);
});

function hauntingSetup() {
  const classes = new Set();
  const surface = { classList: {
    add: value => classes.add(value),
    remove: value => classes.delete(value),
    toggle(value, enabled) { if (enabled) classes.add(value); else classes.delete(value); },
  } };
  const timers = new Map();
  let id = 0;
  let changes = 0;
  const haunting = createDesktopHaunting(surface, () => changes++, {
    random: () => 0,
    setTimer(fn, delay) { timers.set(++id, { fn, delay }); return id; },
    clearTimer(key) { timers.delete(key); },
  });
  function advance() {
    const [key, timer] = [...timers][0];
    timers.delete(key);
    timer.fn();
    return timer.delay;
  }
  return { haunting, classes, timers, advance, changes: () => changes };
}

test('haunting starts quietly, settles between disturbances, and never stacks timers', () => {
  const { haunting, classes, timers, advance } = hauntingSetup();
  assert.equal(timers.size, 0);
  haunting.setEnabled(true);
  haunting.setEnabled(true);
  assert.equal(timers.size, 1);
  assert.equal(classes.has('higurashi-disturbance'), false);
  assert.equal(advance(), 7000);
  assert.equal(classes.has('higurashi-disturbance'), true);
  assert.equal(advance(), 4200);
  assert.equal(classes.has('higurashi-disturbance'), false);
  assert.equal(timers.size, 1);
  haunting.setEnabled(false);
  assert.equal(timers.size, 0);
  assert.equal(classes.size, 0);
});

test('stopping or hiding during a disturbance immediately clears it and cancels all timers', () => {
  const { haunting, classes, timers, advance, changes } = hauntingSetup();
  haunting.setEnabled(true);
  advance();
  assert.equal(classes.has('higurashi-disturbance'), true);
  const before = changes();
  haunting.setEnabled(false);
  assert.equal(classes.size, 0);
  assert.equal(timers.size, 0);
  assert.equal(changes(), before + 1, 'clock can update immediately on cleanup');
  haunting.setEnabled(true);
  assert.equal(classes.has('higurashi-disturbance'), false);
  assert.equal(timers.size, 1);
  haunting.setEnabled(false);
});


function revealSetup() {
  const timers = new Map();
  const states = [];
  let id = 0;
  const reveal = createCorruptionReveal({ setEnabled: value => states.push(value) }, {
    setTimer(fn, delay) { timers.set(++id, { fn, delay }); return id; },
    clearTimer(key) { timers.delete(key); },
  });
  return { reveal, timers, states };
}

test('text appears only after the fade and remains enabled until explicitly stopped', () => {
  const { reveal, timers, states } = revealSetup();
  reveal.start();
  reveal.start();
  assert.deepEqual(states, []);
  assert.equal(timers.size, 1);
  const timer = [...timers.values()][0];
  assert.equal(timer.delay, HIGURASHI_FADE_MS);
  timer.fn();
  assert.deepEqual(states, [true]);
  assert.equal(timers.size, 0, 'there is no timer to turn the text back off');
  reveal.start();
  assert.deepEqual(states, [true]);
  reveal.stop();
  assert.deepEqual(states, [true, false]);
});

test('Escape before the fade cancels the pending text reveal, and the next trigger starts fresh', () => {
  const { reveal, timers, states } = revealSetup();
  reveal.start();
  const stale = [...timers.values()][0].fn;
  reveal.stop();
  assert.equal(timers.size, 0);
  stale();
  assert.deepEqual(states, [false]);
  reveal.start();
  assert.equal(timers.size, 1);
  assert.deepEqual(states, [false]);
  reveal.stop();
});

test('reduced motion reveals text immediately because the wallpaper transition is instantaneous', () => {
  const { reveal, timers, states } = revealSetup();
  reveal.start({ immediate: true });
  assert.deepEqual(states, [true]);
  assert.equal(timers.size, 0);
  reveal.stop();
});
