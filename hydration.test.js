const test = require('node:test');
const assert = require('node:assert');
const H = require('./hydration.js');

test('counts go up, never below zero', () => {
  const s = {};
  assert.deepStrictEqual(H.get(s, '2026-12-14'), { water: 0, tea: 0 });
  H.add(s, '2026-12-14', 'water', 1);
  H.add(s, '2026-12-14', 'water', 1);
  H.add(s, '2026-12-14', 'tea', -1);
  assert.deepStrictEqual(H.get(s, '2026-12-14'), { water: 2, tea: 0 });
});

test('a typical day averages only the days that were logged', () => {
  const s = {};
  assert.strictEqual(H.typical(s, '2026-12-14'), null);
  H.add(s, '2026-12-13', 'water', 4);
  H.add(s, '2026-12-12', 'water', 7);
  H.add(s, '2026-12-12', 'tea', 1);
  H.add(s, '2026-12-14', 'water', 9); // today is not counted
  assert.deepStrictEqual(H.typical(s, '2026-12-14'), { water: 5.5, tea: 0.5, days: 2 });
  assert.strictEqual(H.typical(s, '2026-12-30'), null); // older than a week
});
