// Shared scenery used by every carnival game:
//  - the High Point Perspective sign (twinkling lights + Santa hat)
//  - layered snowfall
//  - cover-fit background drawing
//  - seeded random numbers so every player gets the same pattern (fair for prizes)

export function rng(seed = 12345) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Draw an image to cover the stage; returns the transform used (for placing things on the art)
export function drawCover(ctx, img, W, H, designH = 960) {
  const s = Math.max(W / img.width, Math.max(designH, H) / img.height);
  const w = img.width * s, h = img.height * s;
  const T = { s, ox: (W - w) / 2, oy: (H - h) / 2 };
  ctx.drawImage(img, T.ox, T.oy, w, h);
  return T;
}

// ---------- logo sign ----------
// Logo art: white HIGHPOINT/PERSPECTIVE with blue aperture "O" (kit/art/logo.webp)
const AP = { x: 0.648, top: 0.0, w: 0.141 };
export function drawLogoSign(ctx, assets, t, { cx = 270, cy = 112, w = 250, hat = true, lights = true, alpha = 1 } = {}) {
  const img = assets.logo; if (!img) return;
  const h = w * img.height / img.width, x0 = cx - w / 2, y0 = cy - h / 2;
  ctx.save(); ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, w * 0.62);
  g.addColorStop(0, 'rgba(20,16,50,.55)'); g.addColorStop(1, 'rgba(20,16,50,0)');
  ctx.fillStyle = g; ctx.fillRect(x0 - 40, y0 - 50, w + 80, h + 100);
  ctx.save(); ctx.shadowColor = 'rgba(255,225,160,.55)'; ctx.shadowBlur = 10;
  ctx.drawImage(img, x0, y0, w, h); ctx.restore();
  if (lights) {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80, px = x0 - 8 + u * (w + 16);
      const py = cy + Math.sin(u * Math.PI * 3.5 + 0.6) * (h * 0.62) + Math.sin(t * 1.3 + u * 4) * 1.2;
      pts.push([px, py, Math.cos(u * Math.PI * 3.5 + 0.6)]);
    }
    ctx.strokeStyle = '#14301b'; ctx.lineWidth = 1.6; ctx.beginPath();
    pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke();
    const cols = ['#ff3b4e', '#ffd45c', '#3fe07a', '#5cb8ff'];
    for (let i = 2; i < pts.length; i += 4) {
      const [px, py, depth] = pts[i], k = i / 4 | 0;
      // blinking: two alternating sets of bulbs, plus a quick sparkle now and then
      const on = (Math.floor(t * 2.2) + k) % 2 === 0 || (Math.floor(t * 7 + k * 3.7) % 23 === 0);
      ctx.save(); ctx.globalAlpha = alpha * (depth < -0.2 ? 0.45 : 1) * (on ? 1 : 0.32);
      ctx.fillStyle = cols[k % 4]; ctx.shadowColor = cols[k % 4]; ctx.shadowBlur = on ? 14 * w / 250 : 0;
      ctx.translate(px, py); ctx.rotate(Math.sin(k) * 0.4);
      ctx.beginPath(); ctx.ellipse(0, 3, 2.6 * w / 250, 4 * w / 250, 0, 0, 6.29); ctx.fill();
      ctx.restore();
    }
  }
  if (hat && assets.hat) {
    const ax = x0 + AP.x * w, aw = AP.w * w, top = y0 + AP.top * h, hatW = aw * 1.75;
    const hh = hatW * assets.hat.height / assets.hat.width;
    ctx.save(); ctx.translate(ax + aw * 0.08, top + aw * 0.12); ctx.rotate(0.18 + Math.sin(t * 1.6) * 0.03);
    ctx.drawImage(assets.hat, -hatW / 2, -hh * 0.9, hatW, hh); ctx.restore();
  }
  ctx.restore();
}

// ---------- snow ----------
export function makeSnow(W, counts = [90, 45, 12]) {
  const flakes = [];
  const make = (anyY, layer) => {
    const L = [[0.6, 1.4, 14, 26, 0.45], [1.4, 2.6, 30, 55, 0.75], [3.2, 5.5, 70, 110, 0.9]][layer];
    return { layer, x: Math.random() * W, y: anyY ? Math.random() * 1240 : -20, r: L[0] + Math.random() * (L[1] - L[0]),
      v: L[2] + Math.random() * (L[3] - L[2]), w: Math.random() * 6.28, a: L[4] * (0.6 + Math.random() * 0.4), star: layer === 2 && Math.random() < 0.5, rot: Math.random() * 6.28 };
  };
  counts.forEach((n, layer) => { for (let i = 0; i < n; i++) flakes.push(make(true, layer)); });
  return {
    update(dt, t, H) {
      const wind = Math.sin(t * 0.25) * 10;
      for (const f of flakes) {
        f.y += f.v * dt; f.x += (Math.sin(t * 0.9 + f.w) * (6 + f.layer * 8) + wind * (f.layer + 1) * 0.5) * dt; f.rot += dt * 0.6;
        if (f.y > H + 20) Object.assign(f, make(false, f.layer));
        if (f.x < -20) f.x += W + 40; else if (f.x > W + 20) f.x -= W + 40;
      }
    },
    draw(ctx, layers = [0, 1, 2]) {
      ctx.save(); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
      for (const f of flakes) {
        if (!layers.includes(f.layer)) continue;
        ctx.globalAlpha = f.a;
        if (f.star) {
          ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.lineWidth = 1.3; ctx.beginPath();
          for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(-Math.cos(a) * f.r * 1.6, -Math.sin(a) * f.r * 1.6); ctx.lineTo(Math.cos(a) * f.r * 1.6, Math.sin(a) * f.r * 1.6); }
          ctx.stroke(); ctx.restore();
        } else if (f.layer === 2) {
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.28); ctx.fill(); ctx.fillStyle = '#fff';
        } else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.28); ctx.fill(); }
      }
      ctx.restore();
    },
  };
}

