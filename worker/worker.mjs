// Aging Well reminder server: a tiny Cloudflare Worker. The phone sends it a list of upcoming reminders;
// every minute it sends an empty "wake up" push to the phone, which then asks /pop for the words to show.
// It holds only reminder times and generic text. No health data.
//
// Needs: a KV namespace bound as KV; secrets APP_KEY, VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT.

const enc = new TextEncoder();
const toB64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// The signed pass that proves to the push service that this server is allowed to send.
export async function vapidHeader(endpoint, env, now = Date.now()) {
  const pub = fromB64u(env.VAPID_PUBLIC);
  const key = await crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256', x: toB64u(pub.slice(1, 33)), y: toB64u(pub.slice(33, 65)), d: env.VAPID_PRIVATE,
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = toB64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = toB64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`));
  return `vapid t=${head}.${claims}.${toB64u(sig)}, k=${env.VAPID_PUBLIC}`;
}

// Reminders due now are sent; ones missed by more than `grace` ms (phone was off, server down) are dropped.
export function split(reminders, now, grace = 20 * 60000) {
  const send = reminders.filter((r) => r.at <= now && r.at >= now - grace);
  const keep = reminders.filter((r) => r.at > now);
  return { send, keep };
}

export async function push(subscription, env, now = Date.now(), fetcher = fetch) {
  return fetcher(subscription.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(subscription.endpoint, env, now), TTL: '3600', Urgency: 'high' },
  });
}

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-key, x-endpoint', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
const load = async (env) => JSON.parse((await env.KV.get('state')) || 'null') || { subscription: null, reminders: [], queue: [] };
const store = (env, s) => env.KV.put('state', JSON.stringify(s));

async function handle(request, env, now = Date.now(), fetcher = fetch) {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  if (url.pathname === '/pop') { // called by the phone's service worker when a push arrives
    const s = await load(env);
    if (!s.subscription || request.headers.get('x-endpoint') !== s.subscription.endpoint) return reply({ title: 'Aging Well', body: 'A small step is due.' });
    const item = s.queue.shift() || { title: 'Aging Well', body: 'A small step is due.' };
    await store(env, s);
    return reply(item);
  }

  if (request.headers.get('x-key') !== env.APP_KEY || !env.APP_KEY) return reply({ error: 'passcode' }, 401);
  const s = await load(env);

  if (url.pathname === '/sync' && request.method === 'POST') {
    const body = await request.json();
    if (!body.subscription || !body.subscription.endpoint || !Array.isArray(body.reminders)) return reply({ error: 'bad request' }, 400);
    s.subscription = body.subscription;
    s.reminders = body.reminders.filter((r) => r && typeof r.at === 'number' && r.title).slice(0, 100);
    await store(env, s);
    return reply({ ok: true, count: s.reminders.length });
  }
  if (url.pathname === '/test' && request.method === 'POST') {
    if (!s.subscription) return reply({ error: 'no phone yet' }, 409);
    s.queue.push({ title: 'Aging Well', body: 'Reminders are working.' });
    await store(env, s);
    const res = await push(s.subscription, env, now, fetcher);
    return reply({ ok: res.status < 300, status: res.status });
  }
  if (url.pathname === '/off' && request.method === 'POST') {
    await env.KV.delete('state');
    return reply({ ok: true });
  }
  return reply({ error: 'not found' }, 404);
}

async function tick(env, now = Date.now(), fetcher = fetch) {
  const s = await load(env);
  if (!s.subscription) return;
  const { send, keep } = split(s.reminders, now);
  if (!send.length) return; // save only when something is sent: free storage allows 1,000 saves a day
  s.reminders = keep;
  for (const r of send) {
    s.queue.push({ title: r.title, body: r.body || '' });
    const res = await push(s.subscription, env, now, fetcher);
    if (res.status === 404 || res.status === 410) { s.subscription = null; s.queue = []; break; } // phone unsubscribed
  }
  s.queue = s.queue.slice(-10);
  await store(env, s);
}

export { handle, tick };
export default {
  fetch: (request, env) => handle(request, env),
  scheduled: (event, env, ctx) => ctx.waitUntil(tick(env)),
};
