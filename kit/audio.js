// Procedural festive sound effects (Web Audio). No audio files needed.
// Swap any effect for a recorded file later via Sound.useFile(name, url).

let ctx = null;
let master = null;
let muted = (() => { try { return localStorage.getItem('carnival.muted') === '1'; } catch { return false; } })();
const files = {};

function ac() {
  // iPhone: play through the ringer/silent switch like a video does (Safari 16.4+).
  // Without this, a phone on silent plays no game sound at all.
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch {}
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ctx.destination);
  }
  // iPhones also report 'interrupted' after a call or switching apps; wake it up either way
  if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch?.(() => {});
  return ctx;
}

function noiseBuffer(c, secs) {
  const len = Math.floor(c.sampleRate * secs);
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function env(c, node, t, a, peak, dec) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  node.connect(g);
  g.connect(master);
  return g;
}

function tone(freq, { type = 'sine', t = 0, a = 0.005, peak = 0.3, dec = 0.4, slide = 0 } = {}) {
  const c = ac(); if (!c) return;
  const now = c.currentTime + t;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, now);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), now + a + dec);
  env(c, o, now, a, peak, dec);
  o.start(now); o.stop(now + a + dec + 0.05);
}

function noise({ t = 0, a = 0.005, peak = 0.3, dec = 0.2, type = 'bandpass', f = 1000, f2 = 0, q = 1 } = {}) {
  const c = ac(); if (!c) return;
  const now = c.currentTime + t;
  const s = c.createBufferSource();
  s.buffer = noiseBuffer(c, a + dec + 0.1);
  const fl = c.createBiquadFilter();
  fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, now);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now + a + dec);
  s.connect(fl);
  env(c, fl, now, a, peak, dec);
  s.start(now); s.stop(now + a + dec + 0.1);
}

function bell(freq, t = 0, peak = 0.22) {
  // inharmonic partials = bell-ish
  [1, 2.01, 2.76, 4.07].forEach((m, i) => tone(freq * m, { t, peak: peak / (i + 1.3), dec: 0.9 / (i * 0.6 + 1) }));
}

function jingle(t = 0, peak = 0.12) {
  for (let i = 0; i < 4; i++) noise({ t: t + i * 0.035 + Math.random() * 0.02, peak, dec: 0.12, type: 'highpass', f: 6000, q: 0.7 });
}

