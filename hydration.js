// Water and tea counts per day. Tracking only: there is no goal to hit. No screen code.
(function (root) {
  'use strict';

  const KINDS = ['water', 'tea'];
  const get = (state, date) => (state.hydration && state.hydration[date]) || { water: 0, tea: 0 };

  function add(state, date, kind, n) {
    if (!state.hydration) state.hydration = {};
    const day = state.hydration[date] || (state.hydration[date] = { water: 0, tea: 0 });
    day[kind] = Math.max(0, day[kind] + n);
  }

  const before = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);

  // A typical day over the last `span` days before `date`, counting only days with something logged.
  function typical(state, date, span = 7) {
    const days = [];
    for (let i = 1; i <= span; i++) {
      const d = get(state, before(date, i));
      if (d.water + d.tea > 0) days.push(d);
    }
    if (!days.length) return null;
    const avg = (k) => Math.round((days.reduce((s, d) => s + d[k], 0) / days.length) * 10) / 10;
    return { water: avg('water'), tea: avg('tea'), days: days.length };
  }

  const api = { KINDS, get, add, typical };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Hydration = api;
})(this);
