// SANTA'S JUNK HAUL — swipe up to toss junk into the back of the truck.
// Heavier junk needs a harder flick. Fill the truck for a FULL LOAD bonus.
// Reuses the Chimney Challenge swipe-to-throw feel with its own 3-D truck physics.
import { makeBlocker } from '../../kit/blocker.js?v=20261128143321';
import { sponsorFor } from '../../kit/sponsors.js?v=20261128143321';
import { world, drawCover, makeSnow, makeFx, drawHint, drawBubble } from '../../kit/scenery.js?v=20261128143321';

// ---------------- world & camera (metres) ----------------
// x = left/right, y = up, z = away from the player. Calibrated to the painted truck.
export const CAM = { F: 842.4, H: 2.0, CX: 270, HY: 378.6 };
export const TRUCK = {
  Z: 9.0,                 // rear opening plane
  bedX0: -0.91, bedX1: 1.29,   // inside walls of the cargo box
  lip: 1.52,              // top of the tailgate (snowy lip)
  roof: 2.61,             // underside of the roof at the opening
  roofTop: 2.89,          // top of the snowy roof
  bodyX0: -1.30, bodyX1: 1.84, // outside of the truck body
  depth: 4.2,             // how deep the cargo box goes
  floor: 1.05,            // bed floor (hidden behind the tailgate)
};
const G = 9.8;
export const START = { x: 0, y: 0.62, z: 3.0 };
const CAPACITY = 12;      // items per full load
const POWER = (() => { try { return +new URLSearchParams(location.search).get('power') || 1; } catch { return 1; } })();

// the junk: size (m), weight (harder flick), points, bounce, spin style, landing sound
export const JUNK = {
  bag:      { size: 0.52, w: 0.80, pts: 1, bounce: 0.15, spin: 3,  snd: 'squish', name: 'TRASH BAG' },
  box:      { size: 0.50, w: 0.88, pts: 1, bounce: 0.22, spin: 6,  snd: 'thud',   name: 'BOX' },
  tire:     { size: 0.58, w: 1.00, pts: 2, bounce: 0.55, spin: 12, snd: 'boing',  name: 'TIRE' },
  tv:       { size: 0.56, w: 1.08, pts: 2, bounce: 0.18, spin: 5,  snd: 'crash',  name: 'OLD TV' },
  mattress: { size: 0.95, w: 1.18, pts: 3, bounce: 0.30, spin: 2,  snd: 'flop',   name: 'MATTRESS', flop: true },
  couch:    { size: 0.84, w: 1.24, pts: 3, bounce: 0.20, spin: 3,  snd: 'flop',   name: 'ARMCHAIR' },
  washer:   { size: 0.70, w: 1.32, pts: 4, bounce: 0.12, spin: 2,  snd: 'clang',  name: 'WASHER' },
  fridge:   { size: 0.74, w: 1.38, pts: 4, bounce: 0.12, spin: 2,  snd: 'clang',  name: 'MINI FRIDGE' },
};
// same order for every player (fair leaderboard), shuffled-looking mix of light and heavy
const SEQ = ['box', 'bag', 'tire', 'tv', 'couch', 'bag', 'washer', 'box', 'mattress', 'tire', 'fridge', 'bag', 'tv', 'box', 'couch', 'tire', 'washer', 'bag', 'mattress', 'box', 'fridge', 'tv', 'tire', 'couch', 'bag', 'washer', 'box', 'mattress', 'tv', 'fridge'];

export function project(x, y, z) {
  const k = CAM.F / z;
  return { x: CAM.CX + x * k, y: CAM.HY + (CAM.H - y) * k, k };
}

// Swipe (stage px/s + px travelled) → launch velocity. Heavier junk flies slower for the same flick.
export function launchFromSwipe(vxPx, vyPx, distUp, w = 1) {
  const up = Math.max(0, -vyPx);
  const speedN = Math.min(1.7, up * POWER / 2600);           // a brisk flick ≈ 2600 px/s
  const shortPenalty = distUp < 90 ? (90 - distUp) / 90 * 1.6 : 0;
  const s = (5.02 + speedN * 4.52 - shortPenalty) / Math.pow(w, 0.5);
  const ang = 41 * Math.PI / 180;
  const vz = s * Math.cos(ang), vy = s * Math.sin(ang);
  const slope = Math.max(-0.5, Math.min(0.5, vxPx / Math.max(up, 1)));
  return { vx: vz * slope * 0.85, vy, vz };
}

