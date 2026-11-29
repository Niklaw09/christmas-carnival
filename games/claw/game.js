// CANDY CANE CLAW — the claw sweeps back and forth; tap to drop it on a prize.
// Christmas cookies & sweets +1, the golden gingerbread house +3. Prize layout and refills follow a fixed order.
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, rng, drawHiddenCamera } from '../../kit/scenery.js?v=20261128200227';
const LABELS = { cane: 'Candy Cane!', treecookie: 'Christmas Tree Cookie!', peppermint: 'Peppermint Swirl!', snowflake: 'Snowflake Cookie!', lollipop: 'Swirl Lollipop!', cocoa: 'Hot Cocoa!', fudge: 'Homemade Fudge!', snowcookie: 'Snowman Cookie!', gumdrops: 'Gumdrops!', ginger: 'Gingerbread Man!', gold: 'Golden Gingerbread House: Move-In Ready!' };

const RAIL_Y = 228, REST = 40;            // claw hangs REST px below the rail
const CLAW_H = 120;
const X_MIN = 95, X_MAX = 450;
const PRIZE_BASE = 652;                  // prizes sit on the snow at this y
const SLOTS = [100, 170, 240, 310, 380, 448];
const CHUTE_X = 66;
const TOL = 22;

export default {
  id: 'claw',
  base: new URL('./', import.meta.url).href,
  title: 'Candy Cane Claw',
  howTo: 'The claw slides back and forth. <b>Tap to drop it</b> right on top of a prize! Cookies &amp; sweets <b>+1</b>, the golden gingerbread house <b>+3</b>.',
  duration: 20, overtime: 2.5, music: { song: 'jingleBells', inst: 'pluck', tempo: 118 },
  scoreLabel: 'PRIZE POINTS',
  statLine: (s) => `${s.made} sweets grabbed from ${s.thrown} drops`,
  assets: {
    background: 'art/background.webp', clawOpen: 'art/claw_open.webp', clawClosed: 'art/claw_closed.webp',
    cane: 'art/cane.webp', treecookie: 'art/treecookie.webp', peppermint: 'art/peppermint.webp', snowflake: 'art/snowflake.webp', lollipop: 'art/lollipop.webp',
    cocoa: 'art/cocoa.webp', fudge: 'art/fudge.webp', snowcookie: 'art/snowcookie.webp', gumdrops: 'art/gumdrops.webp', ginger: 'art/ginger.webp',
    gold: 'art/ginghouse.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  const snow = makeSnow(W, [40, 20, 5]); const fx = makeFx();
  let t = 0, playT, rand, claw, prizes, falling, score, made, drops, tapped = false;
  const KINDS = ['cane', 'treecookie', 'peppermint', 'snowflake', 'lollipop', 'cocoa', 'fudge', 'snowcookie', 'gumdrops', 'ginger'];

  const nextKind = () => (rand() < 0.14 ? 'gold' : KINDS[Math.floor(rand() * KINDS.length)]);
  function reset() {
    rand = rng(1217); playT = 0; score = 0; made = 0; drops = 0; falling = []; fx.clear();
    const start = ['cane', 'treecookie', 'gold', 'cocoa', 'peppermint', 'snowcookie'];   // one golden house to start
    prizes = SLOTS.map((x, i) => ({ x, kind: start[i], t: 1, gone: false, wob: rand() * 6 }));
    claw = { x: X_MIN, dir: 1, len: REST, mode: 'sweep', t: 0, carry: null, closed: false };
  }
  reset();

  function pointerDown() {
    tapped = true;
    if (claw.mode !== 'sweep') return;
    claw.mode = 'drop'; claw.t = 0; drops++; sound.play('click');
  }

  const prizeTop = (p) => PRIZE_BASE - 74;
  function update(dt, state) {
    t += dt; snow.update(dt, t, 1000); fx.update(dt);
    if (state === 'play' || state === 'overtime') playT += dt;
    const c = claw; c.t += dt;
    const dropLen = prizeTop() - RAIL_Y - CLAW_H + 30;
    if (c.mode === 'sweep' && state !== 'results') {
      const v = 175 + playT * 4.5;
      c.x += c.dir * v * dt;
      if (c.x > X_MAX) { c.x = X_MAX; c.dir = -1; } if (c.x < X_MIN) { c.x = X_MIN; c.dir = 1; }
    } else if (c.mode === 'drop') {
      c.len = REST + (dropLen - REST) * Math.min(1, c.t / 0.42);
      if (c.t >= 0.42) { c.mode = 'grab'; c.t = 0; c.closed = true; sound.play('rim');
        const p = prizes.filter(p => !p.gone && p.t > 0.4).sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0];
        if (p && Math.abs(p.x - c.x) < TOL) { c.carry = p.kind; p.gone = true; p.t = 0; }
      }
    } else if (c.mode === 'grab' && c.t >= 0.15) { c.mode = 'rise'; c.t = 0;
    } else if (c.mode === 'rise') {
      c.len = dropLen - (dropLen - REST) * Math.min(1, c.t / 0.4);
      if (c.t >= 0.4) {
        if (c.carry) { c.mode = 'home'; c.t = 0; c.fromX = c.x; }
        else { c.mode = 'sweep'; c.closed = false; sound.play('thud'); if (Math.random() < 0.4) fx.text('Financing Fell Through!', W / 2, 600, { size: 24, color: '#cfd8e6', life: 1.2 }); }
      }
    } else if (c.mode === 'home') {
      const u = Math.min(1, c.t / 0.35); c.x = c.fromX + (CHUTE_X - c.fromX) * u;
      if (u >= 1) { // release over the chute
        const pts = c.carry === 'gold' ? 3 : 1; score += pts; made++;
        falling.push({ kind: c.carry, x: c.x, y: RAIL_Y + c.len + CLAW_H - 10, vy: 0, t: 0 });
        sound.play(pts > 1 ? 'best' : 'score', made % 8);
        fx.text(pts > 1 ? '+3 BONUS!' : '+1', 120, 700, { size: pts > 1 ? 34 : 44 }); if (LABELS[c.carry] && pts === 1) fx.text(LABELS[c.carry], W / 2, 560, { size: 20, color: '#fff6e3', life: 1.2 });
        fx.burst(80, 780, 20);
        c.carry = null; c.closed = false; c.mode = 'sweep'; c.dir = 1;
      }
    }
    for (const p of prizes) { p.t += dt; if (p.gone && p.t > 0.9) { p.gone = false; p.kind = nextKind(); p.t = 0; } }
    for (const f of falling) { f.t += dt; f.vy += 1500 * dt; f.y += f.vy * dt; }
    falling = falling.filter(f => f.t < 0.6);
  }

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    drawHiddenCamera(ctx, assets, 478, 870, 24);
    for (const p of prizes) if (!p.gone) {
      const pop = Math.min(1, p.t / 0.3);
      drawPrize(ctx, p.kind, p.x, PRIZE_BASE + Math.sin(t * 2 + p.wob), 74 * (0.4 + 0.6 * pop));
    }
    // claw: cable + body (+ carried prize)
    const c = claw, top = RAIL_Y;
    ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c.x, top); ctx.lineTo(c.x, top + c.len + 8); ctx.stroke();
    ctx.fillStyle = '#c9a24a'; ctx.fillRect(c.x - 14, top - 8, 28, 16);
    if (c.carry) drawPrize(ctx, c.carry, c.x, top + c.len + CLAW_H + 14, 70);
    const img = c.closed ? assets.clawClosed : assets.clawOpen;
    if (img) { const w = CLAW_H * img.width / img.height; ctx.drawImage(img, c.x - w / 2, top + c.len, w, CLAW_H); }
    else { ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 6; ctx.beginPath(); const s = c.closed ? 10 : 30; ctx.moveTo(c.x, top + c.len); ctx.lineTo(c.x - s, top + c.len + CLAW_H); ctx.moveTo(c.x, top + c.len); ctx.lineTo(c.x + s, top + c.len + CLAW_H); ctx.stroke(); }
    // prizes dropping into the chute
    for (const f of falling) { ctx.save(); ctx.globalAlpha = 1 - f.t / 0.6; drawPrize(ctx, f.kind, f.x, f.y, 66); ctx.restore(); }
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !tapped)) drawHint(ctx, t, 270, 450, 'TAP TO DROP THE CLAW', 'tap');
    snow.draw(ctx, [1, 2]);
    ctx.restore();
  }
  function drawPrize(ctx, kind, x, base, h) {
    const img = assets[kind];
    if (img) { const k = Math.min(h / img.height, h * 0.92 / img.width), w = img.width * k, hh = img.height * k; ctx.drawImage(img, x - w / 2, base - hh, w, hh); }
    else { ctx.fillStyle = kind === 'gold' ? '#f6c453' : '#b07a4a'; ctx.beginPath(); ctx.arc(x, base - h / 2, h / 2.4, 0, 6.29); ctx.fill(); }
  }

  return {
    reset, update, render, pointerDown,
    liveShots: () => claw.mode !== 'sweep',
    stats: () => ({ score, made, thrown: drops, buzzer: 0 }),
  };
}