const fx = {
  unlock() { ac(); },
  throw() { noise({ peak: 0.18, dec: 0.22, f: 500, f2: 2500, q: 0.8 }); },
  score(streak = 0) {
    const scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
    const n = scale[Math.min(streak, scale.length - 1)];
    bell(784 * Math.pow(2, n / 12));
    jingle(0.02);
  },
  swish() { noise({ peak: 0.14, dec: 0.18, f: 3000, f2: 900, q: 1.2 }); },
  rim() { tone(140, { peak: 0.35, dec: 0.12, type: 'triangle', slide: 0.6 }); noise({ peak: 0.2, dec: 0.06, f: 1800, q: 2 }); },
  thud() { noise({ peak: 0.3, dec: 0.18, type: 'lowpass', f: 500, f2: 120, q: 0.5 }); },
  // Santa's Junk Haul landings
  clang() { [190, 287, 431].forEach((f, i) => tone(f, { type: 'square', peak: 0.09 / (i + 1), dec: 0.35, slide: 0.97 })); noise({ peak: 0.22, dec: 0.12, f: 2400, q: 3 }); noise({ peak: 0.3, dec: 0.2, type: 'lowpass', f: 400, f2: 90 }); },
  boing() { tone(160, { type: 'sine', peak: 0.3, dec: 0.32, slide: 2.4 }); noise({ peak: 0.18, dec: 0.1, type: 'lowpass', f: 300 }); },
  squish() { noise({ peak: 0.28, dec: 0.22, f: 700, f2: 250, q: 2 }); noise({ t: 0.03, peak: 0.12, dec: 0.15, type: 'highpass', f: 3000 }); },
  crash() { for (let i = 0; i < 6; i++) noise({ t: i * 0.025 + Math.random() * 0.02, peak: 0.16, dec: 0.12, type: 'highpass', f: 3500 + Math.random() * 3000, q: 1 }); noise({ peak: 0.28, dec: 0.2, type: 'lowpass', f: 500, f2: 120 }); },
  flop() { noise({ peak: 0.32, dec: 0.28, type: 'lowpass', f: 380, f2: 90, q: 0.7 }); noise({ peak: 0.1, dec: 0.2, f: 1200, q: 0.8 }); },
  load(n = 0) { noise({ peak: 0.34, dec: 0.22, type: 'lowpass', f: 600, f2: 110, q: 0.6 }); bell(523 * Math.pow(1.06, Math.min(n, 8)), 0.05, 0.16); },
  whoops() { tone(900, { type: 'sine', peak: 0.16, dec: 0.55, slide: 0.35 }); },
  fullload() { tone(330, { type: 'sawtooth', peak: 0.12, dec: 0.35 }); tone(262, { type: 'sawtooth', t: 0.38, peak: 0.12, dec: 0.5 }); [523, 659, 784, 1047].forEach((f, i) => bell(f, 0.2 + i * 0.07, 0.2)); jingle(0.4); },
  tick() { tone(1200, { peak: 0.12, dec: 0.05, type: 'square' }); },
  count() { bell(523, 0, 0.25); },
  go() { [523, 659, 784, 1047].forEach((f, i) => bell(f, i * 0.04, 0.2)); jingle(0, 0.15); },
  buzzer() { tone(180, { type: 'sawtooth', peak: 0.18, dec: 0.6, a: 0.01 }); tone(183, { type: 'square', peak: 0.1, dec: 0.6 }); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => bell(f, i * 0.11, 0.2)); jingle(0.5); },
  best() { [784, 988, 1175, 1568].forEach((f, i) => bell(f, i * 0.09, 0.22)); jingle(0.3); jingle(0.5); },
  santa() {
    noise({ peak: 0.08, a: 0.6, dec: 1.6, f: 400, f2: 2200, q: 0.6 });
    for (let i = 0; i < 14; i++) jingle(0.1 + i * 0.16, 0.06 + Math.sin(i / 13 * Math.PI) * 0.08);
  },
  click() { tone(900, { peak: 0.1, dec: 0.04, type: 'triangle' }); },
  noteBell(semi = 0, t = 0) { bell(523.25 * Math.pow(2, semi / 12), t, 0.24); jingle(t + 0.01, 0.06); },
  // each calendar booth has its own bell note (C major, climbing), played when it lights up or is tapped
  boothBell(i = 0, t = 0) {
    const scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];
    bell(523.25 * Math.pow(2, scale[i % scale.length] / 12), t, 0.2); jingle(t + 0.01, 0.05);
  },
  // the Reluctant Realtor's shed: a sour, out-of-tune note and a fizzling bulb
  sour(t = 0) {
    tone(311, { t, type: 'triangle', peak: 0.2, dec: 0.7, slide: 0.72 });
    tone(437, { t: t + 0.02, type: 'triangle', peak: 0.14, dec: 0.6, slide: 0.7 });
    for (let i = 0; i < 6; i++) noise({ t: t + 0.05 + i * 0.07 + Math.random() * 0.04, peak: 0.07, dec: 0.03, type: 'highpass', f: 3500, q: 0.5 });
  },
  // a small camera drone buzzing past: detuned saws + rotor wash, fades in, peaks, fades out (with a little doppler)
  drone(dur = 3) {
    const c = ac(); if (!c) return;
    const now = c.currentTime, out = c.createGain(), lp = c.createBiquadFilter(), trem = c.createGain(), lfo = c.createOscillator(), lfoAmt = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.7;
    out.gain.setValueAtTime(0.0001, now); out.gain.exponentialRampToValueAtTime(0.09, now + dur * 0.45); out.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    lfo.frequency.value = 19; lfoAmt.gain.value = 0.35; trem.gain.value = 0.65; lfo.connect(lfoAmt); lfoAmt.connect(trem.gain);
    const oscs = [131, 133.2, 262.4].map((f, i) => { const o = c.createOscillator(); o.type = i === 2 ? 'square' : 'sawtooth';
      o.frequency.setValueAtTime(f * 1.04, now); o.frequency.linearRampToValueAtTime(f * 0.96, now + dur);
      const g = c.createGain(); g.gain.value = i === 2 ? 0.25 : 0.5; o.connect(g); g.connect(lp); return o; });
    const n = c.createBufferSource(); n.buffer = noiseBuffer(c, dur + 0.1); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.8;
    const ng = c.createGain(); ng.gain.value = 0.35; n.connect(bp); bp.connect(ng); ng.connect(lp);
    lp.connect(trem); trem.connect(out); out.connect(master);
    [...oscs, lfo, n].forEach(o => { o.start(now); o.stop(now + dur + 0.05); });
  },
};