// One physics step. Returns events: 'score' | 'tailgate' | 'roof' | 'side' | 'over' | 'ground' | 'bounce' | 'land'
export function step(p, dt, pileY = TRUCK.floor) {
  const ev = [], T = TRUCK, J = JUNK[p.kind];
  const r = J.size * 0.3;
  const pz = p.z;
  p.vy -= G * dt;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  p.age += dt;

  if (p.inside) {               // tumbling around inside the cargo box
    if (p.x < T.bedX0 + r) { p.x = T.bedX0 + r; p.vx = Math.abs(p.vx) * 0.3; }
    if (p.x > T.bedX1 - r) { p.x = T.bedX1 - r; p.vx = -Math.abs(p.vx) * 0.3; }
    if (p.z > T.Z + T.depth - r) { p.z = T.Z + T.depth - r; p.vz = -Math.abs(p.vz) * 0.25; }
    if (p.z < T.Z + r) { p.z = T.Z + r; p.vz = Math.abs(p.vz) * 0.2; }
    if (p.y > T.roof - r) { p.y = T.roof - r; p.vy = -Math.abs(p.vy) * 0.3; }
    if (p.y < pileY + r * 0.6 && p.vy < 0) {
      p.y = pileY + r * 0.6;
      if (Math.abs(p.vy) > 2.2 && !p.bounced) { p.vy = Math.abs(p.vy) * J.bounce; p.vx *= 0.5; p.vz *= 0.4; p.bounced = true; ev.push('bounce'); }
      else { p.vy = 0; p.vx = p.vz = 0; p.landed = true; ev.push('land'); }
    }
    return ev;
  }

  // crossing the rear opening plane of the truck
  if (pz < T.Z && p.z >= T.Z && !p.over) {
    const inX = p.x > T.bedX0 + r * 0.5 && p.x < T.bedX1 - r * 0.5;
    const onBody = p.x > T.bodyX0 - r * 0.4 && p.x < T.bodyX1 + r * 0.4;
    if (inX && p.y > T.lip + r * 0.35 && p.y < T.roof - r * 0.25) {
      p.inside = true; ev.push('score');
    } else if (onBody && p.y <= T.lip + r * 0.35) {           // smacks the tailgate
      p.z = T.Z - 0.02; p.vz = -Math.abs(p.vz) * 0.32 - 0.4; p.vx *= 0.5; p.vy = Math.max(p.vy, 0) + 1.2 * J.bounce + 0.4; p.spin = -p.spin * 1.4 - 4; p.hit = true;
      ev.push(p.y > T.lip - 0.3 ? 'lip' : 'tailgate');
    } else if (onBody && p.y < T.roofTop + r * 0.2 && p.y >= T.roof - r * 0.25) { // bonks the roof edge
      p.z = T.Z - 0.02; p.vz = -Math.abs(p.vz) * 0.3; p.vy = -Math.abs(p.vy) * 0.2 - 0.5; p.spin = -p.spin * 1.2; p.hit = true;
      ev.push('roof');
    } else if (onBody && p.y >= T.roofTop) {                 // sails clean over the truck
      p.over = true; ev.push('over');
    } else if (onBody) {                                      // clips a corner post
      p.z = T.Z - 0.02; p.vz = -Math.abs(p.vz) * 0.3; p.vx = Math.sign(p.x - (T.bedX0 + T.bedX1) / 2) * 1.2; p.hit = true;
      ev.push('side');
    } else p.wide = true;                                     // goes right past the truck
  }
  if (p.over && p.y < T.roofTop - 0.2) p.dead = true;         // disappears behind the truck
  // snowy ground
  if (p.y < r * 0.5 && p.vy < 0) {
    p.y = r * 0.5;
    if (!p.grounded) ev.push('ground');
    p.grounded = true;
    if (Math.abs(p.vy) > 1.5) { p.vy = Math.abs(p.vy) * J.bounce; p.spin *= 0.7; }
    else p.vy = 0;
    p.vx *= kindIsTire(p) ? 0.92 : 0.55; p.vz *= kindIsTire(p) ? 0.92 : 0.55;
  }
  if (p.y < -3 || p.age > 4.5 || (p.grounded && p.age > 2.6)) p.dead = true;
  return ev;
}
const kindIsTire = (p) => p.kind === 'tire';

