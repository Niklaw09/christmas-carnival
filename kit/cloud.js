// Supabase connection (no library needed): email-code sign-in + server functions.
// The publishable key is safe to ship in a web page; all rules live in the database.
const BASE = 'https://dzszscbxpyzgsffwjsih.supabase.co';
const KEY = 'sb_publishable_hf_maxuT4yrrtjUSll7_QA_iZREYAXQ';
const STORE = 'carnival.auth';

let session = (() => { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } })();
const listeners = new Set();
function setSession(s) {
  session = s;
  try { s ? localStorage.setItem(STORE, JSON.stringify(s)) : localStorage.removeItem(STORE); } catch {}
  listeners.forEach(f => { try { f(); } catch {} });
}
function keep(json) {
  return { access_token: json.access_token, refresh_token: json.refresh_token,
    expires_at: json.expires_at || Math.floor(Date.now() / 1000) + (json.expires_in || 3600), email: json.user?.email || session?.email, id: json.user?.id || session?.id };
}
async function post(path, body, token) {
  let res;
  try { res = await fetch(BASE + path, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body || {}),
  }); } catch { throw new Error('Can’t reach the carnival server. (Sign-in works on the live site, not in this preview.)'); }
  const text = await res.text(); let json = null; try { json = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) throw new Error(friendly(json?.message || json?.msg || json?.error_description || json?.error || 'Something went wrong. Try again.'));
  return json;
}
function friendly(m) {
  if (/rate limit|security purposes|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  if (/expired|invalid/i.test(m) && /otp|token|code/i.test(m)) return 'That code didn’t work. Check it or send a new one.';
  return m;
}
async function token() {
  if (!session) return null;
  if (Date.now() / 1000 > session.expires_at - 60) {
    try { setSession(keep(await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token }))); }
    catch { setSession(null); return null; }
  }
  return session.access_token;
}

export const Cloud = {
  get email() { return session?.email || null; },
  get userId() { return session?.id || null; },
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  // 1) email a 6-digit code (creates the account the first time)
  async sendCode(email) {
    email = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address');
    await post('/auth/v1/otp', { email, create_user: true });
    return email;
  },
  // 2) check the code and stay signed in on this device
  async verify(email, code) {
    code = String(code || '').replace(/\D/g, '');
    if (code.length < 6) throw new Error('Enter the code from your email');
    setSession(keep(await post('/auth/v1/verify', { type: 'email', email, token: code })));
  },
  signOut() { setSession(null); },
  async rpc(name, args = {}) { return post('/rest/v1/rpc/' + name, args, await token()); },
  async cardUrl(path) {
    const r = await post(`/storage/v1/object/sign/business-cards/${path}`, { expiresIn: 3600 }, await token());
    return BASE + '/storage/v1' + r.signedURL;
  },
  async upload(path, file) {
    const t = await token(); if (!t) throw new Error('Please sign in');
    const res = await fetch(`${BASE}/storage/v1/object/business-cards/${path}`, {
      method: 'POST', headers: { apikey: KEY, authorization: 'Bearer ' + t, 'content-type': file.type || 'image/jpeg', 'x-upsert': 'true' }, body: file });
    if (!res.ok) throw new Error('Upload failed. Try a smaller photo.');
    return path;
  },
};

// ---- sign-in sheet (shared by the calendar and the games) ----
const css = `.signin-sheet .legal{font-size:12px;opacity:.75;margin:10px 0 0}.signin-sheet .legal a{color:#f6c453}
.signin-sheet{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(10,6,30,.72);padding:16px}
.signin-sheet .box{width:min(380px,100%);background:linear-gradient(#2a1450,#1a0d33);border:3px solid #f6c453;border-radius:16px;padding:20px;color:#fff;font:15px/1.4 Nunito,system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6)}
.signin-sheet h3{margin:0 0 6px;font:400 24px Rye,Georgia,serif;color:#f6c453;text-align:center}
.signin-sheet p{margin:0 0 12px;opacity:.85;text-align:center;font-size:14px}
.signin-sheet input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:2px solid #f6c453;background:#fff8ec;color:#1a0d33;font:700 18px Nunito,sans-serif;text-align:center}
.signin-sheet input.code{letter-spacing:.4em;font-size:24px}
.signin-sheet button{width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;font:800 16px Nunito,sans-serif;cursor:pointer}
.signin-sheet .go{background:#c8102e;color:#fff;box-shadow:0 3px 0 #7d0a1c}
.signin-sheet .alt{background:transparent;color:#f6c453;font-weight:700;font-size:14px}
.signin-sheet .err{color:#ff9aa8;min-height:1.3em;text-align:center;font-size:14px;margin-top:6px}
.signin-sheet button:disabled{opacity:.6}`;
export function signIn({ reason = 'Sign in with your email to post scores and win prizes.' } = {}) {
  return new Promise((resolve) => {
    if (!document.getElementById('signin-css')) { const s = document.createElement('style'); s.id = 'signin-css'; s.textContent = css; document.head.appendChild(s); }
    const el = document.createElement('div'); el.className = 'signin-sheet';
    el.innerHTML = `<div class="box"><h3>Sign In</h3><p>${reason}</p>
      <form class="f1"><input class="email" type="email" inputmode="email" autocomplete="email" placeholder="you@email.com" required>
      <button class="go" type="submit">EMAIL ME A CODE</button></form>
      <form class="f2" hidden><p class="sent"></p><input class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="••••••">
      <button class="go" type="submit">SIGN IN</button><button class="alt again" type="button">Send a new code</button></form>
      <div class="err"></div><button class="alt cancel" type="button">Not now</button>
      <p class="legal">By signing in you agree to the <a href="rules.html" target="_blank" rel="noopener">Official Rules &amp; Privacy</a>.</p></div>`;
    document.body.appendChild(el);
    const $ = (s) => el.querySelector(s), err = $('.err'); let email = '';
    const done = (ok) => { el.remove(); resolve(ok); };
    $('.cancel').onclick = () => done(false);
    el.onclick = (e) => { if (e.target === el) done(false); };
    const busy = (b, btn) => { btn.disabled = b; };
    $('.f1').onsubmit = async (e) => {
      e.preventDefault(); err.textContent = ''; const btn = $('.f1 .go'); busy(true, btn);
      try { email = await Cloud.sendCode($('.email').value); $('.f1').hidden = true; $('.f2').hidden = false;
        $('.sent').textContent = `We emailed a code to ${email}. Enter it below.`; $('.code').focus(); }
      catch (x) { err.textContent = x.message; } finally { busy(false, btn); }
    };
    $('.again').onclick = async () => { err.textContent = ''; try { await Cloud.sendCode(email); err.textContent = 'New code sent.'; } catch (x) { err.textContent = x.message; } };
    $('.f2').onsubmit = async (e) => {
      e.preventDefault(); err.textContent = ''; const btn = $('.f2 .go'); busy(true, btn);
      try { await Cloud.verify(email, $('.code').value); done(true); } catch (x) { err.textContent = x.message; busy(false, btn); }
    };
    setTimeout(() => $('.email').focus(), 50);
  });
}
