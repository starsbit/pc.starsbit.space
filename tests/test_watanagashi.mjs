import test from 'node:test';
import assert from 'node:assert/strict';
import { isWatanagashi, seasonalClock } from '../site/js/watanagashi.js';

test('June begins and ends in the visitor’s local calendar', () => {
  assert.equal(isWatanagashi(new Date(2026, 4, 31, 23, 59, 59)), false);
  assert.equal(isWatanagashi(new Date(2026, 5, 1)), true);
  assert.equal(isWatanagashi(new Date(2026, 5, 30, 23, 59, 59)), true);
  assert.equal(isWatanagashi(new Date(2026, 6, 1)), false);
});
test('the glitch changes only a copy of the displayed date and only in June', () => {
  const june = new Date(2026, 5, 19, 20, 30);
  const { displayed, glitch } = seasonalClock(june, () => 0);
  assert.equal(glitch, true);
  assert.equal(displayed.getFullYear(), 1983);
  assert.equal(june.getFullYear(), 2026);
  assert.equal(displayed.getHours(), 20);
  assert.equal(seasonalClock(june, () => 1).glitch, false);
  assert.equal(seasonalClock(new Date(2026, 11, 10), () => 0).glitch, false);
});