// ---------------- game module ----------------
export default {
  id: 'junk',
  base: new URL('./', import.meta.url).href,
  title: "Santa's Junk Haul",
  howTo: 'Swipe up to toss the junk into the truck. Heavy stuff needs a <b>harder flick</b>! Fill the truck for a <b>FULL LOAD</b> bonus. You have <b>20 seconds</b>.<br><i>Santa brings the gifts. We haul the junk!</i>',
  duration: 20,
  overtime: 2.4,
  logo: { cy: 104, w: 196 },
  get cta() { const sp = sponsorFor('junk'); return sp.active && sp.url ? { url: sp.url, label: `HAUL MY JUNK: ${sp.name.toUpperCase()} ▸` } : null; },
  music: 'jingleBells',
  scoreLabel: 'JUNK HAULED',
  statLine: (s) => `${s.made} of ${s.thrown} in the truck${s.loads ? ` · ${s.loads} full load${s.loads > 1 ? 's' : ''}!` : ''}${s.buzzer ? ` · ${s.buzzer} buzzer beater${s.buzzer > 1 ? 's' : ''}` : ''}`,
  assets: {
    background: 'art/background.webp',
    bag: 'art/bag.webp', box: 'art/box.webp', tire: 'art/tire.webp', tv: 'art/tv.webp',
    mattress: 'art/mattress.webp', couch: 'art/couch.webp', washer: 'art/washer.webp', fridge: 'art/fridge.webp',
    crew_idle: 'art/crew_idle.webp', crew_cheer: 'art/crew_cheer.webp', crew_oops: 'art/crew_oops.webp',
  },
  create,
};

const CHEERS = ['Nice toss!', 'Right in the truck!', 'That’s how we haul!', 'Lift with your legs!', 'Curb appeal: restored!', 'One less thing in the garage!', 'Seller’s disclosure: it’s gone!'];
const OOPS = ['Whoa! Not the neighbor’s yard!', 'Close one!', 'That’s gonna leave a mark.', 'Easy, that’s an antique!', 'Swing and a miss!', 'More arm on the heavy ones!'];
const QUIPS = ['Decluttered for Showings!', 'Garage: Now Two-Car!', 'Staging Complete!', 'Basement Cleared!', 'Move-In Ready!', 'Estate Sale Leftovers: Gone!'];

