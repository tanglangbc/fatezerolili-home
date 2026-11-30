// POST /api/hit — count one visit (called once per browser session).
// GET is not counted; use /api/stats to read.
export async function onRequest(context) {
  const { request, env } = context;
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const kv = env.FREEBIE_KV;
  if (!kv) return json({ total: null, today: null, counted: false });
  const day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); // Asia/Shanghai date
  const totalKey = 'visits:total';
  const dayKey = 'visits:' + day;
  const total = (parseInt(await kv.get(totalKey), 10) || 0) + 1;
  const today = (parseInt(await kv.get(dayKey), 10) || 0) + 1;
  await kv.put(totalKey, String(total));
  await kv.put(dayKey, String(today), { expirationTtl: 40 * 24 * 3600 });
  return json({ total, today, counted: true });
}
