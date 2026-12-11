// Sleep: a planned bedtime and wake time, what actually happened, and the gap. No screen code.
// A night is saved under the date you woke up. Times are 'HH:MM' on a 24-hour clock.
(function (root) {
  'use strict';

  const minutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  // Time asleep, crossing midnight when needed. Same time twice is not a night.
  const duration = (bed, wake) => (minutes(wake) - minutes(bed) + 1440) % 1440;
  // How far `actual` is from `planned`, in minutes: positive = later, wraps around midnight.
  const drift = (planned, actual) => ((minutes(actual) - minutes(planned) + 720 + 1440) % 1440) - 720;

  const clockOf = (min) => { const m = ((min % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const shift = (t, delta) => clockOf(minutes(t) + delta);

  // Twelve steps of about two weeks, 15 minutes each. Wake moves first (10:00 to 9:00 in four steps) because it
  // anchors the body clock. Bedtime then walks from about 3:00 toward each night's own goal. Screens go off
  // earlier before bed as the steps go on. A "night" belongs to the evening it starts on.
  const STEPS = 12;
  const START = { bed: 180, wake: 600 }; // minutes after midnight: 3:00 and 10:00
  const GOALS = { // bedtime goal by the evening's weekday, minutes after midnight (0 = Sun)
    0: 0, 1: 0, 2: 0, 3: 90, 4: 90, 5: 90, 6: 30,
  };
  const GOAL_WAKE = 540;
  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const GATE = { days: 14, nights: 8, within: 30 };
  const stepName = (n) => (n <= 2 ? 'Ease in' : n <= 4 ? 'Anchor the morning' : n <= 8 ? 'Earlier nights' : 'Your rhythm');
  const screensFor = (n) => (n <= 2 ? 15 : n <= 4 ? 30 : 45);

  const weekday = (date) => new Date(date + 'T12:00:00Z').getUTCDay();
  const before = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
  const stepBed = (n, day) => Math.max(GOALS[day], START.bed - 15 * n);
  const stepWake = (n) => Math.max(GOAL_WAKE, START.wake - 15 * n);

  const get = (state, date) => (state.sleep && state.sleep.log[date]) || null;

  // Targets for the night that starts on the evening of `evening` ('YYYY-MM-DD'), or null until the plan starts.
  function schedule(state, evening) {
    const n = state.sleep && state.sleep.phase;
    if (!n) return null;
    const bed = clockOf(stepBed(n, weekday(evening)));
    const screens = screensFor(n);
    return { phase: n, name: stepName(n), bed, wake: clockOf(stepWake(n)), screens, screensAt: shift(bed, -screens) };
  }

  // The plan for the night saved under a wake date.
  const forWake = (state, wakeDate) => schedule(state, before(wakeDate, 1));

  // Every weekday's bedtime this step and at the goal, Monday first, for the plan screen.
  function week(state) {
    const n = state.sleep && state.sleep.phase;
    if (!n) return null;
    return [1, 2, 3, 4, 5, 6, 0].map((d) => ({ day: DAY_NAMES[d], now: clockOf(stepBed(n, d)), goal: clockOf(GOALS[d]) }));
  }

  function startPlan(state, date) {
    if (!state.sleep) state.sleep = { log: {} };
    state.sleep.phase = 1;
    state.sleep.phaseStarted = date;
  }

  function setPhase(state, n, date) {
    state.sleep.phase = Math.max(1, Math.min(STEPS, n));
    state.sleep.phaseStarted = date;
  }

  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

  function set(state, date, entry) {
    if (!state.sleep) state.sleep = { log: {} };
    if (entry) state.sleep.log[date] = entry; else delete state.sleep.log[date];
  }

  // Ready for the next step? You always make the final call.
  function readiness(state, date) {
    const plan = state.sleep && state.sleep.phase ? schedule(state, date) : null;
    if (!plan || plan.phase >= STEPS) return null;
    const since = state.sleep.phaseStarted;
    const nights = Object.entries(state.sleep.log).filter(([d]) => d >= since).sort();
    const recent = nights.slice(-14);
    const mean = (f) => recent.reduce((s, [d, n]) => s + f(forWake(state, d), n), 0) / recent.length;
    const near = recent.length > 0
      && Math.abs(mean((p, n) => drift(p.bed, n.bed))) <= GATE.within
      && Math.abs(mean((p, n) => drift(p.wake, n.wake))) <= GATE.within;
    const checks = [
      { label: `${GATE.days} days in this step`, have: daysBetween(since, date), need: GATE.days },
      { label: 'Nights logged this step', have: nights.length, need: GATE.nights },
      { label: `Bed and wake within ${GATE.within} min of plan`, have: near ? 1 : 0, need: 1, flag: true },
    ];
    return { checks, ready: checks.every((c) => c.have >= c.need) };
  }

  // "Going to sleep" remembers the time. "I'm awake" turns it into a night, unless it is stale.
  const STALE = 16 * 3600000;
  function start(state, time, now) {
    if (!state.sleep) state.sleep = { log: {} };
    state.sleep.pending = { ...(pending(state, now) || {}), bed: time, at: now };
  }
  // "Screens off" is the first step of the evening, before bed.
  function screensOff(state, time, now) {
    if (!state.sleep) state.sleep = { log: {} };
    state.sleep.pending = { screens: time, at: now };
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
    if (!p || !p.bed) return null;
    const entry = { bed: p.bed, wake: time };
    if (p.screens) entry.screens = p.screens;
    set(state, date, entry);
    return entry;
  }

  // Minutes between screens off and bed, averaged over nights that have both.
  function windDown(nights) {
    const w = nights.filter((n) => n.screens).map((n) => duration(n.screens, n.bed));
    return w.length >= 1 ? { minutes: Math.round(w.reduce((a, b) => a + b, 0) / w.length), nights: w.length } : null;
  }

  // Averages over the last `span` mornings before `date`, counting only nights that were logged.
  function typical(state, date, span = 7) {
    const nights = [];
    for (let i = 1; i <= span; i++) {
      const d = before(date, i);
      const n = get(state, d);
      if (n) nights.push([d, n]);
    }
    if (!nights.length) return null;
    const planned = state.sleep && state.sleep.phase;
    const avg = (f) => Math.round(nights.reduce((s, [d, n]) => s + f(d, n), 0) / nights.length);
    return {
      nights: nights.length,
      total: avg((d, n) => duration(n.bed, n.wake)),
      windDown: windDown(nights.map(([, n]) => n)),
      bedDrift: planned ? avg((d, n) => drift(forWake(state, d).bed, n.bed)) : null,
      wakeDrift: planned ? avg((d, n) => drift(forWake(state, d).wake, n.wake)) : null,
    };
  }

  const length = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
  const gap = (min) => (Math.abs(min) <= 10 ? 'on time' : `${Math.abs(min)} min ${min > 0 ? 'later' : 'earlier'}`);
  const clock = (t) => { const m = minutes(t); const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

  const api = { STEPS, GOALS, GATE, weekday, before, forWake, week, minutes, shift, duration, drift, get, schedule, startPlan, setPhase, readiness, set, start, screensOff, pending, cancel, wake, windDown, typical, length, gap, clock };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Sleep = api;
})(this);
