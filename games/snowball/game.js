// SNOWBALL KNOCKDOWN — flick snowballs at stacks of Christmas cans.
// Hit a bottom can and everything resting on it tumbles too.
// Stacks follow a fixed sequence (same for every player) and start sliding as you clear them.
import { makeBlocker } from '../../kit/blocker.js?v=20261128103906';
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, drawShed, drawHiddenCamera } from '../../kit/scenery.js?v=20261128103906';
// Each can is a deal-killer you get to knock down
const CAN_JOKES = ['Lowball Offer', 'Delayed Closing', 'No Preapproval', 'Bad Home Valuation', 'Seller\u2019s Price Expectations', 'Unresponsive Buyer'];

const SHELF_Y = 501;          // top of the painted shelf (stage px, 960-tall design)
const SHELF_X0 = 40, SHELF_X1 = 500;
const CW = 50, CH = 68;       // can footprint (art is drawn to fit)
const THROW_Y = 860;          // where the snowball sits in hand
const FLIGHT = 0.36;          // seconds to reach the shelf

// Stack layouts: [col, row] in half-can units (col 0 = left edge), row 0 = on the shelf
const LAYOUTS = [
  [[0, 0], [2, 0], [4, 0], [1, 1], [3, 1], [2, 2]],               // 3-2-1 pyramid
  [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [1, 3]],               // tall 2-1-2-1
  [[0, 0], [2, 0], [4, 0], [6, 0], [1, 1], [3, 1], [5, 1], [3, 2]], // wide 4-3-1
  [[0, 0], [2, 0], [4, 0], [1, 1], [3, 1], [2, 2]],
  [[0, 0], [0, 1], [0, 2], [0, 3]],                               // single tower
  [[0, 0], [2, 0], [4, 0], [6, 0], [1, 1], [3, 1], [5, 1], [2, 2], [4, 2], [3, 3]],
];
// Each stack slides a bit faster than the last
const SPEEDS = [0, 0, 40, 60, 80, 100, 120, 140];

