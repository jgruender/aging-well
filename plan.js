// Exercise library and plan builder. No screen code here, so it can be tested in Node.
(function (root) {
  'use strict';

  // Each ladder goes from easiest to hardest. [name, how to do it, type, impact]
  // type: 'reps' or 'time' (seconds). impact: true means it involves jumping.
  const LADDERS = {
    push: [
      ['Wall push-up', 'Hands on a wall at shoulder height. Keep your body straight and bring your chest to the wall.', 'reps'],
      ['Incline push-up', 'Hands on a sturdy table or counter. Lower your chest to the edge, then press away.', 'reps'],
      ['Knee push-up', 'Knees on the floor, straight line from knees to head. Lower your chest, then press up.', 'reps'],
      ['Push-up', 'Straight line from heels to head. Elbows angled back, chest close to the floor.', 'reps'],
      ['Decline push-up', 'Feet on a chair, hands on the floor. Lower slowly and press up.', 'reps'],
    ],
    legs: [
      ['Chair sit-to-stand', 'Sit on a chair, stand up fully, then sit back down with control.', 'reps'],
      ['Bodyweight squat', 'Feet shoulder width. Sit back and down, chest up, then stand tall.', 'reps'],
      ['Reverse lunge', 'Step back and lower both knees. Push through the front foot to return. Alternate legs.', 'reps'],
      ['Split squat', 'One foot forward, one back. Lower straight down. Do all reps, then switch.', 'reps'],
      ['Jump squat', 'Squat, jump, and land softly straight into the next squat.', 'reps', true],
    ],
    hips: [
      ['Glute bridge', 'On your back, knees bent. Lift your hips until your body is straight from knees to shoulders.', 'reps'],
      ['Glute bridge hold', 'Lift into a bridge and hold, squeezing your glutes.', 'time'],
      ['Single-leg bridge', 'Bridge with one leg straight in the air. Do all reps, then switch.', 'reps'],
    ],
    back: [
      ['Prone Y raise', 'Lie face down, arms in a Y. Lift arms and chest slightly, pause, lower.', 'reps'],
      ['Superman', 'Lie face down. Lift arms and legs together, pause, lower.', 'reps'],
      ['Reverse snow angel', 'Face down, arms hovering. Sweep them from overhead to your hips and back.', 'reps'],
    ],
    core: [
      ['Dead bug', 'On your back, arms and knees up. Slowly extend the opposite arm and leg, keeping your lower back down.', 'time'],
      ['Knee plank', 'Forearms and knees on the floor, body straight, stomach tight.', 'time'],
      ['Plank', 'Forearms and toes on the floor, body straight. Do not let your hips sag.', 'time'],
      ['Hollow hold', 'On your back, lift shoulders and legs a little. Press your lower back into the floor.', 'time'],
    ],
    cardio: [
      ['March in place', 'Lift your knees high and swing your arms.', 'time'],
      ['Step jacks', 'Jumping jacks without the jump: step one foot out at a time.', 'time'],
      ['Jumping jacks', 'Jump feet out as arms go overhead, then back.', 'time', true],
      ['Mountain climbers', 'From a push-up position, drive your knees to your chest one at a time.', 'time'],
      ['Burpee', 'Squat, kick back to a plank, jump feet in, stand and hop.', 'time', true],
    ],
    mobility: [
      ['Cat-cow', 'On hands and knees, slowly arch and round your back.', 'time'],
      ['World’s greatest stretch', 'Lunge forward, hand to the floor, rotate your other arm to the ceiling. Switch sides.', 'time'],
      ['Downward dog', 'Hips high, push the floor away, heels reaching down.', 'time'],
      ['Hip flexor stretch', 'Half kneel and gently push your hips forward. Switch sides.', 'time'],
      ['Child’s pose', 'Sit back on your heels, arms forward, breathe slowly.', 'time'],
      ['Deep squat hold', 'Sink into a low squat, holding something for balance if needed.', 'time'],
    ],
  };

  const GOALS = { strength: 'Build strength', lean: 'Lose weight', mobility: 'Move better' };

  // The order of day types through a week, per goal.
  const ROTATION = {
    strength: ['push', 'legs', 'full', 'push', 'legs'],
    lean: ['burn', 'full', 'burn', 'legs', 'burn'],
    mobility: ['flow', 'full', 'flow', 'legs', 'flow'],
  };

  const DAYS = {
    push: { title: 'Upper body', slots: ['push', 'back', 'push', 'core'] },
    legs: { title: 'Legs and hips', slots: ['legs', 'hips', 'legs', 'core'] },
    full: { title: 'Full body', slots: ['push', 'legs', 'back', 'hips', 'core'] },
    burn: { title: 'Sweat circuit', slots: ['cardio', 'legs', 'cardio', 'push', 'core'] },
    flow: { title: 'Mobility flow', slots: ['mobility', 'mobility', 'mobility', 'mobility', 'mobility', 'core'] },
  };

  const WEEKS = 4;

  function startStep(profile) {
    let step = { new: 0, some: 1, strong: 2 }[profile.level] || 0;
    if (profile.age === '50+') step = Math.max(0, step - 1);
    return step;
  }

  // Pick an exercise from a ladder. `offset` varies the choice when a slot repeats.
  function pick(pattern, step, offset, lowImpact) {
    const list = LADDERS[pattern].filter((e) => !(lowImpact && e[3]));
    if (pattern === 'mobility') return list[offset % list.length];
    const top = Math.min(step + 1, list.length - 1);
    return list[Math.max(0, top - (offset % 2))];
  }

  // adjust: -3..3, nudged by how hard past workouts felt.
  function buildWorkout(profile, dayIndex, adjust) {
    const perWeek = Number(profile.days);
    const week = Math.floor(dayIndex / perWeek);
    const type = ROTATION[profile.goal][dayIndex % perWeek];
    const day = DAYS[type];
    const lowImpact = profile.age === '50+' || profile.level === 'new';
    const step = startStep(profile) + (week >= 2 ? 1 : 0);
    const push = Math.max(-3, Math.min(3, adjust || 0));

    const reps = Math.max(5, { new: 8, some: 10, strong: 12 }[profile.level] + week + push);
    const secs = Math.max(15, { new: 20, some: 30, strong: 40 }[profile.level] + week * 5 + push * 5);
    const rounds = type === 'flow' ? 2 : (profile.level === 'new' && week < 2 ? 2 : 3);
    const rest = type === 'flow' ? 10 : type === 'burn' ? 20 : 40;

    const seen = {};
    const exercises = day.slots.map((pattern) => {
      const n = seen[pattern] || 0;
      seen[pattern] = n + 1;
      const offset = pattern === 'mobility' ? n + dayIndex : n;
      const [name, how, kind] = pick(pattern, step, offset, lowImpact);
      return { name, how, kind, amount: kind === 'reps' ? reps : secs };
    });

    return { index: dayIndex, week: week + 1, title: day.title, rounds, rest, exercises };
  }

  function totalDays(profile) {
    return Number(profile.days) * WEEKS;
  }

  function estimateMinutes(w) {
    const one = w.exercises.reduce((s, e) => s + (e.kind === 'time' ? e.amount : e.amount * 3) + w.rest, 0);
    return Math.max(5, Math.round((one * w.rounds) / 60));
  }

  // Dates are 'YYYY-MM-DD' strings. Streak = weeks in a row (ending this week or last) with a workout.
  function weekStreak(dates, today) {
    const monday = (s) => {
      const d = new Date(s + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      return Math.round(d.getTime() / 604800000);
    };
    const weeks = new Set(dates.map(monday));
    let w = monday(today);
    if (!weeks.has(w)) w -= 1;
    let n = 0;
    while (weeks.has(w)) { n += 1; w -= 1; }
    return n;
  }

  const api = { LADDERS, GOALS, WEEKS, buildWorkout, totalDays, estimateMinutes, weekStreak };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Plan = api;
})(this);
