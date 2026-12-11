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

  // Six steps from about 3:00 to 10:00 down to 1:30 to 9:00. The wake time moves first because it anchors
  // the body clock, then bedtime follows. Screens go off earlier before bed as the steps go on.
  const PHASES = [
    { name: 'Ease in', bed: '02:45', wake: '09:45', screens: 15 },
    { name: 'Wind down', bed: '02:30', wake: '09:30', screens: 30 },
    { name: 'Settle the habit', bed: '02:15', wake: '09:15', screens: 45 },
    { name: 'Anchor the morning', bed: '02:00', wake: '09:00', screens: 45 },
    { name: 'Earlier nights', bed: '01:45', wake: '09:00', screens: 45 },
    { name: 'Your rhythm', bed: '01:30', wake: '09:00', screens: 45 },
  ];
  const GATE = { days: 28, nights: 14, within: 30 };

  const get = (state, date) => (state.sleep && state.sleep.log[date]) || null;

  // Today's targets, or null until the plan is started.
  function schedule(state) {
    const n = state.sleep && state.sleep.phase;
    if (!n) return null;
    const p = PHASES[n - 1];
    return { phase: n, name: p.name, bed: p.bed, wake: p.wake, screens: p.screens, screensAt: shift(p.bed, -p.screens) };
  }

  function startPlan(state, date) {
    if (!state.sleep) state.sleep = { log: {} };
    state.sleep.phase = 1;
    state.sleep.phaseStarted = date;
  }

  function setPhase(state, n, date) {
    state.sleep.phase = Math.max(1, Math.min(PHASES.length, n));
    state.sleep.phaseStarted = date;
  }

  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

  // Ready for the next step? You always make the final call.
  function readiness(state, date) {
    const plan = schedule(state);
    if (!plan || plan.phase >= PHASES.length) return null;
    const since = state.sleep.phaseStarted;
    const nights = Object.entries(state.sleep.log).filter(([d]) => d >= since).sort().map(([, n]) => n).slice(-14);
    const mean = (f) => nights.reduce((s, n) => s + f(n), 0) / nights.length;
    const near = nights.length > 0
      && Math.abs(mean((n) => drift(plan.bed, n.bed))) <= GATE.within
      && Math.abs(mean((n) => drift(plan.wake, n.wake))) <= GATE.within;
    const checks = [
      { label: `${GATE.days} days in this step`, have: daysBetween(since, date), need: GATE.days },
      { label: 'Nights logged this step', have: Object.keys(state.sleep.log).filter((d) => d >= since).length, need: GATE.nights },
      { label: `Bed and wake within ${GATE.within} min of plan`, have: near ? 1 : 0, need: 1, flag: true },
    ];
    return { checks, ready: checks.every((c) => c.have >= c.need) };
  }

  function set(state, date, entry) {
    if (!state.sleep) state.sleep = { log: {} };
    if (entry) state.sleep.log[date] = entry; else delete state.sleep.log[date];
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

  const before = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);

  // Minutes between screens off and bed, averaged over nights that have both.
  function windDown(nights) {
    const w = nights.filter((n) => n.screens).map((n) => duration(n.screens, n.bed));
    return w.length >= 1 ? { minutes: Math.round(w.reduce((a, b) => a + b, 0) / w.length), nights: w.length } : null;
  }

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
      windDown: windDown(nights),
      bedDrift: plan ? avg((n) => drift(plan.bed, n.bed)) : null,
      wakeDrift: plan ? avg((n) => drift(plan.wake, n.wake)) : null,
    };
  }

  const length = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
  const gap = (min) => (Math.abs(min) <= 10 ? 'on time' : `${Math.abs(min)} min ${min > 0 ? 'later' : 'earlier'}`);
  const clock = (t) => { const m = minutes(t); const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

  const api = { PHASES, GATE, minutes, shift, duration, drift, get, schedule, startPlan, setPhase, readiness, set, start, screensOff, pending, cancel, wake, windDown, typical, length, gap, clock };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Sleep = api;
})(this);
