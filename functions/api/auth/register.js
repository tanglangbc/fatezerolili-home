// POST /api/auth/register {email, password}
// Email + password registration. Passwords are PBKDF2-SHA256 hashed (100k
// iterations, per-user salt) and stored in KV; no email is sent, so an
// account works immediately after registering.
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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: 'bad_email' }, 400);
  if (password.length < 8 || password.length > 128) return json({ error: 'bad_password' }, 400);

  const key = 'user:' + email;
  if (await kv.get(key)) return json({ error: 'email_exists' }, 409);

  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = b64(saltBytes);
  const hash = await hashPw(password, salt);
  await kv.put(key, JSON.stringify({ email, salt, hash, created_at: new Date().toISOString() }));

  const { token } = await newSession(kv, email);
  return json({ email }, 201, { 'Set-Cookie': cookieFor(token, 30 * 24 * 3600) });
}

function b64(buf) { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
function unb64(s) { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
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
