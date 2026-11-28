// REINDEER RACING — tap the bottom of the screen in a steady rhythm to gallop,
// swipe up anywhere to jump the candy-cane hurdles. Score = metres run in 20 s.
// Rivals run fixed pace profiles, and hurdles sit at fixed distances (same for everyone).
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, drawProp, drawHiddenCamera } from '../../kit/scenery.js?v=20261128105254';

const LANES = [585, 665, 750, 850];          // ground line for each lane (player = last)
const PLAYER_X = 170;                         // where the player's reindeer stays on screen
const PX_PER_M = 14;                          // scroll scale
const FINISH = 240;                           // "Race to Closing" line, metres
const HURDLES = [18, 34, 47, 63, 76, 90, 104, 116, 132, 145, 160, 174, 188, 203, 217, 232];
const MAX_V = 16, TAP_V = 2.6, DRAG = 0.55;   // m/s — every tap counts, speed fades gently
const SPONSORS = [
  ['SNOW & ASSOCIATES REALTY', 'We Close in Any Weather'],
  ['MISTLETOE MORTGAGE', 'Fall in Love With Your Rate'],
  ['LOW POINT PERSPECTIVE', 'Almost Always in Focus'],
  ['NORTH POLE LUXURY CONDOS', 'Location, Location, Hypothermia'],
  ['FLURRY FINANCIAL', 'Preapproved Before the Snow Melts'],
  ['CHRISTMAS EVE OPEN HOUSE', 'Cookies Provided'],
  ['FROZEN ASSETS REALTY', 'Your Equity Is Safe With Us'],
  ['CANDY CANE CLOSINGS', 'Every Deal a Little Sweeter'],
];
const CALLS = ['That reindeer has a showing at 3!', 'Waiting on the lender!', 'Multiple offers coming around the corner!', 'Inspection contingency ahead!'];

