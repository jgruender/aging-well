const test = require('node:test');
const assert = require('node:assert');
const F = require('./figure.js');
const P = require('./plan.js');

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('every exercise in the program has a mannequin, and the other way round', () => {
  assert.deepStrictEqual(Object.keys(F.MOVES).sort(), Object.keys(P.EXERCISES).sort());
});

test('limbs keep their length and nothing goes through the floor', () => {
  const problems = [];
  for (const [name, move] of Object.entries(F.MOVES)) {
    for (let i = 0; i <= 40; i++) {
      const j = move.pose(i / 40);
      for (const [key, v] of Object.entries(j)) {
        if (!v.every(Number.isFinite) || v[1] < 0) problems.push(`${name}: ${key} at ${i / 40} is ${v}`);
      }
      for (const k of ['L', 'R']) {
        for (const [a, b, length] of [['hip', 'knee', F.LEN.thigh], ['knee', 'ankle', F.LEN.shin],
          ['shoulder', 'elbow', F.LEN.upperArm], ['elbow', 'hand', F.LEN.forearm]]) {
          const d = dist(j[a + k], j[b + k]);
          if (Math.abs(d - length) > 0.02) problems.push(`${name}: ${a}-${b} ${d.toFixed(3)} at ${i / 40}`);
        }
      }
    }
  }
  assert.deepStrictEqual([...new Set(problems.map((p) => p.split(' at ')[0].replace(/ [\d.]+$/, '')))], []);
});

test('hands stay on the bar and the floor where they should', () => {
  for (const name of ['Supported hang', 'Shoulder pulls', 'Slow lowering', 'Band-assisted pull-up', 'Push-up', 'Knee push-up', 'Wide knee push-up', 'Close knee push-up']) {
    const a = F.MOVES[name].pose(0).handL;
    const b = F.MOVES[name].pose(1).handL;
    assert.ok(dist(a, b) < 0.03, `${name} hand moves ${dist(a, b).toFixed(3)}`);
  }
});

test('a repetition goes there and back', () => {
  assert.strictEqual(F.phase(0).p, 0);
  assert.strictEqual(F.phase(1.5).p, 1);
  assert.strictEqual(F.phase(3.0).p, 0);
  for (const move of Object.values(F.MOVES)) assert.ok(move.cues.length >= 1 && move.period > 0);
});
