// CHRISTMAS DUCK POND — tap the floating ducks to scoop them up.
// Holiday ducks +1, the golden duck +3, the lump-of-coal duck −2.
// The duck line-up is the same for every player; the current speeds up as you go.
import { makeBlocker } from '../../kit/blocker.js?v=20261128105254';
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, rng, drawShed, drawHiddenCamera } from '../../kit/scenery.js?v=20261128105254';

// Character ducks (all +1). Golden = The Unicorn Client (+3). Coal = −2.
const CREW = ['d_agent', 'd_inspector', 'd_lender', 'd_cash', 'd_looking', 'd_fil'];
const QUIPS = { d_agent: 'Listing Agent!', d_inspector: 'Inspector — found 47 issues', d_lender: 'Lender: "Just one more document"', d_cash: 'Cash Buyer!', d_looking: 'Just Looking…', d_fil: 'Father-in-Law: "I could\u2019ve built it cheaper"' };

const POND = { cx: 270, cy: 550, rx: 205, ry: 44 };   // the loop ducks float around (stage px)
const SLOTS = 8;
const DUCK_W = 118;

export default {
  id: 'duckpond',
  base: new URL('./', import.meta.url).href,
  title: 'Christmas Duck Pond',
  howTo: 'Tap the ducks to scoop them up! Every duck <b>+1</b> (yes, even the Father-in-Law), the golden <b>Unicorn Client +3</b>, but the <b>coal duck −2</b>. Missed taps splash and slow you down.',
  duration: 20, overtime: 0.3, music: { song: 'wenceslas', tempo: 116 },
  scoreLabel: 'DUCK POINTS',
  statLine: (s) => `${s.made} ducks scooped${s.gold ? ` · ${s.gold} golden` : ''}${s.coal ? ` · ${s.coal} coal` : ''}`,
  assets: {
    background: 'art/background.webp',
    duck1: 'art/duck1.webp', duck2: 'art/duck2.webp', duck3: 'art/duck3.webp',
    gold: 'art/gold.webp', coal: 'art/coal.webp', duck4: 'art/duck4.webp',
    d_agent: 'art/d_agent.webp', d_inspector: 'art/d_inspector.webp', d_lender: 'art/d_lender.webp', d_cash: 'art/d_cash.webp', d_looking: 'art/d_looking.webp', d_fil: 'art/d_fil.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  let H = 960, offY = 0; const sync = () => {};
  const snow = makeSnow(W, [50, 25, 6]); const fx = makeFx();
  let t = 0, playT, phase, ducks, picked, score, made, gold, coal, rand, cooldown, tapped = false, streak;

  function nextKind() {
    const r = rand();
    return r < 0.06 ? 'gold' : r < 0.28 ? 'coal' : CREW[Math.floor(rand() * CREW.length)];
  }
  const blocker = makeBlocker(assets, sound, fx, { who: ['looking', 'fil', 'seller', 'inspector', 'photog', 'lender', 'agent', 'cash'], at: 4.0, x: 270, y: 600, h: 190, from: 'left', stay: 2.2 });
  function reset() { blocker.reset();
    rand = rng(1213); playT = 0; phase = 0; score = 0; made = 0; gold = 0; coal = 0; cooldown = 0; streak = 0;
    ducks = Array.from({ length: SLOTS }, (_, i) => ({ slot: i, kind: nextKind(), state: 'swim', t: 1, bob: rand() * 6 }));
    picked = []; fx.clear();
  }
  reset();
  const angle = (d) => d.slot / SLOTS * Math.PI * 2 + phase;
  function pos(d) {
    const a = angle(d), depth = (Math.sin(a) + 1) / 2;             // 0 back … 1 front
    return { x: POND.cx + POND.rx * Math.cos(a), y: POND.cy + POND.ry * Math.sin(a) + Math.sin(t * 2.4 + d.bob) * 2.5,
      s: 0.72 + 0.28 * depth, depth, left: Math.sin(a) < 0 };
  }

  const P = (pt) => world(view).pt(pt);
  function pointerDown(pt) {
    pt = P(pt); tapped = true;
    if (blocker.hits(pt.x, pt.y)) return;   // tapped the interloper instead
    if (cooldown > 0) return;
    // front-most duck under the finger
    let hit = null, hd = -1;
    for (const d of ducks) {
      if (d.state !== 'swim' || d.t < 0.5) continue;
      const p = pos(d), w = DUCK_W * p.s, h = w * 0.85;
      if (Math.abs(pt.x - p.x) < w * 0.55 && pt.y > p.y - h * 0.95 && pt.y < p.y + h * 0.25 && p.depth > hd) { hit = d; hd = p.depth; }
    }
    if (!hit) { cooldown = 0.3; fx.puff(pt.x, pt.y, 8, '#bfe6ff', 0.5); sound.play('thud'); streak = 0; return; }
    const p = pos(hit);
    const pts = hit.kind === 'gold' ? 3 : hit.kind === 'coal' ? -2 : 1;
    score = Math.max(0, score + pts);
    if (hit.kind === 'coal') { coal++; streak = 0; sound.play('buzzer'); fx.puff(p.x, p.y - 20, 14, '#333', 0.8); fx.text('−2', p.x, p.y - 50, { color: '#9aa', size: 40 }); }
    else {
      made++; streak++; if (hit.kind === 'gold') { gold++; sound.play('best'); fx.confetti(p.x, p.y - 20, 40); fx.text('+3 THE UNICORN CLIENT!', p.x, p.y - 60, { size: 28 }); }
      else { sound.play('score', Math.min(8, streak - 1)); fx.burst(p.x, p.y - 20, 16); fx.text('+1', p.x, p.y - 50); if (QUIPS[hit.kind] && Math.random() < 0.45) fx.text(QUIPS[hit.kind], W / 2, 300, { size: 20, color: '#fff6e3', life: 1.3 }); }
    }
    picked.push({ kind: hit.kind, x: p.x, y: p.y, s: p.s, t: 0, flip: p.left });
    hit.state = 'gone'; hit.t = 0;
  }

  function update(dt, state) {
    blocker.update(dt, state);
    t += dt; sync(); snow.update(dt, t, H + 40); fx.update(dt);
    cooldown = Math.max(0, cooldown - dt);
    if (state === 'play' || state === 'overtime') playT += dt;
    const omega = -(0.5 + playT * 0.035);
    if (state !== 'results') phase += omega * dt;
    for (const d of ducks) {
      d.t += dt;
      // empty slots refill from the back of the pond
      if (d.state === 'gone' && d.t > 0.9) { const a = angle(d); if (Math.sin(a) < -0.6) { d.state = 'swim'; d.kind = nextKind(); d.t = 0; } }
    }
    for (const p of picked) p.t += dt;
    picked = picked.filter(p => p.t < 0.8);
  }

  function render(ctx, state) {
    sync();
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    ctx.save(); ctx.translate(0, offY);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 365, w: 210 });
    drawShed(ctx, assets, 'duckpond', 80, 760, 40);
    drawHiddenCamera(ctx, assets, 96, 704, 22);
    const list = ducks.filter(d => d.state === 'swim').map(d => ({ d, p: pos(d) })).sort((a, b) => a.p.depth - b.p.depth);
    for (const { d, p } of list) drawDuck(ctx, d.kind, p.x, p.y, p.s, p.left, Math.min(1, d.t / 0.5));
    for (const q of picked) { const u = q.t / 0.8; drawDuck(ctx, q.kind, q.x, q.y - u * 140 - Math.sin(u * Math.PI) * 40, q.s * (1 + u * 0.3), q.flip, 1 - u, u * 4); }
    blocker.draw(ctx);
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !tapped)) drawHint(ctx, t, POND.cx, POND.cy + 10, 'TAP THE DUCKS!', 'tap');
    ctx.restore();
    snow.draw(ctx);
    ctx.restore();
  }
  function drawDuck(ctx, kind, x, y, s, flip, a = 1, rot = 0) {
    const img = assets[kind], w = DUCK_W * s;
    ctx.save(); ctx.globalAlpha = a;
    // ripple ring
    ctx.strokeStyle = 'rgba(220,240,255,.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y + 2, w * 0.5 + Math.sin(t * 3) * 2, w * 0.12, 0, 0, 6.29); ctx.stroke();
    ctx.translate(x, y); ctx.rotate(rot); if (flip) ctx.scale(-1, 1);
    if (img) { const h = w * img.height / img.width; ctx.drawImage(img, -w / 2, -h * 0.82, w, h); }
    else {
      ctx.fillStyle = kind === 'gold' ? '#f6c453' : kind === 'coal' ? '#222' : '#ffd84a';
      ctx.beginPath(); ctx.ellipse(0, -w * 0.2, w * 0.45, w * 0.25, 0, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(w * 0.25, -w * 0.5, w * 0.18, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#f08a24'; ctx.beginPath(); ctx.moveTo(w * 0.4, -w * 0.5); ctx.lineTo(w * 0.55, -w * 0.45); ctx.lineTo(w * 0.4, -w * 0.42); ctx.fill();
    }
    ctx.restore();
  }

  return {
    reset, update, render, pointerDown,
    liveShots: () => false,
    stats: () => ({ score, made, thrown: made + coal, gold, coal, buzzer: 0 }),
  };
}
