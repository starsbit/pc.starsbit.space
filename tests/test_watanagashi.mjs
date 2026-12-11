import test from 'node:test';
import assert from 'node:assert/strict';
import { createCicadaLoop, isWatanagashi } from '../site/js/watanagashi.js';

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


test('automatic Watanagashi season includes June 1–30 only in local time', () => {
  assert.equal(isWatanagashi(new Date(2026, 4, 31, 23, 59, 59)), false);
  assert.equal(isWatanagashi(new Date(2026, 5, 1)), true);
  assert.equal(isWatanagashi(new Date(2026, 5, 30, 23, 59, 59)), true);
  assert.equal(isWatanagashi(new Date(2026, 6, 1)), false);
  assert.equal(isWatanagashi(new Date(2026, 11, 11)), false);
});
