const test = require('node:test');
const assert = require('node:assert');
const P = require('./plan.js');
const M = require('./meals.js');
const H = require('./hydration.js');
const S = require('./sleep.js');
const W = require('./weekly.js');

const TODAY = '2026-12-21'; // a Monday; the window is 2026-12-14 .. 2026-12-20
const day = (n) => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);

test('an empty week says so and gives no advice', () => {
  const s = W.summarize(P.fresh('2026-12-01'), TODAY);
  assert.strictEqual(s.empty, true);
  assert.deepStrictEqual(W.advise(s), { well: [], drifted: [], next: null });
});

test('movement counts the 7 full days before today and ignores today and test entries', () => {
  const st = P.fresh('2026-12-01');
  for (const n of [1, 2, 3, 4, 5]) P.record(st, { date: day(n), type: 'morning', feel: 'right', minutes: 8 });
  P.record(st, { date: day(0), type: 'morning', feel: 'right', minutes: 8 });
  P.record(st, { date: day(2), type: 'strength', feel: 'right', minutes: 15 });
  st.log.push({ date: day(3), type: 'strength', test: true, minutes: 0 });
  const s = W.summarize(st, TODAY);
  assert.strictEqual(s.movement.morningDays, 5);
  assert.strictEqual(s.movement.strengthDone, 1);
  assert.strictEqual(s.movement.strengthPlanned, 3);
  const a = W.advise(s);
  assert.ok(a.well[0].includes('5 of 7'));
  assert.ok(a.drifted.some((t) => t.includes('1 of 3 strength')));
  assert.ok(a.next.includes('one more short session'));
});

test('meals: ratings, swaps and the most common label', () => {
  const st = P.fresh('2026-12-01');
  st.meals = M.fresh(M.parse('Mon\nLunch: Soup\nDinner: Pasta\nTue\nLunch: Soup').plan);
  M.set(st.meals, day(7), 0, { status: 'done', amount: 'little' }); // Monday 12-14 lunch
  M.set(st.meals, day(7), 1, { status: 'done', amount: 'right', what: 'Salad' });
  M.set(st.meals, day(6), 0, { status: 'done', amount: 'little' });
  const s = W.summarize(st, TODAY);
  assert.strictEqual(s.meals.planned, 3);
  assert.strictEqual(s.meals.little, 2);
  assert.strictEqual(s.meals.swaps, 1);
  assert.strictEqual(s.meals.notes.length, 3);
  const a = W.advise(s);
  assert.ok(a.drifted.some((t) => t.includes('Too little') && t.includes('lunch')));
  assert.ok(a.next.includes('nutritionist'));
});

test('sleep: late bedtimes give a gentle earlier-bedtime suggestion', () => {
  const st = P.fresh('2026-12-01');
  S.startPlan(st, '2026-12-01'); // step 1: bed 02:45, wake 09:45, screens off 15 min before
  for (const n of [1, 2, 3]) S.set(st, day(n), { bed: '03:45', wake: '10:45', screens: '03:40' });
  const s = W.summarize(st, TODAY);
  assert.strictEqual(s.sleep.bedDrift, 60);
  const a = W.advise(s);
  assert.ok(a.drifted[0].includes('60 min later'));
  assert.ok(a.next.includes('2:45 AM'));
  assert.deepStrictEqual(s.sleep.windDown, { minutes: 5, nights: 3 });
  assert.ok(a.drifted.some((t) => t.includes('Screens went off about 5 min')));
});

test('drinks: only logged days count', () => {
  const st = P.fresh('2026-12-01');
  H.add(st, day(1), 'water', 6);
  H.add(st, day(2), 'water', 4);
  H.add(st, day(2), 'tea', 2);
  const s = W.summarize(st, TODAY);
  assert.deepStrictEqual(s.drinks, { days: 2, water: 5, tea: 1 });
});

test('each night is compared with its own weekday goal', () => {
  const st = P.fresh('2026-12-01');
  S.startPlan(st, '2026-12-01');
  S.setPhase(st, S.STEPS, '2026-12-01'); // goals: Mon/Tue/Sun 00:00, Wed-Fri 01:30, Sat 00:30
  S.set(st, '2026-12-15', { bed: '00:00', wake: '09:00' }); // woke Tue, evening Mon: on goal
  S.set(st, '2026-12-18', { bed: '01:30', wake: '09:00' }); // woke Fri, evening Thu: on goal
  S.set(st, '2026-12-20', { bed: '00:30', wake: '09:00' }); // woke Sun, evening Sat: on goal
  const s = W.summarize(st, TODAY);
  assert.strictEqual(s.sleep.bedDrift, 0);
  assert.ok(W.advise(s).well.some((t) => t.includes('Bedtime stayed close')));
});
