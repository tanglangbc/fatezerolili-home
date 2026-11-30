// /api/fav — per-user favorites, stored in KV under fav:<email>.
// GET  -> {favs: [id, ...]}
// POST {id, action: "add"|"remove"} -> {favs: [...]}
// POST {action: "merge", ids: [...]} -> union local pending ids into the account
export async function onRequest(context) {
  const { request, env } = context;
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
  const kv = env.FREEBIE_KV;
  if (!kv) return json({ error: 'storage_unavailable' }, 503);
  const email = await getSessionUser(kv, request);
  if (!email) return json({ error: 'unauthorized' }, 401);

  const key = 'fav:' + email;
  const load = async () => { const raw = await kv.get(key); try { const a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const save = async (a) => { await kv.put(key, JSON.stringify(a.slice(0, 500))); return a; };
  const validId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 128 && /^[a-z0-9][a-z0-9\-_]*$/i.test(id);

  if (request.method === 'GET') {
    return json({ favs: await load() });
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }

  if (body.action === 'merge') {
    const ids = Array.isArray(body.ids) ? body.ids.filter(validId) : [];
    const cur = await load();
    const set = new Set(cur);
    ids.forEach((id) => set.add(id));
    return json({ favs: await save([...set]) });
  }
  if (body.action === 'add' || body.action === 'remove') {
    if (!validId(body.id)) return json({ error: 'bad_id' }, 400);
    const cur = await load();
    const set = new Set(cur);
    if (body.action === 'add') set.add(body.id); else set.delete(body.id);
    return json({ favs: await save([...set]) });
  }
  return json({ error: 'bad_action' }, 400);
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
