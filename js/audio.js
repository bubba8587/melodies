// Melodies: gentle procedural wooden tabletop audio (Web Audio API)
(function (G) {
  'use strict';

  let ctx = null;
  let muted = true; // Respectful default for playing at work; toggleable in header

  try {
    const saved = localStorage.getItem('melodies_muted');
    if (saved !== null) muted = saved === '1';
  } catch (_) {}

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function woodTap(freq, dur, vol) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function chime(freqs, step, vol) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    freqs.forEach((f, idx) => {
      const t = now + idx * step;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  const Audio = {
    isMuted: () => muted,
    toggle() {
      muted = !muted;
      try { localStorage.setItem('melodies_muted', muted ? '1' : '0'); } catch (_) {}
      if (!muted) this.draft();
      return muted;
    },
    draft() { woodTap(290, 0.06, 0.12); },
    place(height) {
      const base = height === 3 ? 520 : height === 2 ? 410 : 310;
      woodTap(base, 0.075, 0.16);
    },
    card() { woodTap(220, 0.05, 0.09); },
    cube(isSpirit) {
      if (isSpirit) chime([523.25, 659.25, 783.99, 1046.5], 0.06, 0.11);
      else chime([587.33, 880], 0.06, 0.11);
    },
    complete() { chime([523.25, 659.25, 783.99, 1046.5], 0.07, 0.13); },
    undo() { woodTap(210, 0.05, 0.08); },
    win() { chime([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.085, 0.12); },
  };

  G.AudioFX = Audio;
})(typeof window !== 'undefined' ? window : globalThis);