// ---------- shared effects ----------
export function makeFx() {
  let list = [], texts = [];
  return {
    burst(x, y, n = 26, cols = ['#ffd66b', '#fff4c2', '#ff5d73', '#7be495', '#ffffff']) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = 120 + Math.random() * 300;
        list.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 520, drag: 0.985, t: 0, life: 0.6 + Math.random() * 0.5, c: cols[i % cols.length], r: 2 + Math.random() * 3 });
      }
    },
    puff(x, y, n = 8, c = '#ffffff', life = 0.7) {
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 30 + Math.random() * 90; list.push({ kind: 'dot', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: 120, drag: 0.95, t: 0, life, c, r: 3 + Math.random() * 4 }); }
    },
    confetti(x, y, n = 30) {
      const cols = ['#ff3b4e', '#ffd45c', '#3fe07a', '#5cb8ff', '#ffffff'];
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 80 + Math.random() * 260; list.push({ kind: 'conf', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 380, drag: 0.97, t: 0, life: 1.2 + Math.random() * 0.6, c: cols[i % 5], r: 3 + Math.random() * 3, rot: Math.random() * 6 }); }
    },
    text(text, x, y, { size = 44, color = '#ffe08a', life = 0.9 } = {}) { texts.push({ text, x, y, size, color, life, t: 0 }); },
    add(p) { list.push(p); },
    update(dt) {
      for (const f of list) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; f.vx *= f.drag || 1; if (f.rot !== undefined) f.rot += dt * 8; }
      list = list.filter(f => f.t < f.life);
      for (const t of texts) t.t += dt;
      texts = texts.filter(t => t.t < t.life);
    },
    draw(ctx) {
      for (const f of list) {
        const k = 1 - f.t / f.life;
        ctx.globalAlpha = Math.max(0, k); ctx.fillStyle = f.c;
        if (f.kind === 'spark') {
          ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.t * 8); const r = f.r * (0.6 + k);
          ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.35 : r * 1.6; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.fill(); ctx.restore();
        } else if (f.kind === 'conf') {
          ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.fillRect(-f.r, -f.r * 0.4, f.r * 2, f.r * 0.8); ctx.restore();
        } else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r * k + 1, 0, 6.28); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      for (const t of texts) {
        const k = t.t / t.life, a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3, sc = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - Math.min(0.2, k - 0.15);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(t.x, t.y - k * 50); ctx.scale(sc, sc);
        ctx.font = `${t.size}px Rye, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 6; ctx.strokeStyle = '#5a0613'; ctx.strokeText(t.text, 0, 0);
        ctx.fillStyle = t.color; ctx.shadowColor = 'rgba(255,200,90,.9)'; ctx.shadowBlur = 12; ctx.fillText(t.text, 0, 0);
        ctx.restore();
      }
    },
    clear() { list = []; texts = []; },
  };
}

// Common hint: animated chevrons + caption
export function drawHint(ctx, t, x, y, text, dir = 'up') {
  const p = (t % 1.4) / 1.4, a = Math.sin(p * Math.PI);
  ctx.save(); ctx.globalAlpha = a * 0.9; ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(255,210,120,.9)'; ctx.shadowBlur = 14;
  if (dir === 'up') {
    const yy0 = y + 40 - p * 200;
    for (let i = 0; i < 3; i++) { const yy = yy0 + i * 26; ctx.beginPath(); ctx.moveTo(x - 22, yy + 14); ctx.lineTo(x, yy); ctx.lineTo(x + 22, yy + 14); ctx.stroke(); }
  } else if (dir === 'tap') {
    ctx.beginPath(); ctx.arc(x, y, 18 + p * 30, 0, 6.29); ctx.stroke();
  }
  ctx.restore();
  ctx.save(); ctx.font = '800 22px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 6; ctx.fillText(text, x, y + (dir === 'up' ? 120 : 70)); ctx.restore();
}

// World transform: games are designed on a 540×960 stage. Taller phones zoom the whole
// scene (background + objects together) so nothing drifts; sides crop slightly.
export function world(view) {
  const k = Math.max(1, view.H / 960), cx = view.W / 2;
  return {
    k,
    apply(ctx) { ctx.translate(cx, view.H / 2); ctx.scale(k, k); ctx.translate(-cx, -480); },
    pt(p) { return { ...p, x: (p.x - cx) / k + cx, y: (p.y - view.H / 2) / k + 480 }; },
  };
}

// ---------- real-estate humor layer (decoration only — never affects scoring) ----------
// Hand-painted wooden sign with text drawn in code
export function drawSign(ctx, x, y, lines, { w = 150, size = 13, rot = 0, post = true, color = '#5a2a0a', bg = '#e9cf98' } = {}) {
  lines = [].concat(lines);
  const h = 14 + lines.length * (size + 4);
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  if (post) { ctx.fillStyle = '#6b4423'; ctx.fillRect(-4, h / 2 - 2, 8, 34); }
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.roundRect(-w / 2 + 2, -h / 2 + 3, w, h, 6); ctx.fill();
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, bg); g.addColorStop(1, '#c9a464');
  ctx.fillStyle = g; ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-w * 0.2, -h / 2, w * 0.22, 4, 0, 0, 6.29); ctx.ellipse(w * 0.22, -h / 2 + 1, w * 0.18, 3.5, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => { ctx.font = `${i === 0 ? 700 : 600} ${i === 0 ? size : size - 2}px ${i === 0 ? 'Rye, Georgia, serif' : 'Nunito, sans-serif'}`; ctx.fillText(l, 0, -h / 2 + 10 + (size + 4) * (i + 0.5)); });
  ctx.restore();
}
// Comic speech bubble pointing down at (x, y)
export function drawBubble(ctx, x, y, text, a = 1, { size = 15, maxW = 190 } = {}) {
  ctx.save(); ctx.globalAlpha = a; ctx.font = `800 ${size}px Nunito, sans-serif`;
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  lines.push(cur);
  const bw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 22, bh = lines.length * (size + 3) + 14;
  const bx = Math.max(6, Math.min(540 - bw - 6, x - bw / 2)), by = y - bh - 12;
  ctx.fillStyle = '#fffdf5'; ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 12); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 8, by + bh - 1); ctx.lineTo(x, y - 2); ctx.lineTo(x + 8, by + bh - 1); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 8, by + bh); ctx.lineTo(x, y - 2); ctx.lineTo(x + 8, by + bh); ctx.stroke();
  ctx.fillStyle = '#2a1a12'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, by + 8 + i * (size + 3)));
  ctx.restore();
}
// Draw a recurring character / prop by height, anchored at its feet
export function drawProp(ctx, img, x, y, h, { flip = false, alpha = 1, rot = 0 } = {}) {
  if (!img) return;
  const w = h * img.width / img.height;
  x = Math.max(40 + w / 2, Math.min(500 - w / 2, x));   // keep clear of the edges tall phones crop
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(rot); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore();
}
// The Overpriced Shed: same shed, higher asking price every day of the carnival
const SHED = {
  chimney: ['$249,000', 'Charming Starter Home'], snowball: ['$269,000', 'Cozy & Efficient'], ringtoss: ['$289,000', 'Waterfront Adjacent'], duckpond: ['$349,000', 'Bring Your Elves'], whack: ['$399,000', 'Rustic Retreat'], claw: ['$219,000', 'Lane Access'], bowling: ['$449,000', 'Market Is Hot'], junk: ['$189,000', 'Garage Included (Junk Not)'], balloon: ['$599,000', 'Priced to Sell… Eventually'], fishing: ['$699,000', 'Lake Rights (Ice Only)'], race: ['$899,000', 'Luxury Minimalist Living'], wheel: ['$1,250,000', 'Seller Knows What They Have'],
  newclient: ['$1,250,000', 'Seller Knows What They Have'],
};
export function drawShed(ctx, assets, id, x, y, h = 70) {
  h *= 2.7; x = Math.max(105, Math.min(435, x));
  drawProp(ctx, assets.h_shed, x, y, h);
  const [price, tag] = SHED[id] || SHED.snowball;
  drawSign(ctx, Math.max(130, Math.min(410, x)), y - h - 6, [price, tag], { w: 170, size: 15, post: false, rot: -0.04 });
}
// Small High Point camera hidden somewhere in each scene
export function drawHiddenCamera(ctx, assets, x, y, h = 26) { drawProp(ctx, assets.h_camera, x, y, h, { alpha: 0.95 }); }
// Pick an occasional joke: returns one line about 1 time in `every`, otherwise null
export function maybe(lines, every = 3) { return Math.random() < 1 / every ? lines[Math.floor(Math.random() * lines.length)] : null; }
