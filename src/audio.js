// Весь звук синтезируется на лету через WebAudio — ни одного файла.
import { rand } from './util.js';
export class Audio {
  constructor() { this.sfx = true; this.music = true; this.last = {}; this.intensity = 0; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.master = c.createDynamicsCompressor(); this.master.threshold.value = -16; this.master.connect(c.destination);
    this.sg = c.createGain(); this.sg.gain.value = this.sfx ? .5 : 0; this.sg.connect(this.master); this.mg = c.createGain(); this.mg.gain.value = this.music ? .3 : 0; this.mg.connect(this.master);
    const n = this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .35; this.rev.connect(rg); rg.connect(this.mg);
    this.step = 0; this.nextT = c.currentTime + .1; this.timer = setInterval(() => this.sched(), 60);
  }
  setSfx(v) { this.sfx = v; if (this.sg) this.sg.gain.value = v ? .5 : 0; }
  setMusic(v) { this.music = v; if (this.mg) this.mg.gain.value = v ? .3 : 0; }
  osc(type, f0, f1, dur, vol, t = 0, out = this.sg) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), s = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + dur); g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(.0008, s + dur); o.connect(g); g.connect(out); o.start(s); o.stop(s + dur + .02); }
  noise(type, f0, f1, dur, vol, t = 0, q = 1, out = this.sg) { const c = this.ctx, b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), s = c.currentTime + t; b.buffer = this.nb; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, s); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), s + dur); g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(.0008, s + dur); b.connect(f); f.connect(g); g.connect(out); b.start(s, rand(.5)); b.stop(s + dur + .02); }
  play(n, a = 0) {
    if (!this.ctx || !this.sfx || this.ctx.state !== 'running') return; const now = this.ctx.currentTime, gap = { shot: .05, hit: .04, squish: .05, boom: .07, xp: .035, flame: .11, saw: .07, zap: .08, mine: .05, crunch: .1, spit: .05, hurt: .15 }[n] || .02; if (now - (this.last[n] || -1) < gap) return; this.last[n] = now; const r = rand(.93, 1.07);
    switch (n) {
      case 'shot': this.noise('bandpass', 1900 * r, 500, .09, .32, 0, .8); this.osc('square', 210 * r, 60, .07, .14); break;
      case 'hit': this.noise('highpass', 2600 * r, 1500, .03, .07); break;
      case 'squish': this.noise('lowpass', 1300 * r, 220, .11, .22, 0, 4); this.osc('sine', 190 * r, 60, .09, .12); break;
      case 'crunch': this.noise('lowpass', 1500, 150, .3, .5, 0, 3); this.osc('triangle', 150, 40, .3, .35); break;
      case 'boom': this.noise('lowpass', 900 * r, 60, .5, .75); this.osc('sine', 110 * r, 28, .45, .65); break;
      case 'thump': this.osc('sine', 260, 80, .13, .35); this.noise('bandpass', 700, 300, .07, .15); break;
      case 'zap': this.osc('sawtooth', 1500 * r, 160, .14, .1); this.noise('highpass', 3200, 6000, .12, .16); break;
      case 'flame': this.noise('bandpass', 520 * r, 260, .24, .15, 0, .6); break;
      case 'saw': this.osc('sawtooth', 900 * r, 640, .06, .05); this.noise('highpass', 4200, 3000, .05, .06); break;
      case 'frost': this.noise('highpass', 5200, 1500, .5, .2); this.osc('sine', 1500, 420, .5, .12); this.osc('triangle', 2300, 900, .35, .06); break;
      case 'xp': { const f = 620 * Math.pow(1.06, Math.min(14, a)); this.osc('sine', f, f * 1.35, .09, .12); break; }
      case 'gold': this.osc('square', 1250, 1250, .05, .06); this.osc('square', 1870, 1870, .12, .06, .05); break;
      case 'heal': [523, 659, 880].forEach((f, i) => this.osc('sine', f, f, .22, .16, i * .07)); break;
      case 'power': [330, 495, 660, 990].forEach((f, i) => this.osc('triangle', f, f * 1.02, .3, .16, i * .05)); break;
      case 'mine': this.noise('bandpass', 2300 * r, 900, .06, .3, 0, 2); this.osc('triangle', 920 * r, 500, .05, .12); break;
      case 'rock': this.noise('lowpass', 1100 * r, 120, .28, .5); this.osc('sine', 120, 45, .18, .3); break;
      case 'hurt': this.osc('sawtooth', 220, 70, .2, .3); this.noise('lowpass', 900, 200, .15, .35); break;
      case 'dash': this.noise('bandpass', 500, 2400, .2, .28, 0, 1.2); break;
      case 'spit': this.osc('sine', 520 * r, 170, .16, .14); this.noise('bandpass', 1200, 400, .12, .12, 0, 3); break;
      case 'fuse': this.osc('square', 900, 1700, .5, .07); break;
      case 'level': [392, 523, 659, 784, 1046].forEach((f, i) => { this.osc('triangle', f, f, .35, .2, i * .06); this.osc('sine', f * 2, f * 2, .25, .06, i * .06); }); break;
      case 'click': this.osc('triangle', 700, 900, .06, .16); break;
      case 'over': [392, 330, 262, 196].forEach((f, i) => this.osc('sawtooth', f, f * .97, .6, .12, i * .2)); break;
      case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => this.osc('triangle', f, f, .7, .2, i * .13)); break;
      case 'alarm': [0, .32, .64].forEach((t) => this.osc('square', 440, 620, .26, .1, t)); break;
      case 'roar': this.osc('sawtooth', 130, 45, .9, .4); this.osc('sawtooth', 97, 38, 1, .35); this.noise('lowpass', 700, 150, .9, .4, 0, 3); break;
      case 'land': this.noise('lowpass', 500, 40, 1.1, 1); this.osc('sine', 80, 24, .9, .9); break;
    }
  }
  // простая адаптивная музыка: чем опаснее, тем больше слоёв
  sched() {
    const c = this.ctx; if (!c || !this.music || c.state !== 'running') { if (c) this.nextT = c.currentTime + .1; return; } const beat = 60 / 112 / 4; if (this.nextT < c.currentTime - .3) this.nextT = c.currentTime + .05;
    while (this.nextT < c.currentTime + .18) {
      const s = this.step++, t = this.nextT - c.currentTime, I = this.intensity, bar = (s >> 4) % 8, root = [0, 0, -4, -4, 3, 3, -2, -5][bar], hz = (n) => 73.42 * Math.pow(2, n / 12), k = s % 16;
      if (I > .1 && [0, 3, 6, 8, 11, 14].includes(k)) { const f = hz(root) / (k === 14 ? .75 : 1); this.osc('sawtooth', f, f * .98, .16, .16 + I * .1, t, this.mg); this.osc('sine', f / 2, f / 2, .22, .35, t, this.mg); }
      if (k === 0) for (const n of [0, 7, 15, 19]) { this.osc('triangle', hz(root + n) * 2, hz(root + n) * 2, beat * 17, .05, t, this.rev); this.osc('sine', hz(root + n) * 2.01, hz(root + n) * 2.01, beat * 17, .07, t, this.mg); }
      if (I > .25 && k % 4 === 0) { this.osc('sine', 150, 42, .16, .75, t, this.mg); } if (I > .4 && k % 8 === 4) this.noise('bandpass', 1900, 900, .13, .35, t, .7, this.mg); if (I > .5 && k % 2 === 0) this.noise('highpass', 7500, 7000, .035, k % 4 === 2 ? .16 : .08, t, 1, this.mg);
      const arp = [0, 7, 12, 15, 19, 15, 12, 7]; if (s % 2 === 0 && (I > .3 || (bar % 2 && k < 8))) { const f = hz(root + arp[(s >> 1) % 8]) * 4; this.osc('square', f, f, .12, .022 + I * .02, t, this.rev); }
      this.nextT += beat;
    }
  }
}
