// THE RELUCTANT REALTOR — the new-client game in the rundown back lot.
// A beat-up basketball hoop with a bent rim and a ripped net. Every basket = $1 in
// High Point Perspective credit (up to $50). Afterwards: send us your business card and
// we set up your whole profile.
import { makeBlocker, makeHeckler } from '../../kit/blocker.js?v=20261212214922';
import { makeSantaBanner } from '../../kit/santa-banner.js?v=20261212214922';
import { makeDrone } from '../../kit/drone.js?v=20261212214922';
import { world, drawCover, drawLogoSign, makeFx, drawHint, drawProp, drawShed, drawSign } from '../../kit/scenery.js?v=20261212214922';

const CAM = { F: 927, H: 2.2, CX: 270, HY: 420 };
const RIM = { z: 5.0, y: 2.55, r: 0.24 };      // hoop
const BALL_R = 0.12;
const BOARD_Z = RIM.z + 0.36, BOARD_HALF = 0.47, BOARD_TOP = 3.2;
// where the rim sits inside the hoop artwork (px in hoop.webp) and how wide it is
const HOOP_ART = { rimX: 143, rimY: 245, rimW: 180, poleX: 183, poleBottom: 385 };
const START = { x: 0, y: 1.4, z: 2.0 };
const G = 9.8, MAX_CREDIT = 50;
// Credit rolls over between rounds until the $50 cap. The running total lives on the
// server (tied to the signed-in email); every new client is reviewed before credit is applied.
import { Cloud, signIn } from '../../kit/cloud.js?v=20261212214922';
let bank = 0;                                   // credit already banked on the server
const room = () => MAX_CREDIT - bank;
const refreshBank = async () => { if (!Cloud.email) { bank = 0; return; } try { bank = await Cloud.rpc('my_new_client_credit'); } catch {} };

const proj = (x, y, z) => { const k = CAM.F / z; return { x: CAM.CX + x * k, y: CAM.HY + (CAM.H - y) * k, k }; };
export function launch(vxPx, vyPx) {
  const up = Math.max(0, -vyPx), speedN = Math.min(1.6, up / 2600);
  const s = 4.7 + speedN * 1.8, ang = 56 * Math.PI / 180;
  const vz = s * Math.cos(ang), vy = s * Math.sin(ang);
  const slope = Math.max(-0.6, Math.min(0.6, vxPx / Math.max(up, 1)));
  return { vx: vz * slope * 0.9, vy, vz };
}
// one physics step; returns events
export function step(b, dt) {
  const ev = [], py = b.y, pz = b.z;
  b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.age += dt;
  if (b.scored) { if (b.y < RIM.y - 1.2) b.dead = true; b.vx *= 0.9; b.vz *= 0.9; return ev; }
  // backboard (bank shots welcome)
  if (pz <= BOARD_Z - BALL_R && b.z > BOARD_Z - BALL_R && b.y > RIM.y - 0.15 && b.y < BOARD_TOP && Math.abs(b.x) < BOARD_HALF) {
    b.z = BOARD_Z - BALL_R; b.vz = -Math.abs(b.vz) * 0.55; ev.push('board');
  }
  // rim plane
  if (py >= RIM.y && b.y < RIM.y && b.vy < 0) {
    const d = Math.hypot(b.x, b.z - RIM.z);
    if (d < RIM.r - BALL_R * 0.75) { b.scored = true; b.vy = Math.min(b.vy, -1.2); ev.push('score'); }
    else if (d < RIM.r + BALL_R) {
      // rim bounce; the front-left of the rim is bent down and kicks balls away harder
      const nx = b.x / (d || 1), nz = (b.z - RIM.z) / (d || 1);
      const inside = d < RIM.r ? -1 : 1, bent = (nx < 0 && nz < 0) ? 1.6 : 1;
      b.y = RIM.y; b.vy = Math.abs(b.vy) * 0.45 + 0.7;
      b.vx = b.vx * 0.3 + nx * inside * 1.1 * bent; b.vz = b.vz * 0.3 + nz * inside * 1.1 * bent;
      b.rims++; ev.push('rim');
    }
  }
  if (b.y < BALL_R) { b.y = BALL_R; if (Math.abs(b.vy) > 1.5) ev.push('floor'); b.vy = Math.abs(b.vy) * 0.5; b.vx *= 0.7; b.vz *= 0.7; }
  if (b.age > 3) b.dead = true;
  return ev;
}

