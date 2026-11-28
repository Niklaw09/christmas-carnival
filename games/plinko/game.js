// CHRISTMAS PLINKO — tap along the top to drop ornaments through the pegs.
// The glowing ★10 slot slides along the bottom on a fixed schedule. Physics are fixed-step,
// so the same drop at the same moment always lands the same way (pure skill, no luck).
import { makeBlocker } from '../../kit/blocker.js?v=20261128105254';
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, drawSign, drawProp, drawHiddenCamera } from '../../kit/scenery.js?v=20261128105254';
const SLOT_NAMES = ['Back on Market', 'Pending', 'Multiple Offers', 'Pending', 'Price Reduction', 'Pending', 'Multiple Offers', 'Pending', 'Back on Market'];

const BOARD = { x0: 32, x1: 508, top: 160, bottom: 785 };
const DROP_Y = 200;
const PEG_R = 7, ORN_R = 15, G = 1300;
const ROWS = 9, ROW0 = 262, ROW_DY = 46, COL_DX = 53;
const SLOT_TOP = 700, NSLOT = 9;
const BASE_VALUES = [1, 2, 3, 2, 1, 2, 3, 2, 1];
const STEP = 1 / 240;

const PEGS = [];
for (let r = 0; r < ROWS; r++) {
  const off = r % 2 ? COL_DX / 2 : 0;
  for (let x = BOARD.x0 + 26 + off; x < BOARD.x1 - 20; x += COL_DX) PEGS.push({ x, y: ROW0 + r * ROW_DY, glow: 0 });
}
const SLOT_W = (BOARD.x1 - BOARD.x0) / NSLOT;

