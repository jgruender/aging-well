// Meal plan logic: reading a pasted plan, today's slots, and what has been logged. No screen code.
// This file is public and holds NO meal data: the plan is pasted on the phone and stays there.
(function (root) {
  'use strict';

  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const AMOUNTS = { little: 'Too little', right: 'Just right', much: 'Too much' };

  // Text like:  Mon / Breakfast: eggs / Lunch: soup / Snack:   (a blank snack is filled in later)
  function parse(text) {
    const days = DAYS.map(() => []);
    let current = -1;
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const day = line.match(/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*\s*:?$/i);
      if (day) { current = DAYS.indexOf(day[1].toLowerCase()); continue; }
      const slot = line.match(/^([^:]{1,30}):\s*(.*)$/);
      if (!slot) return { error: `I could not read this line: “${line.slice(0, 40)}”` };
      if (current < 0) return { error: 'Start each day with its name, like “Mon”, on its own line.' };
      days[current].push({ label: slot[1].trim(), text: slot[2].trim() });
    }
    if (!days.some((d) => d.length)) return { error: 'I did not find any meals.' };
    return { plan: days };
  }

  const format = (plan) => plan.map((d, i) => (d.length
    ? [DAYS[i][0].toUpperCase() + DAYS[i].slice(1), ...d.map((s) => `${s.label}: ${s.text}`)].join('\n') : '')).filter(Boolean).join('\n');

  // Every different food named in the plan, for swapping one meal for another.
  const items = (plan) => [...new Set(plan.flat().map((s) => s.text).filter(Boolean))];

  const weekday = (date) => new Date(date + 'T12:00:00Z').getUTCDay();
  const fresh = (plan) => ({ plan, log: {} });
  const slots = (meals, date) => (meals && meals.plan ? meals.plan[weekday(date)] : []) || [];
  const key = (date, i) => `${date}#${i}`;
  const entry = (meals, date, i) => meals.log[key(date, i)] || null;

  // status: 'done' (with amount) or 'skipped'. `what` is for open slots such as a late snack.
  function set(meals, date, i, value) {
    if (value) meals.log[key(date, i)] = value; else delete meals.log[key(date, i)];
  }

  function summary(meals, date) {
    const list = slots(meals, date);
    const logged = list.filter((s, i) => entry(meals, date, i)).length;
    const next = list.findIndex((s, i) => !entry(meals, date, i));
    return { total: list.length, logged, next };
  }

  const api = { DAYS, AMOUNTS, parse, format, items, fresh, slots, entry, set, summary, weekday };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Meals = api;
})(this);
