const test = require('node:test');
const assert = require('node:assert');
const P = require('./plan.js');

const START = '2026-12-14'; // a Monday
const day = (n) => new Date(Date.parse(START + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const log = (s, n, type, feel = 'right') => P.record(s, { date: day(n), type, feel, minutes: 10 });

test('every phase and strength day builds from known exercises', () => {
  for (let phase = 1; phase <= 3; phase++) {
    for (let done = 0; done < 3; done++) {
      const s = P.fresh(START);
      s.phase = phase;
      for (let i = 0; i < done; i++) log(s, i, 'strength');
      const w = P.strength(s, day(done));
      for (const e of [...w.first, ...w.main, ...w.last]) assert.ok(e.how && e.amount > 0, e.name);
      for (const e of P.morning(s, day(done))) assert.ok(e.how && e.amount > 0, e.name);
    }
  }
});

test('month 1 morning: nine 30-second flow moves, five push-ups of 5, a 30-second plank', () => {
  const m = P.morning(P.fresh(START), START);
  assert.deepStrictEqual(m.slice(0, 9).map((e) => e.amount), Array(9).fill(30));
  assert.deepStrictEqual(m.slice(9, 14).map((e) => e.amount), Array(5).fill(5));
  assert.strictEqual(m[14].amount, 30);
  assert.strictEqual(P.morning(P.fresh(START), START, true).length, 6);
});

test('no burpees, and month 1 has no jumping', () => {
  assert.ok(!Object.keys(P.EXERCISES).some((n) => /burpee/i.test(n)));
  assert.strictEqual(P.strength(P.fresh(START), START).first[0].name, 'Heel lifts');
});

test('Mon, Wed, Fri are strength; other days are cardio', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6].map((n) => P.todayType(day(n))),
    ['strength', 'cardio', 'strength', 'cardio', 'strength', 'cardio', 'cardio']);
});

test('three easy sessions move you up once; hard eases off at once', () => {
  const s = P.fresh(START);
  log(s, 0, 'strength', 'easy');
  log(s, 2, 'strength', 'easy');
  assert.strictEqual(s.strength, 0);
  log(s, 4, 'strength', 'easy');
  assert.strictEqual(s.strength, 1);
  log(s, 7, 'strength', 'easy');
  assert.strictEqual(s.strength, 1);
  log(s, 9, 'strength', 'hard');
  assert.strictEqual(s.strength, 0);
});

test('after a week off, the next session is gentler', () => {
  const s = P.fresh(START);
  log(s, 0, 'strength');
  assert.ok(P.strength(s, day(10)).main[0].amount < P.strength(s, day(2)).main[0].amount);
});

test('ready for the next phase only after showing up', () => {
  const s = P.fresh(START);
  assert.strictEqual(P.readiness(s, day(40)).ready, false);
  for (let n = 0; n < 28; n++) {
    log(s, n, 'morning');
    if ([0, 2, 4].includes(n % 7)) log(s, n, 'strength');
  }
  assert.strictEqual(P.readiness(s, day(27)).ready, false); // one day early
  s.phaseStarted = day(-1);
  assert.strictEqual(P.readiness(s, day(27)).ready, true);
});

test('jumping builds up by itself with the phases', () => {
  const s = P.fresh(START);
  const jump = (n) => P.strength(s, day(n)).first[0].name;
  assert.strictEqual(jump(0), 'Heel lifts');
  s.phase = 2;
  assert.strictEqual(jump(0), 'Gentle bounces');
  s.phase = 3;
  assert.strictEqual(jump(10), 'Small hops');
  assert.strictEqual(jump(60), 'Squat hop');
});

test('every video clip belongs to a flow move', () => {
  const V = require('./video.js');
  assert.deepStrictEqual(Object.keys(V.CLIPS), P.FLOW);
  for (const [start, end] of Object.values(V.CLIPS)) assert.ok(start < end && end < 64);
});

test('dead bugs are counted, and one-sided moves say so', () => {
  const main = P.strength(P.fresh(START), START).main;
  const find = (n) => main.find((e) => e.name === n);
  assert.deepStrictEqual([find('Dead bug').kind, find('Dead bug').each], ['reps', 'each side']);
  assert.strictEqual(find('One-arm dumbbell row').each, 'each arm');
});

test('streak counts days in a row', () => {
  const s = P.fresh(START);
  assert.strictEqual(P.streak(s, START), 0);
  log(s, 0, 'morning');
  log(s, 1, 'morning');
  assert.strictEqual(P.streak(s, day(2)), 2);
  assert.strictEqual(P.streak(s, day(4)), 0);
});
