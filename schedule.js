// When things happen in a day: meal times, workout time, and what is "up next". No screen code, no personal data.
// The times below are placeholders; the phone can override any of them (state.schedule).
(function (root) {
  'use strict';

  const DEFAULTS = { breakfast: '11:00', lunch: '14:00', dinnerFamily: '19:00', dinner: '17:00', snack: '19:30', workout: '12:00' };
  const FAMILY_DAYS = [1, 2]; // Monday and Tuesday dinners are later

  const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const toTime = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const times = (state) => Object.assign({}, DEFAULTS, (state && state.schedule) || {});

  // When a meal slot is planned, from its label. null when the label is not a known meal.
  function mealAt(state, label, weekday) {
    const t = times(state);
    const l = String(label || '').toLowerCase();
    let key = null;
    if (/break/.test(l)) key = 'breakfast';
    else if (/lunch/.test(l)) key = 'lunch';
    else if (/dinner|supper/.test(l)) key = FAMILY_DAYS.includes(weekday) ? 'dinnerFamily' : 'dinner';
    else if (/snack/.test(l)) key = 'snack';
    return key ? toMin(t[key]) : null;
  }

  // Late-night clock times (before noon) belong to the evening before, so they sort after 11 PM.
  const evening = (m) => (m < 720 ? m + 1440 : m);
  // Minutes on the day's line. Before 5 AM it is still the previous evening.
  const nowAxis = (h, m) => (h < 5 ? 1440 : 0) + h * 60 + m;

  // items: { id, at, done, grace? } with `at` on the same line as `now`. The first one not done and not long past.
  function upNext(items, now) {
    return items.filter((i) => !i.done && now <= i.at + (i.grace === undefined ? 240 : i.grace))
      .sort((a, b) => a.at - b.at)[0] || null;
  }

  const api = { DEFAULTS, FAMILY_DAYS, toMin, toTime, times, mealAt, evening, nowAxis, upNext };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Schedule = api;
})(this);