// ---------------- soft background music ----------------
// Original music-box arrangement of "Jingle Bells" (James Lord Pierpont, 1857 —
// public domain composition), synthesized live so there is no recording to license.
import { SONGS } from './songs.js?v=20261220120711';
const C5 = 523.25;
const N = (semi) => C5 * Math.pow(2, semi / 12);
let song = SONGS.jingleBells, variant = {};
let musicOn = (() => { try { return localStorage.getItem('carnival.music') !== '0'; } catch { return true; } })();
let musicBus = null, musicTimer = null, nextNoteTime = 0, noteIdx = 0, barBeat = 0, loopCount = 0;

function musicBox(freq, t, dur, vol) {
  const c = ctx;
  [[1, vol], [2, vol * 0.25], [3, vol * 0.08]].forEach(([m, v]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = freq * m;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.6, dur + 0.9) / (m * 0.8));
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 2);
  });
}
// soft celesta-style bells with a gentle echo (the opening song)
function bells(freq, t, dur, vol, echo = true) {
  [[1, vol * 0.9, 1.0], [2, vol * 0.22, 0.6], [2.76, vol * 0.07, 0.35], [4.07, vol * 0.03, 0.2]].forEach(([m, v, d]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq * m;
    const end = t + Math.min(2.4, dur + 1.2) * d;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(end + 0.05);
  });
  if (echo) { bells(freq, t + 0.27, dur, vol * 0.28, false); bells(freq, t + 0.54, dur, vol * 0.09, false); }
}
// instrument voices for the melody
function voice(freq, t, dur, vol) {
  const inst = variant.inst || 'box';
  if (inst === 'box') return musicBox(freq, t, dur, vol);
  if (inst === 'bells') return bells(freq, t, dur, vol);
  const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
  o.type = inst === 'organ' ? 'square' : 'triangle'; o.frequency.value = freq;
  fl.type = 'lowpass'; fl.frequency.value = inst === 'organ' ? 1800 : 3000;
  const len = inst === 'organ' ? dur * 0.9 : Math.min(0.35, dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * (inst === 'organ' ? 0.35 : 0.9), t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.05);
  o.connect(fl); fl.connect(g); g.connect(musicBus); o.start(t); o.stop(t + len + 0.1);
}
function softPad(freqs, t, dur, vol) {
  freqs.forEach(f => {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 0.1);
  });
}

