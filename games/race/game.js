// REINDEER RACEWAY: a miniature electric slot-car track (figure eight) seen from above.
// Throttle lever: slide your finger up in the lever area for more speed, down for less; hold to keep that speed.
// Too fast in a corner = you skid and lose speed (no spin-outs).
// Three laps against three computer reindeer. Score = place bonus + time bonus.
import { world, makeFx } from '../../kit/scenery.js?v=20261128142348';
import { CENTER, NORMAL } from './track.js?v=20261128142348';
import { sponsorFor } from '../../kit/sponsors.js?v=20261128142348';

const LAPS = 3;
const VMAX = 370, ACCEL = 720, COAST = 560, GRIP = 1050;   // snappy: speeds up and slows down quickly   // stage px/s, px/s², lateral grip (v² · curvature)
const KART_H = 62;
const LANES = [
  { key: 'red', off: -8, player: true },
  { key: 'blue', off: -24, skill: 0.86, top: 0.86 },
  { key: 'green', off: 8, skill: 0.91, top: 0.9 },
  { key: 'yellow', off: 24, skill: 0.95, top: 0.93 },
];
const TRIGGERS = [86, 212, 333, 459];          // x of the painted triggers (red, blue, green, yellow)
const COLORS = { red: '#d9262f', blue: '#2b6fd6', green: '#3aa841', yellow: '#f2b51d' };
const ORD = ['1st', '2nd', '3rd', '4th'];

// each lane is the centre line pushed sideways; precompute length and safe corner speed
function buildLane(off) {
  const n = CENTER.length, pts = CENTER.map(([x, y], i) => [x + NORMAL[i][0] * off, y + NORMAL[i][1] * off]);
  const cum = [0]; for (let i = 1; i <= n; i++) { const a = pts[i - 1], b = pts[i % n]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const curv = pts.map((_, i) => {
    const a = pts[(i - 4 + n) % n], b = pts[i], c = pts[(i + 4) % n];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ac = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    return ab * bc * ac ? 2 * cross / (ab * bc * ac) : 0;
  });
  const sm = curv.map((_, i) => { let s = 0; for (let k = -3; k <= 3; k++) s += curv[(i + k + n) % n]; return s / 7; });
  const vsafe = sm.map(k => Math.min(VMAX, Math.sqrt(GRIP / Math.max(k, 1e-5))));
  return { pts, cum, len: cum[n], vsafe, n };
}
function at(lane, s) {
  s = ((s % lane.len) + lane.len) % lane.len;
  let lo = 0, hi = lane.n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (lane.cum[m] <= s) lo = m; else hi = m; }
  const a = lane.pts[lo], b = lane.pts[(lo + 1) % lane.n], u = (s - lane.cum[lo]) / (lane.cum[lo + 1] - lane.cum[lo] || 1);
  return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, dx: b[0] - a[0], dy: b[1] - a[1], vsafe: lane.vsafe[lo], i: lo };
}
const safeAhead = (lane, s, dist) => { let m = VMAX; for (let d = 0; d <= dist; d += 6) m = Math.min(m, at(lane, s + d).vsafe); return m; };

