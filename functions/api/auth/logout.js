// POST /api/auth/logout — delete the session and clear the cookie.
export async function onRequest(context) {
  const { request, env } = context;
  const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', ...h } });
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const kv = env.FREEBIE_KV;
  const cookies = parseCookies(request);
  if (kv && cookies.fb_session) await kv.delete('sess:' + cookies.fb_session);
  return json({ ok: true }, 200, { 'Set-Cookie': 'fb_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0' });
}

function parseCookies(req) {
  const h = req.headers.get('Cookie') || '';
  const o = {};
  h.split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return o;
}