export default {
  id: 'newclient',
  base: new URL('./', import.meta.url).href,
  title: 'The Reluctant Realtor',
  // the one real-world link in the carnival: High Point Perspective's online booking
  cta: { label: 'BOOK REAL LISTING PHOTOS \u25B8', url: 'https://highpointperspective.hd.pics/order' },
  howTo: 'Welcome to the back lot! Swipe up to shoot. The rim is bent, the net is ripped, and the Grumpy Old Salesman has opinions. <b>How many can you sink in 20 seconds?</b><br><small>\u{1F3C6} Top 3 on Dec 24 win $100 / $50 / $25 in High Point credit</small>',
  duration: 20, overtime: 2.2, music: { song: 'jingleBells', tempo: 104, wobble: true },
  scoreLabel: 'BASKETS',
  assets: { background: 'art/background.webp', hoop: 'art/hoop.webp', ball: 'art/ball.webp' },
  create,
};

function create({ view, assets, sound }) {
  const W = view.W; const fx = makeFx();
  let t = 0, balls, held, drag, nextIn, score, thrown, threw = false, flicker = [];
  const blocker = makeBlocker(assets, sound, fx, { who: ['realtor', 'fil', 'realtor', 'seller', 'realtor', 'inspector', 'realtor', 'lender', 'agent', 'realtor', 'cash', 'looking'], at: 4.0, x: 270, y: 780, h: 260, from: 'left', stay: 2.4 });
  // the Grumpy Old Salesman is posted up by the stand, heckling the whole time
  const heckler = makeHeckler(assets, { key: 'photog', x: 478, y: 612, h: 175, every: 5, flip: true });
  const santa = makeSantaBanner({ y: 175, every: 6.5, first: 1.5 });   // Santa tows High Point's services across the sky
  const drone = makeDrone({ times: [5, 13], y: 300, land: 640, sound });   // the High Point drone buzzes by and drops a present
  function reset() { heckler.reset(); santa.reset(); drone.reset(); balls = []; held = { pop: 0 }; drag = null; nextIn = 0; score = 0; thrown = 0; fx.clear(); blocker.reset(); }
  reset();
  for (let i = 0; i < 14; i++) flicker.push({ x: 40 + i * 34, y: 40 + (i % 2) * 6, dead: i % 3 === 1, ph: Math.random() * 6 });

  const P = (pt) => world(view).pt(pt);
  function pointerDown(pt) {
    pt = P(pt);
    if (!held || pt.y < 560) return; drag = { sx: pt.x, sy: pt.y, pts: [pt] }; }
  function pointerMove(pt) { if (!drag) return; pt = P(pt); drag.pts.push(pt); if (drag.pts.length > 12) drag.pts.shift(); }
  function pointerUp(pt) {
    if (!drag) return; pt = P(pt); drag.pts.push(pt);
    let first = drag.pts[0]; for (const q of drag.pts) if (pt.t - q.t <= 0.1) { first = q; break; }
    const dt = Math.max(0.016, pt.t - first.t), vx = (pt.x - first.x) / dt, vy = (pt.y - first.y) / dt;
    const up = drag.sy - pt.y; drag = null;
    if (up < 30 || vy > -300) return;
    balls.push({ ...START, ...launch(vx, vy), age: 0, rot: 0, rims: 0, scored: false, dead: false });
    held = null; nextIn = 0.25; thrown++; threw = true; sound.play('throw');
  }
  function pointerCancel() { drag = null; }

  function update(dt, state) {
    t += dt; fx.update(dt); blocker.update(dt, state); heckler.update(dt, blocker.active); santa.update(dt, state === 'play'); drone.update(dt, state === 'play');
    if (!held && state === 'play') { nextIn -= dt; if (nextIn <= 0) held = { pop: 0 }; }
    if (held) held.pop = Math.min(1, held.pop + dt * 6);
    for (const b of balls) {
      if (!b.zapped && !b.scored) { const sp = proj(b.x, b.y, b.z); if (drone.hit(sp.x, sp.y, BALL_R * sp.k)) { b.zapped = true; b.vz = -Math.abs(b.vz) * 0.35; b.vy = Math.min(b.vy, 0) - 0.5; b.vx = (Math.random() - 0.5) * 1.5; fx.burst(sp.x, sp.y, 14, ['#ffd66b', '#ffffff', '#ff5d73']); if (Math.random() < 0.5) fx.text('Not the drone!', 270, 250, { size: 26, color: '#fff6e3' }); } }
      if (!b.blk && !b.scored) { const sp = proj(b.x, b.y, b.z); if (blocker.hits(sp.x, sp.y)) { b.blk = true; b.vz = -Math.abs(b.vz) * 0.4; b.vy = 2; b.vx = (Math.random() - 0.5) * 2; } }
      for (let i = 0; i < 3; i++) for (const e of step(b, dt / 3)) {
        const s = proj(b.x, b.y, b.z);
        if (e === 'score') {
          score++;
          sound.play('score', Math.min(8, score % 8)); fx.burst(s.x, s.y, 16, ['#7be495', '#ffffff', '#ffd66b']);
          fx.text('SWISH!', s.x, s.y - 40, { size: 34, color: '#9cf2a8' });
          if (!b.rims && Math.random() < 0.3) fx.text('Professional-ish!', 270, 250, { size: 26, color: '#fff6e3' });
        } else if (e === 'rim') sound.play('rim');
        else if (e === 'board') { sound.play('thud'); }
        else if (e === 'floor') sound.play('thud');
      }
      b.rot += dt * 6;
    }
    balls = balls.filter(b => !b.dead);
  }

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    // crooked hand-painted sign (drawn in code so the words can change)
    ctx.save(); ctx.translate(120, 520); ctx.rotate(-0.12);
    ctx.fillStyle = '#8a6a48'; ctx.fillRect(-82, -26, 164, 52); ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 3; ctx.strokeRect(-82, -26, 164, 52);
    ctx.fillStyle = '#1d1d1d'; ctx.font = '700 15px "Comic Sans MS", Nunito, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PROFESIONAL', -2, -4); ctx.fillText('photogrphy', 6, 16); ctx.restore();
    // a reminder of where the good stuff is
    ctx.save(); ctx.fillStyle = '#fff6e3'; ctx.font = 'italic 700 13px Nunito, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('You haven’t discovered us yet.', 270, 218); ctx.restore();
    santa.draw(ctx, W);
    // the comedy cast of the back lot
    drawProp(ctx, assets.h_lowpoint, 460, 360, 140, { rot: 0.1 });
    drawProp(ctx, assets.h_photog, 80, 760, 190);
    drawShed(ctx, assets, 'newclient', 455, 760, 58);
    drawSign(ctx, 270, 840, ['Next-Day Delivery\u2026 Probably'], { w: 280, size: 16, post: false, rot: 0.02 });

    drawHoop(ctx, 'back');
    const front = [], back = [];
    for (const b of balls) (b.z > RIM.z ? back : front).push(b);
    back.forEach(b => drawBall(ctx, b));
    drawHoop(ctx, 'front');
    heckler.draw(ctx);
    blocker.draw(ctx);
    front.sort((a, b) => b.z - a.z).forEach(b => drawBall(ctx, b));
    if (held && state !== 'results' && state !== 'intro') {
      const s = proj(START.x, START.y, START.z), r = BALL_R * s.k * held.pop;
      drawBallAt(ctx, s.x, s.y + Math.sin(t * 3) * 2, r, 0);
    }
    drone.draw(ctx);
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !threw)) drawHint(ctx, t, 270, 740, 'SWIPE UP TO SHOOT');
    ctx.restore();
  }
  function drawHoop(ctx, part) {
    const c = proj(0, RIM.y, RIM.z), rx = RIM.r * c.k, ry = rx * 0.28;
    if (part === 'back') {
      const base = proj(0, 0, BOARD_Z + 0.4);
      if (assets.hoop) {
        const sc = (rx * 2) / HOOP_ART.rimW, ox = c.x - HOOP_ART.rimX * sc, oy = c.y - HOOP_ART.rimY * sc;
        ctx.fillStyle = '#4d5156'; ctx.fillRect(ox + HOOP_ART.poleX * sc - 5, oy + HOOP_ART.poleBottom * sc - 4, 10, base.y - (oy + HOOP_ART.poleBottom * sc) + 4);
        ctx.drawImage(assets.hoop, ox, oy, assets.hoop.width * sc, assets.hoop.height * sc);
        return;
      }
      const bl = proj(-BOARD_HALF, BOARD_TOP, BOARD_Z), br = proj(BOARD_HALF, RIM.y - 0.15, BOARD_Z);
      ctx.fillStyle = '#d9d2c4'; ctx.fillRect(bl.x, bl.y, br.x - bl.x, br.y - bl.y);
      ctx.strokeStyle = '#8b3a1e'; ctx.lineWidth = 4; ctx.strokeRect(bl.x, bl.y, br.x - bl.x, br.y - bl.y);
      ctx.strokeStyle = '#c0391b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, Math.PI, Math.PI * 2); ctx.stroke();
    } else if (!assets.hoop) {
      // front of the bent rim (sags on the left) + ripped net
      ctx.strokeStyle = '#d24a24'; ctx.lineWidth = 5; ctx.beginPath();
      for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI, sag = Math.max(0, Math.cos(a)) * 10; const x = c.x + Math.cos(a) * rx, y = c.y + Math.sin(a) * ry + sag; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,240,.8)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) { if (i === 2 || i === 3 || i === 6) continue; const a = i / 8 * Math.PI, x = c.x + Math.cos(a) * rx; ctx.beginPath(); ctx.moveTo(x, c.y + Math.sin(a) * ry); ctx.lineTo(c.x + Math.cos(a) * rx * 0.6, c.y + ry + 40 - (i === 7 ? 25 : 0)); ctx.stroke(); }
    }
  }
  function drawBall(ctx, b) { const s = proj(b.x, b.y, b.z); drawBallAt(ctx, s.x, s.y, BALL_R * s.k, b.rot); }
  function drawBallAt(ctx, x, y, r, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    if (assets.ball) ctx.drawImage(assets.ball, -r, -r, r * 2, r * 2);
    else { ctx.fillStyle = '#d66a1e'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.29); ctx.fill(); ctx.strokeStyle = '#3a1a08'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke(); }
    ctx.restore();
  }
  return {
    reset, update, render, pointerDown, pointerMove, pointerUp, pointerCancel,
    liveShots: () => balls.some(b => !b.scored && !b.dead && b.y > 0.3),
    stats: () => ({ score, made: score, thrown, buzzer: 0 }),
  };
}