export default {
  id: 'race',
  base: new URL('./', import.meta.url).href,
  title: 'Reindeer Racing',
  howTo: '<b>Tap anywhere</b>, fast, to gallop. <b>Swipe up</b> to jump the candy-cane hurdles. How far can you run in 20 seconds?',
  duration: 20, overtime: 0, music: { song: 'jingleBells', inst: 'pluck', tempo: 196 },
  scoreLabel: 'METRES RUN',
  statLine: (s) => `${s.place === 1 ? '1st place!' : s.place === 2 ? '2nd place' : s.place === 3 ? '3rd place' : '4th place'}${s.finished ? ' · Clear to Close!' : ''} · ${s.clears}/${s.hurdles} hurdles cleared`,
  assets: {
    background: 'art/background.webp',
    run1: 'art/run1.webp', run2: 'art/run2.webp', run3: 'art/run3.webp', run4: 'art/run4.webp', jump: 'art/jump.webp', trip: 'art/trip.webp',
    hurdle: 'art/hurdle.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  const snow = makeSnow(W, [50, 25, 6]); const fx = makeFx();
  let t = 0, playT, me, rivals, taps, score, clears, hit, tapped = false, callT, finished;

  function reset() {
    playT = 0; taps = 0; clears = 0; hit = new Set(); callT = 3; finished = false; fx.clear();
    me = { d: 0, v: 0, y: 0, vy: 0, stumble: 0, frame: 0 };
    // rival pace profiles (m/s): steady, fast starter, late surger
    rivals = [
      { d: 0, pace: (s) => 10.4, frame: 0.3, hue: 0 },
      { d: 0, pace: (s) => (s < 8 ? 12.5 : 9.2), frame: 0.6, hue: 0 },
      { d: 0, pace: (s) => (s < 12 ? 8.6 : 13), frame: 0.1, hue: 0 },
    ];
  }
  reset();

  function jump() { if (me.y === 0 && me.stumble <= 0) { me.vy = 9.2; sound.play('swish'); } }
  let downY = null;
  function pointerDown(pt) {
    pt = world(view).pt(pt); tapped = true; downY = pt.y;
    // every tap gallops (half strength while stumbling)
    me.v = Math.min(MAX_V, me.v + (me.stumble > 0 ? TAP_V * 0.5 : TAP_V)); taps++;
    if (taps % 2) sound.play('tick');
    fx.puff(PLAYER_X - 30, LANES[3] - 6, 3);
  }
  function pointerUp(pt) { pt = world(view).pt(pt); if (downY !== null && downY - pt.y > 60) jump(); downY = null; }

  function update(dt, state) {
    t += dt; snow.update(dt, t, 1000); fx.update(dt);
    const racing = state === 'play';
    if (racing) playT += dt;
    // player physics
    me.v = Math.max(0, me.v - DRAG * me.v * dt - 0.8 * dt);
    if (me.stumble > 0) me.stumble -= dt;
    if (racing || state === 'overtime') me.d += me.v * dt;
    me.vy -= 26 * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = 0;
    me.frame += me.v * dt * 0.55;
    // hurdles
    for (const h of HURDLES) {
      if (hit.has(h)) continue;
      if (me.d > h - 0.4 && me.d < h + 0.4) {
        hit.add(h);
        if (me.y > 0.55) { clears++; fx.text('CLEARED!', PLAYER_X + 40, LANES[3] - 150, { size: 24, color: '#bff3ff' }); sound.play('score', clears); }
        else { me.stumble = 0.35; me.v *= 0.55; sound.play('thud'); fx.puff(PLAYER_X + 40, LANES[3] - 20, 12); fx.text('Appraisal Came in Low!', W / 2, 300, { size: 26, color: '#cfd8e6', life: 1.1 }); }
      }
    }
    for (const r of rivals) if (racing) { r.d += r.pace(playT) * dt; r.frame += r.pace(playT) * dt * 0.55; }
    if (!finished && me.d >= FINISH) { finished = true; sound.play('best'); fx.confetti(PLAYER_X, 500, 60); fx.text("WE'RE CLEAR TO CLOSE!", W / 2, 360, { size: 30, life: 1.4 }); }
    if (racing) { callT -= dt; if (callT <= 0) { callT = 3.2; fx.text(CALLS[Math.floor(playT / 3.2) % CALLS.length], W / 2, 250, { size: 22, color: '#fff6e3', life: 1.6 }); } }
    score = Math.floor(me.d);
  }

  const camX = () => me.d * PX_PER_M - PLAYER_X;     // world px of the screen's left edge
  const sx = (m) => m * PX_PER_M - camX();

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 112, w: 220 });
    drawHiddenCamera(ctx, assets, 500, 440, 18);
    // sponsor boards scroll past along the back rail
    for (let i = -1; i < 12; i++) {
      const m = i * 16 + 6, x = sx(m); if (x < -200 || x > W + 200) continue;
      const [name, tag] = SPONSORS[((i % SPONSORS.length) + SPONSORS.length) % SPONSORS.length];
      if (name === 'LOW POINT PERSPECTIVE' && assets.h_lowpoint) drawProp(ctx, assets.h_lowpoint, x, 500, 120, { rot: 0.06 });
      else drawSponsor(ctx, x, 478, name, tag);
    }
    // track lanes
    for (let l = 0; l < 4; l++) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.setLineDash([18, 14]); ctx.lineDashOffset = camX() % 32;
      ctx.beginPath(); ctx.moveTo(0, LANES[l] + 6); ctx.lineTo(W, LANES[l] + 6); ctx.stroke(); ctx.setLineDash([]);
    }
    // distance markers + finish
    for (let m = 0; m <= FINISH; m += 10) {
      const x = sx(m); if (x < -40 || x > W + 40) continue;
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '12px "Press Start 2P", monospace'; ctx.textAlign = 'center';
      ctx.fillText(m + 'm', x, LANES[3] + 36);
    }
    const fxp = sx(FINISH);
    if (fxp > -60 && fxp < W + 60) {
      for (let y = 520; y < 880; y += 20) for (let k = 0; k < 2; k++) { ctx.fillStyle = ((y / 20 + k) % 2) ? '#111' : '#fff'; ctx.fillRect(fxp + k * 10, y, 10, 20); }
      drawSponsor(ctx, fxp + 10, 478, 'RACE TO CLOSING', 'Finish Line');
    }
    // hurdles in the player's lane
    for (const h of HURDLES) {
      const x = sx(h); if (x < -60 || x > W + 60) continue;
      const img = assets.hurdle, hh = 46;
      if (img) { const w = hh * img.width / img.height; ctx.drawImage(img, x - w / 2, LANES[3] - hh + 4, w, hh); }
      else { ctx.fillStyle = '#c8102e'; ctx.fillRect(x - 18, LANES[3] - 40, 36, 8); ctx.fillRect(x - 18, LANES[3] - 40, 5, 40); ctx.fillRect(x + 13, LANES[3] - 40, 5, 40); }
    }
    // rivals (back lanes first) then the player
    rivals.forEach((r, i) => drawDeer(ctx, PLAYER_X + (r.d - me.d) * PX_PER_M, LANES[i], r.frame, 0, false, 0.78 + i * 0.05, true));
    drawDeer(ctx, PLAYER_X, LANES[3], me.frame, me.y, me.stumble > 0, 1, false);
    fx.draw(ctx);
    // speed meter
    if (state === 'play' || state === 'countdown') {
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(130, 922, 280, 12);
      ctx.fillStyle = me.v > 12 ? '#ffd45c' : '#5cdc8a'; ctx.fillRect(130, 922, 280 * me.v / MAX_V, 12);
    }
    if (state === 'countdown' || (state === 'play' && !tapped)) { drawHint(ctx, t, 270, 760, 'TAP FAST TO RUN', 'tap'); drawHint(ctx, t + 0.7, 270, 420, 'SWIPE UP TO JUMP', 'up'); }
    snow.draw(ctx, [0, 1, 2]);
    ctx.restore();
  }
  function drawSponsor(ctx, x, y, name, tag) {
    ctx.save(); ctx.translate(x, y);
    const w = 170, h = 44;
    ctx.fillStyle = '#6b3f21'; ctx.fillRect(-w / 2 + 8, 0, 6, 40); ctx.fillRect(w / 2 - 14, 0, 6, 40);
    ctx.fillStyle = '#f4ead2'; ctx.strokeStyle = '#7a1f22'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-w / 2, -h, w, h, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a1f22'; ctx.textAlign = 'center'; ctx.font = '700 12px Nunito, sans-serif'; ctx.fillText(name, 0, -h + 18);
    ctx.fillStyle = '#2f5d3a'; ctx.font = 'italic 600 10px Nunito, sans-serif'; ctx.fillText(tag, 0, -h + 34);
    ctx.restore();
  }
  function drawDeer(ctx, x, ground, frame, jumpY, trip, scale, rival) {
    if (x < -150 || x > W + 150) return;
    const frames = ['run1', 'run2', 'run3', 'run4'];
    const img = assets[trip ? 'trip' : jumpY > 0.05 ? 'jump' : frames[Math.floor(frame) % 4]];
    const h = 120 * scale, y = ground - jumpY * PX_PER_M * 3.2;
    ctx.save();
    ctx.fillStyle = 'rgba(10,10,30,.3)'; ctx.beginPath(); ctx.ellipse(x, ground, 50 * scale * (1 - jumpY * 0.15), 7 * scale, 0, 0, 6.29); ctx.fill();
    if (rival) { ctx.globalAlpha = 0.85; ctx.filter = 'saturate(0.55) brightness(0.88)'; }
    if (img) { const w = h * img.width / img.height; ctx.drawImage(img, x - w / 2, y - h + 6, w, h); }
    else { ctx.fillStyle = rival ? '#8a5a3a' : '#a0663e'; ctx.fillRect(x - 40 * scale, y - 70 * scale, 80 * scale, 40 * scale); }
    ctx.restore();
  }

  function place() { return 1 + rivals.filter(r => r.d > me.d).length; }
  return {
    reset, update, render, pointerDown, pointerUp,
    liveShots: () => false,
    stats: () => ({ score, made: clears, thrown: taps, place: place(), finished, clears, hurdles: HURDLES.filter(h => h <= me.d + 0.5).length, buzzer: 0 }),
  };
}
