// Tiny chiptune engine: schedules notes ahead with WebAudio. Two songs: menu and play.
'use strict';

const Music = {
  gain: null,
  song: null,
  want: null,
  step: 0,
  nextT: 0,
  timer: null,

  // midi note -> Hz
  hz: n => 440 * Math.pow(2, (n - 69) / 12),

  songs: {
    menu: {
      bpm: 100,
      chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], // C Am F G
      lead: [72, -1, 76, 74, 72, -1, 67, -1, 69, -1, 72, 69, 67, -1, -1, -1,
        65, -1, 69, 67, 65, -1, 64, -1, 62, -1, 67, 66, 67, -1, -1, -1],
      bassType: 'triangle', leadType: 'triangle', arp: true,
    },
    play: {
      bpm: 132,
      chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], // Am F C G
      lead: [76, -1, 76, 79, 81, -1, 79, 76, 77, -1, 76, 74, 72, -1, 74, -1,
        76, -1, 79, -1, 84, 83, 81, 79, 79, -1, 77, -1, 74, -1, 71, -1],
      bassType: 'square', leadType: 'square', arp: false,
    },
  },

  init() {
    if (!Sfx.ctx || this.gain) return;
    this.gain = Sfx.ctx.createGain();
    this.gain.gain.value = 0.0;
    this.gain.connect(Sfx.ctx.destination);
    this.timer = setInterval(() => this.tick(), 90);
  },

  play(name) {
    this.want = name;
    if (!Sfx.ctx) return; // starts after the first tap creates the audio context
    this.init();
    if (this.song !== name) {
      this.song = name;
      this.step = 0;
      this.nextT = Sfx.ctx.currentTime + 0.1;
    }
    this.applyVolume();
  },

  applyVolume() {
    if (!this.gain) return;
    const on = Save.data && Save.data.music !== false && Save.data.sound;
    this.gain.gain.setTargetAtTime(on ? 0.5 : 0, Sfx.ctx.currentTime, 0.2);
  },

  note(freq, t, dur, type, vol) {
    const c = Sfx.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.gain);
    o.start(t);
    o.stop(t + dur + 0.05);
  },

  tick() {
    if (!Sfx.ctx || !this.song || Sfx.ctx.state !== 'running') return;
    const s = this.songs[this.song];
    const sixteenth = 60 / s.bpm / 4;
    const c = Sfx.ctx;
    if (this.nextT < c.currentTime - 0.5) this.nextT = c.currentTime + 0.05;
    while (this.nextT < c.currentTime + 0.35) {
      const st = this.step;
      const bar = Math.floor(st / 16) % s.chords.length;
      const chord = s.chords[bar];
      const t = this.nextT;
      // bass on 8ths
      if (st % 2 === 0) this.note(this.hz(chord[0] - 12 + (st % 8 === 4 ? 7 : 0)), t, sixteenth * 1.8, s.bassType, 0.05);
      // arpeggio / chord stabs
      if (s.arp) this.note(this.hz(chord[st % 3] + 12), t, sixteenth * 1.5, 'sine', 0.025);
      else if (st % 4 === 2) for (const n of chord) this.note(this.hz(n + 12), t, sixteenth * 1.2, 'triangle', 0.015);
      // lead
      const ln = s.lead[st % s.lead.length];
      if (ln > 0) this.note(this.hz(ln), t, sixteenth * 1.9, s.leadType, s.leadType === 'square' ? 0.022 : 0.04);
      // optional extra layers used by the Timber Tycoon songs
      if (s.counter) { const cn = s.counter[st % s.counter.length]; if (cn > 0) this.note(this.hz(cn), t, sixteenth * 6, 'sine', 0.022); }
      if (s.drum && st % 4 === 0) this.note(this.hz(st % 8 === 0 ? 38 : 45), t, sixteenth * 1.2, 'sine', 0.07);
      if (s.bells && st % 8 === 0) this.note(this.hz(chord[2] + 24), t, sixteenth * 4, 'sine', 0.016);
      // hats for the play song
      if (!s.arp && st % 2 === 1) this.hat(t);
      this.step++;
      this.nextT += sixteenth;
    }
  },

  hat(t) {
    const c = Sfx.ctx;
    if (!this.noiseBuf) {
      const len = Math.floor(c.sampleRate * 0.05);
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = c.createBufferSource();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    g.gain.value = 0.03;
    src.buffer = this.noiseBuf;
    src.connect(f); f.connect(g); g.connect(this.gain);
    src.start(t);
  },
};

// Short vibration on phones (ignored where unsupported or turned off).
function buzz(ms) {
  if (!Save.data || Save.data.vibrate === false) return;
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ }
}
