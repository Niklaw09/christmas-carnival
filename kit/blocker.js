// "Interloper" — once per round a real-estate character walks into the shot path,
// blocks anything that hits them for a couple of seconds, says a line, and leaves.
// Timing and position are fixed per game, so every player faces the same obstacle.
import { drawBubble } from './scenery.js?v=20261128120657';
import { Voice } from './audio.js?v=20261128120657';

export const CAST = {
  fil: { img: 'b_fil', name: 'The Father-in-Law', lines: ['I would’ve offered less.', 'I bought my first house for $32,000.', 'That’s a $20 fix. I know a guy.', 'You don’t need an inspector. You’ve got me.', 'I’d wait until the market crashes.'] },
  inspector: { img: 'h_inspector', name: 'The Inspector', lines: ['That’s going in the report.', 'Interesting. Never seen that before.', 'Santa’s not getting down that chimney.', 'Good news! It’s only 87 pages.', 'That’s certainly one way to wire an outlet.'] },
  agent: { img: 'h_agent', name: 'The Desperate Agent', lines: ['Have you thought about selling?', 'Are you married to your Realtor?', 'Merry Christmas! Know anyone looking to buy?', 'I even put my QR code on the Christmas cookies.', 'My family stopped inviting me to open houses. I mean, holidays.'] },
  // the old Scrooge-style figure, repurposed: a grumpy old-school salesman with a clipboard
  realtor: { img: 'h_realtor', name: 'The Reluctant Realtor', lines: ['I’ll take my own photos, thank you. My phone has a snow filter.', 'Who needs a drone? I’ve got eight tiny reindeer.', 'Wide angle? I’ll just back up into the chimney.', 'Twilight photos? I’ll plug in the Christmas lights.', 'That’s not blurry. That’s snowfall.', 'Floor plan? It’s a house. It’s got rooms. Ho ho ho.', 'My nephew got a camera for Christmas. He’s basically a pro.', 'My thumb in the corner? That’s my signature.'] },
  photog: { img: 'h_sales', name: 'The Grumpy Old Salesman', voice: 'sales', lines: ['Put that eggnog down! Eggnog is for closers only!', 'A-B-C. Always. Be. Christmassing!', 'The Christmas tree is weak? YOU’RE weak!', 'First prize is a Cadillac. Second prize is a pair of Christmas socks. Third prize? You’re working Christmas morning!', 'You see these presents? You get a candy cane.', 'You want the good leads? You couldn’t sell a fireplace to a freezing elf!', 'You call yourself a salesman? Sell me this gingerbread house!', 'You’re on the nice list? Congratulations. You’re still not on the leaderboard.', 'You want to know what I got you for Christmas? A stack of cold leads.'] },
  seller: { img: 'h_seller', name: 'The Overconfident Seller', lines: ['I painted the kitchen. It’s worth $2M now.', 'Zillow says it’s worth more.', 'Those aren’t cracks. That’s character.', 'I’m including the Christmas decorations. Add another $10K.', 'My neighbor sold in 2006. Let’s use that comp.'] },
  lender: { img: 'b_lender', name: 'The Lender', lines: ['Just one more document…', 'Why did you buy a truck yesterday?', 'We’re clear to… actually, hold on.', 'I need a paper trail for that $20 from Grandma.', 'You’ll be home for Christmas. I didn’t say which Christmas.'] },
  cash: { img: 'b_cash', name: 'The Cash Buyer', lines: ['Cash offer, no contingencies.', 'They’re asking $400K? Tell ’em $175K.', 'Did I mention I’m paying cash?', 'I’ll close tomorrow. But I want the riding mower.', 'Even Santa knows cash is king.'] },
  looking: { img: 'b_looking', name: 'Just Looking', lines: ['We might buy in 5 years.', 'We’re not preapproved, but we’re free all Saturday.', 'We love it! Can you find the exact same house for half the price?', 'We mostly wanted to see how they decorated for Christmas.', 'Can we see it again? This time with my father-in-law.'] },
};
// NEPA lines (kit/voice/nepa_<n>.mp3), each given to the character it suits; two different voices recorded them
export const NEPA = [
  { key: 'fil', text: 'Lake Wally what?', n: 1 },
  { key: 'fil', text: 'Dickson City in December? Not a chance.', n: 2 },
  { key: 'fil', text: 'That’s not a pothole. That’s a pool.', n: 3 },
  { key: 'fil', text: 'Eighty-one at five? No thank you.', n: 4 },
  { key: 'cash', text: 'Cash offer. Plus an Old Forge pizza.', n: 5 },
  { key: 'looking', text: 'Is it near a Sheetz? Or a Wawa?', n: 6 },
  { key: 'inspector', text: 'This furnace is older than Steamtown.', n: 7 },
  { key: 'seller', text: 'Lake Wally what?', n: 8 },
  { key: 'seller', text: 'Those potholes are water features.', n: 9 },
  { key: 'agent', text: 'Wilkes-Barre… Wilkes-Barry… Wilkes-Beary!', n: 10 },
  { key: 'lender', text: 'Looks like PennDOT’s having their Christmas party on 81 again.', n: 11 },
];
export const nepaClip = (n) => new URL(`./voice/nepa_${n}.mp3`, import.meta.url).href;
// in the games, roughly every 4th or 5th character appearance gets a NEPA line
let appearances = 0, nextNepa = 4 + Math.floor(Math.random() * 2);
const nepaBag = {};
function pickNepa(key) {
  const mine = NEPA.filter(l => l.key === key); if (!mine.length) return null;
  if (!nepaBag[key] || !nepaBag[key].length) nepaBag[key] = [...mine].sort(() => Math.random() - 0.5);
  return nepaBag[key].pop();
}
// recorded voices so far (kit/voice/<key>_<1..5>.mp3, same order as lines)
export const VOICED = { fil: 5, inspector: 5, seller: 5, lender: 5, cash: 5, looking: 5, agent: 4, photog: 9, realtor: 8 };  // how many lines have recordings (in order)
const clip = (key, i) => new URL(`./voice/${CAST[key].voice || key}_${i + 1}.mp3`, import.meta.url).href;
const voiced = (key, i) => i < (VOICED[key] || 0);
// each character works through all five lines in a shuffled order before repeating
const bags = {};
function nextLine(key) {
  const n = VOICED[key] || CAST[key].lines.length;   // only lines that have a recording
  if (!bags[key] || !bags[key].length) { const b = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } bags[key] = b; }
  return bags[key].pop();
}
const preload = (key) => { const n = VOICED[key] || 0; if (n) Voice.preload(CAST[key].lines.slice(0, n).map((_, i) => clip(key, i))); Voice.preload(NEPA.filter(l => l.key === key).map(l => nepaClip(l.n))); };

