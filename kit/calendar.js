// Animated calendar poster (booth art): snow falls behind the booths, the Ferris wheel
// turns, lights twinkle, the High Point sign wears its Santa hat and lights, and Santa's
// sleigh flies over every 30 seconds. Booths are real buttons that wiggle.
import { ART, WHEEL, LOGO, TITLE, BOOTHS, SIGN, SIGN2, LEAD, RADIO, EDGE, LIGHTS } from './calendar-data.js?v=20261128113832';
import { drawLogoSign } from './scenery.js?v=20261128113832';

const SANTA_EVERY = 24, SANTA_DUR = 7.5;   // slower flight so the towed banner can be read
export const pct = (v, total) => (v / total * 100) + '%';
export { BOOTHS, SIGN, SIGN2, LEAD, RADIO, EDGE, ART };

import { SERVICES, BOOK_URL } from './services.js?v=20261128113832';
export function animatePoster(poster) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  poster.style.backgroundImage = 'url(kit/art/cal/base.webp)';
  poster.style.aspectRatio = `${ART.w} / ${ART.h}`;
  const back = mkCanvas(1), front = mkCanvas(5), sky = mkCanvas(8);   // sky: Santa + his banner fly over everything
  poster.prepend(back); poster.appendChild(front);
  // the title sign sits above the dusk tint so it pops, with its own glow
  const title = document.createElement('img');
  title.src = 'kit/art/cal/title.webp'; title.alt = ''; title.className = 'titlesign';
  Object.assign(title.style, { left: pct(TITLE.x, ART.w), top: pct(TITLE.y, ART.h), width: pct(TITLE.w, ART.w), height: pct(TITLE.h, ART.h) });
  poster.appendChild(title);
  poster.appendChild(sky);

  // Santa tows a banner with one of High Point's services; tap it to book
  let svc = Math.floor(Math.random() * SERVICES.length), lastFlight = -1, bannerBox = null;
  const bannerBtn = document.createElement('a');
  bannerBtn.className = 'flyby'; bannerBtn.href = BOOK_URL; bannerBtn.target = '_blank'; bannerBtn.rel = 'noopener';
  bannerBtn.style.display = 'none'; poster.appendChild(bannerBtn);
  const santa = img('games/chimney/art/santa.webp'), logo = img('kit/art/logo.webp'), hat = img('kit/art/hat.webp');
  const glow = glowSprite();
  const flakes = Array.from({ length: 170 }, () => flake(true));
  const lights = LIGHTS.map(([x, y, r], i) => ({ x, y, r, ph: (i * 2.399) % 6.28, sp: 0.9 + ((i * 7) % 10) / 10 }));
  let t = 0, last = performance.now(), dust = [];

  function img(src) { const i = new Image(); i.src = src; return i; }
  function mkCanvas(z) { const c = document.createElement('canvas'); c.className = 'fx'; c.style.zIndex = z; return c; }
  function fit() {
    const r = poster.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    for (const c of [back, front, sky]) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); c.getContext('2d').setTransform(c.width / ART.w, 0, 0, c.height / ART.h, 0, 0); }
  }
  // fill tall phone screens: stretch the poster up to 20% taller (all layers use % positions)
  function shape() {
    const host = poster.parentElement.getBoundingClientRect().width || Math.min(innerWidth, 640);
    let need = innerHeight * 0.97 / (host * ART.h / ART.w);       // how much taller we'd like the scene
    const crop = Math.max(1, Math.min(1.12, need));                // 1) zoom in, trimming tree line at the sides
    need /= crop;
    const k = Math.max(1, Math.min(1.38, need));                   // 2) then stretch a little vertically
    poster.style.width = (crop * 100) + '%';
    poster.style.marginLeft = (-(crop - 1) / 2 * 100) + '%';
    poster.style.aspectRatio = `${ART.w} / ${Math.round(ART.h * k)}`;
  }
  shape();
  fit(); addEventListener('resize', () => { shape(); fit(); });
  new ResizeObserver(fit).observe(poster);   // also refits once the page becomes visible
  function flake(anyY) { const d = Math.random(); return { x: Math.random() * ART.w, y: anyY ? Math.random() * ART.h : -10, r: 1 + d * 3.4, v: 20 + d * 70, w: Math.random() * 6.28, a: 0.35 + d * 0.55 }; }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    const b = back.getContext('2d'), f = front.getContext('2d'), k = sky.getContext('2d');
    b.clearRect(0, 0, ART.w, ART.h); f.clearRect(0, 0, ART.w, ART.h); k.clearRect(0, 0, ART.w, ART.h);
    // dusk: soften the painted background so the booths stand out
    b.fillStyle = 'rgba(28,22,78,.34)'; b.fillRect(0, 0, ART.w, ART.h);
    const st = (t + SANTA_EVERY - 4) % SANTA_EVERY, flight = Math.floor((t + SANTA_EVERY - 4) / SANTA_EVERY);
    if (flight !== lastFlight) { lastFlight = flight; svc = (svc + 1) % SERVICES.length; }
    bannerBox = null;
    if (!reduce && st < SANTA_DUR && santa.naturalWidth) drawSanta(k, st / SANTA_DUR);
    if (bannerBox) Object.assign(bannerBtn.style, { display: 'block', left: (bannerBox.x / ART.w * 100) + '%', top: (bannerBox.y / ART.h * 100) + '%', width: (bannerBox.w / ART.w * 100) + '%', height: (bannerBox.h / ART.h * 100) + '%' });
    else bannerBtn.style.display = 'none';
    bannerBtn.setAttribute('aria-label', `${SERVICES[svc].title}: book High Point Perspective`);
    drawDust(b, dt);
    drawWheel(b, t);
    // snow behind the booths
    const wind = Math.sin(t * 0.25) * 12;
    b.fillStyle = '#fff';
    for (const s of flakes) {
      if (!reduce) { s.y += s.v * dt; s.x += (Math.sin(t + s.w) * 10 + wind) * dt; }
      if (s.y > ART.h + 10) Object.assign(s, flake(false));
      if (s.x < -10) s.x += ART.w + 20; else if (s.x > ART.w + 10) s.x -= ART.w + 20;
      b.globalAlpha = s.a; b.beginPath(); b.arc(s.x, s.y, s.r, 0, 6.29); b.fill();
    }
    b.globalAlpha = 1;
    // twinkling light glows
    f.globalCompositeOperation = 'lighter';
    for (const L of lights) {
      const k = 0.5 + 0.5 * Math.sin(t * L.sp * 1.6 + L.ph), s = L.r * (3.6 + 1.8 * k);
      f.globalAlpha = 0.32 + 0.6 * k * k; f.drawImage(glow, L.x - s, L.y - s, s * 2, s * 2);
    }
    f.globalAlpha = 1; f.globalCompositeOperation = 'source-over';
    // the High Point sign with its Santa hat and wrapped lights
    if (logo.naturalWidth) drawLogoSign(f, { logo, hat: hat.naturalWidth ? hat : null }, t, { cx: LOGO.cx, cy: LOGO.cy, w: LOGO.w });
    requestAnimationFrame(frame);
  }

  // High Point logo on an arched carnival marquee (matches the title sign), top-left corner
  function drawMarqueeLogo(ctx, t) {
    const { cx, cy, w, h } = LOGO, x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, arch = 34, sagB = 12;
    const topY = (x) => { const u = (x - x0) / w; return y0 + arch - Math.sin(u * Math.PI) * arch; };
    const botY = (x) => { const u = (x - x0) / w; return y1 - Math.sin(u * Math.PI) * sagB; };
    const shape = (inset) => {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) { const x = x0 + inset + (w - 2 * inset) * i / 40; i ? ctx.lineTo(x, topY(x) + inset) : ctx.moveTo(x, topY(x) + inset); }
      for (let i = 40; i >= 0; i--) { const x = x0 + inset + (w - 2 * inset) * i / 40; ctx.lineTo(x, botY(x) - inset); }
      ctx.closePath();
    };
    ctx.save();
    // board
    ctx.shadowColor = 'rgba(20,5,10,.6)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
    shape(0); const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#c9a046'); g.addColorStop(1, '#8a5f1c'); ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    shape(9); const r = ctx.createLinearGradient(0, y0, 0, y1); r.addColorStop(0, '#d6283a'); r.addColorStop(1, '#8c0b1c'); ctx.fillStyle = r; ctx.fill();
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2; shape(14); ctx.stroke();
    // chasing marquee bulbs around the frame
    const per = [];
    for (let i = 0; i <= 60; i++) { const x = x0 + 5 + (w - 10) * i / 60; per.push([x, topY(x) + 5]); }
    for (let i = 60; i >= 0; i--) { const x = x0 + 5 + (w - 10) * i / 60; per.push([x, botY(x) - 5]); }
    for (let i = 0; i < per.length; i += 3) {
      const [bx, by] = per[i], on = 0.5 + 0.5 * Math.sin(t * 5 - i * 0.35);
      ctx.fillStyle = `rgba(255,${226 + 29 * on | 0},${150 + 90 * on | 0},${0.45 + 0.55 * on})`; ctx.shadowColor = '#ffcf6a'; ctx.shadowBlur = 10 * on;
      ctx.beginPath(); ctx.arc(bx, by, 3.4, 0, 6.29); ctx.fill();
    }
    ctx.shadowBlur = 0;
    // snow cap along the arch
    ctx.fillStyle = '#f4f8ff';
    for (let i = 0; i <= 14; i++) { const x = x0 + 6 + (w - 12) * i / 14, y = topY(x) - 2, rr = 8 + ((i * 7) % 5); ctx.beginPath(); ctx.ellipse(x, y, rr * 1.3, rr * 0.75, 0, Math.PI, 0); ctx.fill(); }
    // holly sprigs on the corners
    const holly = (hx, hy, flip) => { ctx.save(); ctx.translate(hx, hy); ctx.scale(flip, 1);
      ctx.fillStyle = '#1f7a35'; for (const a of [-0.6, 0.1, 0.8]) { ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(12, 0, 13, 5, 0, 0, 6.29); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = '#e0202e'; for (const [bx, by] of [[0, 0], [6, 4], [-2, 6]]) { ctx.beginPath(); ctx.arc(bx, by, 4, 0, 6.29); ctx.fill(); } ctx.restore(); };
    holly(x0 + 10, topY(x0 + 10) + 22, 1); holly(x1 - 10, topY(x1 - 10) + 22, -1);
    // logo, curved along the arch (drawn in thin vertical strips)
    const lw = w * 0.8, lh = lw * logo.naturalHeight / logo.naturalWidth, lx = cx - lw / 2, baseY = cy - lh / 2 + 10, bend = 16, N = 60;
    const off = (u) => -Math.sin(u * Math.PI) * bend;
    ctx.shadowColor = 'rgba(40,0,0,.75)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
    for (let i = 0; i < N; i++) {
      const u0 = i / N, sw = logo.naturalWidth / N;
      ctx.drawImage(logo, i * sw, 0, sw + 1, logo.naturalHeight, lx + u0 * lw, baseY + off(u0 + 0.5 / N), lw / N + 0.6, lh);
    }
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // Santa hat on the aperture "O"
    if (hat.naturalWidth) {
      const ua = 0.648 + 0.07, ax = lx + 0.648 * lw, aw = 0.141 * lw, hw = aw * 1.9, hh = hw * hat.naturalHeight / hat.naturalWidth;
      ctx.save(); ctx.translate(ax + aw * 0.12, baseY + off(ua) + aw * 0.14); ctx.rotate(0.22 + Math.sin(t * 1.6) * 0.05);
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 4; ctx.drawImage(hat, -hw / 2, -hh * 0.9, hw, hh); ctx.restore();
    }
    ctx.restore();
  }
  // High Point logo mounted on the entrance gable: lit-sign glow, a swag of bulbs, Santa hat
  function drawFacadeLogo(ctx, t) {
    const lw = LOGO.w, lh = lw * logo.naturalHeight / logo.naturalWidth, lx = LOGO.cx - lw / 2, ly = LOGO.cy - lh / 2;
    ctx.save();
    // warm backlight on the panel, like an illuminated sign
    const g = ctx.createRadialGradient(LOGO.cx, LOGO.cy, 6, LOGO.cx, LOGO.cy, lw * 0.62);
    g.addColorStop(0, 'rgba(120,150,255,.28)'); g.addColorStop(1, 'rgba(60,80,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(LOGO.cx, LOGO.cy, lw * 0.6, lh * 1.3, 0, 0, 6.29); ctx.fill();
    // the letters: soft drop shadow + gentle glow
    ctx.shadowColor = 'rgba(0,0,20,.7)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
    ctx.drawImage(logo, lx, ly, lw, lh);
    ctx.shadowColor = 'rgba(200,225,255,.85)'; ctx.shadowBlur = 8 + 3 * Math.sin(t * 2); ctx.shadowOffsetY = 0; ctx.globalAlpha = 0.5;
    ctx.drawImage(logo, lx, ly, lw, lh); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    // a swag of Christmas bulbs draped across the panel, above and below the logo
    const swag = (y0, sag, n, x0, x1, ph) => {
      const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push([x0 + (x1 - x0) * u, y0 + Math.sin(u * Math.PI) * sag]); }
      ctx.strokeStyle = '#173a1f'; ctx.lineWidth = 1.6; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      const cols = ['#ff3b4e', '#ffd45c', '#3fe07a', '#5cb8ff'];
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, x = x0 + (x1 - x0) * u, y = y0 + Math.sin(u * Math.PI) * sag, on = 0.55 + 0.45 * Math.sin(t * 3 + i * 1.3 + ph), c = cols[(i + ph) % 4];
        ctx.save(); ctx.translate(x, y + 4); ctx.rotate(Math.sin(i * 2.1) * 0.35);
        ctx.fillStyle = '#2b3a2e'; ctx.fillRect(-1.6, -4, 3.2, 3);
        ctx.globalAlpha = 0.45 + 0.55 * on; ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 12 * on;
        ctx.beginPath(); ctx.ellipse(0, 2, 3, 4.6, 0, 0, 6.29); ctx.fill(); ctx.restore();
      }
    };
    swag(ly - 17, 7, 11, lx - 8, lx + lw + 8, 0);
    swag(ly + lh + 6, 8, 10, lx + 4, lx + lw - 4, 2);
    // Santa hat on the aperture "O"
    if (hat.naturalWidth) {
      const ax = lx + 0.648 * lw, aw = 0.141 * lw, hw = aw * 2, hh = hw * hat.naturalHeight / hat.naturalWidth;
      ctx.save(); ctx.translate(ax + aw * 0.1, ly + aw * 0.14); ctx.rotate(0.2 + Math.sin(t * 1.6) * 0.05);
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 4; ctx.drawImage(hat, -hw / 2, -hh * 0.9, hw, hh); ctx.restore();
    }
    ctx.restore();
  }
  function drawPlaque(ctx, t) {
    const cx = LOGO.cx, cy = LOGO.cy, w = LOGO.w, h = LOGO.w * 0.4, x0 = cx - w / 2, y0 = cy - h / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, '#1d2a6b'); g.addColorStop(1, '#0f1640');
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 16); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,230,160,.45)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x0 + 7, y0 + 7, w - 14, h - 14, 11); ctx.stroke();
    // marquee bulbs around the frame
    const n = Math.round(w / 9);
    for (let i = 0; i < n; i++) {
      const u = i / n, per = 2 * (w + h); let d = u * per, bx, by;
      if (d < w) { bx = x0 + d; by = y0; } else if ((d -= w) < h) { bx = x0 + w; by = y0 + d; } else if ((d -= h) < w) { bx = x0 + w - d; by = y0 + h; } else { d -= w; bx = x0; by = y0 + h - d; }
      const on = 0.55 + 0.45 * Math.sin(t * 4 - i * 0.7);
      ctx.fillStyle = `rgba(255,${215 + 40 * on | 0},${140 + 80 * on | 0},${0.5 + 0.5 * on})`; ctx.shadowColor = '#ffcf6a'; ctx.shadowBlur = 9 * on;
      ctx.beginPath(); ctx.arc(bx, by, 3.2, 0, 6.29); ctx.fill();
    }
    ctx.shadowBlur = 0;
    const lw = w * 0.84, lh = lw * logo.naturalHeight / logo.naturalWidth;
    ctx.drawImage(logo, cx - lw / 2, cy - lh / 2 + 4, lw, lh);
    if (hat.naturalWidth) {   // Santa hat on the aperture "O"
      const ax = cx - lw / 2 + 0.648 * lw, aw = 0.141 * lw, hw = aw * 1.9, hh = hw * hat.naturalHeight / hat.naturalWidth;
      ctx.save(); ctx.translate(ax + aw * 0.08, cy - lh / 2 + 4 + aw * 0.12); ctx.rotate(0.18 + Math.sin(t * 1.6) * 0.04);
      ctx.drawImage(hat, -hw / 2, -hh * 0.9, hw, hh); ctx.restore();
    }
    ctx.restore();
  }
  function drawSanta(ctx, u) {
    const w = 380, h = w * santa.naturalHeight / santa.naturalWidth;
    const x = -w - 40 + u * (ART.w + w + 80), y = 230 - u * 190 + Math.sin(u * Math.PI * 3) * 10;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.16); ctx.globalAlpha = 0.9;
    ctx.shadowColor = 'rgba(255,220,150,.5)'; ctx.shadowBlur = 8; ctx.drawImage(santa, -w / 2, -h / 2, w, h); ctx.restore();
    // the towed banner: rope from the sleigh, then a cream banner with the service and a joke
    const S = SERVICES[svc]; ctx.save();
    ctx.font = '800 30px Nunito, sans-serif'; const w1 = ctx.measureText(S.title).width;
    ctx.font = '700 22px Nunito, sans-serif'; const w2 = ctx.measureText(S.joke + '  · tap to book ▸').width;
    const bw = Math.max(w1, w2) + 44, bh = 78, sway = Math.sin(t * 3) * 4;
    const sx = x + w * 0.06, sy = y + h * 0.62;                       // back of the sleigh
    const bx = sx - 70 - bw, by = sy - bh / 2 + 14 + sway;
    ctx.strokeStyle = 'rgba(255,240,210,.9)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx - 35, sy + 14, bx + bw, by + 12); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx - 35, sy + 20, bx + bw, by + bh - 12); ctx.stroke();
    ctx.shadowColor = 'rgba(20,10,50,.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fff6e3'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 12); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#c8102e'; ctx.lineWidth = 4; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#b3121f'; ctx.font = '800 30px Nunito, sans-serif'; ctx.fillText(S.title, bx + bw / 2, by + 28);
    ctx.fillStyle = '#4a2410'; ctx.font = '700 22px Nunito, sans-serif'; ctx.fillText(S.joke + '  · tap to book ▸', bx + bw / 2, by + 56);
    ctx.restore();
    bannerBox = { x: bx, y: by, w: bw, h: bh };
    for (let i = 0; i < 3; i++) dust.push({ x: x + w * 0.08 + (Math.random() - 0.5) * 18, y: y + h * 0.6 + (Math.random() - 0.5) * 10, vx: -30 - Math.random() * 40, vy: 10 + Math.random() * 40, t: 0, life: 0.8 + Math.random() * 1.2, r: 1.2 + Math.random() * 2.4 });
  }
  function drawDust(ctx, dt) {
    for (const d of dust) { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 20 * dt; }
    dust = dust.filter(d => d.t < d.life);
    for (const d of dust) { ctx.globalAlpha = 1 - d.t / d.life; ctx.fillStyle = '#ffe7a0'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.29); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  function drawWheel(ctx, t) {
    const { x, y, r } = WHEEL, a0 = reduce ? 0 : t * 0.12;
    ctx.save();
    ctx.strokeStyle = '#b3402e'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - r * 0.52, y + r * 1.1); ctx.moveTo(x, y); ctx.lineTo(x + r * 0.52, y + r * 1.1); ctx.stroke();
    const g = ctx.createRadialGradient(x, y, 10, x, y, r * 1.5);
    g.addColorStop(0, 'rgba(255,200,110,.4)'); g.addColorStop(1, 'rgba(255,160,70,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(200,70,50,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r * 0.64, 0, 6.29); ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const a = a0 + i * Math.PI / 8;
      ctx.strokeStyle = 'rgba(255,220,150,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke();
      for (let k = 2; k < 9; k++) { const d = r * k / 9; bulb(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 1.6, 0.55 + 0.45 * Math.sin(t * 4 - k * 0.7 + i)); }
    }
    ctx.strokeStyle = '#e0a84f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.stroke();
    for (let i = 0; i < 48; i++) { const a = a0 + i * Math.PI / 24; bulb(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, 2.6, 0.5 + 0.5 * Math.sin(t * 5 - i * 0.55)); }
    for (let i = 0; i < 10; i++) {
      const a = a0 + i * Math.PI / 5, gx = x + Math.cos(a) * r, gy = y + Math.sin(a) * r;
      ctx.strokeStyle = '#5a2a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy + 8); ctx.stroke();
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.roundRect(gx - 13, gy + 4, 26, 6, 3); ctx.fill();
      ctx.fillStyle = '#f2a93b'; ctx.beginPath(); ctx.roundRect(gx - 11, gy + 9, 22, 16, [2, 2, 6, 6]); ctx.fill();
      ctx.fillStyle = 'rgba(255,236,170,.95)'; ctx.fillRect(gx - 8, gy + 12, 16, 5);
    }
    ctx.fillStyle = '#fff1c2'; ctx.shadowColor = '#ffcf6a'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.29); ctx.fill();
    ctx.restore();
  }
  function bulb(ctx, x, y, r, on) { ctx.globalAlpha = 0.35 + 0.65 * on; ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill(); ctx.globalAlpha = 1; }
  function glowSprite() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(0.25, 'rgba(255,214,130,.7)'); gr.addColorStop(1, 'rgba(255,170,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
  }
  requestAnimationFrame(frame);
}
