// app.js — orchestrator. Wires the state machine together.

import { Recorder, decodeBlob, drawMeter } from './recorder.js';
import { detectTempo, guessInstrument } from './tempo.js';
import { Click } from './click.js';
import { saveTake, storageEstimate } from './storage.js';
import { renderLibrary } from './library.js';
import { shareTake } from './share.js';
import { autoName } from './naming.js';
import { showScreen, announce, fmtTime, loadSettings, saveSettings } from './state.js';

const $ = (sel) => document.querySelector(sel);

const flashEl = $('#flash');
const meterCanvas = $('#meter');
const timerEl = $('#timer');
const recLabel = $('#rec-label');
const bpmNum = $('#bpm-num');
const bpmConfidence = $('#bpm-confidence');
const bpmCandidates = $('#bpm-candidates');
const bpmChips = $('#bpm-chips');
const tapBtn = $('#btn-tap');
const tapReadout = $('#tap-readout');
const photoWarn = $('#photo-warning');
const photoAck = $('#photo-ack');
const bleedWarn = $('#bleed-warning');
const startTake2Btn = $('#btn-start-take2');
const countNum = $('#count-num');
const takeNameInput = $('#take-name');
const metaBpm = $('#meta-bpm');
const metaInstrument = $('#meta-instrument');
const metaLength = $('#meta-length');
const playback = $('#playback');
const shareHint = $('#share-hint');
const settingsPhotoAck = $('#setting-photo-ack');
const settingsFunNaming = $('#setting-fun-naming');
const storageInfo = $('#storage-info');

const settings = loadSettings();
settingsPhotoAck.checked = !!settings.photoAck;
settingsFunNaming.checked = !!settings.funNaming;

const ctx = {
  recorder: null,
  click: new Click({ flashEl }),
  take1: null,
  take2: null,
  bpm: 120,
  detection: null,
  instrument: null,
  clickMode: settings.clickMode || 'audio',
  takePhase: 1, // 1 or 2
  blobUrl: null,
};

// ---------- IDLE ----------
$('#btn-record').addEventListener('click', () => beginTake(1));

// ---------- RECORDING ----------
$('#btn-stop').addEventListener('click', () => stopTake());

async function beginTake(phase) {
  ctx.takePhase = phase;
  recLabel.textContent = `Recording Take ${phase}`;
  showScreen('recording');
  announce(`Recording Take ${phase}`);
  timerEl.textContent = '0:00';

  ctx.recorder = new Recorder({
    onLevel: (lvl) => drawMeter(meterCanvas, lvl),
    onTick: (sec) => { timerEl.textContent = fmtTime(sec); },
    onMaxLength: () => stopTake(),
  });

  try {
    await ctx.recorder.start();
  } catch (err) {
    console.error(err);
    announce('Microphone permission denied.');
    alert('Microphone access is required to record.\n\n' + (err.message || err));
    showScreen('idle');
    return;
  }

  if (phase === 2 && ctx.clickMode !== 'silent') {
    // The count-in already finished; now run a free-running click for the take.
    ctx.click.start(ctx.bpm, ctx.clickMode);
  }
}

async function stopTake() {
  if (!ctx.recorder) return;
  ctx.click.stop();
  const result = await ctx.recorder.stop();
  ctx.recorder = null;
  if (!result || !result.blob) {
    showScreen('idle');
    return;
  }
  if (ctx.takePhase === 1) {
    ctx.take1 = result;
    showScreen('analyzing');
    announce('Stopped. Analyzing tempo.');
    await analyzeTake1();
  } else {
    ctx.take2 = result;
    await finalizeTake();
  }
}

