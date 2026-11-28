// CHIMNEY CHALLENGE — throw presents into the chimney.
import { makeBlocker } from '../../kit/blocker.js?v=20261128142015';
import { makeSweep, SWEEP_TIME } from '../../kit/sweep.js?v=20261128142015';
import { sponsorFor } from '../../kit/sponsors.js?v=20261128142015';
import { world, drawSign, drawProp, drawShed, drawHiddenCamera } from '../../kit/scenery.js?v=20261128142015';
const QUIPS = ['Measurements Not Guaranteed', 'Chimney Sold As-Is', 'Buyer to Verify Square Footage', 'Cozy Entrance!', 'Open Concept!', 'Some Assembly Required'];
// Gameplay logic only; all artwork comes from ./assets (see manifest below)
// and falls back to drawn shapes if an image is missing.

// ---------------- world & camera ----------------
// World units are metres. x = left/right, y = up, z = away from player.
// Camera numbers are calibrated so the chimney sprite's opening lines up with
// the physics opening. If you replace the chimney art, adjust CHIMNEY_ART.
export const CAM = { F: 927, H: 2.78, CX: 270, HY: 174 };
export const CH = {
  Zf: 5.0, Zb: 5.8,     // opening front/back (inner edge)
  hx: 0.45,             // opening half-width
  R: 0.87,              // rim height
  ox: 0.70, oZf: 4.82, oZb: 5.95, // outer snowy rim footprint
  face: 4.80, fx: 0.61, // front face of brick body
};
export const PRESENT_R = 0.16;
export const START = { x: 0, y: 1.25, z: 2.15 };
const G = 9.8;
// Playtest knob: add ?power=1.1 (harder flick needed = lower number) to the URL
const POWER = (() => { try { return +new URLSearchParams(location.search).get('power') || 1; } catch { return 1; } })();

// Sprite landmarks (fractions of the chimney image) used to place it on screen.
const CHIMNEY_ART = { width: 300, cx: 270, top: 409, openFrontFrac: 0.40 };

export function project(x, y, z) {
  const k = CAM.F / z;
  return { x: CAM.CX + x * k, y: CAM.HY + (CAM.H - y) * k, k };
}

// Map a swipe (stage px/s velocity + px distance) to a launch velocity.
export function launchFromSwipe(vxPx, vyPx, distUp) {
  const up = Math.max(0, -vyPx);
  const speedN = Math.min(1.6, up * POWER / 2600);         // typical brisk flick ≈ 2600 px/s
  const shortPenalty = distUp < 90 ? (90 - distUp) / 90 * 0.6 : 0; // tiny flicks fall short
  const s = 3.66 + speedN * 2.12 - shortPenalty;  // m/s (sweet spot ≈ 5.5 ≈ 2500 px/s)
  const ang = 58 * Math.PI / 180;
  const vz = s * Math.cos(ang), vy = s * Math.sin(ang);
  const slope = Math.max(-0.6, Math.min(0.6, vxPx / Math.max(up, 1)));
  return { vx: vz * slope * 0.9, vy, vz };
}

