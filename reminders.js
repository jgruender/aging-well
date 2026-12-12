// Works out which reminders to send in the next two days. Pure logic; the phone sends the list to the push server.
// Text is kept generic on purpose (no food names, no health details).
(function (root) {
  'use strict';
  const dep = (name, file) => (typeof module !== 'undefined' ? require(file) : root[name]);

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const at = (date, minutes) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, 0, minutes).getTime(); };
  const mins = (t) => (t ? dep('Schedule', './schedule.js').toMin(t) : null);

  // state -> [{id, at (ms), title, body}] for the next 48 hours, soonest first.
  function build(state, now) {
    if (!state) return [];
    const Plan = dep('Plan', './plan.js');
    const Meals = dep('Meals', './meals.js');
    const Schedule = dep('Schedule', './schedule.js');
    const Sleep = dep('Sleep', './sleep.js');
    const clock = (t) => Sleep.clock(t);
    const times = Schedule.times(state);
    const out = [];
    const add = (id, when, title, body) => { if (when > now && when <= now + 48 * 3600000) out.push({ id, at: when, title, body }); };
    const pending = Sleep.pending(state, now);

    [0, 1].forEach((n) => {
      const day = new Date(now);
      day.setDate(day.getDate() + n);
      const date = iso(day);
      const logged = (type) => n === 0 && state.log.some((l) => !l.test && l.date === date && l.type === type);

      const wake = Sleep.forWake(state, date);
      if (!logged('morning')) add(`${date}:morning`, at(date, wake ? mins(wake.wake) : 540), 'Morning routine', 'Flow, push-ups and plank.');

      const type = Plan.todayType(date);
      if (!logged(type)) add(`${date}:workout`, at(date, mins(times.workout)), type === 'strength' ? 'Strength' : 'Walk or dance', 'A short one is fine.');

      if (state.meals) {
        Meals.slots(state.meals, date).forEach((slot, i) => {
          const m = Schedule.mealAt(state, slot.label, Meals.weekday(date));
          if (m === null || (n === 0 && Meals.entry(state.meals, date, i))) return;
          add(`${date}:meal${i}`, at(date, m), slot.label, 'Time to eat. Log it after.');
        });
      }

      const plan = Sleep.schedule(state, date); // the night that starts this evening
      if (plan) {
        const ev = Schedule.evening;
        if (!(n === 0 && pending && (pending.screens || pending.bed))) add(`${date}:screens`, at(date, ev(mins(plan.screensAt))), 'Screens off', `Bed at ${clock(plan.bed)}.`);
        if (!(n === 0 && pending && pending.bed)) add(`${date}:bed`, at(date, ev(mins(plan.bed))), 'Time for bed', `Wake at ${clock(plan.wake)}.`);
      }
    });
    return out.sort((a, b) => a.at - b.at);
  }

  const api = { build };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Reminders = api;
})(this);
