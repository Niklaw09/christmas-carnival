// Santa flies across a game's sky towing a banner with one of High Point's services.
// Usage: const sb = makeSantaBanner({ y: 190, every: 8 }); sb.update(dt, playing); sb.draw(ctx, W);
import { SERVICES } from './services.js?v=20261128105802';
const santaImg = new Image(); santaImg.src = new URL('../games/chimney/art/santa.webp', import.meta.url).href;

export function makeSantaBanner({ y = 190, every = 8, dur = 5.2, w = 230, first = 2 } = {}) {
  let t = 0, next = first, fly = null, idx = Math.floor(Math.random() * SERVICES.length);
  return {
    reset() { t = 0; next = first; fly = null; },
    update(dt, playing) {
      t += dt;
      if (fly) { fly.u += dt / dur; if (fly.u >= 1) fly = null; }
      else if (playing) { next -= dt; if (next <= 0) { next = every; idx = (idx + 1) % SERVICES.length; fly = { u: 0, s: SERVICES[idx] }; } }
    },
    draw(ctx, W) {
      if (!fly || !santaImg.naturalWidth) return;
      const S = fly.s, h = w * santaImg.naturalHeight / santaImg.naturalWidth;
      ctx.save();
      ctx.font = '800 21px Nunito, sans-serif'; const w1 = ctx.measureText(S.title).width;
      ctx.font = '700 15px Nunito, sans-serif'; const w2 = ctx.measureText(S.joke).width;
      const bw = Math.max(w1, w2) + 30, bh = 52;
      const total = w + 50 + bw;
      const x = -bw - 50 + fly.u * (W + total);                 // left edge of the sleigh
      const yy = y - fly.u * 30 + Math.sin(fly.u * Math.PI * 4) * 6;
      ctx.globalAlpha = Math.min(1, fly.u * 8, (1 - fly.u) * 8) * 0.95;
      ctx.translate(x + w / 2, yy + h / 2); ctx.rotate(-0.08); ctx.drawImage(santaImg, -w / 2, -h / 2, w, h); ctx.rotate(0.08); ctx.translate(-(x + w / 2), -(yy + h / 2));
      const sx = x + w * 0.06, sy = yy + h * 0.62, bx = sx - 45 - bw, by = sy - bh / 2 + 8 + Math.sin(t * 3) * 3;
      ctx.strokeStyle = 'rgba(255,240,210,.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx - 22, sy + 10, bx + bw, by + 9); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx - 22, sy + 14, bx + bw, by + bh - 9); ctx.stroke();
      ctx.shadowColor = 'rgba(20,10,50,.45)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#fff6e3'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 9); ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#c8102e'; ctx.lineWidth = 3; ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#b3121f'; ctx.font = '800 21px Nunito, sans-serif'; ctx.fillText(S.title, bx + bw / 2, by + 19);
      ctx.fillStyle = '#4a2410'; ctx.font = '700 15px Nunito, sans-serif'; ctx.fillText(S.joke, bx + bw / 2, by + 38);
      ctx.restore();
    },
  };
}
