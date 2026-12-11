(function () {
  'use strict';
  const KEY = 'calisthenics.v2';
  const app = document.getElementById('app');

  let state = load();
  let ticker = null;
  let wakeLock = null;
  let audio = null;

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; }
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

  function today() {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  // Tiny element builder: el('button', {class, onclick}, 'text', child)
  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k.startsWith('on')) node[k] = v;
      else node.setAttribute(k, v);
    }
    node.append(...kids.flat(Infinity).filter((c) => c !== null && c !== false && c !== undefined));
    return node;
  }
  const button = (label, onclick, cls) => el('button', { class: cls || '', onclick }, label);
  const muted = (text) => el('p', { class: 'muted' }, text);
  const small = (text) => el('p', { class: 'muted small' }, text);
  const bottom = (...kids) => el('div', { class: 'bottom' }, ...kids);

  function show(...kids) {
    clearInterval(ticker);
    app.replaceChildren(...kids.flat(Infinity).filter(Boolean));
    window.scrollTo(0, 0);
  }

  const amountText = (e) => (e.kind === 'reps' ? `${e.amount} reps` : `${e.amount} sec`);
  const doneToday = (type) => state.log.some((l) => l.date === today() && l.type === type);

  // ---------- welcome ----------
  function welcome() {
    show(
      el('h1', null, 'Move with ease'),
      muted('A 6-month path to strength, control and freedom of movement.'),
      el('div', { class: 'card' },
        el('p', null, 'Every morning: a gentle flow and your push-ups.'),
        el('p', null, 'Mon, Wed, Fri: strength.'),
        el('p', null, 'Other days: walk or dance.')),
      el('div', { class: 'card' },
        el('p', null, el('b', null, 'Before you start')),
        small('Check with your doctor, especially if you take any medication. Stop if you get chest pain, feel faint, are unusually breathless or have unexplained muscle pain.'),
        small('Check your pull-up bar is rated for your weight.')),
      bottom(
        button('Start my plan', () => { state = Plan.fresh(today()); save(); home(); }, 'primary'),
        button('Restore a backup', backup, 'link')),
    );
  }

  // ---------- today ----------
  function home() {
    releaseScreen();
    if (!state) return welcome();
    const phase = Plan.PHASES[state.phase - 1];
    const type = Plan.todayType(today());
    const morningDone = doneToday('morning');
    const ready = Plan.readiness(state, today());

    show(
      small(`${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} · ${phase.months}: ${phase.name}`),
      el('h1', null, morningDone ? 'Nice work this morning' : 'Good morning'),
      Plan.comingBack(state, today()) ? muted('Welcome back. We’ll ease in today.') : null,
      el('div', { class: 'card' },
        el('p', null, el('b', null, 'Morning routine'), morningDone ? el('span', { class: 'tick' }, ' ✓ done') : null),
        small(`Flow, push-ups and plank · about ${minutes(Plan.morning(state, today()))} min`),
        button(morningDone ? 'Do it again' : 'Start', () => startMorning(false), morningDone ? '' : 'primary'),
        button('Short on time? Just push-ups', () => startMorning(true), 'link')),
      type === 'strength' ? strengthCard() : cardioCard(),
      button(type === 'strength' ? 'Walk or dance instead' : 'Do a strength session instead',
        type === 'strength' ? cardio : strengthPreview, 'link'),
      el('div', { class: 'stats' },
        stat(Plan.streak(state, today()), 'day streak'),
        stat(state.log.filter((l) => l.type === 'strength').length, 'strength'),
        stat(state.log.reduce((s, l) => s + l.minutes, 0), 'minutes')),
      ready && ready.ready ? button('You’re ready for the next phase', progress, 'primary') : null,
      bottom(button('My progress', progress)),
    );
  }

  const stat = (n, label) => el('div', null, el('b', null, String(n)), el('span', null, label));
  const minutes = (list) => Math.max(3, Math.round(list.reduce((s, e) => s + (e.kind === 'time' ? e.amount + 5 : e.amount * 4 + 10), 0) / 60));

  function strengthCard() {
    const w = Plan.strength(state, today());
    const letter = 'ABC'[Plan.strengthDay(state)];
    if (doneToday('strength')) {
      return el('div', { class: 'card' },
        el('p', null, el('b', null, 'Strength'), el('span', { class: 'tick' }, ' ✓ done')),
        small(`Next time: Strength ${letter}`));
    }
    return el('div', { class: 'card' },
      el('p', null, el('b', null, `Strength ${letter}`)),
      small('2 easy rounds'),
      el('ul', null, w.main.map((e) => el('li', null, el('span', null, e.name), el('span', { class: 'muted' }, amountText(e))))),
      button('Start strength', startStrength));
  }

  function cardioCard() {
    return el('div', { class: 'card' },
      el('p', null, el('b', null, 'Walk or dance'), doneToday('cardio') ? el('span', { class: 'tick' }, ' ✓ done') : null),
      small(`About ${Plan.PHASES[state.phase - 1].cardio} min. A dog walk counts.`),
      doneToday('cardio') ? null : button('Start', cardio));
  }

  function strengthPreview() {
    show(el('h1', null, 'Strength'), strengthCard(), bottom(button('Back', home, 'link')));
  }

  // ---------- sessions ----------
  function startMorning(pushupsOnly) {
    const list = Plan.morning(state, today(), pushupsOnly);
    const flow = list.filter((e) => !Plan.ON_FLOOR.includes(e.name)).map((e) => Object.assign(e, { auto: true }));
    const floor = list.filter((e) => Plan.ON_FLOOR.includes(e.name));
    const steps = [
      { pause: true, title: 'Sit first', text: 'Sit on the edge of your bed and take a few breaths before you stand.', seconds: 60 },
      ...flow,
      { pause: true, title: 'Down to the floor', text: 'Take your time. Use the bed or bench on the way down.' },
      ...floor,
      { pause: true, title: 'Up in stages', text: 'Kneel, then sit for a moment before you stand.' },
    ];
    play(steps, 'morning', 'Morning routine');
  }

  function startStrength() {
    const w = Plan.strength(state, today());
    // Both rounds standing, then both rounds on the floor: only one trip down and up.
    const main = [false, true].flatMap((floor) => {
      const group = w.main.filter((e) => Plan.ON_FLOOR.includes(e.name) === floor);
      return Array.from({ length: w.rounds }, (_, r) =>
        group.map((e) => Object.assign({}, e, { note: `Round ${r + 1} of ${w.rounds}`, rest: 30 }))).flat();
    });
    const list = [...w.first, ...main, ...w.last];
    const steps = [];
    let onFloor = false;
    for (const e of list) {
      const floor = Plan.ON_FLOOR.includes(e.name);
      if (floor !== onFloor) {
        steps.push(floor
          ? { pause: true, title: 'Down to the floor', text: 'Take your time. Use the bench on the way down.' }
          : { pause: true, title: 'Up in stages', text: 'Kneel, sit on the bench for a few breaths, then stand.' });
        onFloor = floor;
      }
      steps.push(e);
    }
    play(steps, 'strength', `Strength ${'ABC'[Plan.strengthDay(state)]}`);
  }

  function play(steps, type, title) {
    const started = Date.now();
    let i = 0;
    holdScreen();
    unlockSound();

    const bar = () => el('div', { class: 'bar' }, el('i', { style: `width:${(i / steps.length) * 100}%` }));
    const quit = () => button('End early', () => {
      if (confirm('End this session without saving?')) home();
    }, 'link');
    const next = () => {
      const last = steps[i];
      i += 1;
      if (i >= steps.length) return finish(type, title, Math.max(1, Math.round((Date.now() - started) / 60000)));
      if (last.rest && !steps[i].pause) return rest(last.rest);
      step();
    };
    const step = () => (steps[i].pause ? pause(steps[i]) : exercise(steps[i]));

    function pause(s) {
      const big = s.seconds ? el('div', { class: 'big' }, String(s.seconds), el('small', null, 'seconds')) : null;
      show(bar(), el('h1', null, s.title), muted(s.text), big,
        bottom(button('I’m ready', () => { unlockSound(); next(); }, 'primary'), quit()));
      if (big) countdown(s.seconds, big.firstChild, () => {});
    }

    function rest(seconds) {
      const big = el('div', { class: 'big' }, String(seconds), el('small', null, 'rest and breathe'));
      show(bar(), el('h1', null, `Next: ${steps[i].name}`), big,
        bottom(button('Skip rest', step, 'primary'), quit()));
      countdown(seconds, big.firstChild, step);
    }

    function exercise(e) {
      const label = el('small', null, e.kind === 'reps' ? 'reps' : 'seconds');
      const big = el('div', { class: 'big compact' }, String(e.amount), label);
      const canvas = el('canvas', { class: 'figure', role: 'img', 'aria-label': `Animation of ${e.name}` });
      const cue = el('p', { class: 'cue' });
      const demo = `https://www.youtube.com/results?search_query=${encodeURIComponent('how to do ' + e.name)}`;
      const main = button(e.kind === 'reps' ? 'Done' : 'Start timer', null, 'primary');

      const run = () => {
        main.textContent = 'Skip';
        main.onclick = next;
        label.textContent = 'seconds';
        big.firstChild.textContent = String(e.amount);
        countdown(e.amount, big.firstChild, next);
      };
      if (e.kind === 'reps') main.onclick = next;
      else main.onclick = () => { unlockSound(); run(); };

      show(
        bar(),
        e.note ? small(e.note) : null,
        el('h1', null, e.name),
        muted(e.how),
        el('a', { href: demo, target: '_blank', rel: 'noopener', class: 'small' }, 'Watch a demo on YouTube'),
        canvas,
        cue,
        big,
        bottom(main, quit()),
      );
      Figure.mount(canvas, e.name, (text) => { cue.textContent = text; });

      // The morning flow runs by itself: five seconds to get ready, then the timer.
      if (e.auto) {
        main.textContent = 'Start now';
        main.onclick = run;
        label.textContent = 'get ready';
        big.firstChild.textContent = '5';
        countdown(5, big.firstChild, run);
      }
    }

    step();
  }

  function finish(type, title, mins) {
    releaseScreen();
    const done = (feel) => {
      Plan.record(state, { date: today(), type, title, minutes: mins, feel });
      save();
      home();
    };
    show(
      el('h1', null, 'Done'),
      muted(`${title}, ${mins} min. How did it feel?`),
      small('Three “easy” in a row and I’ll move you up. “Hard” and I’ll ease off.'),
      bottom(
        button('Easy', () => done('easy')),
        button('Just right', () => done('right'), 'primary'),
        button('Hard', () => done('hard'))),
    );
  }

  // ---------- walk or dance ----------
  function cardio() {
    const goal = Plan.PHASES[state.phase - 1].cardio;
    const log = (title, mins) => {
      Plan.record(state, { date: today(), type: 'cardio', title, minutes: mins });
      save();
      home();
    };
    const timing = (title) => {
      const started = Date.now();
      const passed = () => Math.floor((Date.now() - started) / 1000);
      const clock = el('span', null, '0:00');
      show(
        el('h1', null, title),
        muted(`Aim for about ${goal} minutes at a pace where you can still talk.`),
        el('div', { class: 'big' }, clock),
        bottom(
          button('Finish', () => log(title, Math.max(1, Math.round(passed() / 60))), 'primary'),
          button('Cancel', home, 'link')),
      );
      ticker = setInterval(() => {
        clock.textContent = `${Math.floor(passed() / 60)}:${String(passed() % 60).padStart(2, '0')}`;
      }, 500);
    };
    show(
      el('h1', null, 'Walk or dance'),
      muted(`About ${goal} minutes. For dancing, put on a few songs you love.`),
      button('Start a walk', () => timing('Walk'), 'primary'),
      button('Start dancing', () => timing('Dance'), 'primary'),
      button(`I already did ${goal} minutes`, () => log('Walk or dance', goal)),
      bottom(button('Back', home, 'link')),
    );
  }

  // ---------- progress ----------
  function progress() {
    const phase = Plan.PHASES[state.phase - 1];
    const ready = Plan.readiness(state, today());
    const jump = Plan.JUMPS[state.jump - 1];
    const nextJump = Plan.JUMPS[state.jump];
    const canJump = Plan.canJumpUp(state, today());
    const change = (fn) => () => { fn(); save(); progress(); };
    const movePhase = (n) => change(() => {
      state.phase = n;
      state.phaseStarted = today();
      state.jump = Math.min(state.jump, Plan.JUMPS.filter((j) => j.phase <= n).length);
    });
    const row = (label, value, good) => el('li', null, el('span', null, label), el('span', { class: good ? 'tick' : 'muted' }, value));

    show(
      el('h1', null, 'My progress'),

      el('h2', null, `${phase.months}: ${phase.name}`),
      el('div', { class: 'card' },
        ready ? [
          small('To move to the next phase:'),
          el('ul', null,
            ready.checks.map((c) => row(c.label, `${Math.min(c.have, c.need)} / ${c.need}`, c.have >= c.need)),
            row('Strength feels manageable', ready.comfortable ? 'yes' : 'not yet', ready.comfortable)),
          ready.ready ? button('Move me up', movePhase(state.phase + 1), 'primary') : null,
        ] : small('You’re in the final phase. Keep moving.'),
        state.phase > 1 ? button('Go back a phase', movePhase(state.phase - 1), 'link') : null),

      el('h2', null, 'Where you are'),
      checkinCard(),

      el('h2', null, 'Jumping path'),
      el('div', { class: 'card' },
        el('p', null, el('b', null, `Step ${state.jump} of ${Plan.JUMPS.length}: ${jump.name}`)),
        small(nextJump ? `Ready for the next step when: ${jump.ready.toLowerCase()}.` : 'Top step. Enjoy it.'),
        canJump ? button(`I’m ready for ${nextJump.name.toLowerCase()}`, change(() => { state.jump += 1; })) : null,
        nextJump && !canJump ? small(`${nextJump.name} unlocks later, in ${Plan.PHASES[nextJump.phase - 1].months.toLowerCase()}.`) : null,
        state.jump > 1 ? button('Step back', change(() => { state.jump -= 1; }), 'link') : null),

      el('h2', null, 'Getting up off the floor'),
      el('div', { class: 'choices column' }, Plan.GETUPS.map((text, n) =>
        el('button', { 'aria-pressed': String(state.getup === n + 1), onclick: change(() => { state.getup = n + 1; }) }, text))),

      el('a', { href: 'samples.html', class: 'small' }, 'See every exercise'),
      button('Backup', backup, 'link'),
      bottom(button('Back to today', home, 'primary')),
    );
  }

  function checkinCard() {
    const first = state.checkins[0];
    const last = state.checkins[state.checkins.length - 1];
    const due = !last || Plan.daysBetween(last.date, today()) >= 28;
    const value = (c, key) => (c[key] === null ? '–' : c[key]);
    return el('div', { class: 'card' },
      last
        ? el('ul', null, Plan.CHECKS.map(([key, label]) => el('li', null,
          el('span', null, label),
          el('span', { class: 'muted' }, state.checkins.length > 1 ? `${value(first, key)} → ${value(last, key)}` : String(value(last, key))))))
        : small('A 5-minute check-in sets your starting point, so you can see how far you’ve come.'),
      button(last ? 'New check-in' : 'Do my first check-in', checkin, due ? 'primary' : ''),
      due && last ? small('It’s been 4 weeks.') : null);
  }

  function checkin() {
    const inputs = Plan.CHECKS.map(([key, label]) => {
      const input = el('input', { type: 'number', inputmode: 'numeric', min: '0', max: '999', id: key });
      return { key, input, row: el('label', { for: key }, el('span', null, label), input) };
    });
    show(
      el('h1', null, 'Check-in'),
      muted('Stop each one while it still feels controlled. Breathe throughout, rest between them, and leave blank any you’d rather skip.'),
      inputs.map((x) => x.row),
      bottom(
        button('Save', () => {
          if (inputs.every((x) => x.input.value === '')) return alert('Enter at least one number.');
          const entry = { date: today() };
          for (const x of inputs) entry[x.key] = x.input.value === '' ? null : Math.max(0, Number(x.input.value));
          state.checkins.push(entry);
          save();
          progress();
        }, 'primary'),
        button('Cancel', progress, 'link')),
    );
  }

  // ---------- timers, sound, screen ----------
  // Uses the clock, so it stays right if the phone pauses the page.
  function countdown(seconds, textNode, then) {
    const end = Date.now() + seconds * 1000;
    clearInterval(ticker);
    ticker = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      textNode.textContent = String(left);
      if (left === 0) {
        clearInterval(ticker);
        beep();
        then();
      }
    }, 200);
  }

  // Sound must be unlocked by a tap on iPhone.
  function unlockSound() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx && !audio) audio = new Ctx();
    if (audio) audio.resume();
  }
  function beep() {
    if (!audio) return;
    const o = audio.createOscillator();
    o.frequency.value = 880;
    o.connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.25);
  }

  async function holdScreen() {
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* not supported */ }
  }
  function releaseScreen() {
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
  }

  // ---------- backup ----------
  function backup() {
    const box = el('textarea', { 'aria-label': 'Backup text' });
    box.value = state ? JSON.stringify(state) : '';
    show(
      el('h1', null, 'Backup'),
      muted('Copy this text and keep it somewhere safe. To restore, paste it here and tap Restore.'),
      box,
      button('Copy', () => { box.select(); navigator.clipboard.writeText(box.value).catch(() => {}); }, 'primary'),
      button('Restore', () => {
        let data;
        try { data = JSON.parse(box.value); } catch (e) { data = null; }
        if (!data || !data.phase || !Array.isArray(data.log)) return alert('That is not a backup from this app.');
        state = data;
        save();
        home();
      }),
      bottom(button('Back', home, 'link')),
    );
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  home();
})();
