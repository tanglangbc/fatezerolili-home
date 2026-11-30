// GET /api/stats — read total + today visit counts. Never writes.
export async function onRequest(context) {
  const { env } = context;
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
  const kv = env.FREEBIE_KV;
  if (!kv) return json({ total: null, today: null });
  const day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const total = parseInt(await kv.get('visits:total'), 10) || 0;
  const today = parseInt(await kv.get('visits:' + day), 10) || 0;
  return json({ total, today });
}