// opts: { who, at: seconds into play, x, y (feet), h, from: 'left'|'right', stay, box: [halfW, height] }
export function makeBlocker(assets, sound, fx, opts) {
  const list = [].concat(opts.who || 'fil'); let round = -2, key = list[0], who = CAST[key], talk = 0;
  const o = { at: 4.2, x: 270, y: 640, h: 170, from: 'right', stay: 2.4, ...opts };
  // characters now pop in at the side of the screen and just talk; they never block shots
  o.h = Math.round(o.h * 0.85); o.x = o.from === 'left' ? 82 : 458;
  let t = 0, phase = 'wait', pt = 0, blocked = 0, line = '', li = 0, nepa = null;
  const startX = o.from === 'left' ? -120 : 660;
  const pos = () => {
    if (phase === 'in') return startX + (o.x - startX) * ease(Math.min(1, pt / 0.5));
    if (phase === 'out') return o.x + (startX - o.x) * ease(Math.min(1, pt / 0.5));
    return o.x;
  };
  const ease = (u) => 1 - (1 - u) * (1 - u);
  const api = {
    reset() { t = 0; phase = 'wait'; pt = 0; blocked = 0; talk = 0; round++; key = list[((round % list.length) + list.length) % list.length]; if (!CAST[key]) key = 'fil'; who = CAST[key]; preload(key); preload(list[((round + 1) % list.length + list.length) % list.length]); },  // rotates the cast each round
    get active() { return phase === 'in' || phase === 'here'; },
    update(dt, state) {
      if (state === 'play' || state === 'overtime') t += dt;
      pt += dt; if (talk > 0) talk -= dt;
      if (phase === 'wait' && t >= o.at && state === 'play') {
        phase = 'in'; pt = 0; nepa = null; appearances++;
        if (appearances >= nextNepa) { nepa = pickNepa(key); if (nepa) { appearances = 0; nextNepa = 4 + Math.floor(Math.random() * 2); } }
        if (nepa) line = nepa.text; else { li = nextLine(key); line = who.lines[li]; }
        sound.play('swish'); fx.text(who.name + '!', 270, 230, { size: 26, color: '#ffe08a', life: 1.4 });
      } else if (phase === 'in' && pt >= 0.5) { phase = 'here'; pt = 0; const url = nepa ? nepaClip(nepa.n) : voiced(key, li) ? clip(key, li) : null; if (url) { const d = Voice.say(url, true); talk = d ? d : 0; } }
      else if (phase === 'here' && pt >= o.stay) { phase = 'out'; pt = 0; }
      else if (phase === 'out' && pt >= 0.5) phase = 'gone';
    },
    // is this screen point (stage px) behind the character right now?
    hits(px, py) {
      return false;   // no more blocking: characters stand off to the side
      if (!api.active) return false;
      const img = assets[who.img], w = img ? o.h * img.width / img.height : o.h * 0.6;
      const hw = (o.box ? o.box[0] : w * 0.42), hh = o.box ? o.box[1] : o.h * 0.92;
      const x = pos();
      if (Math.abs(px - x) < hw && py < o.y && py > o.y - hh) {
        blocked++; sound.play('thud'); fx.puff(px, py, 12, '#ffffff', 0.6);
        fx.text('BLOCKED!', x, o.y - o.h - 20, { size: 30, color: '#ff9aa8' });
        return true;
      }
      return false;
    },
    draw(ctx) {
      if (phase === 'wait' || phase === 'gone') return;
      const img = assets[who.img]; if (!img) return;
      const x = pos(), w = o.h * img.width / img.height;
      const bob = Math.abs(Math.sin(pt * (phase === 'here' ? 3 : 12))) * (phase === 'here' ? 3 : 8);
      ctx.save();
      ctx.fillStyle = 'rgba(10,10,30,.35)'; ctx.beginPath(); ctx.ellipse(x, o.y, w * 0.4, 10, 0, 0, 6.29); ctx.fill();
      ctx.translate(x, o.y - bob); if ((o.from === 'right') !== (phase === 'out')) ctx.scale(-1, 1);
      ctx.rotate(phase === 'here' ? Math.sin(pt * 2.5) * 0.04 : 0);
      ctx.drawImage(img, -w / 2, -o.h, w, o.h); ctx.restore();
      if (phase === 'here' || (phase === 'out' && talk > 0)) drawBubble(ctx, Math.max(140, Math.min(400, x)), o.y - o.h - 4, line, phase === 'here' ? Math.min(1, pt * 4) : 1, { size: 14, maxW: 170 });
    },
  };
  return api;
}

