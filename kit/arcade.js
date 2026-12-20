// Carnival arcade runner: shared by all 12 games.
// Handles the stage, game loop, 3-2-1-GO, timer, buzzer beaters,
// results screen, arcade name entry and the top-5 leaderboard.
import { world, drawLogoSign } from './scenery.js?v=20261220121209';
import { Sound, Music, Voice } from './audio.js?v=20261220121209';
import { Leaderboard, cleanName, nameAllowed, NAME_MAX, carnivalStatus, boardTitle } from './leaderboard.js?v=20261220121209';
import { Cloud, signIn } from './cloud.js?v=20261220121209';
let lastName = '';   // remembered for this visit only, never saved on the phone

const CLIENT_SIGN = `<div class="clientsign"><small>\u2605 CLIENT APPRECIATION \u2605</small><b>For every High Point client, past &amp; present</b></div>`;

export const W = 540, BASE_H = 960; // logical portrait stage (taller phones get extra height)

const $ = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

export async function runArcade(mount, gameDef, opts = {}) {
  const ROUND = gameDef.duration ?? 10;
  const OVERTIME = gameDef.overtime ?? 2.0; // max wait for shots already in the air

  mount.classList.add('arcade');
  const stage = $(`<div class="stage"><canvas></canvas><div class="ui"></div></div>`);
  mount.appendChild(stage);
  const canvas = stage.querySelector('canvas');
  const ui = stage.querySelector('.ui');
  const ctx = canvas.getContext('2d');

  // ---- sizing ----
  let scale = 1;
  const view = { W, H: BASE_H };
  function fit() {
    const vw = mount.clientWidth || innerWidth, vh = mount.clientHeight || innerHeight;
    view.H = Math.round(Math.max(BASE_H, Math.min(1240, W * vh / vw)));
    const H = view.H;
    scale = Math.min(vw / W, vh / H);
    const cw = Math.round(W * scale), ch = Math.round(H * scale);
    stage.style.width = cw + 'px'; stage.style.height = ch + 'px';
    stage.style.setProperty('--s', scale);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  }
  fit();
  addEventListener('resize', fit);

  // ---- assets ----
  const kitBase = new URL('./', import.meta.url).href;
  const [assets, kitArt] = await Promise.all([
    loadAssets(gameDef.assets || {}, gameDef.base || opts.base || ''),
    loadAssets({ logo: 'art/logo.webp', hat: 'art/hat.webp',
      h_shed: 'art/humor/overpriced_shed.webp', h_camera: 'art/humor/hpp_camera.webp', h_drone: 'art/humor/stuck_drone.webp',
      h_inspector: 'art/humor/lost_inspector.webp', h_agent: 'art/humor/desperate_agent.webp', h_photog: 'art/humor/lowpoint_photographer.webp', h_sales: 'art/humor/grumpy_salesman.webp', h_realtor: 'art/humor/santa_agent.webp',
      h_seller: 'art/humor/overconfident_seller.webp', b_fil: '../games/duckpond/art/d_fil.webp', b_lender: '../games/duckpond/art/d_lender.webp', b_cash: '../games/duckpond/art/d_cash.webp', b_looking: '../games/duckpond/art/d_looking.webp', h_lowpoint: 'art/humor/lowpoint_logo.webp',
      pin_agent: 'art/humor/pin_agent.webp', pin_lender: 'art/humor/pin_lender.webp', pin_inspector: 'art/humor/pin_inspector.webp', pin_cash: 'art/humor/pin_cash.webp' }, kitBase),
  ]);
  for (const k in kitArt) if (!assets[k]) assets[k] = kitArt[k];
  const game = gameDef.create({ view, assets, sound: Sound });

  // ---- HUD ----
  const hud = $(`
    <div class="hud hidden">
      <div class="plate score"><small>SCORE</small><b>0</b></div>
      <div class="plate time"><small>TIME</small><b>10</b></div>
    </div>`);
  ui.appendChild(hud);
  const scoreEl = hud.querySelector('.score b'), timeEl = hud.querySelector('.time b'), timePlate = hud.querySelector('.time');
  const muteBtn = $(`<button class="mute" aria-label="Sound">${Sound.muted ? '🔇' : '🔊'}</button>`);
  muteBtn.onclick = (e) => { e.stopPropagation(); Sound.setMuted(!Sound.muted); muteBtn.textContent = Sound.muted ? '🔇' : '🔊'; };
  ui.appendChild(muteBtn);
  if (opts.onExit) {                                   // always-visible way back to the calendar
    const homeBtn = $(`<button class="mute home" aria-label="Back to all games">\u{1F3E0}</button>`);
    homeBtn.onclick = (e) => { e.stopPropagation(); Sound.play('click'); opts.onExit(); };
    ui.appendChild(homeBtn);
  }
  if (opts.onNext) {                                   // always-visible skip to the next game, bottom centre
    const skipBtn = $(`<button class="skipnext" aria-label="Skip to ${esc(opts.nextTitle || 'the next game')}">NEXT GAME ▶</button>`);
    ['pointerdown', 'touchstart', 'mousedown'].forEach(ev => skipBtn.addEventListener(ev, (e) => e.stopPropagation()));
    skipBtn.onclick = (e) => { e.stopPropagation(); Sound.play('click'); opts.onNext(); };
    ui.appendChild(skipBtn);
  }
  const musicBtn = $(`<button class="mute music ${Music.on ? '' : 'off'}" aria-label="Music">🎵</button>`);
  musicBtn.onclick = (e) => { e.stopPropagation(); Sound.unlock(); Music.setOn(!Music.on); musicBtn.classList.toggle('off', !Music.on); };
  ui.appendChild(musicBtn);
  const big = $(`<div class="big"></div>`);
  ui.appendChild(big);

  // ---- state ----
  let state = 'intro', t = 0, timeLeft = ROUND, lastShown = -1, overtime = 0;
  let lastScore = 0;

  function flashBig(text, cls = '') {
    big.className = 'big ' + cls; big.textContent = text;
    void big.offsetWidth; big.classList.add('show');
  }

  // ---- input (pointer → stage coordinates) ----
  const toStage = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * view.H, t: performance.now() / 1000 }; };
  canvas.addEventListener('pointerdown', (e) => {
    Sound.unlock();
    if (state === 'preroll') { skipPre = true; return; }   // tap skips the little intro scene
    if (state !== 'play') return;
    canvas.setPointerCapture(e.pointerId);
    game.pointerDown?.(toStage(e));
  });
  canvas.addEventListener('pointermove', (e) => { if (state === 'play') game.pointerMove?.(toStage(e)); });
  const up = (e) => { if (state === 'play') game.pointerUp?.(toStage(e)); };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.style.touchAction = 'none';

  // ---- flow ----
  async function showIntro() {
    state = 'intro';
    const card = $(`
      <div class="card intro">
        <div class="marquee">${gameDef.title}</div>
        <p>${gameDef.howTo}</p>
        ${gameDef.cta && gameDef.cta.url ? `<a class="btn gold cta" href="${gameDef.cta.url}" target="_blank" rel="noopener">${gameDef.cta.label}</a>` : ''}
        <div class="mini-board"></div>
        <button class="btn primary">PLAY</button>
        <div class="acct"></div>
        ${opts.onExit ? `<button class="btn ghost back">◀ ${esc(opts.exitLabel || 'ALL GAMES')}</button>` : ''}
        ${opts.onNext ? `<button class="btn ghost next">SKIP TO ${esc(opts.nextTitle || 'NEXT GAME').toUpperCase()} ▶</button>` : ''}
      </div>`);
    card.querySelector('.next')?.addEventListener('click', () => { Sound.play('click'); opts.onNext(); });
    card.querySelector('.back')?.addEventListener('click', () => { Sound.play('click'); opts.onExit(); });
    card.querySelector('.primary').onclick = () => { Sound.unlock(); Music.use(gameDef.music); Music.start(); Sound.play('click'); card.remove(); startCountdown(); };
    const acct = card.querySelector('.acct');
    let st = null;   // carnival status: phase, today's featured game, and whether this player is a client
    const clientNote = () => {
      if (!Cloud.email || gameDef.id === 'newclient' || !st?.me || st.me.is_client) return '';
      return `<small class="notclient">This email isn’t on our client list, so scores are just for fun. Ordered from us under a different email? Sign in with that one, or email nick@highpointperspective.com. New to High Point? <a href="#newclient">Play The Reluctant Realtor</a> for up to $50 credit.</small>`;
    };
    const paintAcct = () => {
      acct.innerHTML = '';   // open play: no sign-in (the prize contest is on hold)
      if (false) acct.innerHTML = Cloud.email
        ? `<small>Playing as <b>${esc(Cloud.email)}</b> · <a href="#" class="so">sign out</a></small>${clientNote()}`
        : `<button class="btn gold signin">${gameDef.id === 'newclient' ? 'SIGN IN TO EARN YOUR CREDIT' : 'SIGN IN TO PLAY FOR PRIZES'}</button>${gameDef.id === 'newclient' ? '' : '<button class="btn ghost guestbtn">PLAY AS GUEST</button><small>Prizes go to High Point clients who sign in · guests post 3 initials for 24 hours</small>'}`;
      card.querySelector('.primary').textContent = 'PLAY';
      card.querySelector('.primary').classList.remove('hidden');
      acct.querySelector('.guestbtn')?.addEventListener('click', () => card.querySelector('.primary').onclick());
      acct.querySelector('.so')?.addEventListener('click', (e) => { e.preventDefault(); Cloud.signOut(); paintAcct(); });
      acct.querySelector('.signin')?.addEventListener('click', async () => { Sound.play('click'); await signIn(); st = await carnivalStatus(); paintAcct(); });
    };
    paintAcct();
    ui.appendChild(card);
    st = await carnivalStatus();
    if (false && st?.phase === 'contest' && st.featured === gameDef.id)
      card.querySelector('.marquee').insertAdjacentHTML('afterend', `<div class="featbadge">\u2B50 TODAY’S FEATURED GAME \u00B7 TOP 3 WIN CREDIT \u2B50</div>`);
    paintAcct();
    if (!gameDef.noBoard) card.querySelector('.mini-board').innerHTML = boardHTML(await Leaderboard.top(gameDef.id), null, true, boardTitle().replace('TOP 5', 'TOP 5 TO BEAT'));
  }

  let roundP = null;
  let skipPre = false;
  function startCountdown() {
    roundP = gameDef.noBoard && !gameDef.serverRounds ? null : Leaderboard.startRound(gameDef.id).catch((e) => { flashToast(e.message); return null; });
    game.reset();
    state = gameDef.preroll ? 'preroll' : 'countdown'; skipPre = false; t = 0; timeLeft = ROUND; lastShown = -1; lastScore = 0; overtime = 0;
    scoreEl.textContent = '0'; timeEl.textContent = ROUND;
    if (gameDef.hud !== false) hud.classList.remove('hidden'); timePlate.classList.remove('hurry');
  }

  async function endRound() {
    state = 'results';
    hud.classList.add('hidden');
    const s = game.stats();
    if (gameDef.resultsPanel) {
      Sound.play(s.score ? 'best' : 'fanfare');
      const card = gameDef.resultsPanel(s, { el: $, esc, round: await (roundP || Promise.resolve(null)), again: () => { Sound.play('click'); card.remove(); startCountdown(); } });
      ui.appendChild(card); return;
    }
    const made = await Leaderboard.qualifies(gameDef.id, s.score);
    Sound.play(made ? 'best' : 'fanfare');
    showResults(s, made, await (roundP || Promise.resolve(null)));
  }

  async function showResults(s, made, round) {
    const canPost = !!(round && s.score > 0), guest = false;   // everyone posts a name now
    const toBeat = await Leaderboard.toBeat(gameDef.id);
    const card = $(`
      <div class="card results">
        <div class="ribbon ${made ? '' : 'hidden'}">NEW HIGH SCORE!</div>
        <small class="lbl">${gameDef.scoreLabel || 'SCORE'}</small>
        <div class="final">${s.score}</div>
        <div class="statline">${gameDef.statLine ? gameDef.statLine(s) : ''}</div>
        ${canPost ? `
        <form class="entry" autocomplete="off">
          <small class="lbl">${made ? 'YOU MADE THE TOP 5! ' : ''}${guest ? 'GUEST: ENTER 3 INITIALS' : 'ENTER YOUR NAME OR TEAM TO POST'}</small>
          <input class="name ${guest ? 'ini' : ''}" type="text" maxlength="${guest ? 3 : NAME_MAX}" placeholder="${guest ? 'ABC' : 'YOUR NAME'}" value="${esc(guest ? lastName.replace(/[^A-Z0-9]/g, '').slice(0, 3) : lastName)}" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done">
          
          <button class="btn gold submit" type="submit">POST MY SCORE</button>
          <div class="msg"></div>
        </form>` : `
        <div class="statline dim tobeat">${made ? 'That’s a Top 5 score!' : toBeat > 1 ? `Score <b>${toBeat}</b> to make the Top 5!` : ''}</div>
        `}

        <button class="btn primary again">PLAY AGAIN</button>
        ${gameDef.cta && gameDef.cta.url ? `<a class="btn gold cta" href="${gameDef.cta.url}" target="_blank" rel="noopener">${gameDef.cta.label}</a>` : ''}
        <div class="row">
          <button class="btn ghost lb">TOP 5</button>
          <button class="btn ghost cal">${esc(opts.exitLabel || 'ALL GAMES')}</button>
        </div>
        ${opts.onNext ? `<button class="btn ghost next">NEXT: ${esc(opts.nextTitle || 'GAME').toUpperCase()} ▶</button>` : ''}
      </div>`);
    card.querySelector('.signin')?.addEventListener('click', async () => { Sound.play('click'); if (await signIn()) card.querySelector('.signin').remove(); });
    if (canPost) {
      const form = card.querySelector('.entry'), input = form.querySelector('.name'), msg = form.querySelector('.msg'), submit = form.querySelector('.submit');
      input.addEventListener('input', () => { const c = guest ? input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) : cleanName(input.value); if (c !== input.value.toUpperCase().trim()) input.value = c; msg.textContent = ''; });
      form.onsubmit = async (e) => {
        e.preventDefault();
        const name = guest ? input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) : cleanName(input.value);
        if (guest && !name) { msg.textContent = 'Type your initials'; return; }
        if (!guest && name.length < 2) { msg.textContent = 'Type at least 2 letters'; return; }
        if (!guest && !nameAllowed(name)) { msg.textContent = 'Let’s keep it merry \u{1F385} try another name'; return; }
        submit.disabled = true; input.blur();
        try {
          lastName = name; const { rank, row } = await Leaderboard.submit(gameDef.id, { name, score: s.score, round });
          form.innerHTML = rank ? `<div class="posted">\u{1F384} <b>${esc(name)}</b> is <b>#${rank}</b> on the board!</div>` : `<div class="posted">\u{1F384} Score posted!</div>`;
          Sound.play('click');
          if (rank) setTimeout(() => showLeaderboard(row.id), 450);
        } catch (err) { msg.textContent = err.message; submit.disabled = false; }
      };
    }
    card.querySelector('.again').onclick = () => { Sound.play('click'); card.remove(); startCountdown(); };
    card.querySelector('.lb').onclick = () => showLeaderboard();
    card.querySelector('.next')?.addEventListener('click', () => { Sound.play('click'); opts.onNext(); });
    card.querySelector('.cal').onclick = () => opts.onExit ? opts.onExit() : flashToast('The advent calendar is coming soon!');
    ui.appendChild(card);
  }

  function flashToast(text) {
    const el = $(`<div class="toast">${text}</div>`); ui.appendChild(el); setTimeout(() => el.remove(), 2200);
  }

  async function showLeaderboard(highlightId) {
    const rows = await Leaderboard.top(gameDef.id);
    const modal = $(`
      <div class="modal">
        <div class="xmas-wrap">${boardHTML(rows, highlightId, false, boardTitle() === 'TOP 5' ? null : 'PRACTICE TOP 5')}
          <button class="btn primary close">CLOSE</button>
        </div>
      </div>`);
    modal.querySelector('.close').onclick = () => { Sound.play('click'); modal.remove(); };
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
    ui.appendChild(modal);
  }

  // ---- loop ----
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    t += dt;

    if (state === 'preroll') {           // a short scene before the countdown (e.g. the chimney sweep)
      if (t >= gameDef.preroll || skipPre) { state = 'countdown'; t = 0; game.prerollDone?.(); }
    } else if (state === 'countdown') {
      const n = 3 - Math.floor(t / 0.75);
      if (n !== lastShown) {
        lastShown = n;
        if (n > 0) { flashBig(String(n), 'count'); Sound.play('count'); }
        else { flashBig('GO!', 'go'); Sound.play('go'); state = 'play'; t = 0; }
      }
    } else if (state === 'play') {
      timeLeft = Math.max(0, ROUND - t);
      const shown = Math.ceil(timeLeft);
      if (+timeEl.textContent !== shown) {
        timeEl.textContent = shown;
        if (shown <= 3 && shown > 0) { Sound.play('tick'); timePlate.classList.add('hurry'); }
      }
      if (game.done?.()) {               // games that end on their own (e.g. a race finishing)
        game.pointerCancel?.(); state = 'overtime'; overtime = 0;
      } else if (timeLeft <= 0) {
        game.pointerCancel?.();
        Sound.play('buzzer'); flashBig('TIME!', 'time');
        state = 'overtime'; overtime = 0;
      }
    } else if (state === 'overtime') {
      overtime += dt;
      if ((!game.liveShots() && overtime > 0.6) || overtime > OVERTIME) endRound();
    }

    game.update(dt, state, { timeLeft: state === 'play' ? Math.max(0, ROUND - t) : state === 'countdown' ? ROUND : 0, round: ROUND });
    const sc = game.stats().score;
    if (sc !== lastScore) {
      lastScore = sc; scoreEl.textContent = sc;
      scoreEl.parentElement.classList.remove('pop'); void scoreEl.offsetWidth; scoreEl.parentElement.classList.add('pop');
    }
    game.render(ctx, state);
    // the High Point logo: same spot in every game, just under the scoreboard, always visible
    ctx.save(); world(view).apply(ctx); drawLogoSign(ctx, assets, performance.now() / 1000, { cx: view.W / 2, cy: 158, w: 200, ...(gameDef.logo || {}) }); ctx.restore();
    if (alive) requestAnimationFrame(frame);
  }
  let alive = true;
  requestAnimationFrame(frame);
  showIntro();
  return { destroy() { alive = false; removeEventListener('resize', fit); try { Voice.stop(); Music.stop(); } catch {} stage.remove(); mount.classList.remove('arcade'); } };
}

