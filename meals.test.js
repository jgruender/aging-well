const test = require('node:test');
const assert = require('node:assert');
const M = require('./meals.js');

const TEXT = `Sun
Breakfast: Sample one
Snack:
Mon
Breakfast: Sample two
Dinner: Family meal`;

test('a pasted plan is read into days and slots', () => {
  const r = M.parse(TEXT);
  assert.deepStrictEqual(r.plan[0], [{ label: 'Breakfast', text: 'Sample one' }, { label: 'Snack', text: '' }]);
  assert.strictEqual(r.plan[1].length, 2);
  assert.strictEqual(r.plan[2].length, 0);
});

test('bad text gives a plain error', () => {
  assert.ok(M.parse('Breakfast: eggs').error);
  assert.ok(M.parse('Mon\nnonsense').error);
  assert.ok(M.parse('').error);
});

test('logging and summary follow the weekday', () => {
  const meals = M.fresh(M.parse(TEXT).plan);
  const monday = '2026-12-14';
  assert.strictEqual(M.slots(meals, monday).length, 2);
  assert.deepStrictEqual(M.summary(meals, monday), { total: 2, logged: 0, next: 0 });
  M.set(meals, monday, 0, { status: 'done', amount: 'right', time: '08:00' });
  assert.deepStrictEqual(M.summary(meals, monday), { total: 2, logged: 1, next: 1 });
  M.set(meals, monday, 0, null);
  assert.strictEqual(M.summary(meals, monday).logged, 0);
  assert.strictEqual(M.slots(meals, '2026-12-15').length, 0);
});

test('a plan can be turned back into text and read again', () => {
  const plan = M.parse(TEXT).plan;
  assert.deepStrictEqual(M.parse(M.format(plan)).plan, plan);
});

test('swap choices list each planned food once', () => {
  assert.deepStrictEqual(M.items(M.parse(TEXT).plan), ['Sample one', 'Sample two', 'Family meal']);
});