// A character "posted up" in a scene: stands off to the side and heckles every few seconds.
export function makeHeckler(assets, { key = 'photog', x = 470, y = 620, h = 180, every = 6, first = 1.2, flip = false } = {}) {
  let t = 0, next = first, show = 0, line = '';
  preload(key);
  return {
    reset() { t = 0; next = first; show = 0; },
    update(dt, quiet = false) {
      t += dt; if (show > 0) show -= dt;
      if (quiet) { if (show > 0) { show = 0; next = t + 2.5; } return; }  // hush while an interloper has the floor
      if (t >= next && show <= 0 && !Voice.busy) {
        const i = nextLine(key); line = CAST[key].lines[i];
        const d = voiced(key, i) ? Voice.say(clip(key, i)) : 0;
        show = d || Math.min(4.5, 1.6 + line.length * 0.035);
        next = t + show + every * (0.75 + Math.random() * 0.5);
      }
    },
    draw(ctx) {
      const img = assets[CAST[key].img]; if (!img) return;
      const w = h * img.width / img.height, talking = show > 0;
      const bob = talking ? Math.abs(Math.sin(t * 9)) * 3 : Math.sin(t * 1.5) * 1.2;
      ctx.save(); ctx.fillStyle = 'rgba(10,10,30,.35)'; ctx.beginPath(); ctx.ellipse(x, y, w * 0.38, 8, 0, 0, 6.29); ctx.fill();
      ctx.translate(x, y - bob); if (flip) ctx.scale(-1, 1); ctx.rotate(talking ? Math.sin(t * 6) * 0.03 : 0);
      ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore();
      if (talking) drawBubble(ctx, Math.max(110, Math.min(395, x - 30)), y - h - 2, line, 1, { size: 13, maxW: 175 });
    },
  };
}
