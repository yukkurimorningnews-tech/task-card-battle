/* procedural SFX + BGM with WebAudio */
(function (root) {
  'use strict';
  let ctx = null, master = null, bgmTimer = null, bgmGain = null;
  const KEY = 'tcb:sound';
  const Snd = { on: localStorage.getItem(KEY) !== '0' };
  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, t0, dur, type, vol, dest, slideTo) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(t0, dur, vol, hp) {
    const c = ac(); if (!c) return;
    const len = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); s.buffer = b;
    const f = c.createBiquadFilter(); f.type = hp ? 'highpass' : 'lowpass'; f.frequency.value = hp || 1200;
    const g = c.createGain(); g.gain.value = vol || 0.3;
    s.connect(f); f.connect(g); g.connect(master); s.start(t0);
  }
  const FX = {
    tap: t => tone(660, t, 0.06, 'triangle', 0.15),
    ok: t => { tone(523, t, 0.1, 'square', 0.12); tone(784, t + 0.08, 0.16, 'square', 0.12); },
    ng: t => { tone(220, t, 0.18, 'sawtooth', 0.12, null, 140); },
    flip: t => { noise(t, 0.12, 0.25, 2000); tone(900, t, 0.05, 'triangle', 0.08); },
    tear: t => { noise(t, 0.35, 0.4, 800); },
    rare: t => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.07, 0.35, 'triangle', 0.15)); },
    ur: t => { [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => { tone(f, t + i * 0.06, 0.6, 'triangle', 0.14); tone(f * 1.005, t + i * 0.06, 0.6, 'sine', 0.1); }); },
    summon: t => { tone(220, t, 0.25, 'sawtooth', 0.12, null, 660); },
    attack: t => { noise(t, 0.18, 0.35, 400); tone(180, t, 0.15, 'square', 0.15, null, 60); },
    destroy: t => { noise(t, 0.5, 0.5); tone(120, t, 0.4, 'sawtooth', 0.15, null, 40); },
    damage: t => { tone(300, t, 0.2, 'square', 0.14, null, 90); },
    heal: t => { [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.06, 0.2, 'sine', 0.15)); },
    magic: t => { [660, 880, 1320].forEach((f, i) => tone(f, t + i * 0.05, 0.3, 'sine', 0.12)); },
    trap: t => { tone(440, t, 0.12, 'square', 0.15); tone(415, t + 0.12, 0.12, 'square', 0.15); tone(392, t + 0.24, 0.3, 'square', 0.15); },
    win: t => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * 0.12, 0.3, 'square', 0.12)); },
    lose: t => { [392, 370, 349, 262].forEach((f, i) => tone(f, t + i * 0.22, 0.35, 'triangle', 0.14)); },
    fanfare: t => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.1, 0.5, 'square', 0.1)); noise(t + 0.5, 0.6, 0.15, 3000); },
  };
  Snd.play = function (name) {
    if (!Snd.on) return;
    const c = ac(); if (!c || !FX[name]) return;
    try { FX[name](c.currentTime + 0.01); } catch (e) { /* ignore */ }
  };
  // simple dark arpeggio loop (A minor / F / G / E)
  const PROG = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]];
  Snd.bgm = function (start) {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    if (!start || !Snd.on) return;
    const c = ac(); if (!c) return;
    if (!bgmGain) { bgmGain = c.createGain(); bgmGain.gain.value = 0.18; bgmGain.connect(master); }
    let bar = 0;
    const step = () => {
      const t = c.currentTime + 0.05, ch = PROG[bar % 4];
      for (let i = 0; i < 8; i++) tone(ch[i % 3] * (i >= 4 ? 2 : 1), t + i * 0.22, 0.2, 'triangle', 0.25, bgmGain);
      tone(ch[0] / 2, t, 1.7, 'sawtooth', 0.12, bgmGain);
      bar++;
    };
    step();
    bgmTimer = setInterval(step, 1760);
  };
  Snd.toggle = function () {
    Snd.on = !Snd.on;
    localStorage.setItem(KEY, Snd.on ? '1' : '0');
    if (!Snd.on) Snd.bgm(false);
    return Snd.on;
  };
  Snd.unlock = function () { ac(); };
  root.Snd = Snd;
})(window);
