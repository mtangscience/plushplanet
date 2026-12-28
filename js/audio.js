// All sound is synthesised here, so there are no audio files to load.
const Sound = (() => {
  let ctx = null, master = null, muted = false, timer = null, step = 0, nextAt = 0;

  function init() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }

  function tone(freq, dur, { type = 'square', vol = 0.2, slide = 0, at = 0 } = {}) {
    if (!ctx) return;
    const t = at || ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // A fluttering, muffled buzz. Pitch and flutter vary so no two sound the same.
  function raspberry(dur, vol) {
    if (!ctx) return;
    const t = ctx.currentTime, pitch = 85 + Math.random() * 60;
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    const filter = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(pitch * 1.3, t);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.65, t + dur);
    lfo.type = 'square';
    lfo.frequency.value = 22 + Math.random() * 16;
    depth.gain.value = pitch * 0.35;
    lfo.connect(depth).connect(o.frequency);
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(filter).connect(g).connect(master);
    [o, lfo].forEach((n) => { n.start(t); n.stop(t + dur + 0.02); });
  }

  const sfx = {
    jump: () => tone(330, 0.18, { slide: 380, vol: 0.12 }),
    fart: () => raspberry(0.42, 0.55),
    toot: () => raspberry(0.13, 0.22),
    spinup: () => tone(90, 0.45, { type: 'sawtooth', vol: 0.16, slide: 260 }),
    chop: () => tone(130, 0.07, { type: 'triangle', vol: 0.3, slide: -70 }),
    flap: () => tone(260, 0.4, { type: 'sine', vol: 0.16, slide: 260 }),
    rustle: () => tone(420, 0.25, { type: 'sine', vol: 0.05, slide: -160 }),
    boom: () => { tone(120, 0.5, { type: 'sawtooth', vol: 0.4, slide: -90 }); tone(60, 0.6, { type: 'square', vol: 0.2, slide: -30 }); },
    bubble: () => { tone(420, 0.12, { type: 'sine', vol: 0.2, slide: 500 }); },
    buy: () => [784, 1047, 1319].forEach((f, i) => tone(f, 0.12, { type: 'square', vol: 0.12, at: ctx && ctx.currentTime + i * 0.07 })),
    nope: () => tone(160, 0.2, { type: 'square', vol: 0.12, slide: -40 }),
    clang: () => { tone(880, 0.18, { type: 'triangle', vol: 0.25, slide: -200 }); tone(1320, 0.12, { type: 'square', vol: 0.08 }); },
    slow: () => tone(700, 0.8, { type: 'sine', vol: 0.3, slide: -560 }),
    slam: () => { tone(80, 0.45, { type: 'square', vol: 0.35, slide: -45 }); tone(140, 0.3, { type: 'sawtooth', vol: 0.2, slide: -90 }); },
    roar: () => tone(110, 0.55, { type: 'sawtooth', vol: 0.25, slide: 130 }),
    crumble: () => tone(200, 0.3, { type: 'sawtooth', vol: 0.1, slide: -140 }),
    punch: () => tone(160, 0.1, { type: 'sawtooth', vol: 0.18, slide: -100 }),
    spin: () => tone(220, 0.35, { type: 'sawtooth', vol: 0.14, slide: 700 }),
    coin: () => { tone(988, 0.08, { vol: 0.1 }); tone(1319, 0.2, { vol: 0.1, at: ctx && ctx.currentTime + 0.07 }); },
    pop: () => { tone(500, 0.16, { type: 'triangle', vol: 0.3, slide: -420 }); tone(90, 0.2, { vol: 0.15, slide: -50 }); },
    hurt: () => tone(300, 0.35, { type: 'sawtooth', vol: 0.2, slide: -220 }),
    boing: () => tone(150, 0.4, { type: 'sine', vol: 0.35, slide: 600 }),
    check: () => [523, 659, 784].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.22, at: ctx && ctx.currentTime + i * 0.09 })),
    shoot: () => tone(700, 0.2, { vol: 0.08, slide: -500 }),
    win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, { type: 'square', vol: 0.14, at: ctx && ctx.currentTime + i * 0.13 })),
  };

  // A short looping tune: melody + bass, scheduled slightly ahead.
  const N = { C: 261.6, D: 293.7, E: 329.6, F: 349.2, G: 392, A: 440, B: 493.9, c: 523.3, d: 587.3, e: 659.3 };
  const melody = 'E.G.c.G.A.G.E...F.A.d.A.B.A.G...E.G.c.e.d.c.A...F.A.G.E.D.E.C...';
  const bass = [130.8, 174.6, 130.8, 196, 130.8, 110, 174.6, 196];
  // The night level uses a slower, minor-key variation.
  const nightMelody = 'A...c.e...d.c...B...E.G...A.......c...e.d...c.B...G...A.B...E...';
  const nightBass = [110, 87.3, 98, 82.4, 110, 87.3, 73.4, 82.4];
  let track = 0;
  function schedule() {
    while (nextAt < ctx.currentTime + 0.3) {
      const tune = track ? nightMelody : melody, low = track ? nightBass : bass, beat = track ? 0.18 : 0.15;
      const ch = tune[step % tune.length];
      if (N[ch]) tone(N[ch], 0.22, { type: 'triangle', vol: 0.13, at: nextAt });
      if (step % 2 === 0) tone(low[Math.floor(step / 8) % 8] * (step % 4 ? 1.5 : 1), 0.18, { type: 'sine', vol: 0.18, at: nextAt });
      if (step % 4 === 2) tone(5000, 0.03, { vol: 0.02, at: nextAt });
      nextAt += beat;
      step++;
    }
  }

  return {
    init,
    play(name) { if (ctx && sfx[name]) sfx[name](); },
    music(on, which = 0) {
      track = which;
      clearInterval(timer);
      timer = null;
      if (on && ctx) { nextAt = ctx.currentTime + 0.05; step = 0; timer = setInterval(schedule, 80); }
    },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
  };
})();
