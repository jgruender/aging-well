const test = require('node:test');
const assert = require('node:assert');
const { generateKeyPairSync, webcrypto } = require('node:crypto');

const keys = (() => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = privateKey.export({ format: 'jwk' });
  const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
  return { VAPID_PUBLIC: pub, VAPID_PRIVATE: jwk.d, VAPID_SUBJECT: 'mailto:test@example.com', APP_KEY: 'pass' };
})();
const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) || null, put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); } }; };
let fake = async () => new Response(null, { status: 201 });
const call = (W, env, method, path, body, headers = {}, now) => W.handle(new Request('https://w.test' + path, { method, body: body ? JSON.stringify(body) : undefined, headers }), env, now, (...a) => fake(...a));

test('the VAPID pass is signed with the private key and verifies with the public one', async () => {
  const W = await import('./worker/worker.mjs');
  const header = await W.vapidHeader('https://web.push.apple.com/abc', keys, 1700000000000);
  const [, jwt, k] = /^vapid t=(.+), k=(.+)$/.exec(header);
  assert.strictEqual(k, keys.VAPID_PUBLIC);
  const [h, c, s] = jwt.split('.');
  assert.strictEqual(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://web.push.apple.com');
  assert.strictEqual(JSON.parse(Buffer.from(c, 'base64url')).sub, 'mailto:test@example.com');
  const pub = Buffer.from(keys.VAPID_PUBLIC, 'base64url');
  const key = await webcrypto.subtle.importKey('raw', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(s, 'base64url'), Buffer.from(`${h}.${c}`)));
});

test('due reminders are sent, stale ones dropped, future ones kept', async () => {
  const W = await import('./worker/worker.mjs');
  const now = 1000000000000;
  const r = (at, title) => ({ at, title });
  const out = W.split([r(now - 3600000, 'old'), r(now - 60000, 'due'), r(now + 60000, 'later')], now);
  assert.deepStrictEqual(out.send.map((x) => x.title), ['due']);
  assert.deepStrictEqual(out.keep.map((x) => x.title), ['later']);
});

test('sync needs the passcode, then a tick sends a push and /pop returns the words once', async () => {
  const W = await import('./worker/worker.mjs');
  const env = { ...keys, KV: kv() };
  const sent = [];
  fake = async (url, init) => { sent.push({ url, auth: init.headers.Authorization }); return new Response(null, { status: 201 }); };
  const sub = { endpoint: 'https://push.test/e1', keys: {} };
  const now = 2000000000000;
  assert.strictEqual((await call(W, env, 'POST', '/sync', { subscription: sub, reminders: [] }, {}, now)).status, 401);
  const ok = await call(W, env, 'POST', '/sync', { subscription: sub, reminders: [{ at: now - 1000, title: 'Lunch', body: 'Time to eat.' }, { at: now + 600000, title: 'Later' }] }, { 'x-key': 'pass' }, now);
  assert.strictEqual((await ok.json()).count, 2);
  await W.tick(env, now, (...a) => fake(...a));
  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].auth.startsWith('vapid t='));
  const first = await (await call(W, env, 'GET', '/pop', null, { 'x-endpoint': sub.endpoint }, now)).json();
  assert.strictEqual(first.title, 'Lunch');
  const second = await (await call(W, env, 'GET', '/pop', null, { 'x-endpoint': sub.endpoint }, now)).json();
  assert.strictEqual(second.title, 'Aging Well'); // queue empty: a generic line
  const stranger = await (await call(W, env, 'GET', '/pop', null, { 'x-endpoint': 'other' }, now)).json();
  assert.strictEqual(stranger.title, 'Aging Well');
  await W.tick(env, now + 700000, (...a) => fake(...a));
  assert.strictEqual(sent.length, 2); // 'Later' came due
});

test('a minute with nothing due saves nothing (free storage has a daily save limit)', async () => {
  const W = await import('./worker/worker.mjs');
  const env = { ...keys, KV: kv() };
  const now = 2500000000000;
  await call(W, env, 'POST', '/sync', { subscription: { endpoint: 'https://push.test/q' }, reminders: [{ at: now + 600000, title: 'Later' }] }, { 'x-key': 'pass' }, now);
  env.KV.put = async () => { throw new Error('saved'); };
  await W.tick(env, now, (...a) => fake(...a));
});

test('an unsubscribed phone (410) is forgotten', async () => {
  const W = await import('./worker/worker.mjs');
  const env = { ...keys, KV: kv() };
  fake = async () => new Response(null, { status: 410 });
  const now = 3000000000000;
  await call(W, env, 'POST', '/sync', { subscription: { endpoint: 'https://push.test/gone' }, reminders: [{ at: now - 1000, title: 'x' }] }, { 'x-key': 'pass' }, now);
  await W.tick(env, now, (...a) => fake(...a));
  const s = JSON.parse(await env.KV.get('state'));
  assert.strictEqual(s.subscription, null);
});
