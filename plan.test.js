const test = require('node:test');
const assert = require('node:assert');
const P = require('./plan.js');

const each = (fn) => {
  for (const age of ['18-29', '30-39', '40-49', '50+'])
    for (const level of ['new', 'some', 'strong'])
      for (const goal of Object.keys(P.GOALS))
        for (const days of [3, 4, 5]) fn({ age, level, goal, days });
};

test('every setup builds a full 4-week plan', () => {
  each((p) => {
    for (let i = 0; i < P.totalDays(p); i++) {
      for (const adjust of [-3, 0, 3]) {
        const w = P.buildWorkout(p, i, adjust);
        assert.ok(w.exercises.length >= 4);
        assert.ok(w.exercises.every((e) => e.name && e.how && e.amount > 0));
        assert.ok(w.week >= 1 && w.week <= 4);
        assert.ok(P.estimateMinutes(w) >= 5 && P.estimateMinutes(w) <= 60);
      }
    }
  });
});

test('no jumping for beginners or over-50s', () => {
  const jumps = Object.values(P.LADDERS).flat().filter((e) => e[3]).map((e) => e[0]);
  each((p) => {
    if (p.age !== '50+' && p.level !== 'new') return;
    for (let i = 0; i < P.totalDays(p); i++)
      for (const e of P.buildWorkout(p, i, 0).exercises) assert.ok(!jumps.includes(e.name), e.name);
  });
});

test('"too hard" lowers the amount, "too easy" raises it', () => {
  const p = { age: '30-39', level: 'some', goal: 'strength', days: 3 };
  const amount = (a) => P.buildWorkout(p, 0, a).exercises[0].amount;
  assert.ok(amount(-2) < amount(0) && amount(0) < amount(2));
});

test('week streak counts weeks in a row', () => {
  assert.strictEqual(P.weekStreak([], '2026-12-11'), 0);
  assert.strictEqual(P.weekStreak(['2026-12-08'], '2026-12-11'), 1);
  assert.strictEqual(P.weekStreak(['2026-11-25', '2026-12-01'], '2026-12-11'), 2);
  assert.strictEqual(P.weekStreak(['2026-11-17'], '2026-12-11'), 0);
});
