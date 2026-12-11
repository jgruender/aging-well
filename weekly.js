// The weekly look-back: what the last 7 full days show, and one small thing to try. No screen code.
// Kind by design: no streaks, no scores, and a clear "nothing yet" when there is no data.
(function (root) {
  'use strict';
  const need = (name, file) => (typeof module !== 'undefined' ? require(file) : root[name]);
  const Plan = need('Plan', './plan.js');
  const Meals = need('Meals', './meals.js');
  const Hydration = need('Hydration', './hydration.js');
  const Sleep = need('Sleep', './sleep.js');

  const before = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
  const avg = (list) => (list.length ? Math.round(list.reduce((s, n) => s + n, 0) / list.length) : null);

  // The 7 days before `date` (yesterday back a week); today is still in progress.
  function summarize(state, date) {
    const days = [1, 2, 3, 4, 5, 6, 7].map((n) => before(date, n)).reverse();
    const log = state.log.filter((l) => !l.test && days.includes(l.date));

    const movement = {
      morningDays: new Set(log.filter((l) => l.type === 'morning').map((l) => l.date)).size,
      strengthDone: log.filter((l) => l.type === 'strength').length,
      strengthPlanned: days.filter((d) => Plan.todayType(d) === 'strength').length,
      walks: log.filter((l) => l.type === 'cardio').length,
    };

    const meals = { planned: 0, logged: 0, rated: 0, little: 0, right: 0, much: 0, skipped: 0, swaps: 0, byLabel: { little: {}, much: {} }, notes: [] };
    if (state.meals) {
      for (const d of days) {
        Meals.slots(state.meals, d).forEach((slot, i) => {
          meals.planned += 1;
          const e = Meals.entry(state.meals, d, i);
          if (!e) return;
          meals.logged += 1;
          const swapped = !!(e.what && slot.text && e.what !== slot.text);
          if (swapped) meals.swaps += 1;
          if (e.status === 'skipped') { meals.skipped += 1; return; }
          meals.rated += 1;
          meals[e.amount] += 1;
          if (e.amount !== 'right') meals.byLabel[e.amount][slot.label] = (meals.byLabel[e.amount][slot.label] || 0) + 1;
          if (e.amount !== 'right' || swapped) meals.notes.push({ date: d, label: slot.label, planned: slot.text, had: e.what || slot.text, amount: e.amount });
        });
      }
    }

    const tracked = days.map((d) => Hydration.get(state, d)).filter((h) => h.water + h.tea > 0);
    const drinks = { days: tracked.length, water: avg(tracked.map((h) => h.water)), tea: avg(tracked.map((h) => h.tea)) };

    const plan = Sleep.schedule(state, date); // tonight's targets, null until the plan starts
    const logged = days.map((d) => [d, Sleep.get(state, d)]).filter(([, n]) => n);
    const nights = logged.map(([, n]) => n);
    const mean = (f) => avg(logged.map(([d, n]) => f(Sleep.forWake(state, d), n)));
    const sleep = {
      nights: nights.length,
      total: avg(nights.map((n) => Sleep.duration(n.bed, n.wake))),
      windDown: Sleep.windDown(nights),
      bedDrift: plan && nights.length ? mean((p, n) => Sleep.drift(p.bed, n.bed)) : null,
      wakeDrift: plan && nights.length ? mean((p, n) => Sleep.drift(p.wake, n.wake)) : null,
      plan,
    };

    const empty = !movement.morningDays && !movement.strengthDone && !movement.walks && !meals.logged && !drinks.days && !sleep.nights;
    return { days, movement, meals, drinks, sleep, empty };
  }

  const top = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0];

  // Up to two things that went well, up to two that drifted, and one thing to try.
  function advise(s) {
    const { movement: m, meals, drinks, sleep } = s;
    const well = [];
    const drifted = [];
    let next = null;

    if (m.morningDays >= 5) well.push(`You did your morning routine on ${m.morningDays} of 7 days.`);
    if (m.strengthPlanned && m.strengthDone >= m.strengthPlanned) well.push(`You finished all ${m.strengthDone} strength sessions.`);
    if (meals.rated >= 3 && meals.right / meals.rated >= 0.6) well.push(`Most meals felt just right (${meals.right} of ${meals.rated}).`);
    if (sleep.nights >= 3 && sleep.bedDrift !== null && Math.abs(sleep.bedDrift) <= 20) well.push('Bedtime stayed close to your plan.');
    if (sleep.nights >= 3 && sleep.total >= 420) well.push(`You averaged ${Sleep.length(sleep.total)} of sleep.`);
    if (drinks.days >= 5) well.push(`You tracked drinks on ${drinks.days} days.`);

    if (sleep.nights >= 3 && sleep.bedDrift > 30) {
      drifted.push(`Bedtime ran ${Sleep.gap(sleep.bedDrift)} than planned, on average.`);
      next = `Try for ${Sleep.clock(sleep.plan.bed)} tonight and see how it feels. This week ran ${Sleep.gap(sleep.bedDrift)} than plan.`;
    }
    const wd = sleep.windDown;
    if (wd && wd.nights >= 3 && sleep.plan) {
      if (wd.minutes >= sleep.plan.screens * 0.8) well.push(`Screens went off about ${wd.minutes} min before bed.`);
      else {
        drifted.push(`Screens went off about ${wd.minutes} min before bed. The goal this step is ${sleep.plan.screens}.`);
        next = next || `Try screens off at ${Sleep.clock(sleep.plan.screensAt)} tonight.`;
      }
    }
    for (const kind of ['much', 'little']) {
      if (meals[kind] >= 2) {
        const [label] = top(meals.byLabel[kind]);
        drifted.push(`“${kind === 'much' ? 'Too much' : 'Too little'}” came up ${meals[kind]} times, most at ${label.toLowerCase()}.`);
        next = next || `Take the “${kind === 'much' ? 'too much' : 'too little'}” notes to your nutritionist, starting with ${label.toLowerCase()}.`;
      }
    }
    if (meals.skipped >= 3) drifted.push(`${meals.skipped} meals were skipped.`);
    if (!s.empty && m.strengthPlanned && m.strengthDone < m.strengthPlanned) {
      drifted.push(`${m.strengthDone} of ${m.strengthPlanned} strength sessions done.`);
      next = next || 'Fit in one more short session. Even the push-ups on their own count.';
    }
    if (!s.empty && m.morningDays < 4) drifted.push(`The morning routine happened on ${m.morningDays} of 7 days.`);
    if (!s.empty && drinks.days < 3) drifted.push(`Drinks were tracked on ${drinks.days} of 7 days.`);

    if (!next && !s.empty) next = 'Nothing needs fixing. Pick the one area that felt hardest and nudge it a little.';
    return { well: well.slice(0, 2), drifted: drifted.slice(0, 2), next };
  }

  const api = { summarize, advise };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Weekly = api;
})(this);
