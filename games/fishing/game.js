// PENGUIN ICE FISHING — "Fishing for Leads".
// Tap the water to drop your hook to that depth; any fish that swims into it is caught.
// Small fish +1, big fish +2, golden fish +5; the boot and tin can are worth nothing.
// The fish schedule is fixed, so every player sees the same fish at the same time.
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, rng, drawSign, drawBubble, drawHiddenCamera } from '../../kit/scenery.js?v=20261128103906';

const ICE_Y = 218;                 // water level in the ice hole (stage px)
const HOLE_X = 270;
const WATER_TOP = 315, WATER_BOT = 760;
const TIP = { x: 296, y: 120 };    // rod tip (line hangs from here into the hole)

const KINDS = {
  small: { pts: 1, w: 62, v: [90, 140], label: 'First-Time Buyer!' },
  big: { pts: 2, w: 104, v: [60, 95], label: '' },
  gold: { pts: 5, w: 74, v: [170, 210], label: 'Qualified Referral! +5' },
  boot: { pts: 0, w: 70, v: [40, 55], label: 'Expired Listing' },
  can: { pts: 0, w: 46, v: [40, 55], label: 'Internet Lead' },
};

export default {
  id: 'fishing',
  base: new URL('./', import.meta.url).href,
  title: 'Penguin Ice Fishing',
  howTo: '<i>Fishing for Leads.</i> <b>Tap the water</b> to drop your hook to that depth, and time it so a fish swims right into it. Golden fish are worth <b>+5</b>!',
  duration: 20, overtime: 1.2, music: { song: 'deckHalls', tempo: 108 },
  scoreLabel: 'LEADS CAUGHT',
  statLine: (s) => `${s.made} catches from ${s.thrown} casts${s.gold ? ` · ${s.gold} golden!` : ''}`,
  assets: {
    background: 'art/background.webp', penguin: 'art/penguin.webp',
    small: 'art/fish_small.webp', big: 'art/fish_big.webp', gold: 'art/fish_gold.webp', boot: 'art/boot.webp', can: 'art/can.webp', hook: 'art/hook.webp', caller: 'art/caller.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  const snow = makeSnow(W, [50, 20, 5]); const fx = makeFx();
  let t = 0, playT, rand, fish, spawnT, line, score, made, casts, gold, tapped = false, bubbles;

  function reset() {
    rand = rng(1222); playT = 0; fish = []; spawnT = 0; score = 0; made = 0; casts = 0; gold = 0; bubbles = []; fx.clear();
    line = { mode: 'idle', depth: ICE_Y + 30, target: 0, t: 0, catch: null };
    for (let i = 0; i < 5; i++) spawn(true);
  }
  function spawn(anyX = false) {
    const r = rand();
    const kind = r < 0.08 ? 'gold' : r < 0.16 ? 'boot' : r < 0.23 ? 'can' : r < 0.6 ? 'small' : 'big';
    const K = KINDS[kind], dir = rand() < 0.5 ? 1 : -1;
    const y = WATER_TOP + 50 + rand() * (WATER_BOT - WATER_TOP - 90);
    const v = (K.v[0] + rand() * (K.v[1] - K.v[0])) * dir;
    const x = anyX ? 40 + rand() * 460 : (dir > 0 ? -60 : W + 60);
    fish.push({ kind, x, y, v, wig: rand() * 6, caught: false });
  }
  reset();

  function pointerDown(pt) {
    pt = world(view).pt(pt); tapped = true;
    if (line.mode !== 'idle') return;
    if (pt.y < WATER_TOP) return;
    line.mode = 'drop'; line.target = Math.min(WATER_BOT - 20, pt.y); line.t = 0; casts++;
    sound.play('swish');
  }

  function update(dt, state) {
    t += dt; snow.update(dt, t, 1000); fx.update(dt);
    if (state === 'play' || state === 'overtime') playT += dt;
    if (state === 'play') { spawnT -= dt; if (spawnT <= 0) { spawn(); spawnT = Math.max(0.45, 0.8 - playT * 0.015); } }
    for (const f of fish) if (!f.caught) { f.x += f.v * dt; }
    fish = fish.filter(f => f.caught || (f.x > -120 && f.x < W + 120));
    if (Math.random() < 0.1) bubbles.push({ x: 40 + Math.random() * 460, y: WATER_BOT, t: 0 });
    for (const b of bubbles) { b.t += dt; b.y -= 40 * dt; }
    bubbles = bubbles.filter(b => b.y > WATER_TOP);

    const L = line; L.t += dt;
    if (L.mode === 'drop') {
      L.depth = ICE_Y + 30 + (L.target - ICE_Y - 30) * Math.min(1, L.t / 0.22);
      if (L.t >= 0.22) { L.mode = 'wait'; L.t = 0; }
    } else if (L.mode === 'wait') {
      // a fish swimming into the hook gets caught
      for (const f of fish) {
        if (f.caught) continue;
        const K = KINDS[f.kind], mouth = f.x + Math.sign(f.v) * K.w * 0.45;
        if (Math.abs(mouth - HOLE_X) < 16 && Math.abs(f.y - L.depth) < Math.max(14, K.w * 0.22)) { f.caught = true; L.catch = f; break; }
      }
      if (L.catch) { L.mode = 'reel'; L.t = 0; sound.play('rim'); }
      else if (L.t > 0.55) { L.mode = 'reel'; L.t = 0; if (rand() < 0.25) fx.text('Ghosted Again', HOLE_X, L.depth - 30, { size: 24, color: '#bfe6ff' }); }
    } else if (L.mode === 'reel') {
      const from = L.from ?? (L.from = L.depth);
      L.depth = from - (from - ICE_Y - 30) * Math.min(1, L.t / 0.32);
      if (L.catch) { L.catch.x = HOLE_X; L.catch.y = L.depth + 18; }
      if (L.t >= 0.32) {
        if (L.catch) landCatch(L.catch);
        L.mode = 'idle'; L.from = undefined; L.catch = null; L.depth = ICE_Y + 30;
      }
    }
  }
  function landCatch(f) {
    const K = KINDS[f.kind];
    fish = fish.filter(x => x !== f);
    score += K.pts; if (K.pts) made++; if (f.kind === 'gold') gold++;
    if (K.pts >= 5) { sound.play('best'); fx.confetti(HOLE_X, ICE_Y - 40, 40); }
    else if (K.pts) { sound.play('score', made % 8); fx.burst(HOLE_X, ICE_Y - 40, 14); }
    else sound.play('thud');
    fx.text(K.pts ? `+${K.pts}` : '+0', HOLE_X, ICE_Y - 50, { size: 36, color: K.pts ? '#ffe08a' : '#cfd8e6' });
    if (K.label) fx.text(K.label, HOLE_X, ICE_Y + 40, { size: 24, color: K.pts ? '#bff3ff' : '#cfd8e6', life: 1.1 });
    catches.push({ kind: f.kind, t: 0 });
  }
  let catches = [];

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 820, w: 220 });
    for (const b of bubbles) { ctx.strokeStyle = 'rgba(200,235,255,.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(b.x, b.y, 3 + b.t, 0, 6.29); ctx.stroke(); }
    for (const f of fish) drawFish(ctx, f);
    // line + hook
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(TIP.x, TIP.y); ctx.quadraticCurveTo(HOLE_X + 10, ICE_Y - 40, HOLE_X, ICE_Y); ctx.lineTo(HOLE_X, line.depth); ctx.stroke();
    if (assets.hook) ctx.drawImage(assets.hook, HOLE_X - 9, line.depth - 6, 18, 26);
    else { ctx.strokeStyle = '#ccc'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(HOLE_X - 5, line.depth + 8, 6, 0, Math.PI); ctx.stroke(); }
    // penguin angler sits by the hole
    // the cold-calling penguin by the shack
    if (assets.caller) { const h = 120, w = h * assets.caller.width / assets.caller.height; ctx.drawImage(assets.caller, 26, ICE_Y - h + 22, w, h); }
    drawSign(ctx, 420, 150, ['Fishing for Leads'], { w: 200, size: 18 });
    drawHiddenCamera(ctx, assets, 500, 750, 20);
    if (assets.penguin) { const h = 150, w = h * assets.penguin.width / assets.penguin.height; ctx.drawImage(assets.penguin, HOLE_X + 22, ICE_Y - h + 30, w, h); }
    // catches pile up on the ice beside the penguin
    for (const [i, c] of catches.entries()) {
      const img = assets[c.kind]; if (!img) continue;
      const w = KINDS[c.kind].w * 0.55, x = 70 + (i % 5) * 24, y = 250 - Math.floor(i / 5) * 10;
      ctx.drawImage(img, x - w / 2, y - w * 0.4, w, w * img.height / img.width);
    }
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !tapped)) drawHint(ctx, t, HOLE_X, 520, 'TAP THE WATER TO DROP YOUR HOOK', 'tap');
    snow.draw(ctx, [0, 1]);
    ctx.restore();
  }
  function drawFish(ctx, f) {
    const K = KINDS[f.kind], img = assets[f.kind], w = K.w;
    ctx.save(); ctx.translate(f.x, f.y + Math.sin(t * 3 + f.wig) * 3);
    if (f.caught) ctx.rotate(-Math.PI / 2 * Math.sign(f.v || 1));
    else if (f.v < 0) ctx.scale(-1, 1);
    ctx.rotate(Math.sin(t * 8 + f.wig) * 0.05);
    if (img) { const h = w * img.height / img.width; ctx.drawImage(img, -w / 2, -h / 2, w, h); }
    else { ctx.fillStyle = { small: '#6fb6ff', big: '#f08a24', gold: '#f6c453', boot: '#5a3a2a', can: '#aab' }[f.kind]; ctx.beginPath(); ctx.ellipse(0, 0, w / 2, w / 5, 0, 0, 6.29); ctx.fill(); }
    ctx.restore();
  }

  return {
    reset() { reset(); catches = []; }, update, render, pointerDown,
    liveShots: () => line.mode !== 'idle',
    stats: () => ({ score, made, thrown: casts, gold, buzzer: 0 }),
  };
}
