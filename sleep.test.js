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
  assert.deepStrictEqual(S.typical(s, '2026-12-14'), { nights: 2, total: 435, windDown: null, bedDrift: null, wakeDrift: null });
  S.startPlan(s, '2026-12-01');
  assert.deepStrictEqual(S.typical(s, '2026-12-14'), { nights: 2, total: 435, windDown: null, bedDrift: -210, wakeDrift: -195 });
  S.set(s, '2026-12-13', null);
  assert.strictEqual(S.typical(s, '2026-12-14').nights, 1);
});

test('going to sleep then awake makes a night; a stale or missing bedtime does not', () => {
  const s = {};
  const t0 = Date.parse('2026-12-14T22:42:00');
  S.start(s, '22:42', t0);
  assert.strictEqual(S.pending(s, t0 + 3600000).bed, '22:42');
  assert.deepStrictEqual(S.wake(s, '2026-12-15', '06:05', t0 + 7.4 * 3600000), { bed: '22:42', wake: '06:05' });
  assert.deepStrictEqual(S.get(s, '2026-12-15'), { bed: '22:42', wake: '06:05' });
  assert.strictEqual(S.pending(s, t0 + 8 * 3600000), null); // used up
  S.start(s, '22:42', t0);
  assert.strictEqual(S.wake(s, '2026-12-16', '07:00', t0 + 20 * 3600000), null); // forgotten for 20 hours
  assert.strictEqual(S.get(s, '2026-12-16'), null);
});

test('the plan steps toward 1:30 to 9:00 and screens go off earlier', () => {
  const last = S.PHASES[S.PHASES.length - 1];
  assert.deepStrictEqual([last.bed, last.wake, last.screens], ['01:30', '09:00', 45]);
  for (let i = 1; i < S.PHASES.length; i++) {
    assert.ok(S.minutes(S.PHASES[i].wake) <= S.minutes(S.PHASES[i - 1].wake));
    assert.ok(S.PHASES[i - 1].screens <= S.PHASES[i].screens);
    assert.strictEqual(S.drift(S.PHASES[i].bed, S.PHASES[i - 1].bed) <= 15, true); // never a big jump
  }
  const s = {};
  assert.strictEqual(S.schedule(s), null);
  S.startPlan(s, '2026-12-14');
  assert.deepStrictEqual(S.schedule(s), { phase: 1, name: 'Ease in', bed: '02:45', wake: '09:45', screens: 15, screensAt: '02:30' });
});

test('screens off, bed, then awake saves all three; screens alone is not a night', () => {
  const s = {};
  const t0 = Date.parse('2026-12-14T02:30:00');
  S.screensOff(s, '02:30', t0);
  assert.strictEqual(S.wake(s, '2026-12-14', '10:00', t0 + 3600000), null);
  S.screensOff(s, '02:30', t0);
  S.start(s, '02:48', t0 + 1080000);
  assert.deepStrictEqual(S.wake(s, '2026-12-14', '09:50', t0 + 7 * 3600000), { bed: '02:48', wake: '09:50', screens: '02:30' });
  assert.deepStrictEqual(S.windDown([{ bed: '02:48', wake: '09:50', screens: '02:30' }, { bed: '03:00', wake: '10:00' }]), { minutes: 18, nights: 1 });
});

test('moving up needs time, logged nights and being near the plan; you still decide', () => {
  const s = {};
  S.startPlan(s, '2026-12-01');
  assert.strictEqual(S.readiness(s, '2026-12-10').ready, false);
  for (let d = 1; d <= 28; d++) S.set(s, `2026-12-${String(d).padStart(2, '0')}`, { bed: '02:50', wake: '09:50' });
  const r = S.readiness(s, '2026-12-29');
  assert.strictEqual(r.ready, true);
  S.set(s, '2026-12-28', { bed: '05:30', wake: '13:00' });
  for (let d = 15; d <= 27; d++) S.set(s, `2026-12-${d}`, { bed: '05:00', wake: '12:00' });
  assert.strictEqual(S.readiness(s, '2026-12-29').ready, false);
  S.setPhase(s, 6, '2026-12-29');
  assert.strictEqual(S.readiness(s, '2027-02-01'), null);
});