let drumNext = 0, drumIdx = 0, level = 0.55, onNote = null, noteCount = 0;
function kick(t) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.25); }
function hit(t, f, q, peak, dec, type = 'bandpass') { const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx, dec + 0.05); const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); n.connect(fl); fl.connect(g); g.connect(musicBus); n.start(t); n.stop(t + dec + 0.05); }
// an upbeat backbeat (kick on 1 & 3, clap-snare on 2 & 4, hats on the eighths) for variant.beat
function scheduleDrums() {
  const b = 60 / (variant.tempo || song.tempo);
  if (drumNext < ctx.currentTime - 0.05) { drumNext = ctx.currentTime + 0.05; drumIdx = 0; }
  while (drumNext < ctx.currentTime + 0.25) {
    const e = drumIdx % 8;
    if (variant.soft) {                                  // sleigh bells only: a light shake on each beat
      if (e % 2 === 0) { hit(drumNext, 9500, 0.6, e === 0 ? 0.03 : 0.018, 0.12, 'highpass'); hit(drumNext + 0.04, 11000, 0.6, 0.012, 0.08, 'highpass'); }
      drumNext += b / 2; drumIdx++; continue;
    }
    hit(drumNext, 8000, 0.7, e % 2 ? 0.012 : 0.022, 0.035, 'highpass');
    if (e === 0 || e === 4) kick(drumNext);
    if (e === 2 || e === 6) { hit(drumNext, 1800, 0.9, 0.06, 0.12); hit(drumNext + 0.012, 1200, 1.2, 0.03, 0.09); }
    drumNext += b / 2; drumIdx++;
  }
}
function scheduleMusic() {
  if (variant.beat) scheduleDrums();
  while (nextNoteTime < ctx.currentTime + 0.25) {
    const MELODY = song.melody, BASS = song.bass, CHORDS = song.chords, BAR = song.bar || 4;
    const beat = 60 / (variant.tempo || song.tempo);
    const [semi, beats] = MELODY[noteIdx];
    const oct = loopCount % 2 ? -12 : 0; // every other pass an octave lower, gentler
    const wob = variant.wobble ? Math.pow(2, ((Math.random() - 0.5) * 0.7) / 12) : 1; // out-of-tune back-lot piano
    if (semi !== null) voice(N(semi + oct + (song.key || 0)) * wob, nextNoteTime, beats * beat, 0.09);
    if (onNote) onNote(noteCount, semi === null ? null : semi + oct + (song.key || 0), nextNoteTime - ctx.currentTime, beats * beat);
    noteCount++;
    // bar boundaries → bass + chord pad
    const bar = Math.floor(barBeat / BAR);
    if (barBeat % BAR === 0) {
      const root = BASS[bar % BASS.length] + (song.key || 0);
      const C3 = C5 / 4;
      softPad(CHORDS[BASS[bar % BASS.length]].map(s => C3 * 2 * Math.pow(2, s / 12)), nextNoteTime, beat * BAR, variant.soft ? 0.03 : 0.018);
      musicBox(C3 * Math.pow(2, root / 12), nextNoteTime, beat * 2, 0.07);
      musicBox(C3 * Math.pow(2, (root + 7) / 12), nextNoteTime + beat * (BAR === 3 ? 2 : 2), beat, 0.05);
    }
    nextNoteTime += beats * beat; barBeat += beats;
    noteIdx++;
    if (noteIdx >= MELODY.length) {
      noteIdx = 0; barBeat = 0; loopCount++; nextNoteTime += beat * 2;
      // medley: move on to the next carol in the playlist
      if (variant.playlist) { const pl = variant.playlist, nxt = pl[(pl.indexOf(Object.keys(SONGS).find(k => SONGS[k] === song)) + 1) % pl.length]; song = SONGS[nxt]; loopCount = 0; }
    }
  }
}