// One physics step for a present. Returns events: 'score' | 'rim' | 'face' | 'ground'
export function step(p, dt) {
  const ev = [];
  const py = p.y, pz = p.z;
  p.vy -= G * dt;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  p.age += dt;

  if (p.scored) { // falling inside chimney
    p.x = Math.max(-CH.hx + 0.1, Math.min(CH.hx - 0.1, p.x));
    p.z = Math.max(CH.Zf + 0.1, Math.min(CH.Zb - 0.1, p.z));
    if (p.y < CH.R - 0.9) p.dead = true;
    return ev;
  }

  // crossing the rim plane going down
  if (py >= CH.R && p.y < CH.R && p.vy < 0) {
    const r = PRESENT_R * 0.55;
    const inX = Math.abs(p.x) < CH.hx - r;
    const inZ = p.z > CH.Zf + r && p.z < CH.Zb - r;
    if (inX && inZ) {
      p.scored = true; p.vx *= 0.3; p.vz *= 0.3; p.vy = Math.min(p.vy, -1.5);
      ev.push('score');
    } else if (Math.abs(p.x) < CH.ox && p.z > CH.oZf && p.z < CH.oZb) {
      // bounce off the snowy rim — push toward/away from the opening
      p.y = CH.R; p.vy = Math.abs(p.vy) * 0.42 + 0.6;
      const cx = Math.max(-CH.hx, Math.min(CH.hx, p.x));
      const cz = Math.max(CH.Zf, Math.min(CH.Zb, p.z));
      let dx = p.x - cx, dz = p.z - cz;
      const inside = dx === 0 && dz === 0;
      if (inside) { // overlapping an edge from inside → nudge inward (rattle in)
        dx = -Math.sign(p.x) * (Math.abs(p.x) > CH.hx - r ? 1 : 0);
        dz = p.z < CH.Zf + r ? 1 : p.z > CH.Zb - r ? -1 : 0;
      }
      const len = Math.hypot(dx, dz) || 1;
      const kick = 1.0 + Math.min(0.5, Math.abs(p.vy) * 0.08); // deterministic: same throw → same result (skill contest)
      p.vx = p.vx * 0.35 + (dx / len) * kick;
      p.vz = p.vz * 0.35 + (dz / len) * kick;
      p.spin *= -1.3; p.rims++;
      ev.push('rim');
    }
  }
  // front face of the chimney
  if (pz <= CH.face && p.z > CH.face && p.y < CH.R && Math.abs(p.x) < CH.fx) {
    p.z = CH.face - 0.01; p.vz = -Math.abs(p.vz) * 0.3; p.vx *= 0.5; p.spin *= -1;
    ev.push('face');
  }
  // deck
  if (p.y < 0 && p.z < 7.2) {
    p.y = 0;
    if (Math.abs(p.vy) > 1.2) ev.push('ground');
    p.vy = Math.abs(p.vy) * 0.28; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5;
    p.landed = true;
  }
  if (p.y < -3 || p.age > 3.2 || (p.landed && p.age > 1.8)) p.dead = true;
  return ev;
}

