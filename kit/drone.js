// The High Point drone: buzzes across, drops a present on a little parachute, and keeps going.
// Just for fun: no tapping, no points. Pass sound so it can buzz.
// hit(x, y, r): a ball at that screen point knocks it out of the sky (it spins down, smoking, and crashes).
export function makeDrone({ times = [5, 13], y = 150, land = 640, sound = null } = {}) {
  let t = 0, playT = 0, queue = [], drone = null, gifts = [], pops = [], wrecks = [], smoke = [];
  const reset = () => { t = 0; playT = 0; queue = [...times]; drone = null; gifts = []; pops = []; wrecks = []; smoke = []; };
  reset();
  function update(dt, playing) {
    t += dt;
    if (playing) { playT += dt; if (queue.length && playT >= queue[0]) { queue.shift(); drone = { x: 600, dropped: false, dropX: 150 + ((playT * 97) % 240) }; sound?.play('drone', 3.2); } }
    if (drone) {
      drone.x -= 210 * dt;
      if (!drone.dropped && drone.x <= drone.dropX) { drone.dropped = true; gifts.push({ x: drone.x, y: y + 26, vy: 40, sway: 0, t: 0 }); }
      if (drone.x < -90) drone = null;
    }
    for (const g of gifts) { g.t += dt; g.vy = Math.min(115, g.vy + 60 * dt); g.y += g.vy * dt; g.sway = Math.sin(g.t * 2.4) * 18; }
    for (const g of gifts) if (g.y >= land) { g.dead = true; pops.push({ x: g.x + g.sway, y: land, t: 0 }); }
    gifts = gifts.filter(g => !g.dead);
    for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 1.2);
    // knocked-down drones: tumble, smoke, crash
    for (const w of wrecks) {
      w.t += dt;
      if (!w.down) {
        w.vy += 520 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.rot += w.spin * dt;
        if (Math.random() < dt * 30) smoke.push({ x: w.x, y: w.y, r: 6 + Math.random() * 6, t: 0, vx: (Math.random() - 0.5) * 30, vy: -30 - Math.random() * 30 });
        if (w.y >= land) { w.down = true; w.y = land; w.t = 0; sound?.play('crash'); sound?.play('thud'); for (let i = 0; i < 14; i++) smoke.push({ x: w.x + (Math.random() - 0.5) * 50, y: land - Math.random() * 20, r: 10 + Math.random() * 12, t: 0, vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 60 }); }
      } else if (Math.random() < dt * 6) smoke.push({ x: w.x + (Math.random() - 0.5) * 20, y: w.y - 10, r: 6 + Math.random() * 5, t: 0, vx: 8, vy: -25 });
    }
    wrecks = wrecks.filter(w => !(w.down && w.t > 3.2));
    for (const m of smoke) { m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.r += 14 * dt; }
    smoke = smoke.filter(m => m.t < 1.4);
  }
  // a ball at screen point (x, y) with radius r: did it hit the drone? If so, down it goes.
  function hit(x, yy, r = 12) {
    if (!drone) return false;
    if (Math.abs(x - drone.x) > 70 + r || Math.abs(yy - y) > 26 + r) return false;
    wrecks.push({ x: drone.x, y, vx: -120 + (x < drone.x ? 90 : -40), vy: -160, rot: 0, spin: (x < drone.x ? 1 : -1) * 9, t: 0, down: false });
    if (!drone.dropped) { drone.dropped = true; gifts.push({ x: drone.x, y: y + 26, vy: 60, sway: 0, t: 0 }); }   // the present still parachutes down
    drone = null;
    sound?.play('rim'); sound?.play('whoops');
    return true;
  }
  function drawDrone(ctx, x, yy, broken = false) {
    ctx.save(); ctx.translate(x, yy + (broken ? 0 : Math.sin(t * 5) * 3)); ctx.scale(1.5, 1.5);
    ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const [ax, ay] of [[-34, -8], [34, -8]]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ax, ay); ctx.stroke(); }
    for (const ax of [-34, 34]) {             // spinning rotors
      ctx.save(); ctx.translate(ax, -12); ctx.scale(1, 0.28); ctx.rotate(broken ? ax : t * 40);
      ctx.fillStyle = 'rgba(220,230,255,.55)'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#2b2b33'; ctx.fillRect(ax - 3, -14, 6, 7);
    }
    ctx.fillStyle = '#eef1f6'; ctx.beginPath(); ctx.roundRect(-22, -8, 44, 18, 7); ctx.fill();
    ctx.fillStyle = '#1e6fd9'; ctx.beginPath(); ctx.arc(0, 1, 6, 0, Math.PI * 2); ctx.fill();          // camera lens (the "o" in High Point)
    ctx.fillStyle = '#c8102e'; ctx.font = '800 9px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('HIGH POINT', 0, 20);
    ctx.fillStyle = (Math.floor(t * 4) % 2) ? '#ff4040' : '#40ff70'; ctx.beginPath(); ctx.arc(-18, 0, 2.5, 0, Math.PI * 2); ctx.arc(18, 0, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function drawGift(ctx, x, yy) {
    ctx.save(); ctx.translate(x, yy);
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5;                 // parachute lines + canopy
    ctx.beginPath(); ctx.moveTo(-16, -14); ctx.lineTo(-30, -52); ctx.moveTo(16, -14); ctx.lineTo(30, -52); ctx.stroke();
    ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.ellipse(0, -52, 34, 18, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -52, 12, 18, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#2f8a3c'; ctx.fillRect(-18, -14, 36, 30);                       // present
    ctx.fillStyle = '#f6c453'; ctx.fillRect(-4, -14, 8, 30); ctx.fillRect(-18, -3, 36, 7);
    ctx.beginPath(); ctx.ellipse(-7, -17, 7, 4, -0.5, 0, Math.PI * 2); ctx.ellipse(7, -17, 7, 4, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function draw(ctx) {
    for (const m of smoke) {
      const a = (1 - m.t / 1.4) * 0.5, g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r);
      g.addColorStop(0, `rgba(70,70,80,${a})`); g.addColorStop(1, 'rgba(70,70,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
    }
    for (const w of wrecks) {
      ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.down ? 0.5 : w.rot); ctx.translate(-w.x, -w.y);
      ctx.globalAlpha = w.down ? Math.max(0, 1 - Math.max(0, w.t - 2.4) / 0.8) : 1;
      drawDrone(ctx, w.x, w.y, true); ctx.restore();
      if (w.down && w.t < 1.6) { ctx.save(); ctx.globalAlpha = Math.min(1, (1.6 - w.t) * 2); ctx.textAlign = 'center'; ctx.fillStyle = '#ffe08a'; ctx.strokeStyle = '#5a0613'; ctx.lineWidth = 5; ctx.font = '800 22px Nunito, sans-serif';
        const tx = Math.max(140, Math.min(400, w.x)); ctx.strokeText('DRONE DOWN!', tx, w.y - 40 - w.t * 20); ctx.fillText('DRONE DOWN!', tx, w.y - 40 - w.t * 20); ctx.restore(); }
    }
    if (drone) drawDrone(ctx, drone.x, y);
    for (const g of gifts) {
      drawGift(ctx, g.x + g.sway, g.y);
    }
    for (const p of pops) {
      ctx.save(); ctx.globalAlpha = 1 - p.t / 1.2; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff6e3'; ctx.font = '800 18px Nunito, sans-serif';
      ctx.fillText('Delivered by High Point drone!', Math.max(150, Math.min(390, p.x)), p.y - 30 - p.t * 40);
      ctx.restore();
    }
  }
  return { reset, update, draw, hit };
}
