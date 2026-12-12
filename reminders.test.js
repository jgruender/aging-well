const test = require('node:test');
const assert = require('node:assert');
const Plan = require('./plan.js');
const Meals = require('./meals.js');
const Sleep = require('./sleep.js');
const R = require('./reminders.js');

const NOW = new Date(2026, 11, 14, 8, 0).getTime(); // Monday 8:00 local
function state() {
  const st = Plan.fresh('2026-12-01');
  st.meals = Meals.fresh(Meals.parse(['Sun', 'Mon', 'Tue', 'Wed'].map((d) => `${d}\nBreakfast: eggs\nLunch: soup\nDinner: pizza`).join('\n')).plan);
  return st;
}

test('lists the next two days in time order, soonest first', () => {
  const list = R.build(state(), NOW);
  assert.ok(list.length > 8);
  for (let i = 1; i < list.length; i++) assert.ok(list[i].at >= list[i - 1].at);
  assert.ok(list.every((r) => r.at > NOW && r.at <= NOW + 48 * 3600000));
});

test('meal reminders use the schedule and stay generic', () => {
  const list = R.build(state(), NOW);
  const lunch = list.find((r) => r.id === '2026-12-14:meal1');
  assert.strictEqual(new Date(lunch.at).getHours(), 14);
  assert.ok(!JSON.stringify(list).includes('soup') && !JSON.stringify(list).includes('pizza'));
  const dinner = list.find((r) => r.id === '2026-12-14:meal2');
  assert.strictEqual(new Date(dinner.at).getHours(), 19); // Monday dinner is later
});

test('things already done today are not reminded', () => {
  const st = state();
  Meals.set(st.meals, '2026-12-14', 1, { status: 'done', amount: 'right' });
  st.log.push({ date: '2026-12-14', type: 'morning', minutes: 8 });
  const ids = R.build(st, NOW).map((r) => r.id);
  assert.ok(!ids.includes('2026-12-14:meal1'));
  assert.ok(!ids.includes('2026-12-14:morning'));
  assert.ok(ids.includes('2026-12-15:morning'));
});

test('sleep reminders appear once a sleep plan has started, late bedtimes land after midnight', () => {
  const st = state();
  assert.ok(!R.build(st, NOW).some((r) => r.id.endsWith(':bed')));
  Sleep.startPlan(st, '2026-12-14');
  const bed = R.build(st, NOW).find((r) => r.id === '2026-12-14:bed');
  assert.ok(bed);
  assert.ok(new Date(bed.at).getDate() === 15, 'bedtime after midnight is the next calendar day');
  assert.ok(R.build(st, NOW).find((r) => r.id === '2026-12-14:screens').at < bed.at);
});

test('nothing for an empty state', () => assert.deepStrictEqual(R.build(null, NOW), []));
