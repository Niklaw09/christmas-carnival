// The chimney sweep: walks in, scrubs the chimney, gives a thumbs-up and walks off, all in about 4 seconds,
// before every round of Chimney Challenge. Says one of his lines (no repeats until all are used).
import { Voice } from './audio.js?v=20261128142348';
import { drawBubble } from './scenery.js?v=20261128142348';
import { sponsorFor } from './sponsors.js?v=20261128142348';

const LINES = ['Let me get that real quick!', 'Can’t send Santa down THAT!', 'Just a little Christmas cleanup!', 'Hang on! Professional coming through!', 'Santa’s gonna thank me later!',
  'Good grief, when was this last cleaned?', 'A little soot never hurt anybody!', 'One quick sweep and you’re good!', 'There we go! Santa approved!'];
// sprite frames: size, feet row, and where the (removed) chimney rim sat in that frame
const F = { 1: { w: 301, h: 353, feet: 351 }, 2: { w: 439, h: 345, feet: 343, rim: [215, 179] }, 4: { w: 392, h: 350, feet: 347, rim: [167, 184] },
  5: { w: 394, h: 345, feet: 344, rim: [167, 171] }, 6: { w: 428, h: 350, feet: 349, rim: [207, 179] }, 7: { w: 473, h: 351, feet: 350, rim: [257, 168] }, 8: { w: 341, h: 356, feet: 350 } };
export const SWEEP_TIME = 4.2;
const base = new URL('../games/chimney/art/sweep/', import.meta.url).href;
const imgs = {}; for (const k in F) { const i = new Image(); i.src = `${base}s${k}.png`; imgs[k] = i; }
const clip = (i) => new URL(`./voice/sweep_${i + 1}.mp3?v=2`, import.meta.url).href;
let bag = [];
const SKIP = [6];   // lines taken out of rotation ('A little soot never hurt anybody!')

// rimX, rimY: left edge / top of the game's chimney rim (stage px); s: sprite scale
export function makeSweep({ rimX = 150, rimY = 500, s = 0.7 } = {}) {
  let t = 0, line = 0, said = false;
  const feetY = rimY + (F[2].feet - F[2].rim[1]) * s;
  const standX = rimX - (F[2].rim[0] - 120) * s;              // where his feet stand while working
  return {
    start() { t = 0; said = false; if (!bag.length) bag = [...LINES.keys()].filter(i => !SKIP.includes(i)).sort(() => Math.random() - 0.5); line = bag.pop(); Voice.preload([clip(line)]); },
    update(dt) {
      t += dt;
      if (!said && t > 0.55) { said = true; Voice.say(clip(line), true); }
    },
    draw(ctx) {
      if (t >= SWEEP_TIME) return;
      let k, x, mirror = false, bob = 0;
      if (t < 0.9) { k = 1; const u = t / 0.9; x = -170 + (standX + 10 + 170) * (1 - (1 - u) * (1 - u)); bob = Math.abs(Math.sin(t * 14)) * 5; }
      else if (t < 1.2) k = 2;
      else if (t < 2.7) k = [4, 5, 6][Math.floor((t - 1.2) / 0.17) % 3];
      else if (t < 3.3) k = 7;
      else { k = 1; mirror = true; const u = (t - 3.3) / 0.9; x = standX + 10 - (standX + 220) * u * u; bob = Math.abs(Math.sin(t * 14)) * 5; }
      const f = F[k], img = imgs[k]; if (!img.complete || !img.naturalWidth) return;
      const w = f.w * s, h = f.h * s;
      let left, top = feetY - f.feet * s - bob;
      if (f.rim) left = rimX - f.rim[0] * s;                    // line his hands up with the real chimney rim
      else left = x - 120 * s;
      ctx.save();
      if (mirror) { ctx.translate(left + w / 2, 0); ctx.scale(-1, 1); ctx.translate(-(left + w / 2), 0); }
      ctx.drawImage(img, left, top, w, h); ctx.restore();
      // speech bubble while he talks
      if (said && t < 3.3) drawBubble(ctx, Math.max(150, standX + 60), feetY - 330 * s - 6, LINES[line], Math.min(1, (t - 0.55) * 4), { size: 14, maxW: 190 });
      // configurable business credit (off until a local business approves; see kit/sponsors.js)
      const sp = sponsorFor('chimney');
      if (sp.active && sp.name && t > 1.0 && t < 3.6) {
        ctx.save(); ctx.globalAlpha = Math.min(1, (t - 1.0) * 4, (3.6 - t) * 4); ctx.fillStyle = 'rgba(20,14,40,.78)';
        ctx.beginPath(); ctx.roundRect(70, feetY + 8, 400, 34, 17); ctx.fill();
        ctx.fillStyle = '#ffe08a'; ctx.font = '800 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`Chimney swept by ${sp.name}`, 270, feetY + 25); ctx.restore();
      }
    },
    get busy() { return t < SWEEP_TIME; },
  };
}
