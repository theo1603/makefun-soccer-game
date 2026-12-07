// audio.js — all sound is synthesised with WebAudio, no files: boot-on-ball
// thumps, the referee's whistle, a crowd bed that swells when the ball nears a
// goal and erupts on a goal, post clangs, and little UI blips. The context is
// created on the first user gesture, as browsers require.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.ctx.destination);
    this.startCrowdBed();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
    return this.muted;
  }

  // Filtered noise loop = a stadium crowd. Its level follows the excitement
  // value the match feeds in each frame.
  startCrowdBed() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.45;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    src.connect(filter).connect(this.crowdGain).connect(this.master);
    src.start();
  }

  setCrowd(level) {
    if (!this.crowdGain) return;
    const target = 0.045 + Math.min(1, level) * 0.30;
    this.crowdGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18);
  }

  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g).connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  noiseBurst(dur, freq, gain) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
  }

  kick(power = 0.5) {
    this.noiseBurst(0.09, 420 + power * 500, 0.25 + power * 0.4);
    this.tone(95, 0.1, 'sine', 0.22 + power * 0.25, 48);
  }

  tackle() { this.noiseBurst(0.14, 300, 0.3); }
  post() { this.tone(1180, 0.5, 'triangle', 0.16, 900); this.tone(1760, 0.3, 'sine', 0.07); }
  save() { this.noiseBurst(0.12, 700, 0.35); this.tone(180, 0.12, 'sine', 0.2, 90); }
  blip() { this.tone(660, 0.07, 'square', 0.05); }
  select() { this.tone(520, 0.09, 'square', 0.06); this.tone(780, 0.12, 'square', 0.06); }

  whistle(times = 1) {
    if (!this.ctx) return;
    for (let i = 0; i < times; i++) {
      const start = this.ctx.currentTime + i * 0.34;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 42;
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain).connect(osc.frequency);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.055, start + 0.02);
      g.gain.setValueAtTime(0.055, start + (times > 1 && i === times - 1 ? 0.55 : 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, start + (times > 1 && i === times - 1 ? 0.62 : 0.26));
      osc.connect(g).connect(this.master);
      osc.start(start); lfo.start(start);
      osc.stop(start + 0.7); lfo.stop(start + 0.7);
    }
  }

  // The roar: crowd bed surges and a wash of voices (detuned saws through a
  // bandpass) rises and falls over about two seconds.
  goalRoar() {
    if (!this.ctx) return;
    this.setCrowd(1);
    const ctx = this.ctx;
    for (let i = 0; i < 7; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 750 + i * 90;
      filter.Q.value = 2.2;
      osc.type = 'sawtooth';
      const base = 210 + Math.random() * 130;
      osc.frequency.setValueAtTime(base, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(base * 1.45, ctx.currentTime + 0.35);
      osc.frequency.linearRampToValueAtTime(base * 1.1, ctx.currentTime + 1.9);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.028, ctx.currentTime + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.1);
      osc.connect(filter).connect(g).connect(this.master);
      osc.start();
      osc.stop(ctx.currentTime + 2.2);
    }
  }
}