async function loadAssets(manifest, base) {
  const out = {};
  await Promise.all(Object.entries(manifest).map(([k, src]) => new Promise((res) => {
    const img = new Image();
    img.onload = () => { out[k] = img; res(); };
    img.onerror = () => res(); // missing art → game uses its drawn fallback
    img.src = base + src;
  })));
  return out;
}

const esc = (v) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ORN = ['gold', 'silver', 'bronze', 'red', 'green'];
// Christmas "TOP 5" board: snowy wooden sign, string lights, ornament rank badges
export function boardHTML(rows, highlightId, compact = false, title = null, scoreFmt = (v) => v) {
  const bulbs = Array.from({ length: 11 }, (_, i) => `<i style="--d:${(i * 0.37) % 1.4}s"></i>`).join('');
  const line = (r, i) => `
    <div class="xr ${r.id === highlightId ? 'me' : ''} ${r.guest ? 'guest' : ''}">
      <span class="orn ${ORN[i] || 'red'}">${i + 1}</span>
      <span class="in">${esc(r.name)}${r.guest ? '<em>GUEST</em>' : ''}</span>
      <span class="dots"></span>
      <span class="sc">${esc(scoreFmt(r.score))}</span>
    </div>`;
  return `
    <div class="xmas-board ${compact ? 'compact' : ''}">
      <div class="snowcap"></div>
      <div class="bulbs">${bulbs}</div>
      <div class="xb-title">${title || (compact ? 'TOP 5 TO BEAT' : 'TOP 5 HIGH SCORES')}</div>
      ${rows.length ? rows.map(line).join('') : '<div class="xr empty">Be the first on the board!</div>'}
    </div>`;
}
