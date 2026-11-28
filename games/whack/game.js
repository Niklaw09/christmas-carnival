// ELF WHACK-A-MOLE — bonk the elves popping out of the presents. Don't bonk Santa!
// The pop-up pattern is fixed (same for every player) and gets quicker as the round goes on.
import { makeBlocker } from '../../kit/blocker.js?v=20261128104150';
import { Voice } from '../../kit/audio.js?v=20261128104150';
import { world, drawCover, drawLogoSign, makeSnow, makeFx, drawHint, rng, drawBubble, drawProp, drawHiddenCamera } from '../../kit/scenery.js?v=20261128104150';
// Things elves say on shoot day (only from the top row, so they never cover a target)
const LINES = ['Can we get the photos tonight? We want them for Christmas morning!', 'My cousin got a drone for Christmas.', 'Can you Photoshop the Christmas lights off the house?', 'Can you make the living room fit a 20-foot Christmas tree?', 'The house isn’t quite ready. They’re still unwrapping presents.', 'Can you remove the neighbor’s inflatable Santa?', 'It’s only a quick shoot! You’ll be home before Christmas dinner!', 'The seller forgot we were coming. They’re still in their Christmas pajamas.', 'Can you make it look like July? And leave the Christmas lights?', 'My cousin has a drone. And a reindeer.', 'Can you make the gingerbread house look bigger?', 'The workshop isn’t quite ready.', 'Can you make it look like it’s not snowing?'];
const ELF_VOICE = (i) => new URL(`../../kit/voice/elf_${i + 1}.mp3`, import.meta.url).href;

// Box openings (stage px): x centre, y of the front rim (elves hide below it), opening width
const HOLES = [
  [95, 345, 128], [270, 345, 128], [447, 345, 128],
  [72, 485, 140], [270, 485, 140], [468, 485, 140],
  [68, 633, 150], [272, 633, 150], [470, 633, 150],
];

export default {
  id: 'whack',
  base: new URL('./', import.meta.url).href,
  title: 'Elf Whack-a-Mole',
  howTo: 'Bonk the cheeky elves as they pop out of the presents: <b>+1</b> each. But <b>don’t bonk Santa</b> (−2)!',
  duration: 20, overtime: 0.2, music: { song: 'deckHalls', tempo: 172 },
  scoreLabel: 'ELVES BONKED',
  statLine: (s) => `${s.made} elves bonked · ${s.missed} got away${s.santa ? ` · bonked Santa ${s.santa}×!` : ''}`,
  assets: {
    background: 'art/background.webp',
    elf1: 'art/elf1.webp', elf2: 'art/elf2.webp', elf3: 'art/elf3.webp', dizzy: 'art/dizzy.webp', santa: 'art/santa.webp', mallet: 'art/mallet.webp',
  },
  create,
};