// ---------- after the round: bank the baskets, then claim with a business card ----------
function resultsPanel(s, { again, el, esc, round }) {
  const card = el(`
    <div class="card results nc">
      <small class="lbl">THIS ROUND</small>
      <div class="statline">${s.made} baskets from ${s.thrown} shots${s.made ? ` · <b style="color:#9cf2a8">+$${s.made}</b>` : ''}</div>
      <small class="lbl">YOUR CREDIT SO FAR</small>
      <div class="final">…</div>
      <div class="meter"><i style="width:0%"></i></div>
      <div class="statline dim note"></div>
      <button class="btn primary again">KEEP SHOOTING</button>
      <button class="btn gold signin hidden" type="button">SIGN IN TO BANK YOUR BASKETS</button>
      <button class="btn gold showclaim hidden" type="button">CLAIM MY CREDIT</button>
      <form class="claim hidden" autocomplete="on">
        <p class="nc-p">Snap a photo of your business card and we’ll set up your whole profile. We review every new client, then add <b class="amt"></b> in High Point Perspective credit to your new account.</p>
        <label class="up">\u{1F4F7} Business card (front)<input type="file" name="front" accept="image/*" capture="environment" required></label>
        <label class="up light">Back of card (optional)<input type="file" name="back" accept="image/*" capture="environment"></label>
        <div class="two"><input name="first" placeholder="First name" required autocomplete="given-name"><input name="last" placeholder="Last name" required autocomplete="family-name"></div>
        <input name="phone" type="tel" placeholder="Mobile phone" required autocomplete="tel">
        <input name="brokerage" placeholder="Brokerage & office (e.g. Keller Williams, Clarks Summit)" required>
        <label class="chk"><input type="checkbox" name="isnew" required> I haven’t ordered from High Point Perspective before</label>
        <button class="btn gold" type="submit">SEND FOR REVIEW</button>
        <div class="msg"></div>
      </form>
    </div>`);
  const $ = (q) => card.querySelector(q);
  const show = (credit, posted) => {
    $('.final').textContent = '$' + credit;
    $('.meter i').style.width = (credit / MAX_CREDIT * 100) + '%';
    $('.note').textContent = credit >= MAX_CREDIT ? 'You maxed it out! \u{1F389}' : posted ? `Keep shooting — $${MAX_CREDIT - credit} more to the $${MAX_CREDIT} max` : 'Practice round: sign in so your baskets count.';
    if (credit >= MAX_CREDIT) $('.again').textContent = 'SHOOT FOR FUN';
    if (credit > 0) { $('.showclaim').classList.remove('hidden'); $('.showclaim').textContent = `CLAIM MY $${credit} CREDIT`; $('.amt').textContent = '$' + credit; }
  };
  (async () => {
    if (round && !round.guest && Cloud.email) {
      try { if (s.score > 0) await Cloud.rpc('submit_score', { p_round: round.id, p_score: s.score, p_name: 'NEW CLIENT' }); }
      catch (e) { $('.note').textContent = e.message; }
      await refreshBank(); show(bank, true);
    } else {
      show(0, false); $('.final').textContent = '$0'; $('.signin').classList.remove('hidden');
    }
  })();
  $('.signin').onclick = async () => { if (await signIn({ reason: 'Sign in with your email so every basket counts toward your credit.' })) { $('.signin').remove(); $('.note').textContent = 'Signed in! Your next round counts.'; } };
  $('.showclaim').addEventListener('click', (e) => { e.target.classList.add('hidden'); $('.claim').classList.remove('hidden'); });
  const form = $('.claim');
  form.querySelectorAll('input[type=file]').forEach(inp => inp.addEventListener('change', () => {
    const lab = inp.closest('label'); if (inp.files[0]) lab.classList.add('done'), lab.firstChild.textContent = '✔ ' + inp.files[0].name.slice(0, 24) + ' ';
  }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(form), msg = $('.msg'), btn = form.querySelector('[type=submit]');
    btn.disabled = true; msg.textContent = 'Sending…';
    try {
      const uid = Cloud.userId, stamp = Date.now();
      const front = await Cloud.upload(`${uid}/front-${stamp}.${ext(f.get('front'))}`, f.get('front'));
      if (f.get('back')?.size) await Cloud.upload(`${uid}/back-${stamp}.${ext(f.get('back'))}`, f.get('back'));
      await Cloud.rpc('new_client_signup', { p_name: `${f.get('first')} ${f.get('last')}`, p_phone: f.get('phone'), p_brokerage: f.get('brokerage'), p_card_path: front });
      form.innerHTML = `<div class="posted">\u{1F384} Thanks, <b>${esc(f.get('first'))}</b>! We’ll review your info, set up your profile from your card, and add your credit to your new account.</div>`;
    } catch (x) { msg.textContent = x.message; btn.disabled = false; }
  };
  $('.again').onclick = again;
  return card;
}
const ext = (file) => ((file?.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