export const Music = {
  get on() { return musicOn; },
  get title() { return song.title; },
  get playing() { return !!musicTimer; },
  // for syncing visuals to the beat: seconds per beat and seconds until the next beat (null if no beat is playing)
  beatInfo() {
    if (!musicTimer || !variant.beat || !ctx || ctx.state !== 'running') return null;
    const b = 60 / (variant.tempo || song.tempo); let next = drumNext - ctx.currentTime;
    if (drumIdx % 2) next += b / 2;        // land on a whole beat, not an off-beat hat
    while (next < 0.05) next += b;
    return { beat: b, next, now: ctx.currentTime };
  },
  // each game passes its own song (see kit/songs.js)
  use(m) {
    const v = typeof m === 'string' ? { song: m } : (m || {});
    if (v.playlist && !v.song) v.song = v.playlist[0];
    if (!SONGS[v.song]) return;
    if (SONGS[v.song] !== song || JSON.stringify(v) !== JSON.stringify(variant)) { song = SONGS[v.song]; variant = v; noteIdx = 0; barBeat = 0; loopCount = 0; }
  },
  start() {
    if (!musicOn) return;
    const c = ac(); if (!c || musicTimer) return;
    if (!musicBus) { musicBus = c.createGain(); musicBus.gain.value = 0.55; musicBus.connect(c.destination); }
    musicBus.gain.cancelScheduledValues(c.currentTime);
    musicBus.gain.setValueAtTime(0.0001, c.currentTime);
    musicBus.gain.exponentialRampToValueAtTime(level, c.currentTime + 1.5);
    nextNoteTime = c.currentTime + 0.1;
    drumNext = nextNoteTime; drumIdx = 0;
    musicTimer = setInterval(scheduleMusic, 60);
  },
  // called for every melody note as it's scheduled: (index since restart, semitone, seconds from now, length)
  set onNote(f) { onNote = f; },
  // switch songs right now, starting at the top of the new one (no fade), and count notes from zero
  restart(m) {
    if (!musicOn) return false;
    const c = ac(); if (!c) return false;
    song = null; this.use(m); noteCount = 0;
    if (!musicTimer) { this.start(); return true; }
    nextNoteTime = c.currentTime + 0.12; drumNext = nextNoteTime; drumIdx = 0;
    return true;
  },
  stop() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (musicBus && ctx) musicBus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
  },
  duck(on) { if (musicBus && ctx) musicBus.gain.setTargetAtTime(on ? level * 0.55 : level, ctx.currentTime, 0.3); },
  // overall music level (0.55 is normal); eases there over a couple of seconds
  setLevel(v) { level = v; if (musicBus && ctx && musicTimer) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.8); },
  setOn(v) {
    musicOn = v;
    try { localStorage.setItem('carnival.music', v ? '1' : '0'); } catch {}
    v ? this.start() : this.stop();
  },
};

export const Sound = {
  play(name, ...args) {
    if (muted) return;
    try {
      if (files[name]) { const a = files[name].cloneNode(); a.play().catch(() => {}); return; }
      fx[name] && fx[name](...args);
    } catch (e) { /* never let audio break the game */ }
  },
  unlock() { fx.unlock(); },
  useFile(name, url) { const a = new Audio(url); a.preload = 'auto'; files[name] = a; },
  get muted() { return muted; },
  setMuted(m) {
    muted = m;
    try { localStorage.setItem('carnival.muted', m ? '1' : '0'); } catch {}
    if (master) master.gain.value = m ? 0 : 0.7;
  },
};

// ---- character voices: recorded clips, one speaker at a time, music dips underneath ----
const voiceBufs = {}; let voiceSrc = null;
function loadVoice(url) {
  if (voiceBufs[url]) return voiceBufs[url];
  const c = ac(); if (!c) return null;
  voiceBufs[url] = fetch(url).then(r => r.arrayBuffer())
    .then(b => new Promise((res, rej) => { const p = c.decodeAudioData(b, res, rej); if (p && p.then) p.then(res, rej); }))
    .then(buf => (voiceBufs[url] = buf)).catch(() => (voiceBufs[url] = null));
  return voiceBufs[url];
}
export const Voice = {
  preload(urls) { for (const u of urls) loadVoice(u); },
  get busy() { return !!voiceSrc; },
  // plays only if nobody else is talking and the clip is ready; never waits or blocks the game
  say(url, force = false) {
    if (force && voiceSrc) Voice.stop();
    if (muted || voiceSrc) return false;
    const buf = voiceBufs[url];
    if (!buf || typeof buf.then === 'function') { loadVoice(url); return false; }
    try {
      const c = ac(); if (!c || c.state !== 'running') return false;   // audio not unlocked yet
      const src = c.createBufferSource(), g = c.createGain();
      g.gain.value = 1.25; src.buffer = buf; src.connect(g); g.connect(master);
      voiceSrc = src; Music.duck(true);
      src.onended = () => { if (voiceSrc === src) { voiceSrc = null; Music.duck(false); } };
      src.start();
      setTimeout(() => { if (voiceSrc === src) { voiceSrc = null; Music.duck(false); } }, buf.duration * 1000 + 600);  // never get stuck
      return buf.duration;
    } catch { voiceSrc = null; return false; }
  },
  stop() { if (voiceSrc) { try { voiceSrc.stop(); } catch {} voiceSrc = null; Music.duck(false); } },
};

// coming back to the page after switching apps: wake the audio back up
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch?.(() => {}); });
