// tempo.js — onset-envelope autocorrelation tempo estimation.
//
// Pipeline:
//  1. Downsample mono to ~11025 Hz for speed.
//  2. Compute frame-energy (~46 ms hop) → onset envelope = positive d/dt of energy.
//  3. Autocorrelate the onset envelope across BPM range.
//  4. Pick the lag with the highest correlation; consider half/double for ambiguity.
//
// This is the spike implementation. The spec defers final library choice
// (aubio.js / Essentia.js / web-audio-beat-detector) — swap one in here later.

const TARGET_SR = 11025;
const HOP = 512;            // ~46ms hop @ 11025
const MIN_BPM = 60;
const MAX_BPM = 200;

function downsample(samples, srIn, srOut) {
  if (srIn === srOut) return samples;
  const ratio = srIn / srOut;
  const outLen = Math.floor(samples.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = i * ratio;
    const lo = Math.floor(idx);
    const hi = Math.min(samples.length - 1, lo + 1);
    const frac = idx - lo;
    out[i] = samples[lo] * (1 - frac) + samples[hi] * frac;
  }
  return out;
}

function onsetEnvelope(samples, sampleRate, hop) {
  const frameCount = Math.floor((samples.length - hop) / hop);
  const env = new Float32Array(Math.max(0, frameCount));
  let prevEnergy = 0;
  for (let f = 0; f < frameCount; f++) {
    let e = 0;
    const start = f * hop;
    for (let i = 0; i < hop; i++) {
      const s = samples[start + i];
      e += s * s;
    }
    e = Math.sqrt(e / hop);
    // Half-wave rectified diff (onset emphasis).
    const d = e - prevEnergy;
    env[f] = d > 0 ? d : 0;
    prevEnergy = e;
  }
  // Normalize to 0..1
  let max = 0;
  for (let i = 0; i < env.length; i++) if (env[i] > max) max = env[i];
  if (max > 0) for (let i = 0; i < env.length; i++) env[i] /= max;
  return env;
}

function autocorrelate(env, minLag, maxLag) {
  const result = new Float32Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const n = env.length - lag;
    for (let i = 0; i < n; i++) {
      sum += env[i] * env[i + lag];
    }
    result[lag] = n > 0 ? sum / n : 0;
  }
  return result;
}

function findPeaks(arr, minLag, maxLag) {
  const peaks = [];
  for (let i = minLag + 1; i < maxLag; i++) {
    if (arr[i] > arr[i - 1] && arr[i] > arr[i + 1]) {
      peaks.push({ lag: i, value: arr[i] });
    }
  }
  peaks.sort((a, b) => b.value - a.value);
  return peaks;
}

export async function detectTempo(samples, sampleRate) {
  const ds = downsample(samples, sampleRate, TARGET_SR);
  const env = onsetEnvelope(ds, TARGET_SR, HOP);
  if (env.length < 32) {
    return { bpm: 120, confidence: 0, candidates: [120] };
  }

  const framesPerSec = TARGET_SR / HOP;
  const minLag = Math.floor(framesPerSec * (60 / MAX_BPM));
  const maxLag = Math.ceil(framesPerSec * (60 / MIN_BPM));
  const ac = autocorrelate(env, minLag, maxLag);

  const peaks = findPeaks(ac, minLag, maxLag).slice(0, 8);
  if (!peaks.length) return { bpm: 120, confidence: 0, candidates: [120] };

  const top = peaks[0];
  const topBpm = 60 * framesPerSec / top.lag;

  // Confidence: top peak vs mean of all peaks.
  let mean = 0;
  for (let i = minLag; i <= maxLag; i++) mean += ac[i];
  mean /= (maxLag - minLag + 1);
  const confidence = Math.max(0, Math.min(1, (top.value - mean) / (top.value + 1e-6)));

  const round = (b) => Math.round(b);
  const candidates = new Set([round(topBpm)]);
  // Half/double-time ambiguity is common — surface them.
  if (topBpm * 2 <= MAX_BPM) candidates.add(round(topBpm * 2));
  if (topBpm / 2 >= MIN_BPM) candidates.add(round(topBpm / 2));
  // Pull in second-best peak too.
  if (peaks[1]) {
    const b2 = 60 * framesPerSec / peaks[1].lag;
    if (b2 >= MIN_BPM && b2 <= MAX_BPM) candidates.add(round(b2));
  }

  return {
    bpm: round(topBpm),
    confidence,
    candidates: [...candidates].sort((a, b) => a - b),
  };
}

// Simple instrument fingerprint heuristic — best-effort.
// Decide by spectral centroid + zero-crossing rate. Honest "low confidence" friendly.
export async function guessInstrument(samples, sampleRate) {
  if (samples.length < sampleRate * 0.5) return { label: 'instrument', confidence: 0 };
  const N = Math.min(samples.length, sampleRate * 4);
  let zcr = 0;
  let energy = 0;
  for (let i = 1; i < N; i++) {
    if ((samples[i - 1] >= 0) !== (samples[i] >= 0)) zcr++;
    energy += samples[i] * samples[i];
  }
  zcr /= N;
  energy = Math.sqrt(energy / N);

  // Spectral centroid via simple DFT on a short window.
  const win = 2048;
  const slice = samples.slice(Math.floor(N / 2), Math.floor(N / 2) + win);
  let centroidNum = 0, centroidDen = 0;
  for (let k = 1; k < win / 2; k++) {
    let re = 0, im = 0;
    for (let n = 0; n < win; n++) {
      const a = (-2 * Math.PI * k * n) / win;
      re += slice[n] * Math.cos(a);
      im += slice[n] * Math.sin(a);
    }
    const mag = Math.sqrt(re * re + im * im);
    const freq = (k * sampleRate) / win;
    centroidNum += freq * mag;
    centroidDen += mag;
  }
  const centroid = centroidDen > 0 ? centroidNum / centroidDen : 0;

  // Buckets — low confidence by design.
  let label = 'instrument';
  let confidence = 0.3;
  if (energy < 0.005) {
    label = 'instrument';
    confidence = 0.0;
  } else if (centroid < 250) {
    label = 'bass';
    confidence = 0.5;
  } else if (centroid < 600 && zcr < 0.08) {
    label = 'guitar';
    confidence = 0.4;
  } else if (centroid < 900 && zcr < 0.12) {
    label = 'ukulele';
    confidence = 0.4;
  } else if (zcr > 0.18) {
    label = 'drums';
    confidence = 0.45;
  } else if (centroid > 1500) {
    label = 'voice';
    confidence = 0.35;
  } else {
    label = 'instrument';
    confidence = 0.2;
  }
  return { label, confidence };
}
