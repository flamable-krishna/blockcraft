// Procedural WebAudio sound synthesis (no external copyrighted assets)

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicVol = 0.5;
    this.sfxVol = 0.7;
    this.musicTimer = null;
    this.musicStep = 0;
    this.ambientTimer = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVol * 0.22;
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol * 0.65;
    this.sfxGain.connect(this.master);

    this.startMusic();
  }

  setMusicVolume(v) {
    this.musicVol = v;
    if (this.musicGain) this.musicGain.gain.value = v * 0.22;
  }
  setSfxVolume(v) {
    this.sfxVol = v;
    if (this.sfxGain) this.sfxGain.gain.value = v * 0.65;
  }

  _noise(duration = 0.15) {
    const ctx = this.ctx;
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * duration);
    const buf = ctx.createBuffer(1, len, sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    return src;
  }

  _tone(freq, dur, type = 'sine', gain = 0.3, slide = 0, dest = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g);
    g.connect(dest || this.sfxGain || this.master);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  play(name) {
    if (!this.ctx || this.sfxVol <= 0) return;
    switch (name) {
      case 'break':
      case 'mine': {
        const src = this._noise(0.12);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = name === 'mine' ? 750 : 1100;
        const g = this.ctx.createGain();
        g.gain.value = name === 'mine' ? 0.22 : 0.5;
        src.connect(filter); filter.connect(g); g.connect(this.sfxGain);
        src.start();
        this._tone(130, 0.08, 'triangle', 0.18, -40);
        break;
      }
      case 'place': {
        this._tone(190, 0.06, 'square', 0.14, -60);
        const src = this._noise(0.06);
        const g = this.ctx.createGain(); g.gain.value = 0.18;
        src.connect(g); g.connect(this.sfxGain); src.start();
        break;
      }
      case 'step': {
        const src = this._noise(0.05);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass'; filter.frequency.value = 400 + Math.random() * 200;
        const g = this.ctx.createGain(); g.gain.value = 0.12;
        src.connect(filter); filter.connect(g); g.connect(this.sfxGain); src.start();
        break;
      }
      case 'jump':
        this._tone(220, 0.1, 'sine', 0.1, 90);
        break;
      case 'hurt':
        this._tone(160, 0.18, 'sawtooth', 0.3, -80);
        break;
      case 'eat':
        this._tone(320, 0.08, 'triangle', 0.25, -90);
        setTimeout(() => this._tone(260, 0.08, 'triangle', 0.2, -60), 90);
        break;
      case 'craft':
        this._tone(440, 0.08, 'triangle', 0.2, 100);
        setTimeout(() => this._tone(660, 0.12, 'triangle', 0.2, 120), 80);
        break;
      case 'hit':
        this._tone(240, 0.09, 'square', 0.25, -100);
        break;
      case 'pickup':
        this._tone(620, 0.07, 'sine', 0.15, 180);
        break;
      case 'click':
        this._tone(380, 0.04, 'square', 0.08, -40);
        break;
    }
  }

  startMusic() {
    if (this.musicTimer || !this.ctx) return;
    // Gentle original pentatonic ambient loop
    const notes = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
    const pattern = [0, 2, 4, 2, 1, 3, 5, 3, 0, 4, 6, 4, 2, 1, 3, 2];
    this.musicTimer = setInterval(() => {
      if (this.musicVol <= 0 || !this.ctx || this.ctx.state !== 'running') return;
      const n = notes[pattern[this.musicStep % pattern.length]];
      this._tone(n, 1.6, 'sine', 0.18, 0, this.musicGain);
      if (this.musicStep % 4 === 0) this._tone(n / 2, 2.4, 'triangle', 0.14, 0, this.musicGain);
      this.musicStep++;
    }, 1250);
  }

  updateAmbient(dt, isNight) {
    if (!this.ctx || this.sfxVol <= 0) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 5 + Math.random() * 8;
      // Soft wind / distant bird or cricket
      const src = this._noise(1.2);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = isNight ? 1800 : 600;
      filter.Q.value = 3;
      const g = this.ctx.createGain(); g.gain.value = 0.04;
      src.connect(filter); filter.connect(g); g.connect(this.sfxGain); src.start();
    }
  }
}