export default {
  id: 'plinko',
  base: new URL('./', import.meta.url).href,
  title: 'Christmas Plinko',
  howTo: 'Tap along the top to drop ornaments. Land them in high slots, and chase the glowing <b>★10</b> slot as it moves!',
  duration: 20, overtime: 2.5, music: { song: 'wenceslas', inst: 'pluck', tempo: 132 },
  scoreLabel: 'PLINKO POINTS',
  statLine: (s) => `${s.thrown} ornaments dropped${s.tens ? ` · ${s.tens}× ★10!` : ''}`,
  assets: {
    background: 'art/background.webp',
    orn1: 'art/orn1.webp', orn2: 'art/orn2.webp', orn3: 'art/orn3.webp', orn4: 'art/orn4.webp', peg: 'art/peg.webp', cane: 'art/cane.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  const snow = makeSnow(W, [40, 20, 5]); const fx = makeFx();
  let t = 0, playT, balls, score, dropped, tens, cooldown, acc, tapped = false, pointerX = 270;

  const blocker = makeBlocker(assets, sound, fx, { who: ['fil', 'seller', 'inspector', 'photog', 'lender', 'agent', 'cash', 'looking'], at: 4.2, x: 270, y: 330, h: 150, from: 'left', stay: 2.4 });
  function reset() { blocker.reset(); playT = 0; balls = []; score = 0; dropped = 0; tens = 0; cooldown = 0; acc = 0; fx.clear(); }
  reset();
  // the ★10 slot hops one slot every 1.25 s, sweeping back and forth
  const starSlot = () => { const seq = [4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 0, 1, 2, 3]; return seq[Math.floor(playT / 1.25) % seq.length]; };
  const slotValue = (i) => (i === starSlot() ? 10 : BASE_VALUES[i]);

  function pointerDown(pt) {
    pt = world(view).pt(pt); tapped = true;
    if (blocker.hits(pt.x, pt.y)) return;   // tapped the interloper instead
    if (cooldown > 0) return;
    const x = Math.max(BOARD.x0 + ORN_R + 4, Math.min(BOARD.x1 - ORN_R - 4, pt.x));
    pointerX = x;
    balls.push({ x, y: DROP_Y, vx: 0, vy: 0, kind: dropped % 4, rot: 0, done: false, t: 0 });
    dropped++; cooldown = 0.42; sound.play('click');
  }
  function pointerMove(pt) { pointerX = world(view).pt(pt).x; }

  function physicsStep(b) {
    b.vy += G * STEP; b.x += b.vx * STEP; b.y += b.vy * STEP; b.rot += b.vx * STEP * 0.05;
    // walls
    if (b.x < BOARD.x0 + ORN_R) { b.x = BOARD.x0 + ORN_R; b.vx = Math.abs(b.vx) * 0.5; }
    if (b.x > BOARD.x1 - ORN_R) { b.x = BOARD.x1 - ORN_R; b.vx = -Math.abs(b.vx) * 0.5; }
    // pegs
    for (const p of PEGS) {
      const dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy, R = PEG_R + ORN_R;
      if (d2 < R * R) {
        const d = Math.sqrt(d2) || 0.001, nx = d ? dx / d : 1, ny = d ? dy / d : 0;
        b.x = p.x + nx * R; b.y = p.y + ny * R;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; }
        // never balance on top of a peg: nudge off the way it leans
        if (Math.abs(nx) < 0.08) b.vx += (nx >= 0 ? 1 : -1) * 40;
        if (p.glow < 0.5 && Math.abs(vn) > 120) sound.play('tick');
        p.glow = 1;
      }
    }
    // slot dividers (thin vertical walls)
    if (b.y > SLOT_TOP - ORN_R) {
      for (let i = 1; i < NSLOT; i++) {
        const x = BOARD.x0 + i * SLOT_W, dx = b.x - x;
        if (Math.abs(dx) < ORN_R + 3) { b.x = x + Math.sign(dx || 1) * (ORN_R + 3); b.vx = -b.vx * 0.4; }
      }
    }
  }

  function update(dt, state) {
    blocker.update(dt, state);
    t += dt; snow.update(dt, t, 1000); fx.update(dt);
    if (state === 'play' || state === 'overtime') playT += dt;
    cooldown = Math.max(0, cooldown - dt);
    acc += dt;
    while (acc >= STEP) { acc -= STEP; for (const b of balls) if (!b.done) physicsStep(b); }
    for (const p of PEGS) p.glow = Math.max(0, p.glow - dt * 4);
    for (const b of balls) {
      b.t += dt;
      if (!b.done && b.y > BOARD.bottom - ORN_R - 18) {
        b.done = true;
        const i = Math.max(0, Math.min(NSLOT - 1, Math.floor((b.x - BOARD.x0) / SLOT_W)));
        const v = slotValue(i); score += v; if (v === 10) tens++;
        const cx = BOARD.x0 + (i + 0.5) * SLOT_W;
        if (v === 10) { sound.play('best'); fx.confetti(cx, 700, 40); fx.text('★10!', cx, 640, { size: 44 }); }
        else { sound.play('score', v); fx.burst(cx, 720, 10 + v * 3); fx.text('+' + v, cx, 660, { size: 30 + v * 3 }); }
        b.t = 0;
      }
    }
    balls = balls.filter(b => !b.done || b.t < 0.5);
  }

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 826, w: 200, hat: true });
    drawSign(ctx, W / 2, 128, ['The Housing Market Simulator'], { w: 330, size: 19, post: false });
    drawProp(ctx, assets.h_agent, 470, 950, 130);
    drawHiddenCamera(ctx, assets, 40, 905, 20);
    // pegs
    for (const p of PEGS) {
      if (p.glow) { ctx.fillStyle = `rgba(255,220,120,${0.5 * p.glow})`; ctx.beginPath(); ctx.arc(p.x, p.y, PEG_R + 8, 0, 6.29); ctx.fill(); }
      if (assets.peg) ctx.drawImage(assets.peg, p.x - PEG_R - 2, p.y - PEG_R - 2, PEG_R * 2 + 4, PEG_R * 2 + 4);
      else { ctx.fillStyle = '#e8c15a'; ctx.beginPath(); ctx.arc(p.x, p.y, PEG_R, 0, 6.29); ctx.fill(); }
    }
    // slots
    const star = starSlot();
    for (let i = 0; i < NSLOT; i++) {
      const x = BOARD.x0 + i * SLOT_W, v = slotValue(i);
      if (i === star) {
        const g = ctx.createLinearGradient(0, SLOT_TOP, 0, BOARD.bottom);
        g.addColorStop(0, 'rgba(255,214,90,.15)'); g.addColorStop(1, `rgba(255,214,90,${0.45 + 0.2 * Math.sin(t * 8)})`);
        ctx.fillStyle = g; ctx.fillRect(x + 2, SLOT_TOP, SLOT_W - 4, BOARD.bottom - SLOT_TOP);
      }
      ctx.save(); ctx.font = `${i === star ? 26 : 20}px "Press Start 2P", monospace`; ctx.textAlign = 'center';
      ctx.fillStyle = i === star ? '#ffe08a' : '#fff6e3'; ctx.shadowColor = i === star ? '#ffcc4d' : 'rgba(0,0,0,.6)'; ctx.shadowBlur = i === star ? 14 : 4;
      ctx.fillText(i === star ? '★10' : String(v), x + SLOT_W / 2, BOARD.bottom - 22); ctx.restore();
      ctx.save(); ctx.translate(x + SLOT_W / 2, BOARD.bottom - 52); ctx.rotate(-Math.PI / 2); ctx.font = '700 9px Nunito, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,240,200,.7)';
      ctx.fillText(i === star ? 'SOLD · CASH OFFER' : SLOT_NAMES[i], 0, 3); ctx.restore();
    }
    for (let i = 1; i < NSLOT; i++) {
      const x = BOARD.x0 + i * SLOT_W;
      if (assets.cane) ctx.drawImage(assets.cane, x - 5, SLOT_TOP - 6, 10, BOARD.bottom - SLOT_TOP + 6);
      else { ctx.fillStyle = '#fff'; ctx.fillRect(x - 3, SLOT_TOP, 6, BOARD.bottom - SLOT_TOP); }
    }
    // drop guide
    if (state === 'play') {
      ctx.save(); ctx.globalAlpha = cooldown > 0 ? 0.25 : 0.7; drawOrn(ctx, dropped % 4, pointerX, DROP_Y, 0); ctx.restore();
    }
    for (const b of balls) { ctx.save(); ctx.globalAlpha = b.done ? 1 - b.t / 0.5 : 1; drawOrn(ctx, b.kind, b.x, b.y, b.rot); ctx.restore(); }
    blocker.draw(ctx);
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !tapped)) drawHint(ctx, t, 270, DROP_Y + 10, 'TAP TO DROP', 'tap');
    snow.draw(ctx, [0, 1]);
    ctx.restore();
  }
  function drawOrn(ctx, kind, x, y, rot) {
    const img = assets['orn' + (kind + 1)], r = ORN_R * 1.25;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    if (img) { const h = r * 2 * img.height / img.width; ctx.drawImage(img, -r, -h + r, r * 2, h); }
    else { ctx.fillStyle = ['#d4243a', '#2f6fd4', '#e6b43c', '#2a9a4e'][kind]; ctx.beginPath(); ctx.arc(0, 0, ORN_R, 0, 6.29); ctx.fill(); }
    ctx.restore();
  }

  return {
    reset, update, render, pointerDown, pointerMove,
    liveShots: () => balls.some(b => !b.done),
    stats: () => ({ score, made: tens, tens, thrown: dropped, buzzer: 0 }),
  };
}
