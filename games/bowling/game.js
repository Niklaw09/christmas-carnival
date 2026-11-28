// SNOWMAN BOWLING — roll snowballs down the ice lane at a rack of snowman pins.
// Touch where you want to start (left/right), then flick in the direction you want it to roll.
// Pins knock into each other. 6 pins = STRIKE (+4 bonus). Racks reset after every roll.
import { makeBlocker } from '../../kit/blocker.js?v=20261128105254';
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, rng, drawSign, drawShed, drawHiddenCamera } from '../../kit/scenery.js?v=20261128105254';

// Camera fitted to the painted lane: vanishing line y=172, lane 1 m wide.
const CAM = { F: 1545, h: 1.02, cx: 270, HY: 172 };
const LANE = 0.5;              // half width (m)
const Z0 = 2.35;               // where the ball starts
const RB = 0.075, RP = 0.045;  // ball / pin radius (m)
const PINS = [[0, 8.1], [-0.135, 8.4], [0.135, 8.4], [-0.27, 8.7], [0, 8.7], [0.27, 8.7]];
const PIN_H = 0.4;

const proj = (x, z, y = 0) => { const k = CAM.F / z; return { x: CAM.cx + x * k, y: CAM.HY + (CAM.h - y) * k, k }; };

export default {
  id: 'bowling',
  base: new URL('./', import.meta.url).href,
  title: 'Snowman Bowling',
  howTo: 'Touch the lane where you want to start, then <b>flick toward the pins</b>. Knock down all 6 for a <b>STRIKE</b> (+4 bonus). The gold pin is worth 2!',
  duration: 20, overtime: 1.6, music: { song: 'weWish', inst: 'organ', tempo: 138 },
  scoreLabel: 'PINS DOWN',
  statLine: (s) => `${s.rolls} rolls${s.strikes ? ` · ${s.strikes} strike${s.strikes > 1 ? 's' : ''}!` : ''}`,
  assets: {
    background: 'art/background.webp',
    pin: 'art/pin.webp', pinDown: 'art/pin_down.webp', pinHat: 'art/pin_hat.webp', ball: 'art/ball.webp', puff: 'art/puff.webp', pinGold: 'art/pin_gold.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  const snow = makeSnow(W, [60, 30, 8]); const fx = makeFx();
  let t = 0, rand, ball, pins, score, rolls, strikes, ready, drag, resetT, threw = false, rackNo;

  function rack() {
    rackNo++;
    const gold = Math.floor(rand() * 6);
    const crew = ['agent', 'lender', 'inspector', 'cash', 'agent', 'hat'];
    pins = PINS.map(([x, z], i) => ({ x, z, i, kind: i === gold ? 'gold' : crew[(i + rackNo) % crew.length], down: false, dx: 0, dz: 0, fall: 0, t: 0 }));
  }
  const blocker = makeBlocker(assets, sound, fx, { who: ['cash', 'looking', 'fil', 'seller', 'inspector', 'photog', 'lender', 'agent'], at: 4.2, x: 270, y: 520, h: 170, from: 'right', stay: 2.4, box: [46, 150] });
  function reset() { blocker.reset(); rand = rng(1218); rackNo = 0; rack(); ball = null; score = 0; rolls = 0; strikes = 0; ready = true; drag = null; resetT = 0; fx.clear(); }
  reset();

  function pointerDown(pt) {
    pt = world(view).pt(pt); if (!ready || pt.y < 640) return;
    drag = { sx: pt.x, sy: pt.y, pts: [pt] };
  }
  function pointerMove(pt) { if (!drag) return; pt = world(view).pt(pt); drag.pts.push(pt); if (drag.pts.length > 12) drag.pts.shift(); }
  function pointerUp(pt) {
    if (!drag) return; pt = world(view).pt(pt); drag.pts.push(pt);
    let first = drag.pts[0]; for (const q of drag.pts) if (pt.t - q.t <= 0.1) { first = q; break; }
    const dt = Math.max(0.016, pt.t - first.t), vx = (pt.x - first.x) / dt, vy = (pt.y - first.y) / dt;
    const up = drag.sy - pt.y; const sx = drag.sx; drag = null;
    if (up < 30 || vy > -250) return;
    // start position from where you touched, direction from the flick
    const x0 = Math.max(-0.4, Math.min(0.4, (sx - CAM.cx) / proj(0, Z0).k));
    const slope = Math.max(-0.12, Math.min(0.12, (vx / -vy) * 0.09));
    const speed = Math.min(14, 7 + (-vy) / 600);       // m/s down the lane
    ball = { x: x0, z: Z0, slope, speed, gutter: false, rot: 0, done: false, hitAny: false };
    ready = false; rolls++; threw = true; sound.play('throw');
  }
  function pointerCancel() { drag = null; }

  function knock(p, dirx, dirz, depth = 0) {
    if (p.down) return;
    p.down = true; p.t = 0;
    const len = Math.hypot(dirx, dirz) || 1; p.dx = dirx / len; p.dz = dirz / len;
    const pts = p.kind === 'gold' ? 2 : 1; score += pts;
    const s = proj(p.x, p.z, 0.2);
    fx.text(pts > 1 ? '+2' : '+1', s.x, s.y - 40, { size: pts > 1 ? 34 : 26 });
    if (depth < 4) {
      // the falling pin sweeps 0.35 m in its direction and takes down pins in its path
      for (const q of pins) {
        if (q.down) continue;
        const rx = q.x - p.x, rz = q.z - p.z, along = rx * p.dx + rz * p.dz, across = Math.abs(rx * p.dz - rz * p.dx);
        if (along > 0 && along < 0.42 && across < RP * 2.2) knock(q, rx + p.dx * 0.1, rz + p.dz * 0.1, depth + 1);
      }
    }
  }

  function update(dt, state) {
    t += dt; snow.update(dt, t, 1000); fx.update(dt); blocker.update(dt, state);
    if (ball && !ball.done) {
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        const d = ball.speed * dt / steps;
        ball.z += d; ball.x += ball.slope * d; ball.rot += d * 6;
        { const sp = proj(ball.x, ball.z); if (blocker.hits(sp.x, sp.y - 10)) { ball.done = true; endRoll(); break; } }
        if (!ball.gutter && Math.abs(ball.x) > LANE - RB * 0.5) { ball.gutter = true; ball.x = Math.sign(ball.x) * (LANE + 0.04); sound.play('thud'); fx.text('GUTTER!', 270, 420, { size: 30, color: '#bfe6ff' }); fx.text('Appraisal Came in Low!', 270, 470, { size: 22, color: '#cfd8e6', life: 1.2 }); }
        if (!ball.gutter) for (const p of pins) {
          if (p.down) continue;
          if (Math.hypot(p.x - ball.x, p.z - ball.z) < RB + RP) { const nx = p.x - ball.x, nz = p.z - ball.z; knock(p, nx, nz); ball.slope += -nx * 1.6; ball.speed *= 0.92; ball.hitAny = true; sound.play('rim'); const s = proj(p.x, p.z, 0.15); fx.puff(s.x, s.y, 10, '#fff', 0.7); }
        }
        if (ball.z > 9.2) { ball.done = true; endRoll(); break; }
      }
    }
    for (const p of pins) if (p.down) { p.t += dt; p.fall = Math.min(1, p.t / 0.25); if (p.t < 0.5) { p.x += p.dx * dt * 0.7; p.z += p.dz * dt * 0.7; } }
    if (resetT > 0) { resetT -= dt; if (resetT <= 0) { rack(); ready = state === 'play'; ball = null; } }
    if (!ready && !ball && resetT <= 0 && state === 'play') ready = true;
  }
  function endRoll() {
    const downCount = pins.filter(p => p.down).length;
    if (downCount === 6) { score += 4; strikes++; fx.text('STRIKE! +4', 270, 300, { size: 46, color: '#ffe08a', life: 1.2 }); fx.text('Under Contract!', 270, 355, { size: 26, color: '#bff3ff', life: 1.2 }); fx.confetti(270, 360, 50); sound.play('best'); }
    else if (downCount) { sound.play('score', downCount); if (downCount === 5) fx.text('Backup Offer Accepted!', 270, 330, { size: 24, color: '#bff3ff', life: 1.2 }); }
    resetT = 0.45;
  }

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 140, w: 210 });
    drawSign(ctx, 96, 290, ['Snow & Associates', 'We Close in Any Weather'], { w: 180, size: 16 });
    drawShed(ctx, assets, 'bowling', 462, 380, 42);
    drawHiddenCamera(ctx, assets, 498, 905, 22);
    // pins + ball sorted far → near
    const items = [];
    for (const p of pins) items.push({ z: p.z, draw: () => drawPin(ctx, p) });
    if (ball && !ball.done) items.push({ z: ball.z, draw: () => drawBall(ctx, ball.x, ball.z, ball.rot, ball.gutter) });
    items.push({ z: 4.5, draw: () => blocker.draw(ctx) });
    items.sort((a, b) => b.z - a.z).forEach(i => i.draw());
    if (ready && state !== 'results' && state !== 'intro') drawBall(ctx, 0, Z0, 0, false, true);
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !threw)) drawHint(ctx, t, 270, 760, 'FLICK TOWARD THE PINS');
    snow.draw(ctx);
    ctx.restore();
  }
  function drawPin(ctx, p) {
    const s = proj(p.x, p.z), h = PIN_H * s.k;
    if (p.down && p.t > 0.9) return;
    const img = p.kind === 'gold' ? assets.pinGold : p.kind === 'hat' ? assets.pinHat : (assets['pin_' + p.kind] || assets.pin);
    ctx.save(); ctx.globalAlpha = p.down ? Math.max(0, 1 - (p.t - 0.5) / 0.4) : 1;
    ctx.translate(s.x, s.y); ctx.rotate(p.fall * (p.dx >= 0 ? 1.3 : -1.3));
    if (img) { const w = h * img.width / img.height; ctx.drawImage(img, -w / 2, -h, w, h); }
    else { ctx.fillStyle = p.kind === 'gold' ? '#f6c453' : '#fff'; ctx.beginPath(); ctx.ellipse(0, -h * 0.3, h * 0.18, h * 0.3, 0, 0, 6.29); ctx.ellipse(0, -h * 0.78, h * 0.12, h * 0.17, 0, 0, 6.29); ctx.fill(); }
    ctx.restore();
  }
  function drawBall(ctx, x, z, rot, gutter, idle = false) {
    const s = proj(x, z, gutter ? -0.05 : 0), r = RB * s.k * 1.15, y = s.y - r + (idle ? Math.sin(t * 3) * 2 : 0);
    ctx.save(); ctx.fillStyle = 'rgba(20,30,60,.25)'; ctx.beginPath(); ctx.ellipse(s.x, s.y, r, r * 0.25, 0, 0, 6.29); ctx.fill();
    ctx.translate(s.x, y); ctx.rotate(rot);
    if (assets.ball) ctx.drawImage(assets.ball, -r, -r, r * 2, r * 2);
    else { ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.29); ctx.fill(); }
    ctx.restore();
  }

  return {
    reset, update, render, pointerDown, pointerMove, pointerUp, pointerCancel,
    liveShots: () => !!(ball && !ball.done),
    stats: () => ({ score, made: score, rolls, strikes, thrown: rolls, buzzer: 0 }),
  };
}
