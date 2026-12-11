const test = require('node:test');
const assert = require('node:assert');
const S = require('./sleep.js');

test('time asleep crosses midnight', () => {
  assert.strictEqual(S.duration('22:30', '06:00'), 450);
  assert.strictEqual(S.duration('23:10', '06:05'), 415);
  assert.strictEqual(S.duration('01:00', '08:00'), 420);
});

test('drift is signed and wraps around midnight', () => {
  assert.strictEqual(S.drift('22:30', '23:10'), 40);
  assert.strictEqual(S.drift('22:30', '22:00'), -30);
  assert.strictEqual(S.drift('23:30', '00:15'), 45);
  assert.strictEqual(S.drift('00:10', '23:50'), -20);
});

test('words and clock formats', () => {
  assert.strictEqual(S.length(415), '6h 55m');
  assert.strictEqual(S.gap(40), '40 min later');
  assert.strictEqual(S.gap(-30), '30 min earlier');
  assert.strictEqual(S.gap(5), 'on time');
  assert.strictEqual(S.clock('23:10'), '11:10 PM');
  assert.strictEqual(S.clock('00:05'), '12:05 AM');
  assert.strictEqual(S.clock('12:00'), '12:00 PM');
});

test('typical nights use only logged mornings and need a schedule for drift', () => {
  const s = {};
  assert.strictEqual(S.typical(s, '2026-12-14'), null);
  S.set(s, '2026-12-13', { bed: '23:00', wake: '06:00' });
  S.set(s, '2026-12-12', { bed: '23:30', wake: '07:00' });
  S.set(s, '2026-12-14', { bed: '01:00', wake: '09:00' }); // today is not counted
  assert.deepStrictEqual(S.typical(s, '2026-12-14'), { nights: 2, total: 435, bedDrift: null, wakeDrift: null });
  S.setSchedule(s, '22:30', '06:00');
  assert.deepStrictEqual(S.typical(s, '2026-12-14'), { nights: 2, total: 435, bedDrift: 45, wakeDrift: 30 });
  S.set(s, '2026-12-13', null);
  assert.strictEqual(S.typical(s, '2026-12-14').nights, 1);
});
