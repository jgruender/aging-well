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
  for (const name of ['Band hang', 'Shoulder pulls', 'Slow lowering', 'Band-assisted pull-up', 'Push-up', 'Knee push-up', 'Wide knee push-up', 'Close knee push-up', 'Pike push-up']) {
    const a = F.MOVES[name].pose(0).handL;
    const b = F.MOVES[name].pose(1).handL;
    assert.ok(dist(a, b) < 0.03, `${name} hand moves ${dist(a, b).toFixed(3)}`);
  }
});

test('marching claps the raised knee with both hands', () => {
  for (const [p, knee] of [[0.25, 'kneeR'], [0.75, 'kneeL']]) {
    const j = F.MOVES.Marches.pose(p);
    assert.ok(j[knee][1] > 0.85, 'knee is raised');
    for (const hand of ['handL', 'handR']) assert.ok(dist(j[hand], j[knee]) < 0.15, `${hand} reaches ${knee}`);
  }
});

test('ballet squat hands cross low in front of the pelvis', () => {
  const j = F.MOVES['Ballet squats'].pose(1);
  assert.ok(j.handL[0] > 0 && j.handR[0] < 0, 'hands crossed');
  for (const hand of [j.handL, j.handR]) assert.ok(Math.abs(hand[1] - j.hip[1]) < 0.2 && hand[2] > j.hip[2] + 0.1);
});

test('pikes keep straight legs with feet on the floor', () => {
  for (const p of [0, 0.5, 1]) {
    const j = F.MOVES['Pike push-up'].pose(p);
    assert.ok(dist(j.hipL, j.ankleL) > 0.85 && j.toeL[1] < 0.05 && j.kneeL[1] > 0.3);
  }
});

test('a repetition goes there and back', () => {
  assert.strictEqual(F.phase(0).p, 0);
  assert.strictEqual(F.phase(1.5).p, 1);
  assert.strictEqual(F.phase(3.0).p, 0);
  for (const move of Object.values(F.MOVES)) assert.ok(move.cues.length >= 1 && move.period > 0);
});

test('one-sided moves show the side named on the card', () => {
  const reach = (j, foot) => j[foot][2];
  for (const name of ['Dead bug', 'Bird dog']) {
    const sign = name === 'Dead bug' ? 1 : -1; // legs reach forward lying down, backward kneeling
    const right = F.sided(name, 'R').pose(1);
    const left = F.sided(name, 'L').pose(1);
    assert.ok(sign * (reach(right, 'ankleR') - reach(right, 'ankleL')) > 0.2, `${name} right`);
    assert.ok(sign * (reach(left, 'ankleL') - reach(left, 'ankleR')) > 0.2, `${name} left`);
  }
  assert.ok(F.sided('Reverse lunge', 'L').pose(1).ankleL[2] < -0.4);
  const row = F.sided('One-arm dumbbell row', 'L');
  assert.ok(dist(row.pose(0).handL, row.pose(1).handL) > 0.15, 'left arm rows');
});