// ---------- TEMPO ANALYSIS ----------
async function analyzeTake1() {
  try {
    const { samples, sampleRate } = await decodeBlob(ctx.take1.blob);
    const detection = await detectTempo(samples, sampleRate);
    ctx.detection = detection;
    ctx.bpm = detection.bpm;
    bpmNum.textContent = detection.bpm;
    const conf = Math.round(detection.confidence * 100);
    bpmConfidence.textContent = `confidence ${conf}%`;
    if (detection.confidence < 0.35 || detection.candidates.length > 1) {
      bpmChips.innerHTML = '';
      for (const c of detection.candidates) {
        const b = document.createElement('button');
        b.className = 'chip';
        b.textContent = `${c} bpm`;
        b.addEventListener('click', () => {
          ctx.bpm = c;
          bpmNum.textContent = c;
          announce(`Set to ${c} BPM`);
        });
        bpmChips.appendChild(b);
      }
      bpmCandidates.hidden = false;
    } else {
      bpmCandidates.hidden = true;
    }
    announce(`Tempo detected: ${detection.bpm} BPM`);
    showScreen('tempo');
  } catch (err) {
    console.error(err);
    ctx.bpm = 120;
    bpmNum.textContent = 120;
    bpmConfidence.textContent = `couldn't analyze — defaulted to 120`;
    bpmCandidates.hidden = true;
    showScreen('tempo');
  }
}

$('#bpm-up').addEventListener('click', () => { ctx.bpm = Math.min(240, ctx.bpm + 1); bpmNum.textContent = ctx.bpm; });
$('#bpm-down').addEventListener('click', () => { ctx.bpm = Math.max(40, ctx.bpm - 1); bpmNum.textContent = ctx.bpm; });
$('#btn-redetect').addEventListener('click', async () => {
  showScreen('analyzing');
  await analyzeTake1();
});

// Tap tempo
let tapTimes = [];
tapBtn.addEventListener('click', () => {
  const now = performance.now();
  if (tapTimes.length && (now - tapTimes[tapTimes.length - 1]) > 2000) tapTimes = [];
  tapTimes.push(now);
  if (tapTimes.length >= 2) {
    const intervals = [];
    for (let i = 1; i < tapTimes.length; i++) intervals.push(tapTimes[i] - tapTimes[i - 1]);
    const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const bpm = Math.round(60000 / avg);
    if (bpm >= 40 && bpm <= 240) {
      ctx.bpm = bpm;
      bpmNum.textContent = bpm;
      tapReadout.textContent = `${bpm} bpm`;
    }
  } else {
    tapReadout.textContent = 'tap again…';
  }
});

$('#btn-use-bpm').addEventListener('click', () => {
  // Pre-select stored click mode
  const radio = document.querySelector(`input[name="clickmode"][value="${ctx.clickMode}"]`);
  if (radio) radio.checked = true;
  updateClickModeUI();
  showScreen('clickmode');
});

// ---------- CLICK MODE ----------
function updateClickModeUI() {
  const checked = document.querySelector('input[name="clickmode"]:checked');
  const value = checked ? checked.value : null;
  ctx.clickMode = value;
  let canStart = !!value;

  // Bleed warning when audio mode w/o headphones (we can't reliably detect, so show informational).
  bleedWarn.hidden = !(value === 'audio' || value === 'both');

  // Photosensitivity warning for light/both — needs ack first time.
  const needsPhoto = value === 'light' || value === 'both';
  if (needsPhoto && !settings.photoAck) {
    photoWarn.hidden = false;
    canStart = canStart && photoAck.checked;
  } else {
    photoWarn.hidden = true;
  }
  startTake2Btn.disabled = !canStart;
}

document.querySelectorAll('input[name="clickmode"]').forEach((r) =>
  r.addEventListener('change', updateClickModeUI)
);
photoAck.addEventListener('change', () => {
  if (photoAck.checked) {
    settings.photoAck = true;
    saveSettings(settings);
    settingsPhotoAck.checked = true;
  }
  updateClickModeUI();
});

$('#btn-back-tempo').addEventListener('click', () => showScreen('tempo'));

$('#btn-start-take2').addEventListener('click', async () => {
  saveSettings({ ...settings, clickMode: ctx.clickMode });
  await runCountIn();
  beginTake(2);
});

// ---------- COUNT-IN ----------
async function runCountIn() {
  showScreen('countin');
  countNum.textContent = '4';
  let n = 4;
  const updateNum = ({ accent, countLabel }) => {
    if (countLabel != null) countNum.textContent = String(countLabel);
  };
  ctx.click.onBeat = updateNum;
  await ctx.click.countIn(4, ctx.bpm, ctx.clickMode);
}

