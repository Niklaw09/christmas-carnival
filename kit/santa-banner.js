// Santa flies across a game's sky towing a banner with one of High Point's services.
// Usage: const sb = makeSantaBanner({ y: 190, every: 8 }); sb.update(dt, playing); sb.draw(ctx, W);
import { makeFlag } from './flag-banner.js?v=20261128131948';
import { SERVICES } from './services.js?v=20261128131948';
const santaImg = new Image(); santaImg.src = new URL('../games/chimney/art/santa.webp', import.meta.url).href;

export function makeSantaBanner({ y = 190, every = 8, dur = 5.2, w = 230, first = 2 } = {}) {
  let t = 0, next = first, fly = null, idx = Math.floor(Math.random() * SERVICES.length), lastT = 0; const flag = makeFlag();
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
      const bw = 250;                       // banner width (stage px)
      const total = w + 50 + bw;
      const x = -bw - 50 + fly.u * (W + total);                 // left edge of the sleigh
      const yy = y - fly.u * 30 + Math.sin(fly.u * Math.PI * 4) * 6;
      ctx.globalAlpha = Math.min(1, fly.u * 8, (1 - fly.u) * 8) * 0.95;
      ctx.translate(x + w / 2, yy + h / 2); ctx.rotate(-0.08); ctx.drawImage(santaImg, -w / 2, -h / 2, w, h); ctx.rotate(0.08); ctx.translate(-(x + w / 2), -(yy + h / 2));
      const dt = Math.min(0.05, Math.max(0, t - lastT)); lastT = t;
      flag.draw(ctx, x + w * 0.06, yy + h * 0.62, S, dt, { width: 250, rope: 45, tap: false });
      ctx.restore();
    },
  };
}
