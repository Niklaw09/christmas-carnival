// HOLIDAY BALLOON POP — flick candy-cane darts at the balloon board.
// Swipe angle aims left/right, flick speed sets the height. Some rows drift side to side.
// Balloons +1, gold balloons +3. Popped balloons re-inflate on a fixed schedule.
import { makeBlocker } from '../../kit/blocker.js?v=20261128103906';
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, rng, drawSign, drawShed, drawHiddenCamera } from '../../kit/scenery.js?v=20261128103906';
// Popping a balloon deflates an inflated price
const DEFLATE = ['$899K \u2192 $649K', 'Seller Knows What They Have', 'Priced to Sell\u2026 Eventually', '$1.2M \u2192 $799K', 'Zestimate Says $2M', 'Price Improvement!'];

const BOARD = { x0: 76, x1: 464, y0: 262, y1: 600 };
const COLS = 5, ROWS = 5;
const BW = 60;                  // balloon width
const HAND = { x: 270, y: 850 };
const FLIGHT = 0.3;

export default {
  id: 'balloon',
  base: new URL('./', import.meta.url).href,
  title: 'Holiday Balloon Pop',
  howTo: 'Flick darts at the balloons! Aim with your swipe, and <b>flick faster to throw higher</b>. Gold balloons are worth <b>+3</b>.',
  duration: 20, overtime: 0.5, music: { song: 'jingleBells', inst: 'organ', tempo: 150 },
  scoreLabel: 'BALLOONS POPPED',
  statLine: (s) => `${s.made} pops from ${s.thrown} darts${s.thrown ? ` · ${Math.round(s.made / s.thrown * 100)}%` : ''}`,
  assets: {
    background: 'art/background.webp',
    red: 'art/b_red.webp', green: 'art/b_green.webp', blue: 'art/b_blue.webp', white: 'art/b_white.webp', gold: 'art/b_gold.webp',
    dart: 'art/dart.webp', pop: 'art/pop.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  const snow = makeSnow(W, [50, 25, 6]); const fx = makeFx();
  let pops = [];
  let t = 0, playT, rand, balloons, darts, stuck, held, drag, nextIn, score, made, thrown, threw = false, streak;
  const COLORS = ['red', 'green', 'blue', 'white'];
  const cellW = (BOARD.x1 - BOARD.x0) / COLS, cellH = (BOARD.y1 - BOARD.y0) / ROWS;

  const kind = () => (rand() < 0.12 ? 'gold' : COLORS[Math.floor(rand() * 4)]);
  const blocker = makeBlocker(assets, sound, fx, { who: ['agent', 'cash', 'looking', 'fil', 'seller', 'inspector', 'photog', 'lender'], at: 4.8, x: 270, y: 790, h: 220, from: 'left', stay: 2.2 });
  const dartPos = (d) => { const u = Math.min(1, d.t / FLIGHT); return { x: HAND.x + (d.tx - HAND.x) * u, y: HAND.y + (d.ty - HAND.y) * u - Math.sin(u * Math.PI) * 50 }; };
  function reset() {
    blocker.reset();
    rand = rng(1221); playT = 0; darts = []; stuck = []; score = 0; made = 0; thrown = 0; streak = 0; pops = []; fx.clear();
    balloons = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) balloons.push({ r, c, kind: kind(), popped: false, t: 1, bob: rand() * 6 });
    held = { pop: 0 }; drag = null; nextIn = 0;
  }
  reset();
  // rows 1 and 3 drift side to side; drift grows over the round
  function bpos(b) {
    const drift = (b.r % 2 ? Math.sin(playT * 1.6 + b.r) * Math.min(1, playT / 3) * 34 : 0);
    let x = BOARD.x0 + cellW * (b.c + 0.5) + drift;
    return { x, y: BOARD.y0 + cellH * (b.r + 0.5) + Math.sin(t * 2 + b.bob) * 2 };
  }

  const P = (pt) => world(view).pt(pt);
  function pointerDown(pt) { pt = P(pt); if (!held || pt.y < 650) return; drag = { sx: pt.x, sy: pt.y, pts: [pt] }; }
  function pointerMove(pt) { if (!drag) return; pt = P(pt); drag.pts.push(pt); if (drag.pts.length > 12) drag.pts.shift(); }
  function pointerUp(pt) {
    if (!drag) return; pt = P(pt); drag.pts.push(pt);
    let first = drag.pts[0]; for (const q of drag.pts) if (pt.t - q.t <= 0.1) { first = q; break; }
    const dt = Math.max(0.016, pt.t - first.t), vx = (pt.x - first.x) / dt, vy = (pt.y - first.y) / dt;
    const up = drag.sy - pt.y; drag = null;
    if (up < 30 || vy > -300) return;
    const slope = Math.max(-1.2, Math.min(1.2, vx / -vy));
    const speedN = Math.min(1.8, -vy / 2600);
    darts.push({ tx: HAND.x + slope * 300, ty: 770 - speedN * 330, t: 0, done: false });
    held = null; nextIn = 0.18; thrown++; threw = true; sound.play('throw');
  }
  function pointerCancel() { drag = null; }

  function update(dt, state) {
    t += dt; snow.update(dt, t, 1000); fx.update(dt); blocker.update(dt, state);
    if (state === 'play' || state === 'overtime') playT += dt;
    if (!held && state === 'play') { nextIn -= dt; if (nextIn <= 0) held = { pop: 0 }; }
    if (held) held.pop = Math.min(1, held.pop + dt * 6);
    for (const d of darts) {
      d.t += dt;
      if (!d.done) { const q = dartPos(d); if (blocker.hits(q.x, q.y)) { d.done = true; streak = 0; continue; } }
      if (!d.done && d.t >= FLIGHT) { d.done = true; resolve(d); }
    }
    darts = darts.filter(d => !d.done);
    for (const b of balloons) { b.t += dt; if (b.popped && b.t > 1.3) { b.popped = false; b.kind = kind(); b.t = 0; } }
  }
  function resolve(d) {
    let hit = null, hd = 1e9;
    for (const b of balloons) {
      if (b.popped || b.t < 0.3) continue;
      const p = bpos(b), dd = Math.hypot(d.tx - p.x, (d.ty - p.y) * 0.85);
      if (dd < BW * 0.48 && dd < hd) { hit = b; hd = dd; }
    }
    const onBoard = d.tx > BOARD.x0 - 10 && d.tx < BOARD.x1 + 10 && d.ty > BOARD.y0 - 20 && d.ty < BOARD.y1 + 20;
    if (hit) {
      const p = bpos(hit), pts = hit.kind === 'gold' ? 3 : 1;
      hit.popped = true; hit.t = 0; score += pts; made++; streak++;
      sound.play('rim'); sound.play(pts > 1 ? 'best' : 'score', Math.min(8, streak - 1));
      fx.burst(p.x, p.y, pts > 1 ? 30 : 16, pts > 1 ? ['#ffd66b', '#fff4c2', '#ffffff'] : undefined);
      fx.text(pts > 1 ? '+3' : '+1', p.x, p.y - 30, { size: pts > 1 ? 44 : 34 });
      if (Math.random() < 0.3) fx.text(DEFLATE[Math.floor(Math.random() * DEFLATE.length)], W / 2, 220, { size: 20, color: '#fff6e3', life: 1.2 });
      pops.push({ x: p.x, y: p.y, t: 0, kind: hit.kind });
    } else {
      streak = 0;
      if (onBoard) { stuck.push({ x: d.tx, y: d.ty, t: 0 }); sound.play('thud'); }
      else { sound.play('swish'); }
    }
  }

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 780, w: 220 });
    drawSign(ctx, W / 2, 226, ['Burst the Housing Bubble'], { w: 320, size: 20, post: false });
    drawShed(ctx, assets, 'balloon', 462, 950, 40);
    drawHiddenCamera(ctx, assets, 46, 905, 20);
    for (const s of stuck) drawDart(ctx, s.x, s.y, 0.42, 0);
    for (const b of balloons) {
      if (b.popped) continue;
      const p = bpos(b), grow = Math.min(1, b.t / 0.3);
      drawBalloon(ctx, b.kind, p.x, p.y, BW * (0.3 + 0.7 * grow));
    }
    pops = pops.filter(p => (p.t += 1 / 60) < 0.25);
    for (const p of pops) {
      const img = assets.pop, s = 70 + p.t * 160;
      ctx.save(); ctx.globalAlpha = 1 - p.t / 0.25;
      if (img) ctx.drawImage(img, p.x - s / 2, p.y - s / 2, s, s);
      ctx.restore();
    }
    blocker.draw(ctx);
    for (const d of darts) {
      const u = Math.min(1, d.t / FLIGHT);
      const x = HAND.x + (d.tx - HAND.x) * u, y = HAND.y + (d.ty - HAND.y) * u - Math.sin(u * Math.PI) * 50;
      drawDart(ctx, x, y, 1 - 0.58 * u, Math.atan2(d.tx - HAND.x, HAND.y - d.ty) * (1 - u));
    }
    if (held && state !== 'results' && state !== 'intro') drawDart(ctx, HAND.x, HAND.y + Math.sin(t * 3) * 2, held.pop, 0);
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !threw)) drawHint(ctx, t, HAND.x, HAND.y - 60, 'SWIPE UP TO THROW');
    snow.draw(ctx);
    ctx.restore();
  }
  function drawBalloon(ctx, kind, x, y, w) {
    const img = assets[kind];
    if (img) { const h = w * img.height / img.width; ctx.drawImage(img, x - w / 2, y - w * 0.55, w, h); }
    else { ctx.fillStyle = { red: '#d4243a', green: '#2a9a4e', blue: '#2f6fd4', white: '#eee', gold: '#e6b43c' }[kind]; ctx.beginPath(); ctx.ellipse(x, y, w / 2, w * 0.6, 0, 0, 6.29); ctx.fill(); }
  }
  function drawDart(ctx, x, y, s, rot) {
    const img = assets.dart, h = 110 * s;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    if (img) { const w = h * img.width / img.height; ctx.drawImage(img, -w / 2, -h * 0.15, w, h); }
    else { ctx.fillStyle = '#c8102e'; ctx.fillRect(-3 * s, 0, 6 * s, h); ctx.fillStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(-4 * s, 0); ctx.lineTo(0, -16 * s); ctx.lineTo(4 * s, 0); ctx.fill(); }
    ctx.restore();
  }

  return {
    reset, update, render, pointerDown, pointerMove, pointerUp, pointerCancel,
    liveShots: () => darts.length > 0,
    stats: () => ({ score, made, thrown, buzzer: 0 }),
  };
}