function create({ view, assets, sound }) {
  const W = view.W, WT = () => world(view);
  const snow = makeSnow(W, [60, 30, 8]);
  const fx = makeFx();
  const sp = () => sponsorFor('junk');
  let shots, held, nextIn, score, made, thrown, buzzer, streak, loads, loaded, fill, drag, threwOnce = false, t = 0, seq = 0, shake = 0, dump = 0;
  let crew = { pose: 'idle', t: 0, say: '', sayT: 0 };
  let bannerBox = null;

  let blocker = null;
  function reset() {
    blocker ||= makeBlocker(assets, sound, { puff: (x, y, n, c, l) => fx.puff(x, y, n, c, l), text: (text, x, y, o = {}) => fx.text(text, x, y, o) },
      { who: ['seller', 'inspector', 'agent', 'lender', 'cash', 'looking', 'photog', 'fil'], at: 6.5, x: 270, y: 760, h: 230, from: 'right', stay: 2.2 });
    blocker.reset();
    shots = []; loaded = []; fill = 0; seq = 0; held = newHeld(); nextIn = 0; score = 0; made = 0; thrown = 0; buzzer = 0; streak = 0; loads = 0; drag = null; dump = 0;
    crew = { pose: 'idle', t: 0, say: '', sayT: 0 }; fx.clear();
  }
  function newHeld() { return { kind: SEQ[seq++ % SEQ.length], pop: 0, ox: 0, oy: 0 }; }
  reset();

  // ---------- input ----------
  function pointerDown(pt) {
    pt = WT().pt(pt);
    if (bannerBox && sp().url && pt.x > bannerBox.x && pt.x < bannerBox.x + bannerBox.w && pt.y > bannerBox.y && pt.y < bannerBox.y + bannerBox.h) { window.open(sp().url, '_blank', 'noopener'); return; }
    if (!held || pt.y < 470) return;
    drag = { sx: pt.x, sy: pt.y, pts: [pt] };
  }
  function pointerMove(pt) {
    if (!drag) return;
    pt = WT().pt(pt); drag.pts.push(pt); if (drag.pts.length > 12) drag.pts.shift();
    held.ox = Math.max(-60, Math.min(60, (pt.x - drag.sx) * 0.5));
    held.oy = Math.max(-90, Math.min(30, (pt.y - drag.sy) * 0.5));
  }
  function pointerUp(pt) {
    if (!drag) return;
    pt = WT().pt(pt); drag.pts.push(pt);
    let first = drag.pts[0];
    for (const q of drag.pts) if (pt.t - q.t <= 0.1) { first = q; break; }
    const dt = Math.max(0.016, pt.t - first.t);
    const vx = (pt.x - first.x) / dt, vy = (pt.y - first.y) / dt, distUp = drag.sy - pt.y;
    drag = null;
    if (distUp < 30 || vy > -300) { held.ox = held.oy = 0; return; }
    const J = JUNK[held.kind];
    const v = launchFromSwipe(vx, vy, distUp, J.w);
    (window.__jhThrows ||= []).push({ vx: Math.round(vx), vy: Math.round(vy), distUp: Math.round(distUp), kind: held.kind });
    shots.push({ ...START, ...v, kind: held.kind, age: 0, rot: 0, spin: (Math.random() < 0.5 ? -1 : 1) * J.spin * (0.7 + Math.random() * 0.5) + v.vx * 2, dead: false });
    held = null; nextIn = 0.22; thrown++; threwOnce = true;
    sound.play('throw');
  }
  function pointerCancel() { drag = null; if (held) held.ox = held.oy = 0; }

  // ---------- update ----------
  const pileY = () => TRUCK.floor + fill * 1.25;
  function update(dt, state) {
    t += dt;
    blocker.update(dt, state);
    if (!held && (state === 'play')) { nextIn -= dt; if (nextIn <= 0) held = newHeld(); }
    if (held) { held.pop = Math.min(1, held.pop + dt * 6); if (!drag) { held.ox *= 0.7; held.oy *= 0.7; } }
    for (const p of shots) {
      for (let i = 0; i < 3; i++) for (const e of step(p, dt / 3, pileY())) onEvent(e, p, state);
      const J = JUNK[p.kind];
      p.rot += p.spin * dt * (p.inside || p.grounded ? 0.3 : 1);
      if (J.flop) p.flop = Math.sin(p.age * 9) * 0.12;
      if (p.landed) { settle(p); p.dead = true; }
    }
    shots = shots.filter(p => !p.dead);
    for (const l of loaded) l.drop = Math.max(0, l.drop - dt * 6);
    fill += ((Math.min(loaded.length, CAPACITY) / CAPACITY) - fill) * Math.min(1, dt * 4);
    if (dump > 0) { dump -= dt; if (dump <= 0) { loaded = []; } }
    crew.t += dt; if (crew.pose !== 'idle' && crew.t > 1.3) crew.pose = 'idle';
    if (crew.sayT > 0) crew.sayT -= dt;
    snow.update(dt, t, 1000); fx.update(dt);
    shake = Math.max(0, shake - dt * 3);
  }
  function react(pose, lines, chance) {
    crew.pose = pose; crew.t = 0;
    if (lines && Math.random() < chance && crew.sayT <= 0) { crew.say = lines[Math.floor(Math.random() * lines.length)]; crew.sayT = 1.6; }
  }
  function settle(p) {
    const J = JUNK[p.kind];
    loaded.push({ kind: p.kind, x: p.x, z: p.z, y: pileY() + J.size * 0.18, rot: Math.max(-0.5, Math.min(0.5, ((p.rot + Math.PI) % (2 * Math.PI)) - Math.PI)) * 0.6, drop: 1 });
    loaded.sort((a, b) => b.z - a.z);
    sound.play(J.snd); sound.play('load', Math.min(loaded.length, 8));
    const s = project(p.x, pileY() + 0.2, p.z);
    fx.puff(s.x, Math.min(s.y, 420), 8, '#ffffff', 0.6);
    if (loaded.length >= CAPACITY && dump <= 0) fullLoad();
  }
  function fullLoad() {
    loads++; score += 5; dump = 1.1; shake = 0.6;
    sound.play('fullload');
    fx.text('FULL LOAD!', 288, 250, { size: 44, color: '#ffe08a', life: 1.4 });
    fx.text('+5 BONUS', 288, 300, { size: 28, color: '#bff3ff', life: 1.3 });
    fx.confetti(288, 330, 40);
    react('cheer', ['Full load! Next truck!', 'Truck’s full! Haul it away!'], 1);
  }
  function onEvent(e, p, state) {
    const J = JUNK[p.kind], s = project(p.x, p.y, p.z);
    if (e === 'score') {
      made++; streak++;
      const bonus = streak >= 3 ? 1 : 0;
      score += J.pts + bonus;
      if (state === 'overtime') { buzzer++; p.late = true; }
      sound.play('score', streak - 1);
      const o = project((TRUCK.bedX0 + TRUCK.bedX1) / 2, TRUCK.lip, TRUCK.Z);
      fx.burst(s.x, o.y - 10, 18);
      fx.text(`+${J.pts + bonus}`, s.x, o.y - 40, { size: 40 });
      const label = p.late ? 'BUZZER BEATER!' : streak >= 3 ? `HOT STREAK ×${streak}` : J.pts >= 4 ? `HEAVY LIFTER!` : '';
      if (label) fx.text(label, 270, 505, { size: p.late ? 32 : 26, color: p.late ? '#ff8a9a' : '#bff3ff', life: 1.1 });
      else if (Math.random() < 0.2) fx.text(QUIPS[Math.floor(Math.random() * QUIPS.length)], 270, 505, { size: 20, color: '#fff6e3', life: 1.3 });
      react('cheer', CHEERS, streak >= 3 ? 0.6 : 0.3);
    } else if (e === 'tailgate' || e === 'lip') {
      streak = 0; sound.play(J.snd === 'clang' || J.snd === 'crash' ? J.snd : 'rim'); shake = 0.25;
      fx.puff(s.x, s.y, 10, '#ffffff', 0.6);
      fx.text(e === 'lip' ? 'SO CLOSE!' : 'CLUNK!', s.x, s.y - 30, { size: 30, color: '#ff9aa8' });
      react('oops', OOPS, 0.45);
    } else if (e === 'roof') {
      streak = 0; sound.play('rim'); fx.puff(s.x, s.y, 10, '#ffffff', 0.6);
      fx.text('BONK!', s.x, s.y - 30, { size: 32, color: '#ff9aa8' });
      react('oops', OOPS, 0.45);
    } else if (e === 'over') {
      streak = 0; sound.play('whoops');
      fx.text('OVER THE TRUCK!', 270, 505, { size: 28, color: '#ff9aa8', life: 1.2 });
      react('oops', ['Into the next zip code!', 'Too much arm!'], 0.8);
    } else if (e === 'side') {
      streak = 0; sound.play('thud'); fx.puff(s.x, s.y, 8, '#ffffff', 0.6); react('oops', OOPS, 0.3);
    } else if (e === 'bounce') {
      sound.play(J.snd);
    } else if (e === 'ground') {
      if (!p.inside && !p.counted) {
        p.counted = true; if (!p.hit) { streak = 0; react('oops', OOPS, 0.35); fx.text(p.z < TRUCK.Z - 2 ? 'TOO SHORT!' : p.wide ? 'WIDE!' : 'MISSED!', s.x, s.y - 30, { size: 26, color: '#ff9aa8' }); }
        sound.play(J.snd === 'boing' ? 'boing' : 'thud'); fx.puff(s.x, s.y, 12, '#ffffff', 0.7);
        if (p.kind === 'tv') sound.play('crash');
      }
    }
  }

  // ---------- render ----------
  function render(ctx, state) {
    ctx.save(); WT().apply(ctx);
    if (shake) ctx.translate((Math.random() - 0.5) * shake * 8, (Math.random() - 0.5) * shake * 5);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    else { ctx.fillStyle = '#2a2350'; ctx.fillRect(0, 0, W, 960); }
    snow.draw(ctx, [0]);
    drawTagline(ctx);
    drawSidePanel(ctx);
    drawLoad(ctx);
    drawBanner(ctx);
    // things in the air that went over/past the truck, then everything else nearest-last
    const air = shots.filter(p => !p.inside);
    const inside = shots.filter(p => p.inside);
    drawInside(ctx, inside);
    drawCrew(ctx);
    blocker.draw(ctx);
    air.filter(p => p.grounded).forEach(p => drawShadow(ctx, p));
    air.sort((a, b) => b.z - a.z).forEach(p => drawJunk(ctx, p));
    if (held && state !== 'results' && state !== 'intro') drawHeld(ctx);
    fx.draw(ctx);
    snow.draw(ctx, [1, 2]);
    if (state === 'countdown' || (state === 'play' && !threwOnce)) drawHint(ctx, t, 270, 540, 'SWIPE UP TO TOSS THE JUNK!');
    ctx.restore();
  }

  const OPEN = (() => { const a = project(TRUCK.bedX0, TRUCK.roof, TRUCK.Z), b = project(TRUCK.bedX1, TRUCK.lip, TRUCK.Z); return { x0: a.x, x1: b.x, y0: a.y, y1: b.y + 1 }; })();
  function clipOpening(ctx) { ctx.beginPath(); ctx.rect(OPEN.x0 - 2, OPEN.y0, OPEN.x1 - OPEN.x0 + 4, OPEN.y1 - OPEN.y0); ctx.clip(); }

  function drawJunkAt(ctx, kind, x, y, size, rot, { alpha = 1, flop = 0 } = {}) {
    const img = assets[kind]; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = alpha;
    if (flop) ctx.scale(1 + flop, 1 - flop);
    if (img) { const s = size / Math.max(img.width, img.height); ctx.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s); }
    else { ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-size / 2, -size / 2, size, size); }
    ctx.restore();
  }
  function drawJunk(ctx, p) {
    const s = project(p.x, p.y, p.z), J = JUNK[p.kind];
    const fade = p.grounded ? Math.max(0, 1 - Math.max(0, p.age - 2.0) / 0.6) : 1;
    drawJunkAt(ctx, p.kind, s.x, s.y, J.size * s.k * 1.15, p.rot, { alpha: fade, flop: p.flop || 0 });
  }
  function drawShadow(ctx, p) {
    const s = project(p.x, 0, p.z), J = JUNK[p.kind];
    const lift = Math.max(0, Math.min(1, p.y / 1.5));
    ctx.fillStyle = `rgba(20,20,50,${0.3 * (1 - lift)})`;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, J.size * s.k * 0.5, J.size * s.k * 0.14, 0, 0, 6.29); ctx.fill();
  }
  function drawInside(ctx, list) {
    if (!list.length) return;
    ctx.save(); clipOpening(ctx);
    list.sort((a, b) => b.z - a.z).forEach(p => drawJunk(ctx, p));
    ctx.restore();
  }
  // the growing pile in the cargo box
  function drawLoad(ctx) {
    if (!loaded.length) return;
    ctx.save(); clipOpening(ctx);
    const dumpK = dump > 0 ? 1 - dump / 1.1 : 0;   // full load: the pile gets hauled away (slides back and darkens)
    // warm work-light inside the truck once it fills up
    const g = ctx.createLinearGradient(0, OPEN.y0, 0, OPEN.y1); g.addColorStop(0, 'rgba(255,190,110,0)'); g.addColorStop(1, `rgba(255,190,110,${0.12 * fill})`);
    ctx.fillStyle = g; ctx.fillRect(OPEN.x0, OPEN.y0, OPEN.x1 - OPEN.x0, OPEN.y1 - OPEN.y0);
    for (const l of loaded) {
      const J = JUNK[l.kind];
      const s = project(l.x, l.y + l.drop * 0.5 - dumpK * 0.9, l.z + dumpK * 2.5);
      drawJunkAt(ctx, l.kind, s.x, s.y, J.size * s.k * 1.15, l.rot, { alpha: 1 - dumpK * 0.8 });
    }
    // shade toward the back of the box
    ctx.fillStyle = 'rgba(25,8,35,.18)'; ctx.fillRect(OPEN.x0, OPEN.y0, OPEN.x1 - OPEN.x0, 18);
    ctx.restore();
  }
  function drawHeld(ctx) {
    const s = project(START.x, START.y, START.z), J = JUNK[held.kind];
    const pop = held.pop, e = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.25 : 1;
    const bob = Math.sin(t * 3) * 2;
    const g = ctx.createRadialGradient(s.x, s.y + 30, 4, s.x, s.y + 30, 110);
    g.addColorStop(0, 'rgba(255,220,140,.4)'); g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g; ctx.fillRect(s.x - 120, s.y - 90, 240, 240);
    const size = Math.min(170, J.size * s.k * 0.78) * pop * e;
    drawJunkAt(ctx, held.kind, s.x + held.ox, s.y + held.oy + bob, size, held.ox * 0.004);
    // weight tag: tells you how hard to flick
    if (pop >= 1 && !drag) {
      const lb = J.w >= 1.3 ? 'HEAVY' : J.w >= 1.1 ? 'BULKY' : J.w >= 0.95 ? 'MEDIUM' : 'LIGHT';
      const col = J.w >= 1.3 ? '#ff8a6b' : J.w >= 1.1 ? '#ffd166' : '#9ff0b0';
      ctx.save(); ctx.font = '800 15px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center';
      const txt = `${J.name} · ${lb} · ${J.pts} PT${J.pts > 1 ? 'S' : ''}`, w = ctx.measureText(txt).width + 22;
      ctx.fillStyle = 'rgba(30,12,8,.72)'; ctx.beginPath(); ctx.roundRect(s.x - w / 2, s.y + 78, w, 26, 13); ctx.fill();
      ctx.fillStyle = col; ctx.fillText(txt, s.x, s.y + 96); ctx.restore();
    }
  }

  // ---------- branding (fictional until a local company signs on: kit/sponsors.js → junk) ----------
  let logoImg = null, logoSrc = '';
  function brandLogo() {
    const s = sp(); if (!s.logo) return null;
    if (logoSrc !== s.logo) { logoSrc = s.logo; logoImg = new Image(); logoImg.src = /^https?:|^\//.test(s.logo) ? s.logo : new URL('../../' + s.logo, import.meta.url).href; }
    return logoImg.complete && logoImg.naturalWidth ? logoImg : null;
  }
  const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  function badge(ctx, x, y, w, h) {   // tiny logo patch on the crew uniform
    const s = sp(), img = brandLogo();
    ctx.save(); ctx.fillStyle = '#fbf7ee'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 2); ctx.fill();
    if (img) { const k = Math.min((w - 2) / img.width, (h - 2) / img.height); ctx.drawImage(img, x + w / 2 - img.width * k / 2, y + h / 2 - img.height * k / 2, img.width * k, img.height * k); }
    else { ctx.fillStyle = s.color || '#c8102e'; ctx.font = `900 ${Math.round(h * 0.78)}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(initials(s.name), x + w / 2, y + h / 2 + 0.5); }
    ctx.restore();
  }
  // logo panel on the side of the truck (painted panel is a slightly skewed rectangle)
  const PANEL = { x: 438.8, y: 368.0, ux: 42.7, uy: 11.6, vy: 91.3 };
  function drawSidePanel(ctx) {
    const s = sp(), img = brandLogo(), col = s.color || '#c8102e';
    ctx.save(); ctx.transform(PANEL.ux / 100, PANEL.uy / 100, 0, PANEL.vy / 200, PANEL.x, PANEL.y);
    ctx.fillStyle = '#f3ede4'; ctx.fillRect(4, 4, 92, 192);
    const g = ctx.createLinearGradient(0, 0, 100, 200); g.addColorStop(0, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(0,0,0,.18)'); ctx.fillStyle = g; ctx.fillRect(4, 4, 92, 192);
    ctx.fillStyle = col; ctx.fillRect(4, 4, 92, 30); ctx.fillRect(4, 166, 92, 30);
    if (img) { const k = Math.min(84 / img.width, 110 / img.height); ctx.drawImage(img, 50 - img.width * k / 2, 100 - img.height * k / 2, img.width * k, img.height * k); }
    else {
      // generic mark: a little truck in a circle + stacked name
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(50, 70, 26, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(34, 62, 22, 14); ctx.fillRect(56, 66, 10, 10); ctx.beginPath(); ctx.arc(40, 79, 4, 0, 6.29); ctx.arc(61, 79, 4, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#2a1a12'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const words = s.name.split(/\s+/).slice(0, 3);
      words.forEach((wd, i) => { ctx.font = `900 ${fitSize(ctx, wd, 88, 24)}px Nunito, system-ui, sans-serif`; ctx.fillText(wd, 50, 116 + i * 22); });
    }
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${fitSize(ctx, s.banner || 'JUNK REMOVAL', 86, 15)}px Nunito, system-ui, sans-serif`; ctx.fillText((s.banner || 'JUNK REMOVAL').toUpperCase(), 50, 181);
    ctx.restore();
  }
  function fitSize(ctx, txt, maxW, size) { ctx.font = `900 ${size}px Nunito, system-ui, sans-serif`; const w = ctx.measureText(txt).width; return w > maxW ? Math.floor(size * maxW / w) : size; }
  // company banner tied across the top of the cargo box
  function drawBanner(ctx) {
    const s = sp(), col = s.color || '#c8102e';
    const a = project(TRUCK.bedX0 - 0.12, TRUCK.roofTop + 0.02, TRUCK.Z), b = project(TRUCK.bedX1 + 0.12, TRUCK.roof, TRUCK.Z);
    const x0 = a.x, x1 = b.x, y0 = a.y + 2, h = 25, sag = 4;
    ctx.save();
    ctx.translate(0, Math.sin(t * 1.3) * 0.6);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.moveTo(x0 + 2, y0 + 3); ctx.quadraticCurveTo((x0 + x1) / 2, y0 + sag + 3, x1 + 2, y0 + 3); ctx.lineTo(x1 + 2, y0 + h + 3); ctx.quadraticCurveTo((x0 + x1) / 2, y0 + h + sag + 3, x0 + 2, y0 + h + 3); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, y0 + sag, x1, y0); ctx.lineTo(x1, y0 + h); ctx.quadraticCurveTo((x0 + x1) / 2, y0 + h + sag, x0, y0 + h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 1.5; ctx.stroke();
    // snow on top
    ctx.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; ctx.beginPath(); ctx.ellipse(x0 + u * (x1 - x0), y0 + Math.sin(u * Math.PI) * sag - 1, 13, 3.2, 0, 0, 6.29); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const line = `${s.name} • ${s.banner || 'JUNK REMOVAL'}`.toUpperCase();
    ctx.font = `900 ${fitSize(ctx, line, x1 - x0 - 16, 14)}px Nunito, system-ui, sans-serif`;
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 3; ctx.fillText(line, (x0 + x1) / 2, y0 + h / 2 + sag * 0.6);
    ctx.restore();
  }
  // tagline sign hanging from the garland (taps open the company site when one is featured)
  function drawTagline(ctx) {
    const s = sp(), cx = 288, y = 218, w = 300, h = 44;
    const sw = Math.sin(t * 1.1) * 0.012;
    ctx.save(); ctx.translate(cx, y - 18); ctx.rotate(sw); ctx.translate(-cx, -(y - 18));
    ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - w * 0.36, y - 26); ctx.lineTo(cx - w * 0.36, y); ctx.moveTo(cx + w * 0.36, y - 26); ctx.lineTo(cx + w * 0.36, y); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.roundRect(cx - w / 2 + 3, y + 3, w, h, 8); ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#f1d9a6'); g.addColorStop(1, '#c99d5c');
    ctx.fillStyle = g; ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(cx - w / 2, y, w, h, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(cx - w * 0.22, y + 1, w * 0.2, 4, 0, 0, 6.29); ctx.ellipse(cx + w * 0.25, y + 1, w * 0.16, 3.5, 0, 0, 6.29); ctx.fill();
    const tag = s.tagline || 'Santa brings the gifts. We haul the junk!';
    const parts = tag.match(/^(.*?[.!?])\s+(.*)$/) || [null, tag, ''];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4a1d08'; ctx.font = `700 ${fitSizeRye(ctx, parts[1], w - 24, 15)}px Rye, Georgia, serif`; ctx.fillText(parts[1], cx, y + (parts[2] ? 14 : h / 2));
    if (parts[2]) { ctx.fillStyle = '#a3121f'; ctx.font = `700 ${fitSizeRye(ctx, parts[2], w - 24, 16)}px Rye, Georgia, serif`; ctx.fillText(parts[2], cx, y + 32); }
    ctx.restore();
    bannerBox = { x: cx - w / 2, y, w, h };
  }
  function fitSizeRye(ctx, txt, maxW, size) { ctx.font = `700 ${size}px Rye, Georgia, serif`; const w = ctx.measureText(txt).width; return w > maxW ? Math.floor(size * maxW / w) : size; }

  // ---------- the junk-removal crew member beside the truck ----------
  const CREW = { x: 92, y: 596, h: 186, patch: { crew_idle: [[72, 157, 34, 18], [83, 20, 32, 17]], crew_cheer: [[148, 163, 30, 19], [102, 37, 32, 17]], crew_oops: [[143, 154, 31, 24], [90, 24, 27, 23]] } };
  function drawCrew(ctx) {
    const key = 'crew_' + crew.pose, img = assets[key] || assets.crew_idle; if (!img) return;
    const h = CREW.h, k = h / img.height, w = img.width * k;
    const hop = crew.pose === 'cheer' ? Math.abs(Math.sin(crew.t * 9)) * 10 * Math.max(0, 1 - crew.t) : 0;
    const breathe = crew.pose === 'idle' ? Math.sin(t * 2.2) * 0.012 : 0;
    ctx.save();
    ctx.fillStyle = 'rgba(20,20,50,.35)'; ctx.beginPath(); ctx.ellipse(CREW.x, CREW.y, w * 0.38, 7, 0, 0, 6.29); ctx.fill();
    ctx.translate(CREW.x, CREW.y - hop); ctx.scale(1, 1 + breathe);
    ctx.drawImage(img, -w / 2, -h, w, h);
    for (const [px, py, pw, ph] of (CREW.patch[key] || [])) badge(ctx, -w / 2 + px * k, -h + py * k, pw * k, ph * k);
    ctx.restore();
    if (crew.sayT > 0) drawBubble(ctx, Math.max(120, CREW.x + 30), CREW.y - h - 6, crew.say, Math.min(1, crew.sayT * 4), { size: 13, maxW: 150 });
  }

  return {
    reset,
    update,
    render,
    pointerDown, pointerMove, pointerUp, pointerCancel,
    liveShots: () => shots.some(p => !p.dead && !p.grounded && !p.landed),
    stats: () => ({ score, made, thrown, buzzer, loads }),
  };
}
