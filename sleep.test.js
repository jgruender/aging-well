const test = require('node:test');
const assert = require('node:assert');
const S = require('./sleep.js');

const MON = '2026-12-14'; // a Monday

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

test('the plan starts near 3:00 to 10:00 and ends on each night\'s own goal with wake at 9:00', () => {
  const s = {};
  assert.strictEqual(S.schedule(s, MON), null);
  S.startPlan(s, MON);
  assert.deepStrictEqual(S.schedule(s, MON), { phase: 1, name: 'Ease in', bed: '02:45', wake: '09:45', screens: 15, screensAt: '02:30' });
  S.setPhase(s, S.STEPS, MON);
  const goals = { 0: '00:00', 1: '00:00', 2: '00:00', 3: '01:30', 4: '01:30', 5: '01:30', 6: '00:30' }; // evening weekday
  for (let i = 0; i < 7; i++) {
    const evening = S.before('2026-12-20', 6 - i); // Mon 14 .. Sun 20
    const p = S.schedule(s, evening);
    assert.strictEqual(p.bed, goals[S.weekday(evening)], evening);
    assert.strictEqual(p.wake, '09:00');
    assert.strictEqual(p.screens, 45);
  }
  assert.strictEqual(S.setPhase(s, 99, MON), undefined);
  assert.strictEqual(s.sleep.phase, S.STEPS);
});

test('every step moves each night by at most 15 minutes, never past its goal, and wake lands on 9:00 by step 4', () => {
  const s = {};
  S.startPlan(s, MON);
  let prev = null;
  for (let n = 1; n <= S.STEPS; n++) {
    S.setPhase(s, n, MON);
    const row = S.week(s);
    const cur = row.map((r) => S.minutes(r.now));
    if (prev) cur.forEach((m, i) => { assert.ok(prev[i] - m >= 0 && prev[i] - m <= 15, `step ${n} day ${i}`); });
    row.forEach((r) => assert.ok(S.minutes(r.now) >= S.minutes(r.goal)));
    prev = cur;
    if (n >= 4) assert.strictEqual(S.schedule(s, MON).wake, '09:00');
  }
});

test('a night is judged against the evening it started on', () => {
  const s = {};
  S.startPlan(s, MON);
  S.setPhase(s, S.STEPS, MON);
  assert.strictEqual(S.forWake(s, '2026-12-15').bed, '00:00'); // woke Tuesday, evening was Monday
  assert.strictEqual(S.forWake(s, '2026-12-18').bed, '01:30'); // woke Friday, evening was Thursday
  assert.strictEqual(S.forWake(s, '2026-12-19').bed, '01:30'); // woke Saturday, evening was Friday
  assert.strictEqual(S.forWake(s, '2026-12-20').bed, '00:30'); // woke Sunday, evening was Saturday
});

test('typical nights use only logged mornings and need the plan for drift', () => {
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
  assert.strictEqual(S.pending(s, t0 + 8 * 3600000), null);
  S.start(s, '22:42', t0);
  assert.strictEqual(S.wake(s, '2026-12-16', '07:00', t0 + 20 * 3600000), null);
  assert.strictEqual(S.get(s, '2026-12-16'), null);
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
  assert.strictEqual(S.readiness(s, '2026-12-05').ready, false);
  for (let d = 1; d <= 14; d++) S.set(s, `2026-12-${String(d).padStart(2, '0')}`, { bed: '02:50', wake: '09:50' });
  assert.strictEqual(S.readiness(s, '2026-12-15').ready, true);
  for (let d = 7; d <= 14; d++) S.set(s, `2026-12-${String(d).padStart(2, '0')}`, { bed: '05:00', wake: '12:00' });
  assert.strictEqual(S.readiness(s, '2026-12-15').ready, false);
  S.setPhase(s, S.STEPS, '2026-12-15');
  assert.strictEqual(S.readiness(s, '2027-02-01'), null);
});
