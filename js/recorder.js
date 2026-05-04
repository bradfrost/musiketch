// recorder.js — MediaRecorder wrapper with level meter and PCM extraction.

const MAX_TAKE_SECONDS = 600; // 10 min hard cap

export class Recorder {
  constructor({ onLevel, onTick, onMaxLength } = {}) {
    this.stream = null;
    this.mediaRecorder = null;
    this.chunks = [];
    this.startTime = 0;
    this.audioCtx = null;
    this.analyser = null;
    this.source = null;
    this.tickHandle = null;
    this.onLevel = onLevel || (() => {});
    this.onTick = onTick || (() => {});
    this.onMaxLength = onMaxLength || (() => {});
    this.mimeType = null;
  }

  static pickMimeType() {
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4;codecs=mp4a.40.2',
      'audio/mp4',
      'audio/ogg;codecs=opus',
      'audio/ogg',
    ];
    for (const c of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(c)) return c;
    }
    return '';
  }

  async start() {
    this.chunks = [];
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });

    this.mimeType = Recorder.pickMimeType();
    const opts = this.mimeType ? { mimeType: this.mimeType } : {};
    this.mediaRecorder = new MediaRecorder(this.stream, opts);
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    this.mediaRecorder.start(250);

    // Live analyser for level meter
    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    this.source = this.audioCtx.createMediaStreamSource(this.stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.source.connect(this.analyser);

    this.startTime = performance.now();
    this._tickLoop();
  }

  _tickLoop() {
    const buf = new Uint8Array(this.analyser.fftSize);
    const loop = () => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') return;
      this.analyser.getByteTimeDomainData(buf);
      // RMS
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buf.length);
      this.onLevel(Math.min(1, rms * 2));
      const elapsed = (performance.now() - this.startTime) / 1000;
      this.onTick(elapsed);
      if (elapsed >= MAX_TAKE_SECONDS) {
        this.onMaxLength();
        return;
      }
      this.tickHandle = requestAnimationFrame(loop);
    };
    this.tickHandle = requestAnimationFrame(loop);
  }

  async stop() {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        resolve(null);
        return;
      }
      this.mediaRecorder.onstop = async () => {
        const blob = new Blob(this.chunks, { type: this.mimeType || 'audio/webm' });
        const duration = (performance.now() - this.startTime) / 1000;
        this._teardown();
        resolve({ blob, duration, mimeType: blob.type });
      };
      this.mediaRecorder.stop();
    });
  }

  _teardown() {
    if (this.tickHandle) cancelAnimationFrame(this.tickHandle);
    this.tickHandle = null;
    if (this.source) try { this.source.disconnect(); } catch {}
    if (this.audioCtx && this.audioCtx.state !== 'closed') this.audioCtx.close().catch(() => {});
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.mediaRecorder = null;
    this.source = null;
    this.analyser = null;
    this.audioCtx = null;
  }
}

// Decode a blob into mono Float32 samples + sampleRate.
export async function decodeBlob(blob) {
  const arrayBuf = await blob.arrayBuffer();
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
  // We need a regular AudioContext to decode — Offline can decode too in modern browsers.
  let audioBuffer;
  try {
    audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
  } catch {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    audioBuffer = await ac.decodeAudioData(arrayBuf);
    ac.close().catch(() => {});
  }
  // Mix to mono
  const len = audioBuffer.length;
  const mono = new Float32Array(len);
  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < len; i++) mono[i] += data[i];
  }
  if (audioBuffer.numberOfChannels > 1) {
    const inv = 1 / audioBuffer.numberOfChannels;
    for (let i = 0; i < len; i++) mono[i] *= inv;
  }
  return { samples: mono, sampleRate: audioBuffer.sampleRate };
}

// Draw a simple level meter bar to a canvas context.
export function drawMeter(canvas, level) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  const bars = 40;
  const gap = 2;
  const bw = (width - gap * (bars - 1)) / bars;
  const active = Math.round(level * bars);
  for (let i = 0; i < bars; i++) {
    const t = i / (bars - 1);
    const isActive = i < active;
    ctx.fillStyle = isActive
      ? `hsl(${10 + t * 50}, 95%, ${55 - t * 10}%)`
      : 'rgba(255,255,255,0.08)';
    ctx.fillRect(i * (bw + gap), height * 0.2, bw, height * 0.6);
  }
}
