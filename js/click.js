// click.js — count-in + click track using Web Audio scheduling.
// Modes: audio, light, both, haptic, silent.

export class Click {
  constructor({ flashEl, onBeat } = {}) {
    this.flashEl = flashEl || null;
    this.onBeat = onBeat || (() => {});
    this.ctx = null;
    this.bpm = 120;
    this.mode = 'audio';
    this.running = false;
    this.nextTickTime = 0;
    this.beat = 0;
    this.lookahead = 25; // ms
    this.scheduleAhead = 0.12; // s
    this.timer = null;
    this._flashTimeout = null;
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  // Start a count-in of N beats, then resolve. Caller can keep `start()`-ing
  // for the click that runs through the take, or call again.
  async countIn(beats, bpm, mode) {
    this.ensureContext();
    this.bpm = bpm;
    this.mode = mode;
    const period = 60 / bpm;
    const t0 = this.ctx.currentTime + 0.08;
    for (let i = 0; i < beats; i++) {
      const when = t0 + i * period;
      this._scheduleTick(when, true, beats - i, true);
    }
    // Wait for last beat plus a hair of headroom.
    const total = beats * period + 0.1;
    return new Promise((r) => setTimeout(r, total * 1000));
  }

  // Start a free-running click. Caller should stop() when done.
  start(bpm, mode) {
    this.ensureContext();
    this.bpm = bpm;
    this.mode = mode;
    this.running = true;
    this.beat = 0;
    this.nextTickTime = this.ctx.currentTime + 0.05;
    this._scheduler();
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  _scheduler() {
    if (!this.running) return;
    while (this.nextTickTime < this.ctx.currentTime + this.scheduleAhead) {
      const isDownbeat = this.beat % 4 === 0;
      this._scheduleTick(this.nextTickTime, isDownbeat, null, false);
      this.nextTickTime += 60 / this.bpm;
      this.beat++;
    }
    this.timer = setTimeout(() => this._scheduler(), this.lookahead);
  }

  _scheduleTick(when, accent, countLabel, isCountIn) {
    const audible = this.mode === 'audio' || this.mode === 'both';
    const visual = this.mode === 'light' || this.mode === 'both';
    const haptic = this.mode === 'haptic';

    if (audible) this._scheduleSound(when, accent);

    const delayMs = Math.max(0, (when - this.ctx.currentTime) * 1000);
    setTimeout(() => {
      if (visual) this._flash(accent);
      if (haptic && navigator.vibrate) navigator.vibrate(accent ? 50 : 30);
      this.onBeat({ accent, countLabel, isCountIn });
    }, delayMs);
  }

  _scheduleSound(when, accent) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    // Wood-block-ish: short pitched ping with steep envelope.
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1500 : 1000, when);
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(accent ? 0.6 : 0.4, when + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(when);
    osc.stop(when + 0.06);
  }

  _flash(accent) {
    if (!this.flashEl) return;
    if (this._flashTimeout) clearTimeout(this._flashTimeout);
    this.flashEl.classList.toggle('accent', !!accent);
    this.flashEl.classList.add('active');
    this._flashTimeout = setTimeout(() => {
      this.flashEl.classList.remove('active');
    }, 90);
  }
}
