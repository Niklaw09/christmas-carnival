// REINDEER RING TOSS — toss rope rings onto the antlers of sliding reindeer targets.
// Aim left/right with the swipe angle, and flick at the right speed to reach the antlers.
// Reindeer slide along the platform at a fixed, gradually increasing speed (same for everyone).
import { makeBlocker } from '../../kit/blocker.js?v=20261128103906';
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, drawSign, drawShed, drawHiddenCamera } from '../../kit/scenery.js?v=20261128103906';
const NAMES = ['ESCROW', 'EQUITY', 'CLOSING', 'COMMISSION', 'COMP', 'CASH'];

const PLAT_Y = 523;            // top of the painted platform
const DEER_H = 172;
const HAND = { x: 270, y: 860 };
const FLIGHT = 0.5;
const SPAN = { x0: -60, x1: 600 }; // belt loop (off-screen wrap)

export default {
  id: 'ringtoss',
  base: new URL('./', import.meta.url).href,
  title: 'Reindeer Ring Toss',
  howTo: 'Flick rings onto the <b>reindeer antlers</b>! The reindeer slide along, so lead your throw. Too soft falls short, too hard sails over.',
  duration: 20, overtime: 0.8, music: { song: 'deckHalls', inst: 'pluck' },
  scoreLabel: 'RINGERS',
  statLine: (s) => `${s.made} ringers from ${s.thrown} rings${s.thrown ? ` · ${Math.round(s.made / s.thrown * 100)}%` : ''}`,
  assets: {
    background: 'art/background.webp',
    deer1: 'art/deer1.webp', deer2: 'art/deer2.webp', deer3: 'art/deer3.webp',
    ring1: 'art/ring1.webp', ring2: 'art/ring2.webp', star: 'art/star.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  let H = 960, offY = 0; const sync = () => {};
  const snow = makeSnow(W, [60, 30, 8]); const fx = makeFx();
  let t = 0, playT = 0, beltPos = 0, score, thrown, rings, deer, held, drag, nextIn, threw = false, streak = 0;

  const blocker = makeBlocker(assets, sound, fx, { who: ['inspector', 'photog', 'lender', 'agent', 'cash', 'looking', 'fil', 'seller'], at: 5.0, x: 270, y: 770, h: 220, from: 'left', stay: 2.2 });
  function reset() {
    blocker.reset();
    score = 0; thrown = 0; rings = []; playT = 0; beltPos = 0; streak = 0;
    deer = [0, 1, 2].map(i => ({ i, base: 90 + i * 220, kind: i, stuck: [] }));
    held = { pop: 0, kind: 0 }; drag = null; nextIn = 0; fx.clear();
  }
  reset();
  const span = SPAN.x1 - SPAN.x0;
  const deerX = (d) => SPAN.x0 + (((d.base + beltPos) - SPAN.x0) % span + span) % span;
  const deerSize = (d) => { const img = assets['deer' + (d.kind + 1)]; const h = DEER_H; return { h, w: img ? h * img.width / img.height : 120 }; };
  const pegY = () => PLAT_Y - DEER_H * 0.8;

  const P = (pt) => world(view).pt(pt);
  function pointerDown(pt) { pt = P(pt); if (!held || pt.y < 600) return; drag = { sx: pt.x, sy: pt.y, pts: [pt] }; }
  function pointerMove(pt) { if (!drag) return; pt = P(pt); drag.pts.push(pt); if (drag.pts.length > 12) drag.pts.shift(); }
  function pointerUp(pt) {
    if (!drag) return; pt = P(pt); drag.pts.push(pt);
    let first = drag.pts[0]; for (const q of drag.pts) if (pt.t - q.t <= 0.1) { first = q; break; }
    const dt = Math.max(0.016, pt.t - first.t), vx = (pt.x - first.x) / dt, vy = (pt.y - first.y) / dt;
    const up = drag.sy - pt.y; drag = null;
    if (up < 30 || vy > -300) return;
    const slope = Math.max(-1.2, Math.min(1.2, vx / -vy));
    const power = -vy / 2600;
    rings.push({ kind: held.kind, tx: HAND.x + slope * 300, power, t: 0, state: 'fly', x: HAND.x, y: HAND.y, s: 1, rot: 0, vx: 0, vy: 0 });
    held = null; nextIn = 0.22; thrown++; threw = true; sound.play('throw');
  }
  function pointerCancel() { drag = null; }

  function update(dt, state) {
    t += dt; sync(); snow.update(dt, t, H + 40); fx.update(dt); blocker.update(dt, state);
    if (state === 'play' || state === 'overtime') playT += dt;
    const speed = 70 + playT * 3.5;              // px/s, speeds up over the round
    if (state !== 'results') beltPos -= speed * dt;
    if (!held && state === 'play') { nextIn -= dt; if (nextIn <= 0) held = { pop: 0, kind: thrown % 2 }; }
    if (held) held.pop = Math.min(1, held.pop + dt * 6);

    for (const r of rings) {
      r.t += dt;
      if (r.state === 'fly' && blocker.hits(r.x, r.y)) { r.state = 'drop'; r.vx = (Math.random() - 0.5) * 200; r.vy = -200; r.t = 0; streak = 0; continue; }
      if (r.state === 'fly') {
        const u = Math.min(1, r.t / FLIGHT);
        // where would this throw come down?
        const reach = r.power < 0.82 ? 'short' : r.power > 1.22 ? 'over' : 'ok';
        const ty = reach === 'short' ? PLAT_Y + 110 : reach === 'over' ? pegY() - 160 : pegY();
        r.x = HAND.x + (r.tx - HAND.x) * u;
        r.y = HAND.y + (ty - HAND.y) * u - Math.sin(u * Math.PI) * 150;
        r.s = 1 - 0.5 * u; r.rot = u * 6.28 * 1.5;
        if (u >= 1) land(r, reach, state);
      } else if (r.state === 'drop') {
        r.vy += 1500 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.rot += dt * 6;
        if (r.t > 1.2) r.state = 'gone';
      } else if (r.state === 'over') {
        r.y -= 200 * dt; r.s *= 0.985; if (r.t > 0.6) r.state = 'gone';
      }
    }
    rings = rings.filter(r => r.state !== 'gone' && r.state !== 'stuck');
  }

  function land(r, reach, state) {
    r.t = 0;
    if (reach === 'over') { r.state = 'over'; sound.play('swish'); streak = 0; if (Math.random() < 0.3) fx.text('Buyer Decided to Keep Renting', W / 2, 330, { size: 20, color: '#cfd8e6', life: 1.2 }); return; }
    if (reach === 'short') { r.state = 'drop'; r.vx = 0; r.vy = 0; sound.play('thud'); fx.puff(r.x, r.y, 6); streak = 0; return; }
    // find the reindeer under the ring
    let best = null, bd = 1e9;
    for (const d of deer) { const dx = Math.abs(deerX(d) - r.x); if (dx < bd) { bd = dx; best = d; } }
    if (best && bd < 22) {
      best.stuck.push({ kind: r.kind, off: r.x - deerX(best), wob: 0 });
      r.state = 'stuck'; score++; streak++;
      sound.play('score', Math.min(8, streak - 1));
      fx.burst(r.x, pegY(), 22); fx.text('+1', r.x, pegY() - 50);
      if (streak >= 3) fx.text(`${streak} IN A ROW!`, W / 2, pegY() - 110, { size: 28, color: '#bff3ff', life: 1.1 });
    } else if (best && bd < 40) {
      r.state = 'drop'; r.vx = Math.sign(r.x - deerX(best)) * 160; r.vy = -320; sound.play('rim'); streak = 0;
    } else { r.state = 'drop'; r.vx = 0; r.vy = -60; sound.play('thud'); streak = 0; }
  }

  function render(ctx, state) {
    sync();
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    ctx.save(); ctx.translate(0, offY);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 610, w: 230 });
    drawSign(ctx, 420, 700, ['Luxury Equestrian Estate', '$1.9 Million'], { w: 210, size: 15 });
    drawShed(ctx, assets, 'ringtoss', 82, 760, 40);
    drawHiddenCamera(ctx, assets, 488, 262, 20);
    // reindeer on the platform
    for (const d of deer) {
      const x = deerX(d), { w, h } = deerSize(d);
      const edge = Math.min(1, Math.max(0, Math.min(x - 10, 530 - x) / 40)); // fade at the wrap
      if (edge <= 0) continue;
      ctx.save(); ctx.globalAlpha = edge;
      const img = assets['deer' + (d.kind + 1)];
      if (img) ctx.drawImage(img, x - w / 2, PLAT_Y - h + 6, w, h);
      else { ctx.fillStyle = '#7a4a2a'; ctx.fillRect(x - 30, PLAT_Y - 90, 60, 90); ctx.strokeStyle = '#5a3219'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - 10, PLAT_Y - 90); ctx.lineTo(x - 30, PLAT_Y - 150); ctx.moveTo(x + 10, PLAT_Y - 90); ctx.lineTo(x + 30, PLAT_Y - 150); ctx.stroke(); }
      // rings collected on this reindeer's antlers
      d.stuck.forEach((s, k) => drawRing(ctx, s.kind, x + s.off * 0.3, pegY() + 14 + k * 7, 0.5, 0));
      // name plaque under each reindeer
      ctx.fillStyle = '#5a2a0a'; ctx.beginPath(); ctx.roundRect(x - 44, PLAT_Y + 6, 88, 20, 4); ctx.fill();
      ctx.fillStyle = '#ffe08a'; ctx.font = '9px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.fillText(NAMES[(d.i + Math.floor(-beltPos / 660) * 3) % NAMES.length], x, PLAT_Y + 20);
      ctx.restore();
    }
    blocker.draw(ctx);
    for (const r of rings) drawRing(ctx, r.kind, r.x, r.y, r.s, r.rot);
    if (held && state !== 'results' && state !== 'intro') {
      const bob = Math.sin(t * 3) * 2, e = held.pop < 1 ? 1 + Math.sin(held.pop * Math.PI) * 0.25 : 1;
      drawRing(ctx, held.kind, HAND.x, HAND.y + bob, held.pop * e, 0);
    }
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !threw)) drawHint(ctx, t, HAND.x, HAND.y - 50, 'SWIPE UP TO TOSS');
    ctx.restore();
    snow.draw(ctx);
    ctx.restore();
  }
  function drawRing(ctx, kind, x, y, s, rot) {
    const img = assets['ring' + (kind + 1)], w = 120 * s;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(rot) * 0.25);
    if (img) { const h = w * img.height / img.width; ctx.drawImage(img, -w / 2, -h / 2, w, h); }
    else { ctx.strokeStyle = kind ? '#2f8f4e' : '#c8102e'; ctx.lineWidth = 10 * s; ctx.beginPath(); ctx.ellipse(0, 0, w / 2, w / 5, 0, 0, 6.29); ctx.stroke(); }
    ctx.restore();
  }

  return {
    reset, update, render, pointerDown, pointerMove, pointerUp, pointerCancel,
    liveShots: () => rings.some(r => r.state === 'fly'),
    stats: () => ({ score, made: score, thrown, buzzer: 0 }),
  };
}
