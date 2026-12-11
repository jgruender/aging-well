// Sleep: a planned bedtime and wake time, what actually happened, and the gap. No screen code.
// A night is saved under the date you woke up. Times are 'HH:MM' on a 24-hour clock.
(function (root) {
  'use strict';

  const minutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  // Time asleep, crossing midnight when needed. Same time twice is not a night.
  const duration = (bed, wake) => (minutes(wake) - minutes(bed) + 1440) % 1440;
  // How far `actual` is from `planned`, in minutes: positive = later, wraps around midnight.
  const drift = (planned, actual) => ((minutes(actual) - minutes(planned) + 720 + 1440) % 1440) - 720;

  const get = (state, date) => (state.sleep && state.sleep.log[date]) || null;
  const schedule = (state) => (state.sleep && state.sleep.schedule) || null;

  function setSchedule(state, bed, wake) {
    if (!state.sleep) state.sleep = { log: {} };
    state.sleep.schedule = { bed, wake };
  }

  function set(state, date, entry) {
    if (!state.sleep) state.sleep = { log: {} };
    if (entry) state.sleep.log[date] = entry; else delete state.sleep.log[date];
  }

  // "Going to sleep" remembers the time. "I'm awake" turns it into a night, unless it is stale.
  const STALE = 16 * 3600000;
  function start(state, time, now) {
    if (!state.sleep) state.sleep = { log: {} };
    state.sleep.pending = { bed: time, at: now };
  }
  function pending(state, now) {
    const p = state.sleep && state.sleep.pending;
    return p && now - p.at < STALE ? p : null;
  }
  function cancel(state) { if (state.sleep) delete state.sleep.pending; }
  // Returns the saved night, or null when there was no bedtime to use.
  function wake(state, date, time, now) {
    const p = pending(state, now);
    cancel(state);
    if (!p) return null;
    const entry = { bed: p.bed, wake: time };
    set(state, date, entry);
    return entry;
  }

  const before = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);

  // Averages over the last `span` mornings before `date`, counting only nights that were logged.
  function typical(state, date, span = 7) {
    const plan = schedule(state);
    const nights = [];
    for (let i = 1; i <= span; i++) {
      const n = get(state, before(date, i));
      if (n) nights.push(n);
    }
    if (!nights.length) return null;
    const avg = (f) => Math.round(nights.reduce((s, n) => s + f(n), 0) / nights.length);
    return {
      nights: nights.length,
      total: avg((n) => duration(n.bed, n.wake)),
      bedDrift: plan ? avg((n) => drift(plan.bed, n.bed)) : null,
      wakeDrift: plan ? avg((n) => drift(plan.wake, n.wake)) : null,
    };
  }

  const length = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
  const gap = (min) => (Math.abs(min) <= 10 ? 'on time' : `${Math.abs(min)} min ${min > 0 ? 'later' : 'earlier'}`);
  const clock = (t) => { const m = minutes(t); const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

  const api = { minutes, duration, drift, get, schedule, setSchedule, set, start, pending, cancel, wake, typical, length, gap, clock };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Sleep = api;
})(this);
