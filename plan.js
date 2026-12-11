// The 6-month movement program and its progression rules. No screen code, so it runs in Node.
// This file is public: keep personal and health details out of it.
(function (root) {
  'use strict';

  // [how to do it, 'reps' or 'time']
  const EXERCISES = {
    // morning flow
    'Heel lifts': ['Rise onto your toes and lower. Hold something if you like.', 'time'],
    'Body waves': ['Reach up, then soften forward and sweep your arms back. Keep your head above your heart.', 'time'],
    'Trunk twists': ['Turn your upper body gently side to side, arms loose in front.', 'time'],
    'Arm waves': ['Float one arm forward and up as the other comes down.', 'time'],
    'Dead arms': ['Turn side to side. Let your arms swing loosely, one to your belly and one to the small of your back.', 'time'],
    'Golf swings': ['Arms wide apart. Swing from side to side, turning through your hips.', 'time'],
    'Marches': ['Lift one knee and clap it with both hands. Open your arms, then switch.', 'time'],
    'Ballet squats': ['Wide stance, toes out. Dip as your hands cross low in front, rise as they float overhead.', 'time'],
    'Horse stance': ['Wide stance, hands together, sink only as low as is comfortable. Breathe.', 'time'],
    // morning strength
    'Close knee push-up': ['On your knees, hands close together. Chest to the floor.', 'reps'],
    'Knee chaturanga': ['On your knees, elbows brushing your ribs as you lower.', 'reps'],
    'Knee push-up': ['On your knees, hands under shoulders. Chest to the floor.', 'reps'],
    'Wide knee push-up': ['On your knees, hands wider than shoulders. Chest to the floor.', 'reps'],
    'Pike push-up': ['Feet on the floor, legs straight, hips high. Lower your head toward your hands. Skip it if you feel woozy.', 'reps'],
    'Push-up': ['Straight line from heels to head. Chest close to the floor.', 'reps'],
    'Plank': ['On your forearms, body straight. Keep breathing.', 'time'],
    // strength days
    'Bench sit-to-stand': ['Sit back onto the bench slowly, then stand up tall.', 'reps'],
    'Bodyweight squat': ['Sit back and down, chest up, then stand tall.', 'reps'],
    'One-arm dumbbell row': ['One hand on the bench, flat back. Pull the weight to your hip.', 'reps'],
    'Glute bridge': ['On your back, knees bent. Lift your hips, pause, lower.', 'reps'],
    'Dead bug': ['On your back. Slowly reach one leg and the opposite arm away, then return.', 'reps'],
    'Bird dog': ['On hands and knees. Reach one leg and the opposite arm long, pause, return.', 'reps'],
    'Reverse lunge': ['Hold something steady. Step back, lower gently, return.', 'reps'],
    'Seated dumbbell press': ['Sit tall on the bench. Press the weights overhead, breathing out.', 'reps'],
    'Dumbbell deadlift': ['Soft knees, flat back. Tip forward from the hips, then stand tall.', 'reps'],
    'Deep squat hold': ['Sink as low as is comfortable, holding something for balance.', 'time'],
    // pull-up path
    'Band hang': ['From a sturdy step, hold the bar, put a knee in the band and let it carry some of your weight. Step back down onto it.', 'time'],
    'Shoulder pulls': ['Knee in the band, arms straight. Draw your shoulders down, then relax.', 'reps'],
    'Slow lowering': ['Knee in the band. Step up so your chin is over the bar, then lower as slowly as you can.', 'reps'],
    'Band-assisted pull-up': ['Knee in the band. Pull your chin over the bar, lower slowly.', 'reps'],
    // jumping path
    'Gentle bounces': ['Bounce lightly, toes barely leaving the floor.', 'time'],
    'Small hops': ['Small two-foot hops. Land quietly with soft knees.', 'time'],
    'Squat hop': ['Dip into a shallow squat, hop, and land softly. Reset each time.', 'reps'],
    // floor path
    'Floor get-up': ['From one knee, stand up at your own pace.', 'reps'],
  };

  // Done lying or kneeling.
  const ON_FLOOR = ['Close knee push-up', 'Knee chaturanga', 'Knee push-up', 'Wide knee push-up', 'Pike push-up', 'Push-up', 'Plank', 'Glute bridge', 'Dead bug', 'Bird dog'];

  const FLOW = ['Heel lifts', 'Body waves', 'Trunk twists', 'Arm waves', 'Dead arms', 'Golf swings', 'Marches', 'Ballet squats', 'Horse stance'];

  const PHASES = [
    { name: 'Show up', months: 'Month 1', cardio: null, gate: { days: 28, strength: 8 } },
    { name: 'Build', months: 'Months 2–3', cardio: 30, gate: { days: 56, strength: 18 } },
    { name: 'Move freely', months: 'Months 4–6', cardio: 40, gate: null },
  ];

  // Three different strength days per phase, for variety.
  const STRENGTH = [
    [
      ['Bench sit-to-stand', 'One-arm dumbbell row', 'Glute bridge', 'Dead bug', 'Band hang'],
      ['Reverse lunge', 'Seated dumbbell press', 'Bird dog', 'Glute bridge', 'Band hang'],
      ['Bench sit-to-stand', 'Dumbbell deadlift', 'Dead bug', 'Bird dog', 'Band hang'],
    ],
    [
      ['Bodyweight squat', 'One-arm dumbbell row', 'Push-up', 'Dead bug', 'Shoulder pulls'],
      ['Reverse lunge', 'Seated dumbbell press', 'Glute bridge', 'Bird dog', 'Band hang'],
      ['Dumbbell deadlift', 'Push-up', 'One-arm dumbbell row', 'Deep squat hold', 'Shoulder pulls'],
    ],
    [
      ['Bodyweight squat', 'Push-up', 'One-arm dumbbell row', 'Deep squat hold', 'Band-assisted pull-up'],
      ['Reverse lunge', 'Seated dumbbell press', 'Dead bug', 'Bird dog', 'Slow lowering'],
      ['Dumbbell deadlift', 'Push-up', 'Glute bridge', 'Deep squat hold', 'Band-assisted pull-up'],
    ],
  ];

  // Jumping builds up by itself as you move through the phases.
  const JUMPS = [
    { name: 'Heel lifts', amount: 30 },
    { name: 'Gentle bounces', amount: 20 },
    { name: 'Small hops', amount: 20 },
    { name: 'Squat hop', amount: 5 },
  ];

  const GETUPS = ['Use the bench to help you up', 'Use one hand only', 'No hands, smooth and unrushed'];

  const CHECKS = [
    ['pushups', 'Knee push-ups in one go'],
    ['plank', 'Plank hold (seconds)'],
    ['sitstand', 'Sit-to-stands in 30 seconds'],
    ['hang', 'Band hang (seconds)'],
  ];

  const fresh = (today) => ({
    started: today, phase: 1, phaseStarted: today,
    morning: 0, strength: 0, log: [], checkins: [],
  });

  const dayNumber = (s) => Math.round(Date.parse(s + 'T12:00:00Z') / 86400000);
  const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);
  const weekday = (s) => new Date(s + 'T12:00:00Z').getUTCDay(); // 0 = Sunday
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  // After a week or more away, start gentler.
  function comingBack(state, today) {
    const last = state.log[state.log.length - 1];
    return !!last && daysBetween(last.date, today) >= 7;
  }

  // One-sided exercises get a card for each side: [left card, right card].
  const SIDES = {
    'One-arm dumbbell row': ['Left arm', 'Right arm'],
    'Reverse lunge': ['Left leg steps back', 'Right leg steps back'],
    'Dead bug': ['Left leg, right arm', 'Right leg, left arm'],
    'Bird dog': ['Left leg, right arm', 'Right leg, left arm'],
  };
  const EACH = { 'One-arm dumbbell row': 'each arm', 'Reverse lunge': 'each leg', 'Dead bug': 'each side', 'Bird dog': 'each side' };
  const DUMBBELL = ['One-arm dumbbell row', 'Seated dumbbell press', 'Dumbbell deadlift'];

  function make(name, amount) {
    const [how, kind] = EXERCISES[name];
    return { name, how, kind, amount, each: EACH[name] || '', sides: SIDES[name] || null };
  }

  // Where each strength exercise starts, how far it can go, and the size of one step.
  const RANGES = {
    'Band hang': { start: 10, min: 10, max: 40, step: 5 },
    'Slow lowering': { start: 3, min: 2, max: 6, step: 1 },
    'Band-assisted pull-up': { start: 5, min: 3, max: 12, step: 1 },
    'Shoulder pulls': { start: 8, min: 5, max: 15, step: 1 },
    'Push-up': { start: 8, min: 5, max: 15, step: 1 },
  };
  const range = (name) => RANGES[name] || (EXERCISES[name][1] === 'reps'
    ? { start: 12, min: 8, max: 15, step: 1 }
    : { start: 30, min: 15, max: 60, step: 5 });

  // Your face rating sets next time: easy adds two steps, just right adds one, too hard takes two off.
  function rate(state, name, feel, did) {
    const r = range(name);
    state.amounts = state.amounts || {};
    state.heavier = state.heavier || {};
    delete state.heavier[name];
    if (feel === 'easy' && did >= r.max && DUMBBELL.includes(name)) {
      state.heavier[name] = true;
      state.amounts[name] = r.start - 2;
      return;
    }
    const steps = { easy: 2, right: 1, hard: -2 }[feel];
    state.amounts[name] = clamp(did + steps * r.step, r.min, r.max);
  }

  function morning(state, today, pushupsOnly) {
    const weeks = Math.floor(daysBetween(state.phaseStarted, today) / 7);
    const seconds = state.phase === 1 ? 30 : state.phase === 2 ? Math.min(60, 30 + weeks * 5) : 60;
    const back = comingBack(state, today) ? 1 : 0;
    const reps = Math.max(3, 5 + state.morning - back);
    const names = ['Close knee push-up', 'Knee chaturanga', 'Knee push-up', 'Wide knee push-up', 'Pike push-up'];
    if (state.phase > 1) names[2] = 'Push-up';
    const floor = names.map((n) => make(n, reps)).concat(make('Plank', Math.max(15, 30 + (state.morning - back) * 5)));
    if (pushupsOnly) return floor;
    return FLOW.map((n) => make(n, seconds)).concat(floor);
  }

  // Which of the three strength days is next.
  function strengthDay(state) {
    return state.log.filter((l) => l.type === 'strength').length % 3;
  }

  function strength(state, today) {
    const back = comingBack(state, today) ? 2 : 0;
    // Standing work first and floor work together, so you change height as little as possible.
    const names = [...STRENGTH[state.phase - 1][strengthDay(state)]]
      .sort((a, b) => ON_FLOOR.includes(a) - ON_FLOOR.includes(b));
    const list = names.map((n) => {
      const r = range(n);
      const own = state.amounts && state.amounts[n];
      const usual = own || r.start + state.strength * r.step;
      const e = make(n, clamp(usual - back * r.step, r.min, r.max));
      if (state.heavier && state.heavier[n]) e.how += ' Time for a slightly heavier weight.';
      return e;
    });
    // The squat hop waits until about month 6.
    const late = state.phase === 3 && daysBetween(state.phaseStarted, today) >= 56;
    const jump = JUMPS[late ? 3 : state.phase - 1];
    const jumpStep = make(jump.name, jump.amount);
    jumpStep.note = 'Jump practice';
    const getup = make('Floor get-up', 3);
    getup.how = `${GETUPS[state.phase - 1]}. Take your time.`;
    getup.note = 'Floor practice';
    return { rounds: 2, first: [jumpStep], main: list, last: [getup] };
  }

  // Sunday, Wednesday and Friday are strength. The other four days are walk or dance.
  const todayType = (today) => ([0, 3, 5].includes(weekday(today)) ? 'strength' : 'cardio');

  // The seven dates of this week, Sunday first.
  function week(today) {
    const sunday = dayNumber(today) - weekday(today);
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date((sunday + i - 0.5) * 86400000).toISOString().slice(0, 10);
      return { date, type: todayType(date) };
    });
  }

  // "Easy" three times in a row moves you up. "Hard" eases off straight away.
  function applyFeel(state, type, feel) {
    if (type !== 'morning' && type !== 'strength') return;
    if (feel === 'hard') state[type] = clamp(state[type] - 1, -3, 7);
    if (feel === 'easy') {
      const recent = state.log.filter((l) => l.type === type && l.feel).slice(-3);
      if (recent.length === 3 && recent.every((l) => l.feel === 'easy' && !l.used)) {
        state[type] = clamp(state[type] + 1, -3, 7);
        recent.forEach((l) => { l.used = true; });
      }
    }
  }

  function record(state, entry) {
    state.log.push(entry);
    applyFeel(state, entry.type, entry.feel);
  }

  function morningsInLast(state, today, days) {
    return new Set(state.log
      .filter((l) => l.type === 'morning' && daysBetween(l.date, today) < days && daysBetween(l.date, today) >= 0)
      .map((l) => l.date)).size;
  }

  // Are you ready for the next phase? You always make the final call.
  function readiness(state, today) {
    const gate = PHASES[state.phase - 1].gate;
    if (!gate) return null;
    const sessions = state.log.filter((l) => l.type === 'strength' && l.date >= state.phaseStarted);
    const checks = [
      { label: `${gate.days} days in this phase`, have: daysBetween(state.phaseStarted, today), need: gate.days },
      { label: 'Mornings in the last 4 weeks', have: morningsInLast(state, today, 28), need: 20 },
      { label: 'Strength sessions this phase', have: sessions.length, need: gate.strength },
    ];
    const recent = sessions.slice(-3);
    const comfortable = recent.length === 3 && recent.every((l) => l.feel !== 'hard');
    return { checks, comfortable, ready: comfortable && checks.every((c) => c.have >= c.need) };
  }

  // Days in a row with anything logged, counting back from today or yesterday.
  function streak(state, today) {
    const days = new Set(state.log.map((l) => dayNumber(l.date)));
    let d = dayNumber(today);
    if (!days.has(d)) d -= 1;
    let n = 0;
    while (days.has(d)) { n += 1; d -= 1; }
    return n;
  }

  const api = {
    EXERCISES, ON_FLOOR, FLOW, PHASES, STRENGTH, JUMPS, GETUPS, CHECKS,
    fresh, morning, strength, strengthDay, todayType, week, record, rate, readiness, streak,
    comingBack, daysBetween,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Plan = api;
})(this);
