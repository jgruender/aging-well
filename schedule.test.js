const test = require('node:test');
const assert = require('node:assert');
const S = require('./schedule.js');

test('meal times by label and weekday', () => {
  assert.strictEqual(S.mealAt(null, 'Breakfast', 3), 660);
  assert.strictEqual(S.mealAt(null, 'Lunch', 3), 840);
  assert.strictEqual(S.mealAt(null, 'Dinner', 1), 1140); // Monday 7 PM
  assert.strictEqual(S.mealAt(null, 'Dinner', 2), 1140);
  assert.strictEqual(S.mealAt(null, 'Dinner', 4), 1020); // other nights 5 PM
  assert.strictEqual(S.mealAt(null, 'Late snack', 4), 1170);
  assert.strictEqual(S.mealAt(null, 'Dessert', 4), null);
});

test('times can be overridden', () => {
  assert.strictEqual(S.mealAt({ schedule: { lunch: '13:15' } }, 'Lunch', 0), 795);
  assert.strictEqual(S.times({}).workout, '12:00');
});

test('late night sorts after evening', () => {
  assert.strictEqual(S.evening(90), 1530);
  assert.strictEqual(S.evening(1380), 1380);
  assert.strictEqual(S.nowAxis(2, 15), 1575);
  assert.strictEqual(S.nowAxis(9, 20), 560);
});

test('up next is the first thing not done and not long past', () => {
  const items = [{ id: 'a', at: 540, done: true }, { id: 'b', at: 720, done: false }, { id: 'c', at: 840, done: false }];
  assert.strictEqual(S.upNext(items, 600).id, 'b');
  assert.strictEqual(S.upNext(items, 1000).id, 'c');        // b is more than 4 hours past
  assert.strictEqual(S.upNext(items, 2000), null);
  assert.strictEqual(S.upNext([{ id: 'x', at: 100, done: false, grace: 1000 }], 900).id, 'x');
});
