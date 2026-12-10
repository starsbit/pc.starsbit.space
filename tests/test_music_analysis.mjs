import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioMeter, VISUALIZER_FFT_SIZE } from '../site/js/music-analysis.js';

const sampleRate = 48000;
function signal(hz, amplitude = 0.3) {
  const spectrum = new Float32Array(VISUALIZER_FFT_SIZE / 2).fill(-Infinity);
  spectrum[Math.round(hz * VISUALIZER_FFT_SIZE / sampleRate)] = 20 * Math.log10(amplitude);
  const wave = Float32Array.from({ length: VISUALIZER_FFT_SIZE }, (_, index) =>
    amplitude * Math.sin(2 * Math.PI * hz * index / sampleRate));
  return { spectrum, wave };
}
function feed(meter, input, seconds, fps = 60, active = true) {
  for (let frame = 0; frame < Math.round(seconds * fps); frame++) {
    meter.update(input.spectrum, input.wave, 1 / fps, active);
  }
  return meter.state;
}
const silence = { spectrum: new Float32Array(VISUALIZER_FFT_SIZE / 2).fill(-Infinity), wave: new Float32Array(VISUALIZER_FFT_SIZE) };

test('bass, midrange and treble tones light up different logarithmic frequency bands', () => {
  let previous = -1;
  for (const hz of [90, 1000, 8000]) {
    const meter = createAudioMeter(sampleRate);
    const state = feed(meter, signal(hz), 0.2);
    const dominant = Array.from(state.levels).indexOf(Math.max(...state.levels));
    assert.ok(dominant > previous);
    const band = state.bands[dominant];
    assert.ok(hz >= band.low * 0.7 && hz <= band.high * 1.3);
    previous = dominant;
  }
});

test('waveform RMS measures amplitude and quiet input has less energy', () => {
  const loud = feed(createAudioMeter(sampleRate), signal(1000, 0.5), 0.2);
  const quiet = feed(createAudioMeter(sampleRate), signal(1000, 0.05), 0.2);
  assert.ok(Math.abs(loud.rms - 0.5 / Math.sqrt(2)) < 0.005);
  assert.ok(Math.abs(loud.rms / quiet.rms - 10) < 0.01);
  assert.ok(loud.energy > quiet.energy);
  assert.ok(Math.max(...loud.levels) > Math.max(...quiet.levels));
});

test('pause or silence settles bars even if the FFT still contains old sound', () => {
  for (const paused of [false, true]) {
    const meter = createAudioMeter(sampleRate);
    const tone = signal(90);
    feed(meter, tone, 0.2);
    const stale = { spectrum: tone.spectrum, wave: silence.wave };
    const state = feed(meter, paused ? tone : stale, 1.5, 60, !paused);
    assert.equal(state.rms, 0);
    assert.ok(Math.max(...state.levels) < 0.001);
    assert.ok(Math.max(...state.peaks) < 0.01);
    assert.ok(state.energy < 0.001);
  }
});

test('meter response is independent of display refresh rate', () => {
  const tone = signal(1000, 0.1);
  const a = feed(createAudioMeter(sampleRate), tone, 0.2, 30);
  const b = feed(createAudioMeter(sampleRate), tone, 0.2, 120);
  for (let i = 0; i < a.levels.length; i++) assert.ok(Math.abs(a.levels[i] - b.levels[i]) < 0.00001);
  assert.ok(Math.abs(a.energy - b.energy) < 0.00001);
});

test('bass onsets pulse while steady bass settles, and waveform trigger rises through zero', () => {
  const meter = createAudioMeter(sampleRate);
  const tone = signal(90);
  const initial = feed(meter, tone, 0.05).beat;
  const steady = feed(meter, tone, 2).beat;
  assert.ok(initial > 0.1);
  assert.ok(steady < initial * 0.1);
  const offset = meter.state.waveOffset;
  assert.ok(offset > 0);
  assert.ok(tone.wave[offset - 1] <= 0 && tone.wave[offset] > 0);
  meter.reset();
  assert.equal(meter.state.beat, 0);
  assert.equal(Math.max(...meter.state.peaks), 0);
});
