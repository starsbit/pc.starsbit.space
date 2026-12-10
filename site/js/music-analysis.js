// Signal-only metering: no generated motion or changes to audio output.
export const VISUALIZER_FFT_SIZE = 2048;
export const VISUALIZER_BAR_COUNT = 32;
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const follow = (current, target, dt, attack, release) =>
  current + (target - current) * (1 - Math.exp(-dt / (target > current ? attack : release)));

export function createAudioMeter(sampleRate, fftSize = VISUALIZER_FFT_SIZE) {
  const binHz = sampleRate / fftSize;
  const binCount = fftSize / 2;
  const lowHz = 40;
  const highHz = Math.min(16000, sampleRate / 2);
  const bands = Array.from({ length: VISUALIZER_BAR_COUNT }, (_, index) => {
    const low = lowHz * (highHz / lowHz) ** (index / VISUALIZER_BAR_COUNT);
    const high = lowHz * (highHz / lowHz) ** ((index + 1) / VISUALIZER_BAR_COUNT);
    const start = Math.max(1, Math.floor(low / binHz));
    const end = Math.min(binCount, Math.max(start + 1, Math.ceil(high / binHz)));
    return { low, high, start, end };
  });
  const levels = new Float32Array(VISUALIZER_BAR_COUNT);
  const peaks = new Float32Array(VISUALIZER_BAR_COUNT);
  const peakHold = new Float32Array(VISUALIZER_BAR_COUNT);
  const state = { levels, peaks, bands, rms: 0, energy: 0, beat: 0, waveOffset: 0 };
  let bassBaseline = 0;

  function bandLevel(frequencies, start, end) {
    let power = 0;
    for (let bin = start; bin < end; bin++) {
      const db = frequencies?.[bin];
      if (Number.isFinite(db)) power += 10 ** (Math.min(0, db) / 10);
    }
    const db = 10 * Math.log10(Math.max(1e-12, power / Math.max(1, end - start)));
    return clamp((db + 78) / 56);
  }

  function update(frequencies, waveform, delta, active = true) {
    const dt = Number.isFinite(delta) ? clamp(delta, 0, 0.1) : 1 / 60;
    let squareSum = 0;
    if (active && waveform) {
      for (const sample of waveform) squareSum += sample * sample;
    }
    state.rms = active && waveform?.length ? Math.sqrt(squareSum / waveform.length) : 0;
    // Gate FFT history on real time-domain silence, including after seek/pause.
    const audible = active && state.rms > 0.00005;
    for (let index = 0; index < bands.length; index++) {
      const { start, end } = bands[index];
      const target = audible ? bandLevel(frequencies, start, end) : 0;
      levels[index] = follow(levels[index], target, dt, 0.018, 0.14);
      if (levels[index] >= peaks[index]) {
        peaks[index] = levels[index];
        peakHold[index] = 0.12;
      } else {
        peakHold[index] = Math.max(0, peakHold[index] - dt);
        if (!peakHold[index]) peaks[index] = Math.max(levels[index], peaks[index] - dt * 0.9);
      }
    }
    state.energy = follow(state.energy, clamp(state.rms * 3), dt, 0.025, 0.16);
    const bass = audible ? bandLevel(frequencies, Math.max(1, Math.floor(40 / binHz)), Math.ceil(180 / binHz)) : 0;
    const onset = clamp((bass - bassBaseline - 0.04) * 3.5);
    bassBaseline = follow(bassBaseline, bass, dt, 0.3, 0.3);
    state.beat = follow(state.beat, onset, dt, 0.015, 0.16);

    state.waveOffset = 0;
    if (audible && waveform) {
      // Trigger the scope on a rising zero crossing for a steadier waveform.
      const windowSize = Math.min(1024, Math.floor(waveform.length / 2));
      for (let i = 1; i < waveform.length - windowSize; i++) {
        if (waveform[i - 1] <= 0 && waveform[i] > 0) { state.waveOffset = i; break; }
      }
    }
    return state;
  }

  function reset() {
    levels.fill(0);
    peaks.fill(0);
    peakHold.fill(0);
    state.rms = state.energy = state.beat = state.waveOffset = bassBaseline = 0;
  }
  return { update, reset, state };
}