// ---------------- game module ----------------
export default {
  id: 'chimney',
  base: new URL('./', import.meta.url).href,
  title: 'Chimney Challenge',
  howTo: 'Swipe up to toss presents into the chimney. You have <b>20 seconds</b> — deliver as many as you can!',
  duration: 20,
  overtime: 2.2,
  preroll: SWEEP_TIME,   // the chimney sweep cleans up before every round (tap to skip)
  get cta() { const sp = sponsorFor('chimney'); return sp.active && sp.url ? { url: sp.url, label: `CHIMNEY SWEPT BY ${sp.name.toUpperCase()} ▸` } : null; },
  music: 'jingleBells', // kit/songs.js
  scoreLabel: 'PRESENTS DELIVERED',
  statLine: (s) => `${s.made} of ${s.thrown} thrown${s.thrown ? ` · ${Math.round(s.made / s.thrown * 100)}%` : ''}${s.buzzer ? ` · ${s.buzzer} buzzer beater${s.buzzer > 1 ? 's' : ''}!` : ''}`,
  assets: {
    background: 'art/background.webp',
    chimney: 'art/chimney.webp',
    present1: 'art/present1.webp', present2: 'art/present2.webp', present3: 'art/present3.webp',
    present4: 'art/present4.webp', present5: 'art/present5.webp', present6: 'art/present6.webp',
    santa: 'art/santa.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  let H = 960, offY = 0; // world is designed for 960 tall; taller screens zoom the whole scene (kit/scenery world)
  const syncView = () => {};
  const WT = () => world(view);
  syncView();
  const presentImgs = [1, 2, 3, 4, 5, 6].map(i => assets['present' + i]).filter(Boolean);
  const NP = presentImgs.length || 6;
  const SANTA_DUR = 4.2;
  let santa = null;
  let shots, held, nextIn, score, made, thrown, buzzer, streak, fx, texts, flakes, glow, shake, drag, threwOnce = false, timeNow = 0, kindSeq = 0;

  // three layers of snow: far (tiny, slow), mid, near (big, soft, a few drawn as snowflake stars)
  flakes = [];
  for (let i = 0; i < 90; i++) flakes.push(newFlake(true, 0));
  for (let i = 0; i < 45; i++) flakes.push(newFlake(true, 1));
  for (let i = 0; i < 12; i++) flakes.push(newFlake(true, 2));
  function newFlake(anyY, layer = 1) {
    const L = [[0.6, 1.4, 14, 26, 0.45], [1.4, 2.6, 30, 55, 0.75], [3.2, 5.5, 70, 110, 0.9]][layer];
    return { layer, x: Math.random() * W, y: anyY ? Math.random() * 1240 : -20, r: L[0] + Math.random() * (L[1] - L[0]),
      v: L[2] + Math.random() * (L[3] - L[2]), w: Math.random() * 6.28, a: L[4] * (0.6 + Math.random() * 0.4),
      star: layer === 2 && Math.random() < 0.5, rot: Math.random() * 6.28 };
  }

  function newHeld() { return { kind: (kindSeq++ * 5 + Math.floor(Math.random() * 3)) % NP, pop: 0, ox: 0, oy: 0 }; }

  let blocker = null;
  const sweep = makeSweep({ rimX: 222, rimY: 450, s: 0.82 });
  function reset() {
    sweep.start();
    blocker ||= makeBlocker(assets, sound, { puff: (x, y, n, c, l) => puff(x, y, n, c, l), text: (text, x, y, o = {}) => texts.push({ text, x, y, t: 0, life: o.life || 0.9, size: o.size || 40, color: o.color || '#ffe08a' }) }, { who: ['seller', 'inspector', 'photog', 'lender', 'agent', 'cash', 'looking', 'fil'], at: 4.6, x: 270, y: 790, h: 250, from: 'left', stay: 2.2 });
    blocker.reset();
    shots = []; held = newHeld(); nextIn = 0; score = 0; made = 0; thrown = 0; buzzer = 0; streak = 0;
    fx = []; texts = []; glow = 0; shake = 0; drag = null; santa = null;
  }
  reset();

  // ---------- input ----------
  const heldScreen = () => project(START.x, START.y, START.z);
  function pointerDown(pt) {
    pt = WT().pt(pt);
    if (!held) return;
    if (pt.y < 430) return; // grab from the lower part of the screen
    drag = { sx: pt.x, sy: pt.y, pts: [pt] };
  }
  function pointerMove(pt) {
    if (!drag) return;
    pt = WT().pt(pt);
    drag.pts.push(pt);
    if (drag.pts.length > 12) drag.pts.shift();
    held.ox = Math.max(-60, Math.min(60, (pt.x - drag.sx) * 0.5));
    held.oy = Math.max(-90, Math.min(30, (pt.y - drag.sy) * 0.5));
  }
  function pointerUp(pt) {
    if (!drag) return;
    pt = WT().pt(pt);
    drag.pts.push(pt);
    const last = pt, now = pt.t;
    let first = drag.pts[0];
    for (const q of drag.pts) if (now - q.t <= 0.1) { first = q; break; }
    const dt = Math.max(0.016, last.t - first.t);
    const vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt;
    const distUp = drag.sy - last.y;
    drag = null;
    if (distUp < 30 || vy > -300) { held.ox = held.oy = 0; return; } // not a throw
    const v = launchFromSwipe(vx, vy, distUp);
    (window.__ccThrows ||= []).push({ vx: Math.round(vx), vy: Math.round(vy), distUp: Math.round(distUp), s: +Math.hypot(v.vy, v.vz).toFixed(2) });
    shots.push({ ...START, ...v, kind: held.kind, age: 0, rot: 0, spin: (Math.random() - 0.5) * 8 + v.vx * 3, rims: 0, scored: false, dead: false, landed: false, late: false });
    held = null; nextIn = 0.16; thrown++; threwOnce = true;
    sound.play('throw');
  }
  function pointerCancel() { drag = null; if (held) held.ox = held.oy = 0; }

  // ---------- update ----------
  function update(dt, state, info) {
    if (state === 'preroll') sweep.update(dt);
    blocker && blocker.update(dt, state);
    timeNow += dt;
    if (!held && state === 'play') { nextIn -= dt; if (nextIn <= 0) held = newHeld(); }
    if (held) { held.pop = Math.min(1, held.pop + dt * 6); if (!drag) { held.ox *= 0.7; held.oy *= 0.7; } }

    for (const p of shots) {
      // substeps for stable collisions
      for (let i = 0; i < 3; i++) {
        for (const e of step(p, dt / 3)) onEvent(e, p, state);
        if (!p.blk && !p.scored && blocker) { const sp = project(p.x, p.y, p.z); if (blocker.hits(sp.x, sp.y)) { p.blk = true; p.vz = -Math.abs(p.vz) * 0.35; p.vy = 1.5; p.vx = -p.vx * 0.5; streak = 0; } }
      }
      p.rot += p.spin * dt;
    }
    shots = shots.filter(p => !p.dead);

    const wind = Math.sin(timeNow * 0.25) * 10;
    for (const f of flakes) {
      f.y += f.v * dt; f.x += (Math.sin(timeNow * 0.9 + f.w) * (6 + f.layer * 8) + wind * (f.layer + 1) * 0.5) * dt; f.rot += dt * 0.6;
      if (f.y > H + 20) Object.assign(f, newFlake(false, f.layer));
      if (f.x < -20) f.x += W + 40; else if (f.x > W + 20) f.x -= W + 40;
    }
    // Santa flies over with 5 seconds left
    if (state === 'play' && info && info.timeLeft <= 5 && !santa) { santa = { t: 0 }; sound.play('santa'); }
    if (santa) {
      santa.t += dt;
      const sp = santaPos();
      if (santa.t < SANTA_DUR && Math.random() < 0.9) {
        for (let i = 0; i < 2; i++) fx.push({ kind: 'dust', x: sp.sx + (Math.random() - 0.5) * 16, y: sp.sy + (Math.random() - 0.5) * 8, vx: -30 - Math.random() * 40, vy: 10 + Math.random() * 30, g: 25, drag: 0.98, t: 0, life: 0.8 + Math.random() * 0.9, r: 1 + Math.random() * 2.2, c: Math.random() < 0.7 ? '#ffe7a0' : '#ffffff' });
      }
    }
    for (const f of fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; f.vx *= f.drag || 1; }
    fx = fx.filter(f => f.t < f.life);
    for (const t of texts) t.t += dt;
    texts = texts.filter(t => t.t < t.life);
    glow = Math.max(0, glow - dt * 1.8);
    shake = Math.max(0, shake - dt * 3);
  }

  function onEvent(e, p, state) {
    const s = project(p.x, p.y, p.z);
    if (e === 'score') {
      score++; made++; streak++;
      if (Math.random() < 0.18) texts.push({ text: QUIPS[Math.floor(Math.random() * QUIPS.length)], x: 270, y: 300, t: 0, life: 1.3, size: 20, color: '#fff6e3' });
      if (state === 'overtime') { buzzer++; p.late = true; }
      sound.play('score', streak - 1);
      if (!p.rims) sound.play('swish');
      glow = 1; shake = 0.25;
      const o = project(0, CH.R, (CH.Zf + CH.Zb) / 2);
      burst(o.x, o.y - 6);
      texts.push({ text: '+1', x: o.x, y: o.y - 30, t: 0, life: 0.9, size: 46, color: '#ffe08a' });
      const label = p.late ? 'BUZZER BEATER!' : !p.rims ? (streak >= 3 ? `SWISH! ×${streak}` : 'SWISH!') : streak >= 3 ? `${streak} IN A ROW!` : '';
      if (label) texts.push({ text: label, x: o.x, y: o.y - 78, t: 0, life: 1.1, size: p.late ? 34 : 28, color: p.late ? '#ff8a9a' : '#bff3ff' });
    } else if (e === 'rim') {
      sound.play('rim');
      puff(s.x, s.y, 5, '#ffffff', 0.5);
    } else if (e === 'face') {
      sound.play('thud'); streak = 0;
      puff(s.x, s.y, 6, '#ffffff', 0.6);
    } else if (e === 'ground') {
      if (!p.scored) { streak = 0; sound.play('thud'); puff(s.x, s.y, 8, '#ffffff', 0.7); }
    }
  }

  function burst(x, y) {
    const cols = ['#ffd66b', '#fff4c2', '#ff5d73', '#7be495', '#ffffff'];
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = 120 + Math.random() * 320;
      fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 520, drag: 0.985, t: 0, life: 0.6 + Math.random() * 0.5, c: cols[i % cols.length], r: 2 + Math.random() * 3 });
    }
    for (let i = 0; i < 4; i++) fx.push({ kind: 'smoke', x: x + (Math.random() - 0.5) * 40, y, vx: (Math.random() - 0.5) * 20, vy: -60 - Math.random() * 40, t: 0, life: 1.4, r: 22 + Math.random() * 14 });
  }
  function puff(x, y, n, c, life) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 30 + Math.random() * 90; fx.push({ kind: 'puff', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: 120, drag: 0.95, t: 0, life, c, r: 3 + Math.random() * 4 }); }
  }

  // ---------- render ----------
  function render(ctx, state) {
    syncView();
    ctx.save();
    WT().apply(ctx);
    if (shake) ctx.translate((Math.random() - 0.5) * shake * 6, (Math.random() - 0.5) * shake * 6);

    drawBackground(ctx);
    drawWheel(ctx);
    ctx.translate(0, offY);
    drawSanta(ctx);
    drawSnow(ctx, [0]);
    drawProp(ctx, assets.h_drone, 462, 420, 130);
    drawHiddenCamera(ctx, assets, 36, 700, 20);
    // ambient chimney smoke wisps
    drawAmbientSmoke(ctx);

    const behind = shots.filter(p => !p.scored && p.z > CH.oZb);
    const front = shots.filter(p => !p.scored && p.z <= CH.oZb);
    const inside = shots.filter(p => p.scored);
    behind.sort((a, b) => b.z - a.z).forEach(p => drawPresent(ctx, p));

    drawChimney(ctx);
    if (state === 'preroll') sweep.draw(ctx);

    // presents dropping in — clipped to the opening so the front lip hides them
    if (inside.length) {
      ctx.save();
      const a = project(-CH.hx, CH.R, CH.Zf), b = project(CH.hx, CH.R, CH.Zf), c = project(CH.hx + 0.05, CH.R + 1.5, CH.Zb), d = project(-CH.hx - 0.05, CH.R + 1.5, CH.Zb);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.clip();
      inside.forEach(p => drawPresent(ctx, p, true));
      ctx.restore();
    }
    if (glow) drawGlow(ctx);

    front.filter(p => p.landed || p.z < CH.face).forEach(p => drawShadow(ctx, p));
    blocker && blocker.draw(ctx);
    front.sort((a, b) => b.z - a.z).forEach(p => drawPresent(ctx, p));

    // the present in hand
    if (held && state !== 'results' && state !== 'intro') drawHeld(ctx);

    drawFx(ctx);
    drawSnow(ctx, [1, 2]);
    if ((state === 'countdown' || (state === 'play' && !threwOnce))) drawHint(ctx);
    drawTexts(ctx);
    ctx.restore();
  }

  function drawBackground(ctx) {
    const bg = assets.background;
    if (bg) {
      // scale for the 960-tall design, extend to fill taller screens
      const s = Math.max(W / bg.width, Math.max(960, H) / bg.height);
      const w = bg.width * s, h = bg.height * s;
      bgT = { s, ox: (W - w) / 2, oy: (H - h) / 2 };
      ctx.drawImage(bg, bgT.ox, bgT.oy, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#141441'); g.addColorStop(0.42, '#5b3b78'); g.addColorStop(0.5, '#e08a6b'); g.addColorStop(0.52, '#2c3150'); g.addColorStop(1, '#4a3a3a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }

  function chimneyRect() {
    const img = assets.chimney;
    const w = CHIMNEY_ART.width, h = img ? w * img.height / img.width : w;
    return { x: CHIMNEY_ART.cx - w / 2, y: CHIMNEY_ART.top, w, h };
  }
  function drawChimney(ctx) {
    const r = chimneyRect();
    // soft contact shadow on the deck
    ctx.save();
    ctx.fillStyle = 'rgba(10,10,30,.45)'; ctx.filter = 'blur(8px)';
    ctx.beginPath(); ctx.ellipse(r.x + r.w / 2, r.y + r.h * 0.93, r.w * 0.46, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (assets.chimney) { ctx.drawImage(assets.chimney, r.x, r.y, r.w, r.h); return; }
    // fallback drawn chimney
    const fl = project(-CH.fx, CH.R, CH.face), fr = project(CH.fx, 0, CH.face);
    ctx.fillStyle = '#9b3b2a'; ctx.fillRect(fl.x, fl.y, fr.x - fl.x, fr.y - fl.y);
    const a = project(-CH.ox, CH.R, CH.oZf), b = project(CH.ox, CH.R, CH.oZf), c = project(CH.ox, CH.R, CH.oZb), d = project(-CH.ox, CH.R, CH.oZb);
    ctx.fillStyle = '#f4f7ff'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.fill();
    const e = project(-CH.hx, CH.R, CH.Zf), f = project(CH.hx, CH.R, CH.Zf), g = project(CH.hx, CH.R, CH.Zb), h = project(-CH.hx, CH.R, CH.Zb);
    ctx.fillStyle = '#1a0f0c'; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(f.x, f.y); ctx.lineTo(g.x, g.y); ctx.lineTo(h.x, h.y); ctx.fill();
  }

  function drawGlow(ctx) {
    const o = project(0, CH.R, (CH.Zf + CH.Zb) / 2);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, 150);
    g.addColorStop(0, `rgba(255,200,90,${0.75 * glow})`); g.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = g; ctx.fillRect(o.x - 160, o.y - 160, 320, 320);
    ctx.restore();
  }

  let wisps = [];
  function drawAmbientSmoke(ctx) {
    if (Math.random() < 0.04) { const o = project(0, CH.R, (CH.Zf + CH.Zb) / 2); wisps.push({ x: o.x + (Math.random() - 0.5) * 30, y: o.y - 10, t: 0, r: 14 + Math.random() * 10 }); }
    wisps.forEach(w => { w.t += 1 / 60; w.y -= 0.5; w.x += 0.25; w.r += 0.12; });
    wisps = wisps.filter(w => w.t < 4);
    for (const w of wisps) {
      const a = Math.sin(Math.min(1, w.t / 4) * Math.PI) * 0.16;
      const g = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, w.r);
      g.addColorStop(0, `rgba(230,230,245,${a})`); g.addColorStop(1, 'rgba(230,230,245,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawShadow(ctx, p) {
    const s = project(p.x, 0, p.z), sz = PRESENT_R * s.k;
    const lift = Math.max(0, Math.min(1, p.y / 2));
    ctx.fillStyle = `rgba(10,10,30,${0.35 * (1 - lift)})`;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, sz * (1.1 - lift * 0.4), sz * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawPresentAt(ctx, kind, x, y, size, rot, alpha = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = alpha;
    const img = presentImgs[kind % NP];
    if (img) {
      const w = size * 2.5, h = w * img.height / img.width;
      ctx.drawImage(img, -w / 2, -h * 0.58, w, h);
    } else {
      const cols = [['#c8102e', '#f6c453'], ['#1f6b3a', '#c8102e'], ['#f4ead2', '#1f6b3a'], ['#e23c3c', '#f6c453'], ['#2449a8', '#d8dde8'], ['#7a1d1d', '#f6c453']][kind % 6];
      const s = size * 1.05;
      ctx.fillStyle = cols[0]; ctx.fillRect(-s, -s, s * 2, s * 2);
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(-s, -s, s * 2, s * 0.5);
      ctx.fillStyle = cols[1]; ctx.fillRect(-s * 0.18, -s, s * 0.36, s * 2); ctx.fillRect(-s, -s * 0.18, s * 2, s * 0.36);
      ctx.beginPath(); ctx.ellipse(-s * 0.35, -s * 1.15, s * 0.4, s * 0.25, -0.5, 0, 6.28); ctx.ellipse(s * 0.35, -s * 1.15, s * 0.4, s * 0.25, 0.5, 0, 6.28); ctx.fill();
    }
    ctx.restore();
  }

  function drawPresent(ctx, p) {
    const s = project(p.x, p.y, p.z);
    const fade = p.landed ? Math.max(0, 1 - Math.max(0, p.age - 1.3) / 0.5) : 1;
    drawPresentAt(ctx, p.kind, s.x, s.y, PRESENT_R * s.k, p.rot, fade);
  }

  function drawHeld(ctx) {
    const s = heldScreen();
    const pop = held.pop, e = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.25 : 1;
    const bob = Math.sin(timeNow * 3) * 2;
    // glow ring under the ready present
    const g = ctx.createRadialGradient(s.x, s.y + 18, 4, s.x, s.y + 18, 90);
    g.addColorStop(0, 'rgba(255,220,140,.35)'); g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g; ctx.fillRect(s.x - 100, s.y - 80, 200, 200);
    drawPresentAt(ctx, held.kind, s.x + held.ox, s.y + held.oy + bob, PRESENT_R * s.k * pop * e, held.ox * 0.004);
  }

  function drawFx(ctx) {
    for (const f of fx) {
      const k = 1 - f.t / f.life;
      if (f.kind === 'smoke') {
        const r = f.r * (1 + f.t * 1.2);
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
        g.addColorStop(0, `rgba(240,240,255,${0.45 * k})`); g.addColorStop(1, 'rgba(240,240,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 6.28); ctx.fill();
      } else {
        ctx.globalAlpha = k; ctx.fillStyle = f.c;
        if (f.kind === 'spark') {
          ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.t * 8);
          const r = f.r * (0.6 + k);
          ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.35 : r * 1.6; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.fill();
          ctx.restore();
        } else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r * k + 1, 0, 6.28); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
    }
  }


  // ---------- Ferris wheel (turns slowly where the painted one was) ----------
  let bgT = null;
  const WHEEL = { x: 786, y: 603, r: 76 }; // background-image pixels
  function drawWheel(ctx) {
    if (!bgT) return;
    ctx.save();
    ctx.translate(bgT.ox, bgT.oy); ctx.scale(bgT.s, bgT.s);
    const { x, y, r } = WHEEL, a0 = timeNow * 0.16;
    // A-frame legs
    ctx.strokeStyle = '#7a1f22'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 36, y + 96); ctx.moveTo(x, y); ctx.lineTo(x + 36, y + 96); ctx.stroke();
    ctx.strokeStyle = '#c23b35'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 20, y + 54); ctx.lineTo(x + 20, y + 54); ctx.stroke();
    // warm glow behind
    const g = ctx.createRadialGradient(x, y, 10, x, y, r * 1.5);
    g.addColorStop(0, 'rgba(255,190,90,.35)'); g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, 6.29); ctx.fill();
    // spokes
    for (let i = 0; i < 16; i++) {
      const a = a0 + i * Math.PI / 8;
      ctx.strokeStyle = i % 2 ? '#f2c46b' : '#d8433c'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke();
    }
    // rims
    ctx.strokeStyle = '#f6cf7a'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = '#d8433c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, 6.29); ctx.stroke();
    // chasing bulbs
    for (let i = 0; i < 32; i++) {
      const a = a0 + i * Math.PI / 16, bx = x + Math.cos(a) * r, by = y + Math.sin(a) * r;
      const on = 0.55 + 0.45 * Math.sin(timeNow * 5 - i * 0.8);
      ctx.fillStyle = i % 3 === 0 ? `rgba(255,90,90,${on})` : `rgba(255,236,170,${on})`;
      ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = 8 * on;
      ctx.beginPath(); ctx.arc(bx, by, 2.6, 0, 6.29); ctx.fill();
    }
    ctx.shadowBlur = 0;
    // gondolas hang straight down
    const cols = ['#d33a3a', '#2f8f4e', '#3a6fd3', '#e2b23c'];
    for (let i = 0; i < 8; i++) {
      const a = a0 + i * Math.PI / 4, gx = x + Math.cos(a) * r, gy = y + Math.sin(a) * r;
      ctx.strokeStyle = '#3a2a22'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy + 7); ctx.stroke();
      ctx.fillStyle = cols[i % 4]; ctx.beginPath(); ctx.roundRect(gx - 8, gy + 6, 16, 11, [2, 2, 5, 5]); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,160,.85)'; ctx.fillRect(gx - 5, gy + 8, 10, 3);
    }
    // hub
    ctx.fillStyle = '#fff1c2'; ctx.shadowColor = '#ffcf6a'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 6.29); ctx.fill();
    ctx.restore();
  }

  // ---------- High Point Perspective sign: twinkling lights + Santa hat ----------
  const LOGO = { cx: 270, cy: 112, w: 250, apX: 0.648, apTop: 0.0, apW: 0.141 };
  function drawLogoSign(ctx) {
    const img = assets.logo; if (!img) return;
    const w = LOGO.w, h = w * img.height / img.width, x0 = LOGO.cx - w / 2, y0 = LOGO.cy - h / 2;
    // soft warm halo so the white lettering reads on the night sky
    const g = ctx.createRadialGradient(LOGO.cx, LOGO.cy, 10, LOGO.cx, LOGO.cy, w * 0.62);
    g.addColorStop(0, 'rgba(20,16,50,.55)'); g.addColorStop(1, 'rgba(20,16,50,0)');
    ctx.fillStyle = g; ctx.fillRect(x0 - 40, y0 - 50, w + 80, h + 100);
    ctx.save(); ctx.shadowColor = 'rgba(255,225,160,.55)'; ctx.shadowBlur = 10;
    ctx.drawImage(img, x0, y0, w, h); ctx.restore();
    // light strand wrapped across the logo (front segments bright, back segments dim)
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80, px = x0 - 8 + u * (w + 16);
      const py = LOGO.cy + Math.sin(u * Math.PI * 3.5 + 0.6) * (h * 0.62) + Math.sin(timeNow * 1.3 + u * 4) * 1.2;
      pts.push([px, py, Math.cos(u * Math.PI * 3.5 + 0.6)]);
    }
    ctx.strokeStyle = '#14301b'; ctx.lineWidth = 1.6; ctx.beginPath();
    pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke();
    const bulbCols = ['#ff3b4e', '#ffd45c', '#3fe07a', '#5cb8ff'];
    for (let i = 2; i < pts.length; i += 4) {
      const [px, py, depth] = pts[i], k = i / 4 | 0;
      const tw = 0.55 + 0.45 * Math.sin(timeNow * 3.1 + k * 1.7);
      ctx.save();
      ctx.globalAlpha = depth < -0.2 ? 0.45 : 1;
      ctx.fillStyle = bulbCols[k % 4]; ctx.shadowColor = bulbCols[k % 4]; ctx.shadowBlur = 10 * tw;
      ctx.translate(px, py); ctx.rotate(Math.sin(k) * 0.4);
      ctx.beginPath(); ctx.ellipse(0, 3, 2.6, 4, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#2b3a2e'; ctx.shadowBlur = 0; ctx.fillRect(-1.6, -1.5, 3.2, 2.5);
      ctx.restore();
    }
    // Santa hat perched on the aperture "O"
    const ax = x0 + LOGO.apX * w, aw = LOGO.apW * w, top = y0 + LOGO.apTop * h;
    const hatW = aw * 1.75;
    ctx.save(); ctx.translate(ax + aw * 0.08, top + aw * 0.12); ctx.rotate(0.18 + Math.sin(timeNow * 1.6) * 0.03);
    if (assets.hat) {
      const hh = hatW * assets.hat.height / assets.hat.width;
      ctx.drawImage(assets.hat, -hatW / 2, -hh * 0.9, hatW, hh);
    } else {
      ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.moveTo(-hatW * 0.38, 0); ctx.quadraticCurveTo(-hatW * 0.1, -hatW * 0.9, hatW * 0.42, -hatW * 0.45); ctx.lineTo(hatW * 0.38, 0); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(-hatW * 0.45, -hatW * 0.1, hatW * 0.9, hatW * 0.2, hatW * 0.1); ctx.fill();
      ctx.beginPath(); ctx.arc(hatW * 0.44, -hatW * 0.45, hatW * 0.11, 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Santa's sleigh silhouette ----------
  function santaPos() {
    const u = Math.min(1, santa.t / SANTA_DUR);
    const img = assets.santa, sw = 300, sh = img ? sw * img.height / img.width : 100;
    const x = -sw - 20 + u * (W + sw + 60), y = 370 - u * 150 + Math.sin(u * Math.PI * 3) * 8;
    return { x, y, sw, sh, sx: x + sw * 0.1, sy: y + sh * 0.55 };
  }
  function drawSanta(ctx) {
    if (!santa || santa.t > SANTA_DUR + 0.1) return;
    const p = santaPos();
    ctx.save();
    ctx.translate(p.x + p.sw / 2, p.y + p.sh / 2); ctx.rotate(-0.13);
    if (assets.santa) {
      ctx.shadowColor = 'rgba(255,220,150,.45)'; ctx.shadowBlur = 6;
      ctx.globalAlpha = 0.92;
      ctx.drawImage(assets.santa, -p.sw / 2, -p.sh / 2, p.sw, p.sh);
    }
    ctx.restore();
  }

  function drawSnow(ctx, layers = [0, 1, 2]) {
    ctx.save(); ctx.translate(0, -offY);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
    for (const f of flakes) {
      if (!layers.includes(f.layer)) continue;
      ctx.globalAlpha = f.a;
      if (f.star) {
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.lineWidth = 1.3; ctx.shadowColor = '#fff'; ctx.shadowBlur = 4;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(Math.cos(a) * -f.r * 1.6, Math.sin(a) * -f.r * 1.6); ctx.lineTo(Math.cos(a) * f.r * 1.6, Math.sin(a) * f.r * 1.6); }
        ctx.stroke(); ctx.restore();
      } else if (f.layer === 2) {
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.28); ctx.fill(); ctx.fillStyle = '#fff';
      } else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.28); ctx.fill(); }
    }
    ctx.restore();
  }

  function drawHint(ctx) {
    const s = heldScreen();
    const t = (timeNow % 1.4) / 1.4;
    const y = s.y + 40 - t * 200, a = Math.sin(t * Math.PI);
    ctx.save(); ctx.globalAlpha = a * 0.9;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255,210,120,.9)'; ctx.shadowBlur = 14;
    for (let i = 0; i < 3; i++) { const yy = y + i * 26; ctx.beginPath(); ctx.moveTo(s.x - 22, yy + 14); ctx.lineTo(s.x, yy); ctx.lineTo(s.x + 22, yy + 14); ctx.stroke(); }
    ctx.restore();
    ctx.save();
    ctx.font = '800 22px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 6;
    ctx.fillText('SWIPE UP TO THROW', s.x, H - offY - 40);
    ctx.restore();
  }

  function drawTexts(ctx) {
    for (const t of texts) {
      const k = t.t / t.life, a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const sc = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - Math.min(0.2, (k - 0.15));
      ctx.save(); ctx.globalAlpha = a; ctx.translate(t.x, t.y - k * 50); ctx.scale(sc, sc);
      ctx.font = `${t.size}px Rye, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; ctx.strokeStyle = '#5a0613'; ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color; ctx.shadowColor = 'rgba(255,200,90,.9)'; ctx.shadowBlur = 12; ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
  }

  return {
    reset, update, render, pointerDown, pointerMove, pointerUp, pointerCancel,
    liveShots: () => shots.some(p => !p.scored && !p.landed && !p.dead),
    stats: () => ({ score, made, thrown, buzzer }),
  };
}
