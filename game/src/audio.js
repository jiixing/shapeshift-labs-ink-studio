// ---- audio.js
// Sound: layered, punchy effects and a generative score of taiko, shamisen, koto and shakuhachi.
// Everything is synthesised; a compressor glues it, a generated hall reverb gives it space.
const SFX = (() => {
  let ac = null, master, comp, sfxBus, musBus, verb, verbIn, noiseBuf, distCurve, crunchCurve;
  let musicOn = true, sfxOn = true;
  const last = {};
  const N = m => 440 * Math.pow(2, (m - 69) / 12);

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    let ctx;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    build(ctx);
    if (musicOn) startMusic();
  }
  // the whole graph on a context (live, or offline for rendering a soundtrack)
  function build(ctx) {
    ac = ctx;
    calmBus = fightBus = null;
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
    master = ac.createGain();
    master.gain.value = 0.9;
    comp.connect(master).connect(ac.destination);
    // effects get a low shelf so every impact has weight
    const shelf = ac.createBiquadFilter();
    shelf.type = 'lowshelf'; shelf.frequency.value = 140; shelf.gain.value = 5;
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.95 * vol.sfx / 0.8; sfxBus.connect(shelf).connect(comp);
    musBus = ac.createGain(); musBus.gain.value = musicOn ? 0.5 * vol.music / 0.7 : 0; musBus.connect(comp);
    // a hall: decaying stereo noise as the impulse response
    verb = ac.createConvolver();
    const len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    verb.buffer = ir;
    verbIn = ac.createGain(); verbIn.gain.value = 0.32;
    const verbOut = ac.createGain(); verbOut.gain.value = 0.55;
    verbIn.connect(verb).connect(verbOut).connect(comp);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const curve = k => { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); } return c; };
    distCurve = curve(6);
    crunchCurve = curve(40);
  }

  // ---------------------------------------------------------------- building blocks
  // out(vol, pan, rev): a gain feeding the bus (and the reverb), optionally panned
  function out(vol, pan, rev, bus) {
    const g = ac.createGain();
    g.gain.value = vol;
    let n = g;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); n = p; }
    n.connect(bus || sfxBus);
    if (rev) { const r = ac.createGain(); r.gain.value = rev; n.connect(r).connect(verbIn); }
    return g;
  }
  function envGain(t, a, peak, dec, shape) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    if (shape === 'lin') g.gain.linearRampToValueAtTime(0.0001, t + a + dec);
    else g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    return g;
  }
  function osc(type, f0, f1, t, dur, vol, dest, o) {
    o = o || {};
    const s = ac.createOscillator();
    s.type = type;
    s.frequency.setValueAtTime(f0, t);
    if (f1) s.frequency.exponentialRampToValueAtTime(f1, t + (o.glide || dur));
    if (o.detune) s.detune.value = o.detune;
    const g = envGain(t, o.a || 0.003, vol, dur, o.shape);
    let n = s;
    if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lp1) f.frequency.exponentialRampToValueAtTime(o.lp1, t + dur); f.Q.value = o.q || 0.7; n.connect(f); n = f; }
    if (o.dist) { const w = ac.createWaveShaper(); w.curve = o.dist === 2 ? crunchCurve : distCurve; n.connect(w); n = w; }
    n.connect(g).connect(dest);
    s.start(t);
    s.stop(t + (o.a || 0.003) + dur + 0.05);
    return s;
  }
  function noise(t, dur, vol, dest, o) {
    o = o || {};
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    f.Q.value = o.q || 1;
    const g = envGain(t, o.a || 0.002, vol, dur, o.shape);
    let n = f;
    s.connect(f);
    if (o.dist) { const w = ac.createWaveShaper(); w.curve = o.dist === 2 ? crunchCurve : distCurve; f.connect(w); n = w; }
    n.connect(g).connect(dest);
    s.start(t, Math.random());
    s.stop(t + (o.a || 0.002) + dur + 0.05);
  }
  // FM bell: metal, gongs, chimes
  function bell(t, f, dur, vol, dest, ratio, index) {
    const c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain();
    c.frequency.value = f;
    m.frequency.value = f * (ratio || 3.5);
    mg.gain.setValueAtTime(f * (index || 4), t);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur);
    m.connect(mg).connect(c.frequency);
    const g = envGain(t, 0.002, vol, dur);
    c.connect(g).connect(dest);
    c.start(t); m.start(t);
    c.stop(t + dur + 0.05); m.stop(t + dur + 0.05);
  }
  // a low body thump, the weight under every hit
  function thump(t, f0, f1, dur, vol, dest) {
    osc('sine', f0, f1, t, dur, vol, dest, { glide: dur * 0.6 });
  }

  // ---------------------------------------------------------------- effects
  const P = {
    swing(t, d) {
      noise(t, 0.16, 0.5, d, { type: 'bandpass', f: 900, f1: 3800, q: 1.6, a: 0.02 });
      noise(t + 0.03, 0.12, 0.25, d, { type: 'highpass', f: 5000, q: 0.5 });
    },
    swing2(t, d) {
      noise(t, 0.26, 0.6, d, { type: 'bandpass', f: 600, f1: 3000, q: 1.3, a: 0.03 });
      thump(t + 0.02, 140, 60, 0.18, 0.25, d);
      noise(t + 0.06, 0.2, 0.25, d, { type: 'highpass', f: 4500 });
    },
    hit(t, d) {
      thump(t, 150, 45, 0.2, 0.85, d);
      noise(t, 0.09, 0.6, d, { type: 'lowpass', f: 2600, f1: 500, dist: 2 });
      noise(t, 0.05, 0.35, d, { type: 'highpass', f: 3500 });
      bell(t, 1800 + Math.random() * 400, 0.18, 0.06, d, 2.7, 3);
    },
    crit(t, d) {
      thump(t, 180, 40, 0.3, 1, d);
      noise(t, 0.14, 0.7, d, { type: 'lowpass', f: 3500, f1: 400, dist: 2 });
      bell(t, 1320, 0.7, 0.18, d, 3.01, 6);
      bell(t + 0.01, 1980, 0.5, 0.1, d, 2.4, 3);
      noise(t, 0.4, 0.2, d, { type: 'highpass', f: 6000 });
    },
    dash(t, d) {
      noise(t, 0.24, 0.45, d, { type: 'bandpass', f: 400, f1: 2600, q: 0.9, a: 0.015 });
      osc('sine', 300, 900, t, 0.15, 0.06, d);
    },
    hurt(t, d) {
      thump(t, 110, 35, 0.35, 0.9, d);
      osc('sawtooth', 240, 70, t, 0.3, 0.2, d, { lp: 1400, dist: 1 });
      noise(t, 0.25, 0.5, d, { type: 'lowpass', f: 900, dist: 2 });
    },
    die(t, d) {
      thump(t, 90, 25, 1.2, 1, d);
      osc('sawtooth', 220, 40, t, 1.3, 0.25, d, { lp: 900, lp1: 120, dist: 1 });
      bell(t + 0.1, 220, 2.2, 0.2, d, 1.41, 5);
      noise(t, 1, 0.35, d, { type: 'lowpass', f: 600, f1: 80 });
    },
    kill(t, d) {
      thump(t, 120, 35, 0.35, 0.8, d);
      noise(t, 0.35, 0.5, d, { type: 'bandpass', f: 1800, f1: 250, q: 1.1, dist: 1 });
      osc('triangle', 660, 160, t + 0.02, 0.3, 0.12, d);
      noise(t + 0.05, 0.45, 0.18, d, { type: 'highpass', f: 2500, f1: 7000 });
    },
    cast(t, d) {
      noise(t, 0.18, 0.4, d, { type: 'bandpass', f: 2200, f1: 6000, q: 2 });
      bell(t, 1568, 0.5, 0.14, d, 3.5, 2);
      bell(t + 0.06, 2093, 0.4, 0.1, d, 3.5, 2);
    },
    bolt(t, d) {
      noise(t, 0.12, 0.9, d, { type: 'highpass', f: 1500, dist: 2 });
      noise(t + 0.02, 0.9, 0.55, d, { type: 'lowpass', f: 900, f1: 60 });
      thump(t, 90, 30, 0.8, 0.9, d);
      osc('square', 70, 35, t, 0.4, 0.15, d, { lp: 500 });
    },
    boom(t, d) {
      thump(t, 80, 25, 1.0, 1, d);
      noise(t, 0.8, 0.7, d, { type: 'lowpass', f: 1400, f1: 70, dist: 1 });
      noise(t, 0.12, 0.4, d, { type: 'highpass', f: 2500 });
    },
    shoot(t, d) {
      osc('sine', 700, 220, t, 0.22, 0.2, d);
      noise(t, 0.15, 0.15, d, { type: 'bandpass', f: 1500, f1: 500, q: 3 });
    },
    pickup(t, d) { bell(t, 1046, 0.4, 0.14, d, 2, 1.5); bell(t + 0.07, 1568, 0.5, 0.12, d, 2, 1.5); },
    coin(t, d) { bell(t, 2637, 0.25, 0.09, d, 1.5, 1.2); bell(t + 0.05, 3520, 0.3, 0.07, d, 1.5, 1.2); },
    boon(t, d) {
      [587, 698, 880, 1175, 1397].forEach((f, i) => { bell(t + i * 0.07, f, 1.4, 0.12, d, 2.0, 2); osc('triangle', f / 2, 0, t + i * 0.07, 1.2, 0.05, d); });
      noise(t, 1.4, 0.08, d, { type: 'highpass', f: 6000, a: 0.3 });
    },
    door(t, d) { bell(t, 98, 3, 0.35, d, 1.41, 7); bell(t, 196.5, 2.2, 0.15, d, 2.76, 4); thump(t, 70, 40, 0.8, 0.4, d); },
    clear(t, d) { [440, 554, 659, 880].forEach((f, i) => bell(t + i * 0.11, f, 1.2, 0.13, d, 2, 2)); bell(t + 0.45, 110, 2.5, 0.25, d, 1.41, 6); },
    telegraph(t, d) { osc('sawtooth', 110, 220, t, 0.35, 0.12, d, { lp: 1200, a: 0.08 }); noise(t, 0.3, 0.08, d, { type: 'bandpass', f: 800, f1: 2000, q: 4, a: 0.1 }); },
    slam(t, d) {
      thump(t, 70, 22, 0.9, 1, d);
      noise(t, 0.6, 0.8, d, { type: 'lowpass', f: 1000, f1: 60, dist: 2 });
      noise(t + 0.05, 0.5, 0.3, d, { type: 'bandpass', f: 2500, f1: 600, q: 0.8 });
    },
    roar(t, d) {
      osc('sawtooth', 95, 55, t, 1.3, 0.35, d, { lp: 700, a: 0.1, dist: 1 });
      osc('sawtooth', 97, 53, t, 1.3, 0.3, d, { lp: 600, a: 0.1, detune: 20 });
      noise(t, 1.2, 0.4, d, { type: 'bandpass', f: 400, f1: 150, q: 2, a: 0.1 });
    },
    // the ground grinding open: a long rising rumble with stone cracking over it
    rumble(t, d) {
      noise(t, 1.4, 0.7, d, { type: 'lowpass', f: 120, f1: 320, a: 0.6, dist: 2 });
      for (let i = 0; i < 9; i++) noise(t + 0.1 + i * 0.13 + Math.random() * 0.05, 0.06, 0.25 + i * 0.03, d, { type: 'bandpass', f: 1800 + Math.random() * 1500, q: 2 });
    },
    drum(t, d) { thump(t, 120, 42, 0.6, 1, d); noise(t, 0.12, 0.45, d, { type: 'lowpass', f: 400 }); },
    shield(t, d) { bell(t, 1760, 0.6, 0.15, d, 1.5, 3); },
    heal(t, d) { [523, 659, 784, 1046].forEach((f, i) => bell(t + i * 0.08, f, 1, 0.1, d, 2, 1)); },
    block(t, d) { bell(t, 760, 0.6, 0.3, d, 2.41, 3); bell(t, 1140, 0.4, 0.15, d, 1.5, 2); noise(t, 0.05, 0.3, d, { type: 'highpass', f: 3000 }); sub(t, 0.6); },
    ui(t, d) { osc('triangle', 1300, 900, t, 0.05, 0.12, d); noise(t, 0.03, 0.1, d, { type: 'bandpass', f: 3000, q: 4 }); },
    deny(t, d) { osc('square', 180, 120, t, 0.14, 0.08, d, { lp: 900 }); }
  };
  // the bass generator under every impact: a falling sub sine for big speakers, plus a saturated
  // octave-up layer so phone speakers (which cannot play the sub) still hear the weight
  function sub(t, vol, f0, f1, dur) {
    const d = out(1, 0, 0);
    osc('sine', f0, f1, t, dur, vol, d, { glide: dur * 0.55, a: 0.002 });
    osc('sine', f0 * 2, f1 * 2, t, dur * 0.7, vol * 0.55, d, { glide: dur * 0.4, a: 0.002, dist: 1, lp: 420, lp1: 160 });
    noise(t, 0.03, vol * 0.35, d, { type: 'lowpass', f: 220 }); // the click that starts it
  }
  // name: [volume, start Hz, end Hz, length]
  const SUB = {
    swing: [0.35, 75, 45, 0.16], swing2: [0.55, 70, 38, 0.25], hit: [0.9, 68, 34, 0.3], crit: [1.0, 62, 28, 0.45],
    dash: [0.35, 60, 40, 0.2], hurt: [0.9, 58, 30, 0.45], die: [1.0, 55, 22, 1.1], kill: [0.85, 64, 28, 0.45],
    cast: [0.3, 90, 50, 0.2], bolt: [1.0, 60, 24, 0.8], boom: [1.0, 55, 22, 0.9], shoot: [0.3, 80, 50, 0.2],
    slam: [1.0, 50, 20, 1.0], drum: [0.9, 60, 30, 0.6], roar: [0.7, 45, 30, 1.2], shield: [0.4, 80, 50, 0.25],
    door: [0.5, 50, 35, 1.2], rumble: [0.8, 35, 45, 1.4], clear: [0.4, 55, 40, 0.8], boon: [0.35, 58, 44, 1.0], telegraph: [0.3, 50, 60, 0.35]
  };
  const REV = { boon: 0.6, door: 0.7, clear: 0.6, die: 0.5, crit: 0.35, bolt: 0.4, boom: 0.35, roar: 0.4, slam: 0.3, heal: 0.5, pickup: 0.4, cast: 0.35 };
  // x, z: where in the world the sound happens, for stereo placement
  function play(name, gap, x, z) {
    if (!ac || !sfxOn || !P[name]) return;
    const now = performance.now();
    if (last[name] && now - last[name] < (gap ?? 40)) return;
    last[name] = now;
    let pan = 0;
    if (x !== undefined && GFX.OW) { try { pan = (GFX.project([x, 0.8, z])[0] / GFX.OW - 0.5) * 1.4; } catch (e) {} }
    try {
      const t = ac.currentTime + 0.005;
      P[name](t, out(1, pan, REV[name] ?? 0.18));
      const b = SUB[name];
      if (b) sub(t, b[0], b[1], b[2], b[3]);
    } catch (e) {}
  }

  // ---------------------------------------------------------------- music
  // per land: key, scale, tempo. The boss versions run faster and heavier.
  const SCALES = { in: [0, 1, 5, 7, 8], hira: [0, 2, 3, 7, 8], yo: [0, 2, 5, 7, 9] };
  // seven-note modes for the composed songs
  const MODES = { dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11], mixo: [0, 2, 4, 5, 7, 9, 10], ionian: [0, 2, 4, 5, 7, 9, 11] };
  // every land and every great foe has its own song: key, mode, tempo, bar length, chord plans per section, and the band
  // every land and every great foe has its own song and its own band. Nothing holds a long drone: the harmony
  // is played by plucked, struck and strummed instruments, different in each place.
  //  bed: how the chords are played. lead/counter: who carries the tune. ost: the fight figure. kit: the drums.
  const SONGS = [
    { root: 50, mode: 'dorian', bpm: 104, steps: 16, lead: ['fue', 'mokkin'], counter: 'koto', bed: 'strum', arp: 'mokkin', ost: 'mokkin', bass: 'biwa', drums: 'light', swing: 0.1,
      plans: { A: [0, 3, 0, 6, 0, 3, 6, 0], B: [2, 6, 3, 0, 5, 3, 4, 4], C: [3, 4, 2, 5, 3, 4, 6, 0], I: [0, 0, 3, 3] } }, // the Hollow: D dorian, bright woods and flute
    { root: 45, mode: 'aeolian', bpm: 88, steps: 12, lead: ['shaku', 'glass'], counter: 'glass', bed: 'roll', arp: 'harp', ost: 'harp', bass: 'harp', drums: 'water', swing: 0,
      plans: { A: [0, 5, 2, 6, 0, 5, 3, 4], B: [5, 2, 6, 3, 5, 2, 4, 4], C: [3, 0, 5, 6, 3, 0, 4, 0], I: [0, 5, 0, 5] } }, // the Sanzu: harp, glass bells, bamboo flute, in three
    { root: 52, mode: 'phrygian', bpm: 116, steps: 16, lead: ['shamisen', 'fue'], counter: 'fue', bed: 'pizz', arp: 'pizz', ost: 'shamisen', bass: 'biwa', drums: 'drive', swing: 0,
      plans: { A: [0, 1, 0, 6, 0, 1, 5, 6], B: [5, 6, 0, 0, 3, 1, 6, 6], C: [0, 6, 5, 1, 0, 6, 1, 0], I: [0, 1, 0, 1] } }, // the Gate: shamisen and taiko ensemble
    { root: 50, mode: 'phrygian', bpm: 138, steps: 16, lead: ['shamisen', 'fue'], counter: 'mokkin', bed: 'stab', arp: 'mokkin', ost: 'mokkin', bass: 'biwa', drums: 'boss', boss: true,
      plans: { A: [0, 1, 0, 1, 5, 6, 1, 0], B: [3, 1, 0, 6, 3, 1, 4, 4], C: [0, 0, 1, 1, 5, 5, 6, 6], I: [0, 1, 0, 1] } }, // Gashadokuro: rattling woods and bone
    { root: 45, mode: 'hmin', bpm: 142, steps: 16, lead: ['shaku', 'shamisen'], counter: 'glass', bed: 'stab', arp: 'harp', ost: 'harp', bass: 'biwa', drums: 'boss', boss: true,
      plans: { A: [0, 5, 3, 4, 0, 5, 1, 4], B: [5, 3, 0, 4, 5, 3, 1, 4], C: [0, 0, 5, 5, 3, 3, 4, 4], I: [0, 4, 0, 4] } }, // Orochi: harp storm and flute
    { root: 52, mode: 'phrygian', bpm: 150, steps: 16, lead: ['shamisen', 'fue'], counter: 'shamisen', bed: 'stab', arp: 'shamisen', ost: 'shamisen', bass: 'biwa', drums: 'thunder', boss: true,
      plans: { A: [0, 1, 6, 1, 0, 1, 5, 6], B: [3, 1, 3, 6, 5, 1, 6, 0], C: [0, 6, 1, 0, 0, 6, 1, 1], I: [0, 1, 0, 1] } }, // Ikazuchi: thunder drums
    { root: 47, mode: 'hmin', bpm: 84, steps: 12, lead: ['musicbox', 'koto'], counter: 'koto', bed: 'waltz', arp: 'koto', ost: 'koto', bass: 'biwa', drums: 'court', swing: 0,
      plans: { A: [0, 3, 4, 0, 5, 3, 4, 4], B: [5, 1, 4, 0, 5, 3, 1, 4], C: [3, 0, 3, 4, 5, 6, 4, 0], I: [0, 0, 3, 4] } }, // the Palace: a music-box waltz over koto
    { root: 47, mode: 'hmin', bpm: 152, steps: 16, lead: ['musicbox', 'shamisen'], counter: 'glass', bed: 'stab', arp: 'koto', ost: 'koto', bass: 'biwa', drums: 'boss', boss: true,
      plans: { A: [0, 1, 0, 4, 5, 1, 4, 4], B: [3, 4, 5, 6, 3, 4, 1, 4], C: [0, 0, 1, 1, 0, 0, 4, 4], I: [0, 4, 0, 4] } }, // Omukade and Izanami
    // ---- each land's second song, for the deeper chambers
    { root: 43, mode: 'mixo', bpm: 94, steps: 12, lead: ['koto', 'shaku'], counter: 'glass', bed: 'roll', arp: 'koto', ost: 'koto', drums: 'water', swing: 0,
      plans: { A: [0, 3, 6, 0, 5, 3, 4, 0], B: [3, 3, 0, 0, 5, 6, 4, 4], C: [6, 3, 0, 4, 6, 3, 4, 0], I: [0, 6, 0, 6] } }, // Hollow, 'Lanterns': G mixolydian in three, koto and shakuhachi
    { root: 52, mode: 'dorian', bpm: 100, steps: 16, lead: ['fue', 'koto'], counter: 'mokkin', bed: 'pizz', arp: 'mokkin', ost: 'mokkin', drums: 'light', swing: 0.12,
      plans: { A: [0, 3, 0, 3, 5, 6, 3, 0], B: [2, 5, 6, 3, 2, 5, 4, 4], C: [3, 0, 6, 2, 3, 0, 4, 0], I: [0, 3, 0, 3] } }, // Sanzu, 'Ferryman': E dorian, swung, flute over plucked strings
    { root: 49, mode: 'aeolian', bpm: 124, steps: 16, lead: ['mokkin', 'shaku'], counter: 'shamisen', bed: 'strum', arp: 'shamisen', ost: 'shamisen', drums: 'drive', swing: 0,
      plans: { A: [0, 5, 6, 4, 0, 5, 3, 4], B: [5, 6, 0, 0, 5, 3, 4, 4], C: [3, 4, 5, 6, 3, 4, 6, 4], I: [0, 6, 0, 6] } }, // Gate, 'Thunder Slope': C# minor, woods and drums
    { root: 42, mode: 'phrygian', bpm: 76, steps: 12, lead: ['glass', 'shaku'], counter: 'koto', bed: 'waltz', arp: 'harp', ost: 'harp', drums: 'court', swing: 0,
      plans: { A: [0, 1, 0, 5, 3, 1, 6, 0], B: [5, 6, 1, 0, 3, 4, 1, 0], C: [0, 5, 6, 1, 0, 5, 1, 0], I: [0, 1, 0, 1] } } // Palace, 'Ash Garden': F# phrygian, glass bells
  ];
  let song = SONGS[0], mood = 0, timer = null, nextT = 0, step = 0, bar = 0, phrase = null;
  let calmBus, fightBus, intensity = 0;
  const deg = (d, oct) => {
    const sc = SCALES[song.scale];
    const o = Math.floor(d / sc.length);
    return song.root + 12 * (oct || 0) + sc[((d % sc.length) + sc.length) % sc.length] + 12 * o;
  };
  // instruments
  function koto(t, m, v, dest) {
    const f = N(m);
    osc('triangle', f, 0, t, 1.6, v, dest, { lp: f * 7, lp1: f * 1.5 });
    osc('sawtooth', f * 2.003, 0, t, 0.6, v * 0.25, dest, { lp: f * 6, lp1: f * 2 });
    noise(t, 0.02, v * 0.3, dest, { type: 'bandpass', f: f * 4, q: 3 });
  }
  function shamisen(t, m, v, dest) {
    const f = N(m);
    osc('sawtooth', f, f * 0.995, t, 0.35, v, dest, { lp: f * 9, lp1: f * 2, q: 3 });
    osc('square', f * 1.003, 0, t, 0.12, v * 0.35, dest, { lp: f * 5 }); // sawari buzz
    noise(t, 0.015, v * 0.6, dest, { type: 'highpass', f: 3000 }); // bachi strike
  }
  function shaku(t, m, dur, v, dest) {
    const f = N(m);
    const s = ac.createOscillator(), s2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain();
    s.type = 'sine'; s2.type = 'triangle';
    s.frequency.setValueAtTime(f * 0.97, t);
    s.frequency.exponentialRampToValueAtTime(f, t + 0.12); // meri bend up into the note
    s2.frequency.setValueAtTime(f * 0.97, t);
    s2.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    lfo.frequency.value = 5.2;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.6);
    lfo.connect(lg); lg.connect(s.frequency); lg.connect(s2.frequency);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.09);
    g.gain.setValueAtTime(v, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = ac.createGain(); g2.gain.value = 0.3;
    s.connect(g); s2.connect(g2).connect(g);
    g.connect(dest);
    const r = ac.createGain(); r.gain.value = 0.7; g.connect(r).connect(verbIn);
    noise(t, dur * 0.9, v * 0.18, dest, { type: 'bandpass', f: f * 2, q: 1.5, a: 0.05, shape: 'lin' }); // breath
    s.start(t); s2.start(t); lfo.start(t);
    s.stop(t + dur + 0.05); s2.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }
  function pad(t, ms, dur, v, dest) {
    for (const m of ms) for (const dt of [-7, 7]) osc('sawtooth', N(m), 0, t, dur, v, dest, { a: dur * 0.4, lp: 700, detune: dt, shape: 'lin' });
  }
  function bass(t, m, dur, v, dest) {
    osc('sine', N(m), 0, t, dur, v, dest, { a: 0.005 });
    osc('sawtooth', N(m), 0, t, dur * 0.7, v * 0.35, dest, { lp: 420, lp1: 150 });
  }
  function odaiko(t, v, dest) { thump(t, 95, 38, 0.7, v, dest); noise(t, 0.15, v * 0.4, dest, { type: 'lowpass', f: 300 }); }
  function shime(t, v, dest) { osc('triangle', 420, 260, t, 0.07, v, dest); noise(t, 0.05, v * 0.7, dest, { type: 'bandpass', f: 2500, q: 2 }); }
  function kane(t, v, dest) { bell(t, 1900, 0.35, v, dest, 1.48, 5); }

  // a bright bamboo flute (shinobue): a quick vibrato, a breathy edge, no bend
  function fue(t, m, dur, v, dest) {
    const f = N(m);
    const s1 = ac.createOscillator(), s2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain();
    s1.type = 'sine'; s2.type = 'triangle';
    s1.frequency.value = f; s2.frequency.value = f * 2;
    lfo.frequency.value = 6.3;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.009, t + Math.min(0.5, dur * 0.7));
    lfo.connect(lg); lg.connect(s1.frequency);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.035);
    g.gain.setValueAtTime(v * 0.85, t + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = ac.createGain(); g2.gain.value = 0.12;
    s1.connect(g); s2.connect(g2).connect(g);
    g.connect(dest);
    const r = ac.createGain(); r.gain.value = 0.55; g.connect(r).connect(verbIn);
    noise(t, Math.min(0.08, dur), v * 0.5, dest, { type: 'bandpass', f: f * 3, q: 2 }); // the tongued start
    noise(t, dur * 0.85, v * 0.08, dest, { type: 'bandpass', f: f * 2, q: 1.2, a: 0.03, shape: 'lin' });
    s1.start(t); s2.start(t); lfo.start(t);
    s1.stop(t + dur + 0.05); s2.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }
  // ---- plucked strings by Karplus-Strong: a burst of noise ringing through a tuned, damped delay line.
  // Rendered once per note and instrument, then replayed; far more like real koto and shamisen than oscillators.
  const KS = {};
  const KS_INST = {
    koto: { dur: 2.6, decay: 0.9965, bright: 0.72, pick: 0.18, gain: 1 },
    pizz: { dur: 0.45, decay: 0.982, bright: 0.5, pick: 0.3, gain: 0.9 },
    harp: { dur: 3.2, decay: 0.998, bright: 0.45, pick: 0.35, gain: 0.9 },
    shamisen: { dur: 0.9, decay: 0.988, bright: 0.95, pick: 0.08, gain: 0.95, buzz: 0.35 },
    biwa: { dur: 2.2, decay: 0.997, bright: 0.35, pick: 0.25, gain: 1.1, buzz: 0.15 }
  };
  function ksBuf(inst, m) {
    const key = inst + m + '|' + ac.sampleRate;
    if (KS[key]) return KS[key];
    const I = KS_INST[inst], sr = ac.sampleRate, f = N(m);
    // loop length sr/f: an integer delay, half a sample from the averaging filter, and an allpass for the fraction, so every note is in tune
    const dl = sr / f - 0.5, P = Math.max(2, Math.floor(dl)), fr = dl - P, C = (1 - fr) / (1 + fr);
    const n = Math.floor(sr * I.dur);
    const buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const line = new Float32Array(P);
    // the pluck: noise, darkened by brightness, with a comb notch for where along the string it was plucked
    let lp = 0;
    for (let i = 0; i < P; i++) { lp += (Math.random() * 2 - 1 - lp) * I.bright; line[i] = lp; }
    let mean = 0;
    for (let i = 0; i < P; i++) mean += line[i];
    mean /= P;
    for (let i = 0; i < P; i++) line[i] -= mean; // no DC thump
    const pk = Math.max(1, Math.round(P * I.pick));
    for (let i = P - 1; i >= pk; i--) line[i] -= line[i - pk] * 0.7;
    // higher notes ring a little shorter, like real strings
    const dec = Math.pow(I.decay, 440 / Math.max(110, f) * 0.5 + 0.5);
    let idx = 0, last = 0, x1 = 0, y1 = 0, peak = 0;
    for (let i = 0; i < n; i++) {
      const cur = line[idx];
      let v = (cur + last) * 0.5 * dec;
      if (I.buzz && Math.abs(cur) > 0.3) v += Math.sign(cur) * 0.02 * I.buzz; // sawari: the string buzzing on its bridge
      const ap = C * v + x1 - C * y1;
      x1 = v; y1 = ap;
      line[idx] = ap;
      last = cur;
      idx = (idx + 1) % P;
      d[i] = cur;
      if (Math.abs(cur) > peak) peak = Math.abs(cur);
    }
    const norm = I.gain / (peak || 1);
    for (let i = 0; i < n; i++) d[i] *= norm * Math.min(1, (n - i) / (sr * 0.05)); // fade the tail
    return (KS[key] = buf);
  }
  function pluck(inst, t, m, v, dest, o) {
    o = o || {};
    const s = ac.createBufferSource();
    s.buffer = ksBuf(inst, Math.round(m));
    if (o.bend) { s.playbackRate.setValueAtTime(1, t + 0.05); s.playbackRate.linearRampToValueAtTime(Math.pow(2, o.bend / 12), t + 0.18); } // oshide: pressing the string to bend it
    const g = ac.createGain();
    g.gain.setValueAtTime(v, t);
    if (o.dur) { g.gain.setValueAtTime(v, t + o.dur); g.gain.linearRampToValueAtTime(0.0001, t + o.dur + 0.08); }
    let n = s;
    if (inst === 'shamisen') { const f = ac.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = 2600; f.gain.value = 6; f.Q.value = 1.2; n.connect(f); n = f; }
    if (inst === 'koto' || inst === 'harp') { const f = ac.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = 1100; f.gain.value = 3; f.Q.value = 0.8; n.connect(f); n = f; }
    n.connect(g).connect(dest);
    if (o.rev) { const r = ac.createGain(); r.gain.value = o.rev; g.connect(r).connect(verbIn); }
    s.start(t);
    s.stop(t + (o.dur ? o.dur + 0.1 : s.buffer.duration));
  }
  // sho: the mouth organ of court music, a shimmering cluster of reedy tones that swells in
  function sho(t, ms, dur, v, dest) {
    for (const m of ms) {
      const f = N(m);
      for (const [mul, a] of [[1, 1], [2, 0.35], [3, 0.18], [5, 0.06]]) osc('sine', f * mul, 0, t, dur, v * a, dest, { a: dur * 0.3, shape: 'lin', detune: (Math.random() - 0.5) * 6 });
    }
  }
  // a soft string section for the warmer songs: detuned saws, gently filtered, slow to bloom
  function strings(t, ms, dur, v, dest) {
    for (const m of ms) for (const dt of [-9, 0, 9]) osc('sawtooth', N(m), 0, t, dur, v * (dt ? 0.7 : 1), dest, { a: dur * 0.35, lp: 1300, lp1: 900, detune: dt, shape: 'lin' });
  }
  // drums: o-daiko, shime-daiko, kakko and hyoshigi clappers
  function taiko(t, v, dest) {
    osc('sine', 130, 70, t, 0.26, v * 0.8, dest, { glide: 0.12, a: 0.002 }); // a tight drum, no low ringing
    osc('sine', 220, 90, t, 0.12, v * 0.3, dest, { glide: 0.08, a: 0.001 });
    noise(t, 0.18, v * 0.5, dest, { type: 'lowpass', f: 500, f1: 120 });
    noise(t, 0.02, v * 0.35, dest, { type: 'bandpass', f: 1800, q: 1.5 });
  }
  function shimeD(t, v, dest) { osc('triangle', 520, 330, t, 0.06, v, dest, { a: 0.001 }); noise(t, 0.05, v * 0.8, dest, { type: 'bandpass', f: 3200, q: 2.5 }); }
  function hyoshigi(t, v, dest) { osc('sine', 2400, 2300, t, 0.05, v, dest, { a: 0.001 }); noise(t, 0.03, v, dest, { type: 'bandpass', f: 4200, q: 4 }); }
  // mokkin: a wooden xylophone, a short hollow knock with a woody overtone
  function mokkin(t, m, v, dest) {
    const f = N(m);
    osc('sine', f, 0, t, 0.35, v, dest, { a: 0.001 });
    osc('sine', f * 3.9, 0, t, 0.06, v * 0.35, dest, { a: 0.001 });
    osc('triangle', f * 2, 0, t, 0.1, v * 0.2, dest, { a: 0.001 });
    noise(t, 0.012, v * 0.4, dest, { type: 'bandpass', f: f * 6, q: 3 });
  }
  // glass bells (a celesta voice) and a music box: bright, clean, decaying
  function glass(t, m, v, dest, dur) { bell(t, N(m), dur || 1.6, v, dest, 3.5, 1.2); osc('sine', N(m) * 2, 0, t, 0.5, v * 0.25, dest, { a: 0.001 }); }
  function musicbox(t, m, v, dest) { bell(t, N(m), 1.2, v, dest, 5.0, 0.8); osc('sine', N(m) * 4, 0, t, 0.15, v * 0.15, dest, { a: 0.001 }); }
  // a short brass-and-reed stab for the great foes: hits, not drones
  function stab(t, ms, v, dest) { for (const m of ms) for (const dt of [-6, 6]) osc('sawtooth', N(m), 0, t, 0.22, v, dest, { a: 0.008, lp: 2400, lp1: 400, detune: dt }); }
  function kakko(t, v, dest) { noise(t, 0.04, v, dest, { type: 'bandpass', f: 1500, q: 3 }); osc('triangle', 700, 420, t, 0.04, v * 0.5, dest, { a: 0.001 }); }

  // ---- the composer. A song is a string of sections; each pass through it keeps the main theme but writes new
  // middle sections, changes the band and sometimes the key, so it never plays the same way twice.
  let RNG = Math.random;
  const ri = n => Math.floor(RNG() * n);
  const pick = a => a[ri(a.length)];
  function mdeg(d, oct) {
    const M = MODES[song.mode] || MODES.dorian, L = M.length;
    const o = Math.floor(d / L);
    return song.root + key + 12 * ((oct || 0) + o) + M[((d % L) + L) % L];
  }
  let key = 0;
  // a phrase over a bar's chords: rhythm cells, strong beats on chord tones, steps between, a cadence at the end
  const CELLS16 = [[4, 4, 4, 4], [2, 2, 4, 8], [6, 2, 4, 4], [4, 2, 2, 8], [3, 3, 2, 8], [8, 4, 4], [2, 2, 2, 2, 8], [4, 4, 8], [12, 4], [6, 2, 8]];
  const CELLS12 = [[6, 6], [4, 4, 4], [6, 2, 4], [2, 2, 2, 6], [8, 4], [12], [3, 3, 6], [4, 2, 6]];
  function motif(bars, chords, lo, hi, prevEnd) {
    const S = song.steps, cells = S === 12 ? CELLS12 : CELLS16;
    const out = [];
    let d = prevEnd ?? lo + ri(3) + 2;
    for (let b = 0; b < bars; b++) {
      const ch = chords[b];
      const rh = b === bars - 1 && RNG() < 0.7 ? (S === 12 ? [6, 6] : [4, 4, 8]) : pick(cells);
      let at = 0;
      rh.forEach((len, i) => {
        const strong = at === 0 || at === S / 2;
        if (strong) {
          // land on a chord tone near where the line is
          const tones = [ch, ch + 2, ch + 4, ch + 7, ch + 9, ch - 3, ch - 5].filter(x => x >= lo && x <= hi);
          tones.sort((a, b) => Math.abs(a - d) - Math.abs(b - d));
          d = tones[Math.min(tones.length - 1, ri(2))] ?? d;
        } else d = Math.max(lo, Math.min(hi, d + pick([-1, -1, 1, 1, 2, -2, 0])));
        out.push({ at: b * S + at, d, len, rest: !strong && RNG() < 0.08 });
        at += len;
      });
    }
    // end on the chord's root
    const last = out[out.length - 1];
    last.d = chords[bars - 1] + 7 * Math.round((last.d - chords[bars - 1]) / 7);
    return out;
  }
  // one pass: the main theme first, two or three new sections, the theme again; each section gets its own band
  function newPass(passNo) {
    const P = song.plans, S = song.steps;
    const theme = song._theme || (song._theme = { A: motif(4, P.A.slice(0, 4), 5, 13).concat(motif(4, P.A.slice(4), 4, 12).map(n => ({ ...n, at: n.at + 4 * S }))) });
    const order = song.boss ? ['A', 'B', 'C', 'A', 'B'] : ['I', 'A', pick(['B', 'C']), pick(['B', 'C']), 'A', pick(['I', 'C'])];
    if (!song.boss && passNo > 0 && RNG() < 0.4) order.splice(2, 0, pick(['B', 'C'])); // a longer journey some passes
    // some passes climb a step or a fourth for freshness, then come home
    key = song.boss ? 0 : passNo % 3 === 2 ? pick([2, 5, -2]) : 0;
    return order.map((k, i) => {
      const chords = P[k];
      let mel = null;
      if (k === 'A') mel = theme.A;
      else if (k !== 'I') mel = motif(4, chords.slice(0, 4), 4, 12).concat(motif(4, chords.slice(4), 3, 11).map(n => ({ ...n, at: n.at + 4 * S })));
      const lead = k === 'A' ? song.lead[i > 2 ? 1 : 0] : pick(song.lead);
      return {
        k, chords, mel, lead, oct: k === 'A' && i > 2 ? 1 : 0,
        counter: k !== 'I' && RNG() < 0.55, // a second instrument answering the tune
        harm: RNG() < 0.35,
        arpPat: ri(4),
        drums: k === 'I' ? 0 : k === 'A' ? 1 : 1 + ri(2),
        bassPat: ri(3)
      };
    });
  }
  let pass = null, pi = 0, pbar = 0, passNo = 0;
  const ARP16 = [[0, 2, 4, 7, 4, 2, 4, 9], [0, 4, 7, 4, 9, 7, 4, 2], [7, 4, 2, 0, 2, 4, 7, 9], [0, 7, 4, 7, 2, 7, 4, 7]];
  function lead(inst, t, m, dur, v, bus) {
    bus = bus || calmBus;
    if (inst === 'fue') fue(t, m + 12, dur, v * 0.9, bus);
    else if (inst === 'shaku') shaku(t, m, dur, v * 1.1, bus);
    else if (inst === 'mokkin') { mokkin(t, m + 12, v * 1.5, bus); if (dur > 0.45) for (let r = 0.11; r < dur - 0.05; r += 0.11) mokkin(t + r, m + 12, v * 0.8, bus); } // a roll holds long notes
    else if (inst === 'glass') glass(t, m + 12, v * 1.1, bus, Math.max(0.8, dur * 1.5));
    else if (inst === 'musicbox') musicbox(t, m + 12, v * 1.2, bus);
    else if (inst === 'pizz') pluck('pizz', t, m, v * 1.6, bus);
    else pluck(inst === 'shamisen' ? 'shamisen' : inst === 'harp' ? 'harp' : 'koto', t, m, v * (inst === 'shamisen' ? 1.4 : 1.8), bus, { rev: 0.3, bend: inst === 'koto' && dur > 0.6 && RNG() < 0.25 ? 1 : 0 });
  }
  function songStep(t, sp, s) {
    const S = song.steps;
    if (!pass) { pass = newPass(passNo); pi = 0; pbar = 0; }
    if (s === 0 && step > 0) {
      if (++pbar >= pass[pi].chords.length) { pbar = 0; if (++pi >= pass.length) { passNo++; pass = newPass(passNo); pi = 0; } }
    }
    const sec = pass[pi];
    const ch = sec.chords[pbar];
    const pos = pbar * S + s;
    const sw = song.swing && s % 2 === 1 ? sp * song.swing : 0;
    const tt = t + sw;
    // the bed: chords played, never held
    const c3 = [mdeg(ch, 0), mdeg(ch + 2, 0), mdeg(ch + 4, 0)];
    if (sec.k !== 'I' || song.bed === 'roll') {
      if (song.bed === 'strum' && (s === 0 || (s === 8 && sec.k !== 'A'))) c3.forEach((m, i) => pluck('koto', t + i * 0.028, m, 0.07, calmBus, { rev: 0.3 }));
      if (song.bed === 'roll' && s === 0) c3.concat([mdeg(ch + 7, 0)]).forEach((m, i) => pluck('harp', t + i * 0.07, m, 0.07, calmBus, { rev: 0.45 }));
      if (song.bed === 'roll' && s === 0 && pbar % 2 === 0) glass(t, mdeg(ch, 2), 0.035, calmBus, 2.5);
      if (song.bed === 'pizz' && s % 2 === 0) pluck('pizz', t, c3[(s / 2) % 3] + (s % 8 === 0 ? 0 : 12), s % 4 === 0 ? 0.09 : 0.05, calmBus);
      if (song.bed === 'waltz') { if (s === 4 || s === 8) c3.forEach((m, i) => pluck('koto', t + i * 0.012, m + 12, 0.045, calmBus, { rev: 0.25 })); }
      if (song.bed === 'stab' && [0, 3, 6, 10].includes(s) && (s === 0 || RNG() < 0.6)) stab(t, [mdeg(ch, 0), mdeg(ch + 4, 0)], 0.03, calmBus);
    }
    // a pickup and a drum fill lead into each new section
    const lastBar = pbar === sec.chords.length - 1;
    if (lastBar && s >= S - 4 && sec.k !== 'I') shimeD(t, 0.06 + (s - (S - 4)) * 0.02, calmBus);
    // arpeggios
    const arpOn = sec.k === 'I' || sec.lead !== song.arp || sec.k !== 'A';
    if (arpOn) {
      const pat = ARP16[sec.arpPat];
      if (S === 12 ? s % 2 === 0 : s % 2 === 0 && (s % 4 === 0 || RNG() < 0.7)) {
        const a = pat[(s / 2) % pat.length];
        const v = s % (S / 2) === 0 ? 0.11 : 0.07;
        if (song.arp === 'mokkin') mokkin(tt, mdeg(ch + a, 1), v * 1.1, calmBus);
        else if (song.arp !== 'pizz') pluck(song.arp, tt, mdeg(ch + a, 0), v, calmBus, { rev: 0.25 });
      }
    }
    // no bass line at all: every song is carried by plucked, struck and blown voices above it
    // the tune, a counter-line, and a harmony
    if (sec.mel) for (const n of sec.mel) if (n.at === pos && !n.rest) {
      const m = mdeg(n.d, sec.oct), dur = n.len * sp;
      lead(sec.lead, tt, m, dur * 0.95, 0.1);
      if (sec.harm) lead(sec.lead, tt, mdeg(n.d - 2, sec.oct), dur * 0.95, 0.05);
    }
    if (sec.counter && sec.mel && s % (S / 2) === S / 4 && RNG() < 0.7) {
      lead(song.counter || 'koto', tt, mdeg(ch + pick([2, 4, 7]), 0), sp * 2, 0.05);
    }
    // calm-time percussion, by song
    const dr = sec.drums, kit = song.drums;
    if (dr && kit === 'light') { if (s === 0) taiko(t, 0.25, calmBus); if (s === 10 && dr > 1) taiko(t, 0.18, calmBus); if (s % 4 === 2) shimeD(tt, 0.05, calmBus); if (s === 12 && dr > 1) hyoshigi(t, 0.04, calmBus); }
    if (dr && kit === 'water') { if (s === 0) taiko(t, 0.2, calmBus); if (s % 3 === 0 && s) kakko(t, 0.03, calmBus); }
    if (dr && kit === 'drive') { if (s % 8 === 0) taiko(t, 0.3, calmBus); if (s === 6 || s === 14) taiko(t, 0.18, calmBus); if (s % 2 === 1) shimeD(t, 0.04, calmBus); }
    if (dr && kit === 'court') { if (s === 0) taiko(t, 0.22, calmBus); if (s === 4 || s === 8) kakko(t, 0.05, calmBus); if (s === 0 && pbar % 2 === 0) bell(t, 1900, 1.2, 0.03, calmBus, 1.48, 4); }
    return ch;
  }
  // a melodic phrase: a motif of scale degrees and lengths, answered with a variation
  function newPhrase() {
    const len = 4 + Math.floor(Math.random() * 3);
    let d = 5 + Math.floor(Math.random() * 3);
    const notes = [];
    for (let i = 0; i < len; i++) {
      d += [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)];
      d = Math.max(3, Math.min(11, d));
      notes.push({ d, len: [2, 2, 4, 4, 6, 8][Math.floor(Math.random() * 6)] });
    }
    notes[notes.length - 1].len = 8;
    return notes;
  }
  // 16th-note scheduler with lookahead
  const PROG = [0, 0, 3, 2, 0, 0, 4, 3];
  function schedule() {
    if (!ac || !musicOn) return;
    const sp = 60 / song.bpm / 4;
    // intensity follows the fight
    const fighting = G.state === 'play' && G.foes && G.foes.some(e => !e.dead && !e.spawning);
    intensity += ((fighting || song.boss ? 1 : 0) - intensity) * 0.04;
    fightBus.gain.setTargetAtTime(0.0001 + intensity, ac.currentTime, 0.4);
    calmBus.gain.setTargetAtTime(1 - intensity * 0.35, ac.currentTime, 0.4);
    while (nextT < ac.currentTime + 0.18) {
      musicStep(nextT, sp);
      nextT += sp;
    }
  }
  function musicStep(t0, sp) {
    // the song has played all the way through: the land's next song takes over at the bar line
    if (step > 0 && step % (song.steps || 16) === 0 && pass && pbar + 1 >= pass[pi].chords.length && pi + 1 >= pass.length && list && list.length > 1 && !song.boss) {
      li = (li + 1) % list.length;
      load(list[li]);
    }
    const S = song.steps || 16;
    const t = t0, s = step % S;
    const chord = songStep(t, sp, s);
    // fight layer: o-daiko patterns, a driving shamisen figure on the chord, and a heavy bass, faded in by the fight
    const B = song.boss;
    const kick = S === 12 ? (B ? [0, 3, 6, 8, 9] : [0, 6, 9]) : B ? [0, 3, 6, 8, 10, 11, 14] : [0, 6, 8, 11];
    if (kick.includes(s)) taiko(t, s === 0 ? 0.85 : 0.55, fightBus);
    if (s % 2 === 1 || (B && RNG() < 0.35)) shimeD(t, s % 4 === 3 ? 0.22 : 0.12, fightBus);
    if (s === S / 4 || s === (3 * S) / 4) kane(t, 0.05, fightBus);
    const ost = [0, 0, 4, 0, 2, 0, 4, 7][s % 8];
    if (s % 2 === 0 || B) {
      const v = s % 4 === 0 ? 0.12 : 0.07;
      if (song.ost === 'mokkin') mokkin(t, mdeg(chord + ost, 1), v * 1.2, fightBus);
      else pluck(song.ost || 'shamisen', t, mdeg(chord + ost, 0), v, fightBus);
    }
    if (song.drums === 'thunder' && s % 4 === 0) taiko(t + sp * 0.5, 0.4, fightBus);
    step++;
    if (step % S === 0) bar++;
  }
  function startMusic() {
    if (!ac) return;
    if (!calmBus) {
      calmBus = ac.createGain(); calmBus.connect(musBus);
      fightBus = ac.createGain(); fightBus.gain.value = 0.0001; fightBus.connect(musBus);
      const r = ac.createGain(); r.gain.value = 0.35; calmBus.connect(r).connect(verbIn);
    }
    if (!timer) {
      nextT = ac.currentTime + 0.1;
      timer = setInterval(schedule, 40);
    }
  }
  let list = null, li = 0;
  function load(m) {
    mood = m;
    song = SONGS[Math.min(SONGS.length - 1, m)];
    bar = 0; step = 0; phrase = null; pass = null; passNo = 0; key = 0;
  }
  // one song, now (a great foe)
  function music(m) {
    list = null;
    if (m === mood && timer) return;
    load(m);
    if (ac && musicOn) startMusic();
  }
  // a land's songs: whatever is playing carries on if it belongs here; otherwise the first starts now.
  // each song plays through to its end before the next one begins
  function playlist(ms) {
    const same = list && list.join() === ms.join();
    list = ms.slice();
    if (same && timer) return;
    const at = list.indexOf(mood);
    if (at >= 0 && timer) { li = at; return; }
    li = 0; load(list[0]);
    if (ac && musicOn) startMusic();
  }
  // volume 0..1 per bus; 0 turns the music generator off altogether
  const vol = { music: 0.7, sfx: 0.8 };
  function setVolume(kind, v) {
    vol[kind] = Math.max(0, Math.min(1, v));
    if (kind === 'music') {
      const was = musicOn;
      musicOn = vol.music > 0;
      if (musBus) musBus.gain.setTargetAtTime(0.5 * vol.music / 0.7, ac.currentTime, 0.1);
      if (musicOn && !was && ac) startMusic();
      else if (!musicOn && timer) { clearInterval(timer); timer = null; }
    } else {
      sfxOn = vol.sfx > 0;
      if (sfxBus) sfxBus.gain.setTargetAtTime(0.95 * vol.sfx / 0.8, ac.currentTime, 0.05);
    }
  }
  function toggle(kind) {
    if (kind === 'music') {
      musicOn = !musicOn;
      if (musBus) musBus.gain.setTargetAtTime(musicOn ? 0.5 : 0, ac.currentTime, 0.1);
      if (musicOn) startMusic();
      else if (timer) { clearInterval(timer); timer = null; }
      return musicOn;
    }
    sfxOn = !sfxOn;
    return sfxOn;
  }
  // render a soundtrack offline: plan = [{ t0, t1, song, int }], events = [{ t, name, pan }]; returns 16-bit stereo WAV bytes
  async function renderOffline(dur, plan, events) {
    const sr = 44100;
    build(new OfflineAudioContext(2, Math.ceil(sr * dur), sr));
    musBus.gain.value = 0.5;
    calmBus = ac.createGain(); calmBus.connect(musBus);
    fightBus = ac.createGain(); fightBus.gain.value = 0.0001; fightBus.connect(musBus);
    const r = ac.createGain(); r.gain.value = 0.35; calmBus.connect(r).connect(verbIn);
    for (const seg of plan) {
      song = SONGS[seg.song]; bar = 0; step = 0; phrase = null; pass = null; passNo = 0; key = 0;
      fightBus.gain.setTargetAtTime(0.0001 + seg.int, seg.t0, 0.15);
      calmBus.gain.setTargetAtTime(1 - seg.int * 0.35, seg.t0, 0.15);
      const sp = 60 / song.bpm / 4;
      for (let t = seg.t0; t < seg.t1 - 1e-4; t += sp) musicStep(t, sp);
    }
    for (const e of events) {
      if (!P[e.name] || e.t >= dur) continue;
      P[e.name](e.t, out(1, e.pan || 0, REV[e.name] ?? 0.18));
      const b = SUB[e.name];
      if (b) sub(e.t, b[0], b[1], b[2], b[3]);
    }
    const buf = await ac.startRendering();
    const L = buf.getChannelData(0), R = buf.getChannelData(1), n = buf.length;
    const out16 = new DataView(new ArrayBuffer(44 + n * 4));
    const w = (o, str) => { for (let i = 0; i < str.length; i++) out16.setUint8(o + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); out16.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt ');
    out16.setUint32(16, 16, true); out16.setUint16(20, 1, true); out16.setUint16(22, 2, true); out16.setUint32(24, sr, true);
    out16.setUint32(28, sr * 4, true); out16.setUint16(32, 4, true); out16.setUint16(34, 16, true); w(36, 'data'); out16.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) {
      out16.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
      out16.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
    }
    return new Uint8Array(out16.buffer);
  }
  // a test hook: one plucked note's samples, for checking tuning
  function ksTest(inst, m) { if (!ac) build(new OfflineAudioContext(1, 44100, 44100)); return Array.from(ksBuf(inst, m).getChannelData(0).slice(0, 16384)); }
  return { renderOffline, init, play, music, playlist, toggle, setVolume, get mood() { return mood; }, ksTest, get musicOn() { return musicOn; }, get sfxOn() { return sfxOn; } };
})();