export default {
  id: 'race',
  base: new URL('./', import.meta.url).href,
  title: 'Reindeer Raceway',
  howTo: 'Use the <b>throttle lever</b> at the bottom: <b>slide up</b> to go faster, <b>slide down</b> to slow for the turns, and <b>hold</b> to keep your speed. Too fast in a corner and you’ll <b>skid</b> and lose speed. Three laps. Beat the other reindeer.',
  duration: 60, overtime: 1.4, hud: false, logo: { cy: 160, w: 130 },
  music: { song: 'jingleBells', inst: 'pluck', tempo: 176 },
  scoreLabel: 'RACE POINTS',
  statLine: (s) => s.finished ? `${s.place === 1 ? '🏆 ' : ''}${ORD[s.place - 1]} place · ${s.time.toFixed(1)} s${s.skids ? ` · ${s.skids} skid${s.skids > 1 ? 's' : ''}` : ''}` : `Lap ${Math.min(LAPS, s.lap)} of ${LAPS} when time ran out`,
  assets: { background: 'art/background.webp', kart_red: 'art/kart_red.webp', kart_blue: 'art/kart_blue.webp', kart_green: 'art/kart_green.webp', kart_yellow: 'art/kart_yellow.webp' },
  get cta() { const sp = sponsorFor('race'); return sp.active && sp.url ? { url: sp.url, label: `VISIT ${sp.name.toUpperCase()} ▸` } : null; },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W, fx = makeFx();
  const lanes = LANES.map(l => ({ ...l, lane: buildLane(l.off) }));
  let t = 0, raceT, karts, holding, throttle = 0, lever = 0, finishedAt, spins, skidT = 0, lastLapSound, sp = sponsorFor('race');

  function reset() {
    sp = sponsorFor('race');
    t = 0; raceT = 0; holding = false; throttle = 0; lever = 0; finishedAt = null; spins = 0; skidT = 0; fx.clear();
    karts = lanes.map(l => ({ ...l, s: 0, v: 0, lap: 0, spin: 0, ang: 0, done: null, wob: 0 }));
  }
  reset();

  // throttle lever: finger height inside the lever area sets the speed (top = full, bottom = idle)
  const LEV = { top: 748, bot: 868, area: 715 };
  const leverFrom = (pt) => Math.max(0, Math.min(1, (LEV.bot - pt.y) / (LEV.bot - LEV.top)));
  function pointerDown(pt) { pt = world(view).pt(pt); if (pt.y < LEV.area) return; holding = true; throttle = leverFrom(pt); }
  function pointerMove(pt) { if (!holding) return; throttle = leverFrom(world(view).pt(pt)); }
  function pointerUp() { holding = false; }
  function pointerCancel() { holding = false; }

  const progress = (k) => k.lap + k.s / k.lane.len;
  // narrow phones crop the sides of the 540-wide stage; keep the HUD inside what's visible
  const visX = () => { const k = Math.max(1, view.H / 960); return [270 - 270 / k, 270 + 270 / k]; };
  function update(dt, state) {
    t += dt; fx.update(dt);
    const racing = state === 'play' || (state === 'overtime' && finishedAt === null);
    if (state === 'play') raceT += dt;
    for (const k of karts) {
      if (!racing && !(state === 'overtime' || state === 'results')) { k.v = 0; continue; }
      if (k.spin > 0) { k.spin -= dt; k.ang += dt * 14; k.v = Math.max(0, k.v - 500 * dt); }
      else {
        k.ang *= Math.pow(0.001, dt);
        const here = at(k.lane, k.s);
        let target;
        if (k.player) target = k.done !== null ? 0 : holding && racing ? VMAX * throttle : 0;
        else {
          const brakeDist = (k.v * k.v) / (2 * COAST) + 24;
          target = Math.min(VMAX * k.top, safeAhead(k.lane, k.s, brakeDist) * k.skill);
          if (!racing && k.done === null && state !== 'play') target = 0;
        }
        const hot = k.player && (k.v > here.vsafe * 1.05 || skidT > 0);   // skidding: the wheels can't put power down
        if (k.v < target && !hot) k.v = Math.min(target, k.v + ACCEL * dt);
        else if (k.v < target) { /* no acceleration while skidding */ }
        else k.v = Math.max(target, k.v - (k.player ? COAST : COAST * 1.4) * dt);
        // too fast for this corner?
        // too fast for this corner: no spin-outs, the kart skids and scrubs off speed (the harder you push, the more it costs)
        k.wob = Math.max(0, (k.v - here.vsafe * 0.95) / (here.vsafe * 0.33));
        if (k.player) {
          if (skidT > 0) { skidT -= dt; if (Math.random() < dt * 14) fx.puff(here.x, here.y + 12, 3, '#ffffff', 0.45); }
          const over = k.v > here.vsafe * 1.08;
          if (over && skidT <= 0) {   // slide: lose a big chunk of speed and no power for a moment (no spinning)
            spins++; k.v = Math.min(k.v, here.vsafe) * 0.6; skidT = 0.55; sound.play('swish'); sound.play('thud');
            fx.text('SKID!', here.x, here.y - 40, { size: 22, color: '#ffe08a', life: 0.8 }); fx.puff(here.x, here.y + 10, 10, '#ffffff', 0.6);
          }
          k.wob = Math.max(k.wob, skidT > 0 ? 1.2 : 0);
        }
      }
      const before = k.s; k.s += k.v * dt;
      if (k.s >= k.lane.len) {
        k.s -= k.lane.len; k.lap++;
        if (k.lap >= LAPS && k.done === null) {
          k.done = raceT;
          if (k.player) { finishedAt = t; sound.play('fanfare'); const p = at(k.lane, k.s); fx.confetti?.(p.x, p.y, 60); fx.text(`${ORD[placeOf(k) - 1]} PLACE!`, W / 2, 470, { size: 40, color: '#ffe08a', life: 1.6 }); }
        } else if (k.player) { sound.play('score', k.lap); fx.text(`LAP ${k.lap + 1}`, W / 2, 470, { size: 34, color: '#fff6e3', life: 1.0 }); }
      }
    }
  }
  const placeOf = (me) => 1 + karts.filter(k => k !== me && (k.done !== null ? (me.done === null || k.done < me.done) : (me.done === null && progress(k) > progress(me)))).length;
  const player = () => karts[0];

  // ---------- drawing ----------
  function text(ctx, s, x, y, { size = 20, font = 'Georgia, serif', weight = 900, color = '#fff4d6', glow = null, maxW = 0, align = 'center', rot = 0 } = {}) {
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
    let f = size; ctx.font = `${weight} ${f}px ${font}`;
    if (maxW) while (ctx.measureText(s).width > maxW && f > 8) { f -= 1; ctx.font = `${weight} ${f}px ${font}`; }
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 8; }
    ctx.fillStyle = color; ctx.fillText(s, 0, 0); ctx.restore();
  }
  function signs(ctx) {
    // marquee panel (top): business or default
    ctx.save(); const g = ctx.createLinearGradient(0, 24, 0, 78); g.addColorStop(0, '#1f2f78'); g.addColorStop(1, '#101a4c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(214, 27, 112, 44, 8); ctx.fill(); ctx.restore();
    text(ctx, sp.name, 270, 41, { size: 16, color: '#ffe08a', glow: 'rgba(246,196,83,.8)', maxW: 106 });
    text(ctx, sp.tagline, 270, 61, { size: 10, font: 'system-ui, sans-serif', weight: 800, color: '#fff4d6', maxW: 106 });
    // building sign
    text(ctx, sp.building, 481, 186, { size: 12, color: '#fff4d6', glow: 'rgba(0,0,0,.6)', maxW: 88, rot: -0.03 });
    // wooden sign + ribbon + gift card at the bottom
    text(ctx, sp.headline, 237, 708, { size: 22, color: '#ffe8a8', glow: 'rgba(90,30,0,.9)', maxW: 262 });
    text(ctx, sp.subline, 262, 757, { size: 14, font: 'Georgia, serif', weight: 800, color: '#8b1a1a', maxW: 250 });
    text(ctx, sp.card, 446, 731, { size: 14, color: '#fff4d6', glow: 'rgba(0,0,0,.5)', maxW: 86, rot: -0.12 });
  }
  function plate(ctx, x, label, value) {
    ctx.save(); const g = ctx.createLinearGradient(0, 8, 0, 64); g.addColorStop(0, '#2a1a12'); g.addColorStop(1, '#140c08');
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, 8, 78, 56, 11); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#f6c453'; ctx.shadowColor = 'rgba(246,196,83,.6)'; ctx.shadowBlur = 8; ctx.stroke(); ctx.restore();
    text(ctx, label, x + 39, 22, { size: 10, font: 'system-ui, sans-serif', weight: 800, color: '#f6c453' });
    text(ctx, value, x + 39, 45, { size: 22, font: 'system-ui, sans-serif', weight: 900, color: '#ffffff', glow: 'rgba(255,220,140,.9)', maxW: 70 });
  }
  function plates(ctx) {
    const me = player(), lap = Math.min(LAPS, me.lap + 1), [x0, x1] = visX();
    const tt = me.done ?? raceT, m = Math.floor(tt / 60), sec = (tt % 60).toFixed(1).padStart(4, '0');
    plate(ctx, x0 + 6, 'LAP', `${lap}/${LAPS}`);
    plate(ctx, x1 - 84, 'TIME', `${m}:${sec}`);
  }
  // live standings drawn right over the painted 1st-4th badges; the pill takes the kart's colour so it still reads when a narrow phone crops the left edge
  function standings(ctx) {
    const order = [...karts].sort((a, b) => placeOf(a) - placeOf(b));
    order.forEach((k, i) => {
      const y = 207 + i * 57, c = COLORS[k.key];
      ctx.save();
      ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(20, y - 20, 96, 40, 20); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = k.player ? '#ffe08a' : '#f6c453'; ctx.stroke();
      ctx.fillStyle = '#2a1a12'; ctx.beginPath(); ctx.arc(32, y, 27, 0, 7); ctx.fill(); ctx.stroke();
      const img = assets['kart_' + k.key]; if (img) { const h = 44, w = h * img.width / img.height; ctx.beginPath(); ctx.arc(32, y, 24, 0, 7); ctx.clip(); ctx.drawImage(img, 32 - w / 2, y - 26, w, h); }
      ctx.restore();
      text(ctx, ORD[i], 88, y + 1, { size: 20, color: '#ffffff', glow: 'rgba(0,0,0,.8)' });
      if (k.player) text(ctx, 'YOU', 88, y + 27, { size: 10, font: 'system-ui, sans-serif', color: '#ffe08a', glow: 'rgba(0,0,0,.9)' });
    });
  }
  function triggers(ctx, state) {
    // throttle lever over the red trigger: knob height = throttle; colour = safe / careful / too fast for the turn ahead
    const me = karts[0];
    lever += ((holding ? throttle : 0) - lever) * Math.min(1, 1 - Math.pow(0.0001, 1 / 60));
    if (me) {
      const ahead = safeAhead(me.lane, me.s, (me.v * me.v) / (2 * COAST) + 40), ratio = me.v / Math.max(60, ahead);
      const col = ratio < 0.9 ? '#3fe07a' : ratio < 1.05 ? '#ffd45c' : '#ff4d4d', x = Math.max(TRIGGERS[0], visX()[0] + 52);
      const y0 = LEV.top, y1 = LEV.bot, ky = y1 - lever * (y1 - y0);
      ctx.save();
      ctx.fillStyle = 'rgba(20,10,5,.78)'; ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(x - 13, y0 - 16, 26, y1 - y0 + 32, 13); ctx.fill(); ctx.stroke();
      const g = ctx.createLinearGradient(0, y1, 0, y0); g.addColorStop(0, 'rgba(63,224,122,.25)'); g.addColorStop(0.6, 'rgba(255,212,92,.3)'); g.addColorStop(1, 'rgba(255,77,77,.35)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - 6, y0 - 8, 12, y1 - y0 + 16, 6); ctx.fill();
      for (let i = 0; i <= 4; i++) { const yy = y1 - i * (y1 - y0) / 4; ctx.fillStyle = 'rgba(255,240,200,.6)'; ctx.fillRect(x + 15, yy - 1, 7, 2); }
      // knob
      ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, ky, 17, 0, 7); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(x - 5, ky - 6, 5, 0, 7); ctx.fill();
      ctx.restore();
      text(ctx, 'FAST', x + 40, y0, { size: 11, font: 'system-ui, sans-serif', color: '#ffd0c0', glow: 'rgba(0,0,0,.9)' });
      text(ctx, 'SLOW', x + 40, y1, { size: 11, font: 'system-ui, sans-serif', color: '#c8ffd8', glow: 'rgba(0,0,0,.9)' });
      if (ratio > 1.05 && holding && state === 'play') {
        const p = at(me.lane, me.s), a = 0.65 + 0.35 * Math.sin(t * 18);
        ctx.save(); ctx.globalAlpha = a; text(ctx, 'SLOW DOWN!', p.x, p.y - 58, { size: 18, font: 'system-ui, sans-serif', color: '#fff', glow: '#ff3b4e' }); ctx.restore();
      }
    }
    const pressed = holding && (state === 'play' || state === 'overtime');
    TRIGGERS.forEach((x, i) => {
      const k = karts[i], on = k.player ? pressed : k.v > 40 && k.done === null && state === 'play';
      if (on) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, 832, 4, x, 832, 52); g.addColorStop(0, 'rgba(255,230,150,.55)'); g.addColorStop(1, 'rgba(255,230,150,0)'); ctx.fillStyle = g; ctx.fillRect(x - 55, 780, 110, 110); ctx.restore(); }
    });
    if (state === 'countdown' || (state === 'play' && raceT < 2.5 && !holding)) {
      const a = 0.6 + 0.4 * Math.sin(t * 6);
      const lx = Math.max(TRIGGERS[0], visX()[0] + 52) + 34, hy = 860 - ((t * 0.9) % 1) * 100;
      ctx.save(); ctx.globalAlpha = a; text(ctx, 'SLIDE UP TO GO!', lx + 62, 838, { size: 15, font: 'system-ui, sans-serif', weight: 900, color: '#fff', glow: '#ff3b4e' });
      ctx.globalAlpha = 0.8; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(lx - 4, hy, 9, 0, 7); ctx.fill(); ctx.restore();
    }
  }
  function drawKart(ctx, k) {
    const p = at(k.lane, k.s), img = assets['kart_' + k.key]; if (!img) return;
    const h = KART_H, w = h * img.width / img.height, head = Math.atan2(p.dy, p.dx);
    const tilt = Math.max(-0.35, Math.min(0.35, Math.sin(head) * 0.25)) + (k.wob > 0 ? Math.sin(t * 40) * 0.06 * Math.min(1, k.wob) : 0);
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, h * 0.32, w * 0.42, h * 0.13, 0, 0, 7); ctx.fill();
    ctx.rotate(tilt + k.ang); if (Math.cos(head) > 0.15) ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, -h * 0.62, w, h);
    ctx.restore();
    if (k.player && k.wob > 0.5 && k.spin <= 0) { ctx.save(); ctx.globalAlpha = Math.min(1, k.wob - 0.5) * (0.6 + 0.4 * Math.sin(t * 20)); text(ctx, '!', p.x + w * 0.45, p.y - h * 0.6, { size: 22, color: '#ff4d4d', glow: '#fff' }); ctx.restore(); }
  }
  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) ctx.drawImage(assets.background, 0, 0, W, 960);
    signs(ctx);
    [...karts].sort((a, b) => at(a.lane, a.s).y - at(b.lane, b.s).y).forEach(k => drawKart(ctx, k));
    standings(ctx); plates(ctx); triggers(ctx, state);
    fx.draw(ctx);
    ctx.restore();
  }

  return {
    reset, update, render, pointerDown, pointerMove, pointerUp, pointerCancel,
    liveShots: () => false,
    _karts: () => karts,
    done: () => finishedAt !== null && t - finishedAt > 1.3,
    stats: () => {
      const me = player(), place = placeOf(me), finished = me.done !== null;
      const score = finished ? ({ 1: 200, 2: 130, 3: 80, 4: 40 }[place] + Math.max(0, Math.round((45 - me.done) * 6))) : Math.round(Math.min(1, progress(me) / LAPS) * 100);
      return { score, place, finished, time: me.done ?? raceT, lap: me.lap + 1, skids: spins, made: place, thrown: 0, buzzer: 0 };
    },
  };
}
export const _test = { at, safeAhead, COAST, VMAX };