function create({ view, assets, sound }) {
  let elfTalk = null;
  Voice.preload(LINES.map((_, i) => ELF_VOICE(i)));
  const W = view.W;
  const snow = makeSnow(W, [40, 20, 5]); const fx = makeFx();
  let t = 0, playT, rand, pops, nextPop, score, made, missed, santaHits, swings, tapped = false, streak;

  const blocker = makeBlocker(assets, sound, fx, { who: ['photog', 'lender', 'agent', 'cash', 'looking', 'fil', 'seller', 'inspector'], at: 4.4, x: 270, y: 560, h: 230, from: 'right', stay: 2.0 });
  function reset() { elfTalk = null; blocker.reset();
    rand = rng(1216); playT = 0; pops = []; nextPop = 0.15; score = 0; made = 0; missed = 0; santaHits = 0; swings = []; streak = 0; fx.clear();
  }
  reset();

  function spawn() {
    const free = HOLES.map((_, i) => i).filter(i => !pops.some(p => p.hole === i));
    if (!free.length) return;
    const hole = free[Math.floor(rand() * free.length)];
    const isSanta = rand() < 0.16;
    const stay = Math.max(0.5, 1.0 - playT * 0.025);
    const p = { hole, kind: isSanta ? 'santa' : ['elf1', 'elf2', 'elf3'][Math.floor(rand() * 3)], t: 0, stay, hit: false, hitT: 0 };
    if (hole < 3 && !isSanta && !pops.some(q => q.line) && rand() < 0.45) p.li = Math.floor(rand() * LINES.length); p.line = LINES[p.li];
    pops.push(p);
  }

  // 0 → 1 → 0 pop height
  const up = (p) => {
    if (p.hit) return Math.max(0, 1 - p.hitT / 0.35);
    const rise = 0.12, total = p.stay;
    if (p.t < rise) return p.t / rise;
    if (p.t > total - rise) return Math.max(0, (total - p.t) / rise);
    return 1;
  };
  const elfH = (hole) => HOLES[hole][2] * 1.05;

  function pointerDown(pt) {
    pt = world(view).pt(pt); tapped = true;
    if (blocker.hits(pt.x, pt.y)) return;   // tapped the interloper instead
    swings.push({ x: pt.x, y: pt.y, t: 0 });
    let hit = null;
    for (const p of pops) {
      if (p.hit) continue;
      const [x, y, w] = HOLES[p.hole], u = up(p);
      if (u < 0.35) continue;
      const top = y - elfH(p.hole) * u;
      if (Math.abs(pt.x - x) < w * 0.55 && pt.y > top - 20 && pt.y < y + 30) { hit = p; break; }
    }
    if (!hit) { sound.play('thud'); streak = 0; return; }
    hit.hit = true; hit.hitT = 0;
    const [x, y] = HOLES[hit.hole];
    if (hit.kind === 'santa') {
      score = Math.max(0, score - 2); santaHits++; streak = 0; sound.play('buzzer');
      fx.text('HO HO NO! −2', x, y - 120, { size: 30, color: '#ff8a9a', life: 1 });
    } else {
      score++; made++; streak++; sound.play('rim'); sound.play('score', Math.min(8, streak - 1));
      fx.burst(x, y - 70, 14); fx.text('+1', x, y - 110);
      if (streak >= 4 && streak % 2 === 0) fx.text(`${streak} IN A ROW!`, W / 2, 250, { size: 30, color: '#bff3ff', life: 1 });
    }
  }

  function update(dt, state) {
    blocker.update(dt, state);
    t += dt; snow.update(dt, t, 1000); fx.update(dt);
    if (state === 'play') {
      playT += dt; nextPop -= dt;
      if (nextPop <= 0) { spawn(); if (playT > 4 && rand() < 0.35) spawn(); nextPop = Math.max(0.28, 0.55 - playT * 0.0125); }
    }
    for (const p of pops) { p.t += dt; if (p.hit) p.hitT += dt; }
    for (const p of pops) if (!p.hit && p.t >= p.stay && p.kind !== 'santa') { missed++; streak = 0; }
    pops = pops.filter(p => p.hit ? p.hitT < 0.35 : p.t < p.stay);
    for (const s of swings) s.t += dt;
    swings = swings.filter(s => s.t < 0.22);
  }

  function render(ctx, state) {
    ctx.save(); world(view).apply(ctx);
    if (assets.background) drawCover(ctx, assets.background, W, 960);
    drawLogoSign(ctx, assets, t, { cx: W / 2, cy: 770, w: 230 });
    drawProp(ctx, assets.h_inspector, 455, 948, 150);
    drawHiddenCamera(ctx, assets, 60, 260, 20);
    for (const p of pops) {
      const [x, y, w] = HOLES[p.hole], u = up(p); if (u <= 0) continue;
      const img = assets[p.hit && p.kind !== 'santa' ? 'dizzy' : p.kind];
      const h = elfH(p.hole), iw = img ? h * img.width / img.height : w;
      ctx.save();
      ctx.beginPath(); ctx.rect(x - w, y - h * 1.6, w * 2, h * 1.6); ctx.clip();   // hide below the front rim
      const yy = y - h * u + 6, wob = p.hit ? Math.sin(p.hitT * 40) * 0.08 : 0;
      ctx.translate(x, yy + h); ctx.rotate(wob);
      if (img) ctx.drawImage(img, -iw / 2, -h, iw, h);
      else { ctx.fillStyle = p.kind === 'santa' ? '#c8102e' : '#2f8f4e'; ctx.fillRect(-w * 0.35, -h, w * 0.7, h); ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(0, -h * 0.7, w * 0.25, 0, 6.29); ctx.fill(); }
      ctx.restore();
    }
    // shoot-day requests (top row only)
    // elf one-liners: spoken (and shown) only when the recording actually plays
    for (const p of pops) if (p.line && !p.said && !p.hit && up(p) > 0.6) {
      p.said = true; const [x, y] = HOLES[p.hole]; const d = Voice.say(ELF_VOICE(p.li));
      if (d) elfTalk = { text: p.line, x: Math.max(110, Math.min(430, x)), y: y - elfH(p.hole) + 4, until: performance.now() + d * 1000 };
    }
    if (elfTalk && performance.now() < elfTalk.until) drawBubble(ctx, elfTalk.x, elfTalk.y, elfTalk.text, 1, { size: 13, maxW: 170 });
    // mallet swings
    for (const s of swings) {
      const u = s.t / 0.22, img = assets.mallet, sz = 120;
      ctx.save(); ctx.translate(s.x + 40, s.y - 30); ctx.rotate(-0.9 + Math.sin(Math.min(1, u * 2) * Math.PI / 2) * 1.1); ctx.globalAlpha = 1 - Math.max(0, u - 0.6) / 0.4;
      if (img) ctx.drawImage(img, -sz * 0.85, -sz * 0.85, sz, sz * img.height / img.width);
      ctx.restore();
    }
    blocker.draw(ctx);
    fx.draw(ctx);
    if (state === 'countdown' || (state === 'play' && !tapped)) drawHint(ctx, t, 270, 485, 'TAP THE ELVES!', 'tap');
    snow.draw(ctx);
    ctx.restore();
  }

  return {
    reset, update, render, pointerDown,
    liveShots: () => false,
    stats: () => ({ score, made, missed, santa: santaHits, thrown: made, buzzer: 0 }),
  };
}
