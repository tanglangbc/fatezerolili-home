// GET /api/auth/me — return the logged-in email, or 401.
export async function onRequest(context) {
  const { request, env } = context;
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
  const kv = env.FREEBIE_KV;
  if (!kv) return json({ error: 'storage_unavailable' }, 503);
  const email = await getSessionUser(kv, request);
  if (!email) return json({ error: 'unauthorized' }, 401);
  return json({ email });
}

function parseCookies(req) {
  const h = req.headers.get('Cookie') || '';
  const o = {};
  h.split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return o;
}
async function getSessionUser(kv, req) {
  const token = parseCookies(req).fb_session;
  if (!token) return null;
  const raw = await kv.get('sess:' + token);
  if (!raw) return null;
  const s = JSON.parse(raw);
  if (s.exp < Date.now()) { await kv.delete('sess:' + token); return null; }
  return s.email;
}
