// SANTA'S GOLDEN WHEEL — the Christmas Eve finale.
// The wheel spins at a steady speed; TAP to stop it under the pointer and bank that value.
// Stopping is instant and predictable (no luck), and each new spin runs at a set speed/direction.
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, drawSign, drawHiddenCamera } from '../../kit/scenery.js?v=20261128104150';

const C = { x: 258, y: 497, r: 172 };
const VALUES = [1, 3, 2, 5, 1, 2, 20, 2, 1, 3, 2, 5, 1, 3, 2, 10];   // 20 = the narrow gold wedge
const WEIGHT = VALUES.map(v => (v === 20 ? 0.45 : v === 10 ? 0.75 : 1)); // wedge widths
const TOTAL = WEIGHT.reduce((a, b) => a + b, 0);
const SPINS = [2.2, -2.6, 3.0, -3.3, 3.6, -3.9, 4.2, -4.4, 4.6, -4.8, 5.0, -5.2]; // rad/s per spin
const COLS = { 1: '#2f8f4e', 2: '#c8102e', 3: '#1f5fb8', 5: '#7a1fa8', 10: '#e07a12', 20: '#f6c453' };

export default {
  id: 'wheel',
  base: new URL('./', import.meta.url).href,
  title: "Santa's Golden Wheel",
  howTo: 'The wheel never stops on its own. <b>Tap to stop it</b> and bank the value under the pointer. Each spin gets faster. Can you hit the <b>golden 20</b>?',
  duration: 20, overtime: 0.8, music: { song: 'joyWorld', inst: 'organ' },
  scoreLabel: 'WHEEL POINTS',
  statLine: (s) => `${s.thrown} stops${s.gold ? ` · ${s.gold}× GOLDEN 20!` : ''}`,
  assets: { background: 'art/background.webp', santa: 'art/santa.webp', mrs: 'art/mrs.webp' },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W;
  const snow = makeSnow(W, [60, 30, 8]); const fx = makeFx();
  let t = 0, angle, mode, spinNo, v, stopT, from, to, score, stops, gold, tapped = false, lastTick;
  const wedges = []; { let a = 0; VALUES.forEach((val, i) => { const w = WEIGHT[i] / TOTAL * Math.PI * 2; wedges.push({ val, a0: a, a1: a + w }); a += w; }); }

  function reset() { angle = 0; mode = 'spin'; spinNo = 0; v = SPINS[0]; score = 0; stops = 0; gold = 0; lastTick = 0; fx.clear(); }
  reset();
  // value under the pointer (top of the wheel)
  function under(a) {
    let p = (-Math.PI / 2 - a) % (Math.PI * 2); if (p < 0) p += Math.PI * 2;
    return wedges.find(w => p >= w.a0 && p < w.a1) || wedges[0];
  }

  function pointerDown() {
    tapped = true;
    if (mode !== 'spin') return;
    mode = 'stop'; stopT = 0; from = angle; to = angle + v * 0.12; // short, fixed brake distance
    stops++; sound.play('click');
  }

  function update(dt, state) {
    t += dt; snow.update(dt, t, 1000); fx.update(dt);
    if (mode === 'spin' && state !== 'results' && state !== 'intro') angle += v * dt;
    else if (mode === 'stop') {
      stopT += dt; const u = Math.min(1, stopT / 0.24); angle = from + (to - from) * (1 - (1 - u) * (1 - u));
      if (u >= 1) {
        const w = under(angle); score += w.val; if (w.val === 20) gold++;
        if (w.val >= 10) { sound.play('best'); fx.confetti(C.x, C.y - C.r, 60); }
        else sound.play('score', Math.min(8, w.val));
        fx.text(w.val === 20 ? 'GOLDEN 20!' : '+' + w.val, C.x, C.y - C.r - 50, { size: w.val >= 10 ? 46 : 38 });
        if (w.val === 20) fx.text('Under Contract!', C.x, C.y + C.r + 40, { size: 26, color: '#bff3ff', life: 1.2 });
        mode = 'pause'; stopT = 0;
      }
    } else if (mode === 'pause') {
      stopT += dt;
      if (stopT > 0.45) { spinNo++; v = SPINS[spinNo % SPINS.length]; mode = 'spin'; }
    }
    // pointer clicks as pegs pass
    const tick = Math.floor(angle / (Math.PI * 2 / 32));
    if (tick !== lastTick) { lastTick = tick; if (mode !== 'pause') sound.play('tick'); }
  }

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 108, w: 210 });
    // the certificate in Santa's office
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#5a2a0a';
    ctx.font = '13px Rye, Georgia, serif'; ctx.fillText("NORTH POLE'S", 451, 182); ctx.font = '22px Rye, Georgia, serif'; ctx.fillText('#1 AGENT', 451, 208);
    ctx.font = 'italic 700 11px Nunito, sans-serif'; ctx.fillText('347 Years Running', 451, 228); ctx.restore();
    // Santa (agent) and Mrs. Claus (transaction coordinator) flank the wheel
    if (assets.santa) { const h = 250, w = h * assets.santa.width / assets.santa.height; ctx.drawImage(assets.santa, W - w + 20, 905 - h, w, h); }
    drawSign(ctx, 404, 664, ['Ask Me About', 'Your Home\u2019s Value!'], { w: 170, size: 15, post: false, rot: 0.04 });
    drawHiddenCamera(ctx, assets, 52, 300, 20);
    if (assets.mrs) { const h = 225, w = h * assets.mrs.width / assets.mrs.height; ctx.drawImage(assets.mrs, -10, 905 - h, w, h); }
    drawWheel(ctx);
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !tapped)) drawHint(ctx, t, C.x, C.y, 'TAP TO STOP THE WHEEL', 'tap');
    snow.draw(ctx, [0, 1]);
    ctx.restore();
  }

  function drawWheel(ctx) {
    ctx.save();
    // glow + rim
    const g = ctx.createRadialGradient(C.x, C.y, C.r * 0.6, C.x, C.y, C.r * 1.35);
    g.addColorStop(0, 'rgba(255,210,110,.45)'); g.addColorStop(1, 'rgba(255,210,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C.x, C.y, C.r * 1.35, 0, 6.29); ctx.fill();
    ctx.translate(C.x, C.y); ctx.rotate(angle);
    for (const w of wedges) {
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, C.r, w.a0, w.a1); ctx.closePath();
      const col = COLS[w.val];
      const gr = ctx.createRadialGradient(0, 0, 10, 0, 0, C.r); gr.addColorStop(0, shade(col, 40)); gr.addColorStop(1, col);
      ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = '#f6d48a'; ctx.lineWidth = 3; ctx.stroke();
      // label
      const mid = (w.a0 + w.a1) / 2;
      ctx.save(); ctx.rotate(mid); ctx.translate(C.r * 0.72, 0); ctx.rotate(Math.PI / 2);
      ctx.fillStyle = w.val === 20 ? '#5a3a05' : '#fff'; ctx.font = `${w.val >= 10 ? 22 : 26}px "Press Start 2P", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 4; ctx.fillText(String(w.val), 0, 0);
      ctx.restore();
    }
    // bulbs on the rim
    ctx.lineWidth = 14; ctx.strokeStyle = '#b8862a'; ctx.beginPath(); ctx.arc(0, 0, C.r + 7, 0, 6.29); ctx.stroke();
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2, on = 0.5 + 0.5 * Math.sin(t * 6 + i * 0.9);
      ctx.fillStyle = `rgba(255,${200 + 55 * on | 0},${120 + 100 * on | 0},${0.6 + 0.4 * on})`; ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = 8 * on;
      ctx.beginPath(); ctx.arc(Math.cos(a) * (C.r + 7), Math.sin(a) * (C.r + 7), 4, 0, 6.29); ctx.fill();
    }
    ctx.shadowBlur = 0;
    // hub
    ctx.fillStyle = '#f6c453'; ctx.beginPath(); ctx.arc(0, 0, 34, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 6.29); ctx.fill();
    ctx.restore();
    // pointer
    ctx.save(); ctx.translate(C.x, C.y - C.r - 16);
    ctx.fillStyle = '#c8102e'; ctx.strokeStyle = '#f6d48a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-18, -22); ctx.lineTo(18, -22); ctx.lineTo(0, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16), r = Math.min(255, (n >> 16) + amt), g = Math.min(255, ((n >> 8) & 255) + amt), b = Math.min(255, (n & 255) + amt);
    return `rgb(${r},${g},${b})`;
  }

  return {
    reset, update, render, pointerDown,
    liveShots: () => mode === 'stop',
    stats: () => ({ score, made: stops, thrown: stops, gold, buzzer: 0 }),
  };
}
