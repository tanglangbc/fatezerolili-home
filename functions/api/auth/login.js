// POST /api/auth/login {email, password}
export async function onRequest(context) {
  const { request, env } = context;
  const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', ...h } });
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const kv = env.FREEBIE_KV;
  if (!kv) return json({ error: 'storage_unavailable' }, 503);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  const raw = await kv.get('user:' + email);
  if (!raw) return json({ error: 'bad_credentials' }, 401);
  const user = JSON.parse(raw);
  const hash = await hashPw(password, user.salt);
  if (!ctEq(unb64(hash), unb64(user.hash))) return json({ error: 'bad_credentials' }, 401);

  const { token } = await newSession(kv, email);
  return json({ email }, 200, { 'Set-Cookie': cookieFor(token, 30 * 24 * 3600) });
}

function b64(buf) { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
function unb64(s) { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
function ctEq(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
async function hashPw(pw, saltB64) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(saltB64), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return b64(bits);
}
async function newSession(kv, email) {
  const t = new Uint8Array(32);
  crypto.getRandomValues(t);
  const token = [...t].map((x) => x.toString(16).padStart(2, '0')).join('');
  const exp = Date.now() + 30 * 24 * 3600 * 1000;
  await kv.put('sess:' + token, JSON.stringify({ email, exp }), { expirationTtl: 30 * 24 * 3600 });
  return { token, exp };
}
function cookieFor(token, maxAge) { return `fb_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`; }