export default {
  id: 'snowball',
  base: new URL('./', import.meta.url).href,
  title: 'Snowball Knockdown',
  howTo: 'Flick snowballs at the cans. Swipe <b>faster to throw higher</b>, and aim left or right. Hit the bottom cans to topple the whole stack!',
  duration: 20, overtime: 0.8, music: { song: 'weWish', tempo: 150 },
  scoreLabel: 'CANS KNOCKED DOWN',
  statLine: (s) => `${s.made} hits from ${s.thrown} snowballs`,
  assets: {
    background: 'art/background.webp',
    can1: 'art/can1.webp', can2: 'art/can2.webp', can3: 'art/can3.webp', can4: 'art/can4.webp', can5: 'art/can5.webp',
    snowball: 'art/snowball.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  let H = 960, offY = 0; const sync = () => {};
  const snow = makeSnow(W, [60, 30, 8]);
  const fx = makeFx();
  const cans = [1, 2, 3, 4, 5].map(i => assets['can' + i]).filter(Boolean);
  let t = 0, score, thrown, hits, balls, stack, stackNo, held, drag, nextIn, threw = false, clearT;

  function buildStack(n) {
    const lay = LAYOUTS[n % LAYOUTS.length];
    const cols = Math.max(...lay.map(c => c[0])) + 2;
    const width = cols * CW / 2;
    const speed = SPEEDS[Math.min(n, SPEEDS.length - 1)];
    const cx = speed ? (n % 2 ? SHELF_X0 + width / 2 + 10 : SHELF_X1 - width / 2 - 10) : W / 2;
    return {
      n, cx, speed, dir: n % 2 ? 1 : -1, width, slideIn: 1,
      cans: lay.map(([c, r], i) => ({ c, r, i, kind: (n * 3 + i) % 5, down: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, t: 0 })),
    };
  }
  function canPos(s, can) {
    return { x: s.cx - s.width / 2 + can.c * CW / 2 + CW / 2, y: SHELF_Y - can.r * CH - CH / 2 };
  }
  const blocker = makeBlocker(assets, sound, fx, { who: ['lender', 'agent', 'cash', 'looking', 'fil', 'seller', 'inspector', 'photog'], at: 4.4, x: 270, y: 800, h: 230, from: 'right', stay: 2.2 });
  const ballPos = (b) => { const u = Math.min(1, b.t / FLIGHT); return { x: b.x0 + (b.tx - b.x0) * u, y: b.y0 + (b.ty - b.y0) * u - Math.sin(u * Math.PI) * 60 }; };
  function reset() {
    blocker.reset();
    score = 0; thrown = 0; hits = 0; balls = []; stackNo = 0; stack = buildStack(0); stack.slideIn = 0;
    held = { pop: 0 }; drag = null; nextIn = 0; clearT = 0; fx.clear();
  }
  reset();

  // ---- input ----
  const P = (pt) => world(view).pt(pt);
  function pointerDown(pt) { pt = P(pt); if (!held || pt.y < 600) return; drag = { sx: pt.x, sy: pt.y, pts: [pt] }; }
  function pointerMove(pt) { if (!drag) return; pt = P(pt); drag.pts.push(pt); if (drag.pts.length > 12) drag.pts.shift(); }
  function pointerUp(pt) {
    if (!drag) return; pt = P(pt); drag.pts.push(pt);
    let first = drag.pts[0]; for (const q of drag.pts) if (pt.t - q.t <= 0.1) { first = q; break; }
    const dt = Math.max(0.016, pt.t - first.t), vx = (pt.x - first.x) / dt, vy = (pt.y - first.y) / dt;
    const up = drag.sy - pt.y; drag = null;
    if (up < 30 || vy > -300) return;
    // aim: direction sets x; flick speed sets how high it hits
    const slope = Math.max(-1.2, Math.min(1.2, vx / -vy));
    const tx = W / 2 + slope * 330;
    const speedN = Math.min(1.8, -vy / 2600);
    const ty = 720 - speedN * 300;
    balls.push({ x0: W / 2, y0: THROW_Y, tx, ty, t: 0, done: false });
    held = null; nextIn = 0.2; thrown++; threw = true;
    sound.play('throw');
  }
  function pointerCancel() { drag = null; }

  // ---- update ----
  function update(dt, state) {
    t += dt; sync();
    snow.update(dt, t, H + 40); fx.update(dt); blocker.update(dt, state);
    if (!held && state === 'play') { nextIn -= dt; if (nextIn <= 0) held = { pop: 0 }; }
    if (held) held.pop = Math.min(1, held.pop + dt * 6);

    const s = stack;
    s.slideIn = Math.min(1, s.slideIn + dt * 3);
    if (s.speed && state !== 'results') {
      s.cx += s.dir * s.speed * dt;
      const lo = SHELF_X0 + s.width / 2, hi = SHELF_X1 - s.width / 2;
      if (s.cx < lo) { s.cx = lo; s.dir = 1; } if (s.cx > hi) { s.cx = hi; s.dir = -1; }
    }
    for (const b of balls) {
      b.t += dt;
      if (!b.done) { const q = ballPos(b); if (blocker.hits(q.x, q.y)) { b.done = true; b.t = FLIGHT + 1; continue; } }
      if (!b.done && b.t >= FLIGHT) { b.done = true; resolveHit(b, state); }
    }
    balls = balls.filter(b => b.t < FLIGHT + 0.05);

    // falling cans
    for (const c of s.cans) if (c.down) { c.t += dt; c.vy += 1400 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; }
    // unsupported cans fall
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of s.cans) if (!c.down && !isSupported(s, c)) { knock(s, c, 0, 'fall'); changed = true; }
    }
    if (!clearT && s.cans.every(c => c.down)) {
      clearT = 0.55; fx.text('CLEARED!', W / 2, SHELF_Y - 160, { size: 40, color: '#bff3ff', life: 1 }); fx.text('All Contingencies Waived!', W / 2, SHELF_Y - 115, { size: 22, color: '#ffe08a', life: 1.2 }); sound.play('fanfare');
    }
    if (clearT) { clearT -= dt; if (clearT <= 0) { clearT = 0; stackNo++; stack = buildStack(stackNo); stack.slideIn = 0; } }
  }
  function isSupported(s, c) {
    if (c.r === 0) return true;
    const below = s.cans.filter(o => !o.down && o.r === c.r - 1 && Math.abs(o.c - c.c) <= 1);
    const sameCol = below.some(o => o.c === c.c);
    if (sameCol) return true;            // stacked directly on top
    return below.length >= 2;            // resting across two cans
  }
  function knock(s, c, dir, why) {
    c.down = true; c.t = 0;
    const p = canPos(s, c); c.x = p.x; c.y = p.y;
    c.vx = (why === 'hit' ? dir * 120 : (Math.random() - 0.5) * 160) + (p.x - s.cx) * 1.5;
    c.vy = why === 'hit' ? -380 : -120; c.vr = (Math.random() - 0.5) * 14;
    score++; sound.play('rim');
    fx.text('+1', p.x, p.y - 20, { size: 30 });
    if (why === 'hit' && Math.random() < 0.4) fx.text(CAN_JOKES[(c.kind + c.i) % CAN_JOKES.length] + ' \u2014 knocked out!', W / 2, SHELF_Y - 215, { size: 19, color: '#fff6e3', life: 1.2 });
  }
  function resolveHit(b, state) {
    const s = stack;
    let best = null;
    for (const c of s.cans) {
      if (c.down) continue;
      const p = canPos(s, c);
      if (Math.abs(b.tx - p.x) < CW / 2 + 10 && Math.abs(b.ty - p.y) < CH / 2 + 10) {
        if (!best || c.r < best.r) best = c; // the lowest can in the way takes the hit
      }
    }
    fx.puff(b.tx, b.ty, 10, '#ffffff', 0.6);
    if (best) {
      hits++;
      knock(s, best, Math.sign(b.tx - canPos(s, best).x) || 1, 'hit');
      fx.burst(b.tx, b.ty, 14);
      sound.play('score', Math.min(6, hits % 8));
    } else sound.play('thud');
  }

  // ---- render ----
  function render(ctx, state) {
    sync();
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    ctx.save(); ctx.translate(0, offY);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 600, w: 230 });
    drawShed(ctx, assets, 'snowball', 80, 760, 40);
    drawHiddenCamera(ctx, assets, 458, 690, 20);
    const s = stack, slide = (1 - s.slideIn) * (s.n % 2 ? -400 : 400);
    // cans on the shelf
    for (const c of s.cans) {
      if (c.down) continue;
      const p = canPos(s, c);
      drawCan(ctx, c.kind, p.x + slide, p.y, 0, 1);
    }
    // falling cans
    for (const c of s.cans) if (c.down && c.t < 1.2) drawCan(ctx, c.kind, c.x, c.y, c.rot, Math.max(0, 1 - c.t / 1.2));
    blocker.draw(ctx);
    // snowballs in flight
    for (const b of balls) {
      const u = Math.min(1, b.t / FLIGHT), e = u;
      const x = b.x0 + (b.tx - b.x0) * e, y = b.y0 + (b.ty - b.y0) * e - Math.sin(u * Math.PI) * 60;
      const r = 26 - 14 * u;
      drawBall(ctx, x, y, r);
    }
    if (held && state !== 'results' && state !== 'intro') {
      const bob = Math.sin(t * 3) * 2, e = held.pop < 1 ? 1 + Math.sin(held.pop * Math.PI) * 0.25 : 1;
      drawBall(ctx, W / 2, THROW_Y + bob, 28 * held.pop * e);
    }
    fx.draw(ctx);
    ctx.restore();
    snow.draw(ctx, [0, 1, 2]);
    if (state === 'countdown' || (state === 'play' && !threw)) drawHint(ctx, t, W / 2, THROW_Y - 40, 'SWIPE UP TO THROW');
    ctx.restore();
  }
  function drawCan(ctx, kind, x, y, rot, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(rot);
    const img = cans[kind % (cans.length || 1)];
    if (img) { const h = CH * 1.02, w = h * img.width / img.height; ctx.drawImage(img, -w / 2, CH / 2 - h, w, h); }
    else {
      const cols = ['#c8102e', '#1f6b3a', '#d9a520', '#2449a8', '#b9bfc8'][kind];
      ctx.fillStyle = cols; ctx.fillRect(-CW / 2 + 2, -CH / 2, CW - 4, CH);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-CW / 2 + 8, -CH / 2 + 4, 6, CH - 8);
      ctx.fillStyle = '#ddd'; ctx.fillRect(-CW / 2 + 2, -CH / 2, CW - 4, 5); ctx.fillRect(-CW / 2 + 2, CH / 2 - 5, CW - 4, 5);
    }
    ctx.restore();
  }
  function drawBall(ctx, x, y, r) {
    if (r <= 0) return;
    if (assets.snowball) ctx.drawImage(assets.snowball, x - r, y - r, r * 2, r * 2);
    else { const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(1, '#c9d6ec'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill(); }
  }

  return {
    reset, update, render, pointerDown, pointerMove, pointerUp, pointerCancel,
    liveShots: () => balls.some(b => !b.done),
    stats: () => ({ score, made: hits, thrown, buzzer: 0 }),
  };
}
