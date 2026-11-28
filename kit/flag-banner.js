// Santa's towed banner, "starry night" style: navy cloth that ripples like a flag,
// twinkling stars on it, glowing gold lettering, and a sparkle trail behind.
// const flag = makeFlag(); each frame: flag.draw(ctx, hitchX, hitchY, service, dt, { width }) → bounding box
const faces = new Map();
function face(S, tap = true) {
  const key = S.title + (tap ? '|tap' : ''); if (faces.has(key)) return faces.get(key);
  const w = 520, h = 120, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b2a6b'); g.addColorStop(1, '#0d1440'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(246,196,83,.9)'; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, h - 12);
  // a sprinkle of tiny painted stars on the cloth
  for (let i = 0; i < 26; i++) { const sx = (i * 197) % (w - 30) + 15, sy = (i * 71) % (h - 24) + 12; x.fillStyle = `rgba(255,255,255,${0.25 + (i % 3) * 0.15})`; x.beginPath(); x.arc(sx, sy, 1 + (i % 2), 0, 7); x.fill(); }
  x.textAlign = 'center'; x.shadowColor = 'rgba(246,196,83,.9)';
  let size = 44; x.font = `900 ${size}px Georgia, serif`; while (x.measureText(S.title).width > w - 40 && size > 26) { size -= 2; x.font = `900 ${size}px Georgia, serif`; }
  x.shadowBlur = 14; x.fillStyle = '#ffe08a'; x.fillText(S.title, w / 2, 58);
  x.shadowBlur = 6; x.fillStyle = '#fff4d6'; x.font = '700 24px system-ui, -apple-system, sans-serif'; x.fillText(tap ? S.joke + '  · tap to book ▸' : S.joke, w / 2, 94);
  faces.set(key, c); return c;
}
function star(ctx, x, y, r, a) {
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(0, 0, r, 0); ctx.quadraticCurveTo(0, 0, 0, r); ctx.quadraticCurveTo(0, 0, -r, 0); ctx.quadraticCurveTo(0, 0, 0, -r); ctx.fill(); ctx.restore();
}
export function makeFlag() {
  let t = 0, trail = [];
  const glints = Array.from({ length: 22 }, (_, i) => ({ u: ((i * 37) % 100) / 100, v: ((i * 53) % 100) / 100, sp: 2 + (i % 4), ph: i * 1.3 }));
  return {
    reset() { trail = []; },
    // hitch = the back of the sleigh; the banner streams out behind it (to the left)
    draw(ctx, hx, hy, S, dt, { width = 360, rope = 70, tap = true } = {}) {
      t += dt;
      const F = face(S, tap), FW = width, FH = FW * F.height / F.width, N = 48, strip = FW / N, bx0 = hx - rope - FW, phase = t * 3.2;
      const k2 = FW / 360;          // scale wave and sparkles with the banner size
      const yAt = (k) => { const along = (N - k) / N; return hy - FH / 2 + (Math.sin(phase - k * 0.17) * (3 + 8 * along) + along * 8) * k2; };
      ctx.save();
      ctx.strokeStyle = 'rgba(255,240,210,.85)'; ctx.lineWidth = 2 * k2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx - rope * .5, hy + 14 * k2, bx0 + FW, yAt(N) + 6 * k2);
      ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx - rope * .5, hy + 20 * k2, bx0 + FW, yAt(N) + FH - 6 * k2); ctx.stroke();
      let top = Infinity, bot = -Infinity;
      for (let k = 0; k < N; k++) {
        const x = bx0 + k * strip, y = yAt(k), slope = yAt(k + 1) - y; top = Math.min(top, y); bot = Math.max(bot, y + FH);
        ctx.drawImage(F, k * F.width / N, 0, F.width / N + 1, F.height, x, y, strip + 1, FH);
        ctx.fillStyle = slope > 0 ? `rgba(0,0,30,${Math.min(.28, slope / k2 * .03)})` : `rgba(255,255,255,${Math.min(.18, -slope / k2 * .02)})`;
        ctx.fillRect(x, y, strip + 1, FH);
      }
      for (const g of glints) { const k = Math.floor(g.u * N), a = Math.max(0, Math.sin(t * g.sp + g.ph)); star(ctx, bx0 + g.u * FW, yAt(k) + 8 * k2 + g.v * (FH - 16 * k2), (3 + a * 3) * k2, a * .9); }
      for (let i = 0; i < 2; i++) trail.push({ x: bx0 + (Math.random() * 30 - 10) * k2, y: yAt(0) + Math.random() * FH, vx: (-40 + Math.random() * 30) * k2, vy: (10 + Math.random() * 40) * k2, life: .8 + Math.random() * .8, age: 0 });
      trail = trail.filter(p => (p.age += dt) < p.life);
      for (const p of trail) { p.x += p.vx * dt; p.y += p.vy * dt; star(ctx, p.x, p.y, (2.5 + 2 * (1 - p.age / p.life)) * k2, 1 - p.age / p.life); }
      ctx.restore();
      return { x: bx0, y: top, w: FW, h: bot - top };
    },
  };
}