// ---------- REVIEW ----------
async function finalizeTake() {
  showScreen('analyzing');
  announce('Saving your take.');
  // Light-touch instrument guess on Take 2.
  let instrument = 'instrument';
  try {
    const { samples, sampleRate } = await decodeBlob(ctx.take2.blob);
    const guess = await guessInstrument(samples, sampleRate);
    if (guess.confidence >= 0.35) instrument = guess.label;
  } catch {}
  ctx.instrument = instrument;

  const nameMode = settings.funNaming ? 'fun' : 'sensible';
  const name = autoName({ instrument, bpm: ctx.bpm, mode: nameMode });
  takeNameInput.value = name;

  metaBpm.textContent = `${ctx.bpm} bpm`;
  metaInstrument.textContent = instrument;
  metaLength.textContent = fmtTime(ctx.take2.duration);

  if (ctx.blobUrl) URL.revokeObjectURL(ctx.blobUrl);
  ctx.blobUrl = URL.createObjectURL(ctx.take2.blob);
  playback.src = ctx.blobUrl;
  shareHint.textContent = '';
  showScreen('review');
}

function currentTakePayload() {
  return {
    name: takeNameInput.value.trim() || autoName({ instrument: ctx.instrument, bpm: ctx.bpm, mode: settings.funNaming ? 'fun' : 'sensible' }),
    bpm: ctx.bpm,
    instrument: ctx.instrument,
    durationSec: ctx.take2.duration,
    recordedAt: Date.now(),
    clickMode: ctx.clickMode,
    mimeType: ctx.take2.mimeType,
    audioBlob: ctx.take2.blob,
    take1Blob: ctx.take1?.blob,
  };
}

$('#btn-name-sensible').addEventListener('click', () => {
  takeNameInput.value = autoName({ instrument: ctx.instrument, bpm: ctx.bpm, mode: 'sensible' });
});
$('#btn-name-fun').addEventListener('click', () => {
  takeNameInput.value = autoName({ instrument: ctx.instrument, bpm: ctx.bpm, mode: 'fun' });
});

$('#btn-discard').addEventListener('click', () => {
  if (!confirm('Discard this take?')) return;
  resetCtx();
  showScreen('idle');
});

$('#btn-save').addEventListener('click', async () => {
  const payload = currentTakePayload();
  await saveTake(payload);
  shareHint.textContent = 'Saved to library.';
  announce('Saved.');
});

$('#btn-share').addEventListener('click', async () => {
  const payload = currentTakePayload();
  // Save first so it's in the library too.
  await saveTake(payload);
  const result = await shareTake(payload);
  if (result.method === 'download') {
    shareHint.textContent = `Saved + downloaded — share sheet not available in this browser.`;
  } else if (result.cancelled) {
    shareHint.textContent = `Saved. Share cancelled.`;
  } else {
    shareHint.textContent = `Saved + shared.`;
  }
});

function resetCtx() {
  if (ctx.blobUrl) URL.revokeObjectURL(ctx.blobUrl);
  ctx.blobUrl = null;
  ctx.take1 = null;
  ctx.take2 = null;
  ctx.detection = null;
  ctx.instrument = null;
}

// ---------- LIBRARY + SETTINGS ----------
$('#btn-library').addEventListener('click', async () => {
  showScreen('library');
  await renderLibrary({ listEl: $('#library-list'), emptyEl: $('#library-empty') });
});
$('#btn-close-library').addEventListener('click', () => showScreen('idle'));

$('#btn-settings').addEventListener('click', async () => {
  showScreen('settings');
  const e = await storageEstimate();
  if (e?.usage != null && e?.quota != null) {
    storageInfo.textContent = `${(e.usage / 1024 / 1024).toFixed(1)} MB used / ${(e.quota / 1024 / 1024).toFixed(0)} MB available`;
  } else {
    storageInfo.textContent = 'unknown';
  }
});
$('#btn-close-settings').addEventListener('click', () => showScreen('idle'));

settingsPhotoAck.addEventListener('change', () => {
  settings.photoAck = settingsPhotoAck.checked;
  saveSettings(settings);
});
settingsFunNaming.addEventListener('change', () => {
  settings.funNaming = settingsFunNaming.checked;
  saveSettings(settings);
});

// Visibility: warn if user tabs away mid-record.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ctx.recorder) {
    announce('Recording continues in background.');
  }
});

// Boot
showScreen('idle');
