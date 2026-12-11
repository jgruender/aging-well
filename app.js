(function () {
  'use strict';
  const KEY = 'calisthenics.v3'; // a new name starts everyone from zero
  const TEST_KEY = 'calisthenics.test.v3';
  const VERSION = 19; // matches the number in sw.js
  const REST = 12; // seconds between strength exercises
  const app = document.getElementById('app');

  // Test mode works on a throwaway copy, so real progress is never touched.
  let test = read(TEST_KEY);
  let state = test ? test.state : read(KEY);
  let showVideo = false;
  let ticker = null;
  let wakeLock = null;
  let audio = null;

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function save() {
    if (test) {
      test.state = state;
      localStorage.setItem(TEST_KEY, JSON.stringify(test));
    } else localStorage.setItem(KEY, JSON.stringify(state));
  }

  function today() {
    const d = new Date();
    d.setDate(d.getDate() + (test ? test.offset : 0));
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  // Finished sessions are only kept outside test mode, so any workout can be repeated.
  function record(entry) {
    if (test) return;
    Plan.record(state, entry);
    save();
  }

  function startTest() {
    const copy = state ? JSON.parse(JSON.stringify(state)) : Plan.fresh(today());
    test = { offset: 0, state: copy };
    state = copy;
    save();
    home();
  }

  function endTest() {
    localStorage.removeItem(TEST_KEY);
    test = null;
    state = read(KEY);
    home();
  }

  function changeDay(step) {
    // Leaving a strength day forward moves the rotation on: A, B, C.
    if (step > 0 && Plan.todayType(today()) === 'strength') {
      state.log.push({ date: today(), type: 'strength', minutes: 0, feel: 'right', test: true });
    }
    test.offset += step;
    if (step < 0) state.log = state.log.filter((l) => !(l.test && l.date >= today()));
    save();
    home();
  }

  const testPanel = () => el('div', { class: 'card testing' },
    el('p', null, el('b', null, 'Test mode'), ' · nothing here is saved to your progress'),
    el('div', { class: 'choices' },
      button('‹ Previous day', () => changeDay(-1)),
      button('Next day ›', () => changeDay(1))),
    button('Exit test mode', endTest, 'link'));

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
    app.classList.remove('has-tabs');
    app.replaceChildren(...kids.flat(Infinity).filter(Boolean));
    window.scrollTo(0, 0);
  }

  // The five sections along the bottom. `view` is the one on screen, so cards can redraw it.
  let view = null;
  const goBack = () => (view || home)();
  // Redraws the current section where you were, so a tap never throws you back to the top.
  const redraw = () => { const y = window.scrollY; goBack(); window.scrollTo(0, y); };

  // A small confirmation with Undo. `change` edits the data; Undo puts everything back as it was.
  let toastTimer = null;
  function logged(message, change) {
    const before = JSON.stringify(state);
    change();
    save();
    redraw();
    toast(message, () => { state = JSON.parse(before); save(); redraw(); });
  }
  function toast(message, undo) {
    clearTimeout(toastTimer);
    document.getElementById('toast')?.remove();
    const note = el('div', { id: 'toast', role: 'status', class: app.classList.contains('has-tabs') ? 'toast above-tabs' : 'toast' },
      el('span', null, message),
      el('button', { onclick: () => { clearTimeout(toastTimer); note.remove(); undo(); } }, 'Undo'));
    document.body.append(note);
    toastTimer = setTimeout(() => note.remove(), 5000);
  }

  const backBar = (go, label = 'Back') => el('button', { class: 'back', onclick: go }, `‹ ${label}`);
  const TABS = [
    ['today', 'Today', 'sun', () => home()],
    ['move', 'Move', 'person', () => moveTab()],
    ['eat', 'Eat', 'meal', () => eatTab()],
    ['sleep', 'Sleep', 'moon', () => sleepTab()],
    ['week', 'Week', 'chart', () => weekTab()],
  ];

  function shell(active, ...kids) {
    view = TABS.find((t) => t[0] === active)[3];
    const bar = el('nav', { class: 'tabs', 'aria-label': 'Sections' }, TABS.map(([id, label, name, go]) => {
      const b = el('button', { class: id === active ? 'tab on' : 'tab', onclick: go });
      b.innerHTML = `${icon(name, 24)}<span>${label}</span>`;
      if (id === active) b.setAttribute('aria-current', 'page');
      return b;
    }));
    show(...kids, bar);
    app.classList.add('has-tabs');
  }

  function titleRow(text) {
    const gear = el('button', { class: 'icon-button', 'aria-label': 'Settings', onclick: settings });
    gear.innerHTML = icon('gear', 26);
    return el('div', { class: 'title' }, el('h1', null, text), gear);
  }

  const dateBack = (n) => new Date(Date.parse(today() + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
  // The evening a night belongs to: before noon it is still last evening's night.
  const nightOf = () => (new Date().getHours() < 12 ? dateBack(1) : today());

  const dayName = (date) => new Date(date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' });

  const amountText = (e) => (e.kind === 'reps' ? `${e.amount} ${e.each || 'reps'}` : `${e.amount} sec`);
  const doneToday = (type) => !test && state.log.some((l) => l.date === today() && l.type === type);

  // ---------- welcome ----------
  function welcome() {
    show(
      el('h1', null, 'Aging Well'),
      muted('Small steps across movement, food, water and sleep. Movement starts with a 6-month path to strength, control and ease.'),
      el('div', { class: 'card' },
        el('p', null, 'Every morning: a gentle flow and your push-ups.'),
        el('p', null, 'Sun, Wed, Fri: strength.'),
        el('p', null, 'Mon, Tue, Thu, Sat: walk or dance.')),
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
  function greeting(morningDone) {
    const h = new Date().getHours();
    if (h < 12) return morningDone ? 'Nice work this morning' : 'Good morning';
    return h < 18 ? 'Good afternoon' : 'Good evening';
  }

  function home() {
    releaseScreen();
    if (!state) return welcome();
    const phase = Plan.PHASES[state.phase - 1];
    const type = Plan.todayType(today());
    const morningDone = doneToday('morning');
    const ready = Plan.readiness(state, today());

    shell('today',
      test ? testPanel() : null,
      small(`${new Date(today() + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} · ${phase.months}: ${phase.name}`),
      titleRow(greeting(morningDone)),
      Plan.comingBack(state, today()) ? muted('Welcome back. We’ll ease in today.') : null,
      weekStrip(),
      el('div', { class: 'card' },
        el('p', null, el('b', null, 'Morning routine'), morningDone ? el('span', { class: 'tick' }, ' ✓ done') : null),
        small(`Flow, push-ups and plank · about ${minutes(Plan.morning(state, today()))} min`),
        button(morningDone ? 'Do it again' : 'Start', () => startMorning(false), morningDone ? '' : 'primary'),
        button('Short on time? Just push-ups', () => startMorning(true), 'link')),
      type === 'strength' ? strengthCard() : cardioCard(),
      button(type === 'strength' ? 'Walk or dance instead' : 'Do a strength session instead',
        type === 'strength' ? cardio : strengthPreview, 'dim'),
      mealsCard(),
      drinksCard(),
      sleepCard(),
      ready && ready.ready ? button('You’re ready for the next phase', progress, 'primary') : null,
    );
  }

  // ---------- move ----------
  function moveTab() {
    const phase = Plan.PHASES[state.phase - 1];
    const ready = Plan.readiness(state, today());
    shell('move',
      test ? testPanel() : null,
      titleRow('Movement'),
      weekStrip(),
      el('div', { class: 'stats' },
        stat(new Set(state.log.filter((l) => !l.test && Plan.daysBetween(l.date, today()) >= 0 && Plan.daysBetween(l.date, today()) < 7).map((l) => l.date)).size, 'active days this week'),
        stat(state.log.filter((l) => l.type === 'strength').length, 'strength'),
        stat(state.log.reduce((s, l) => s + l.minutes, 0), 'minutes')),
      el('div', { class: 'card' },
        el('p', null, el('b', null, `${phase.months}: ${phase.name}`)),
        small(!ready ? 'You are in the final phase. Keep moving.' : ready.ready ? 'You look ready for the next phase.' : 'Keep building. Your progress shows what moves you up.'),
        button('My progress', progress, ready && ready.ready ? 'primary' : '')),
      el('h2', null, 'Walks and dances'),
      cardioHistory(),
      button('Log a walk or dance', cardio, 'dim'));
  }

  const stat = (n, label) => el('div', null, el('b', null, String(n)), el('span', null, label));
  const seconds = (e) => (e.kind === 'time' ? e.amount + 5 : e.amount * 4 + 10) * (e.sides ? 2 : 1);
  const minutes = (list) => Math.max(3, Math.round(list.reduce((s, e) => s + seconds(e), 0) / 60));
  const strengthMinutes = (w) => minutes([...w.first, ...w.main, ...w.main, ...w.last]) + 2; // plus rests

  function weekStrip() {
    const did = (d) => !test && state.log.some((l) => l.date === d.date && l.type === d.type);
    return el('div', { class: 'week', 'aria-label': 'This week' }, Plan.week(today()).map((d) =>
      el('div', { class: d.date === today() ? 'now' : '' },
        el('span', null, new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })),
        el('b', null, d.type === 'strength' ? 'Lift' : 'Walk'),
        el('i', null, did(d) ? '✓' : ''))));
  }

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
      small(`2 easy rounds · about ${strengthMinutes(w)} min`),
      el('ul', null, w.main.map((e) => el('li', null, el('span', null, e.name), el('span', { class: 'muted' }, amountText(e))))),
      button('Start strength', startStrength));
  }

  function cardioCard() {
    return el('div', { class: 'card' },
      el('p', null, el('b', null, 'Walk or dance'), doneToday('cardio') ? el('span', { class: 'tick' }, ' ✓ done') : null),
      small(Plan.PHASES[state.phase - 1].cardio
        ? `About ${Plan.PHASES[state.phase - 1].cardio} min. A dog walk counts.`
        : 'Any amount counts, a dog walk too. Just note what you did.'),
      doneToday('cardio') ? null : button('Log it', cardio));
  }

  function strengthPreview() {
    show(backBar(home), el('h1', null, 'Strength'), strengthCard());
  }

  // ---------- sessions ----------
  function startMorning(pushupsOnly) {
    const list = Plan.morning(state, today(), pushupsOnly);
    const flow = list.filter((e) => !Plan.ON_FLOOR.includes(e.name)).map((e) => Object.assign(e, { auto: true }));
    const floor = list.filter((e) => Plan.ON_FLOOR.includes(e.name));
    const steps = [
      ...flow,
      { pause: true, title: 'Down to the floor', text: 'Take your time. Use the bed or bench on the way down.' },
      ...floor,
    ];
    play(steps, 'morning', 'Morning routine');
  }

  function startStrength() {
    const w = Plan.strength(state, today());
    // Both rounds standing, then both rounds on the floor: only one trip down and up.
    const main = [false, true].flatMap((floor) => {
      const group = w.main.filter((e) => Plan.ON_FLOOR.includes(e.name) === floor);
      return Array.from({ length: w.rounds }, (_, r) =>
        group.flatMap((e) => {
          const card = Object.assign({}, e, { note: `Round ${r + 1} of ${w.rounds}`, rest: REST, rated: true });
          if (!e.sides) return [card];
          return ['L', 'R'].map((side, n) => Object.assign({}, card,
            { side, sideLabel: e.sides[n], rest: side === 'L' ? 0 : REST }));
        })).flat();
    });
    const list = [...w.first, ...main, ...w.last];
    const steps = [];
    let onFloor = false;
    for (const e of list) {
      const floor = Plan.ON_FLOOR.includes(e.name);
      if (floor && !onFloor) {
        steps.push({ pause: true, title: 'Down to the floor', text: 'Take your time. Use the bench on the way down.' });
      }
      onFloor = floor;
      steps.push(e);
    }
    play(steps, 'strength', `Strength ${'ABC'[Plan.strengthDay(state)]}`);
  }

  function play(steps, type, title) {
    const started = Date.now();
    let i = 0;
    const ratings = new Map(); // card -> 'easy' | 'right' | 'hard'
    holdScreen();
    unlockSound();

    // One segment per exercise card; the filled ones are done.
    const bar = () => {
      const total = steps.filter((s) => !s.pause).length;
      const done = steps.slice(0, i).filter((s) => !s.pause).length;
      return el('div', { class: 'bar', role: 'img', 'aria-label': `${done} of ${total} done` },
        Array.from({ length: total }, (_, n) => el('i', { class: n < done ? 'done' : n === done ? 'next' : '' })));
    };
    const quit = () => button('End early', () => {
      if (confirm('End this session without saving?')) home();
    }, 'link');
    // Three faces. Tap one any time on the card or during the rest after it.
    const faces = (card) => {
      const row = el('div', { class: 'faces', role: 'group', 'aria-label': `How was ${card.name}?` });
      const draw = () => row.replaceChildren(...[['easy', '🙂', 'Easy'], ['right', '😐', 'Just right'], ['hard', '🙁', 'Too hard']]
        .map(([feel, face, label]) => el('button', {
          'aria-pressed': String(ratings.get(card) === feel),
          onclick: () => { ratings.set(card, feel); draw(); },
        }, el('span', null, face), label)));
      draw();
      return row;
    };

    // One rating per exercise: the hardest one you gave it.
    function results() {
      const worst = {};
      const order = ['easy', 'right', 'hard'];
      for (const [card, feel] of ratings) {
        const seen = worst[card.name];
        if (!seen || order.indexOf(feel) > order.indexOf(seen.feel)) worst[card.name] = { feel, did: card.amount };
      }
      return Object.entries(worst);
    }

    const next = () => {
      const last = steps[i];
      i += 1;
      if (i >= steps.length) return finish(type, title, Math.max(1, Math.round((Date.now() - started) / 60000)), results());
      if (last.rest && !steps[i].pause) return rest(last);
      step();
    };
    const step = () => (steps[i].pause ? pause(steps[i]) : exercise(steps[i]));

    function pause(s) {
      show(bar(), el('h1', null, s.title), muted(s.text),
        bottom(button('I’m ready', () => { unlockSound(); next(); }, 'primary'), quit()));
    }

    function rest(done) {
      const big = el('div', { class: 'big' }, String(done.rest), el('small', null, 'rest and breathe'));
      show(bar(), el('h1', null, `Next: ${steps[i].name}`), big,
        bottom(done.rated ? [small(`How was ${done.name.toLowerCase()}?`), faces(done)] : null,
          button('Skip rest', step, 'primary'), quit()));
      countdown(done.rest, big.firstChild, step);
    }

    function exercise(e) {
      const label = el('small', null, e.kind === 'reps' ? 'reps' : 'seconds');
      const big = el('div', { class: 'big compact' }, String(e.amount), label);
      const cue = el('p', { class: 'cue' });
      const demo = demonstration(e.name, cue, e.side);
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
        el('div', { class: 'title' }, el('h1', null, e.name), demo.link),
        e.side ? el('p', { class: 'side' }, e.sideLabel) : null,
        muted(e.how),
        demo.stage,
        cue,
        big,
        bottom(e.rated ? faces(e) : null, main, quit()),
      );
      demo.start();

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

  // The mannequin, with a switch to your own video (flow moves) or a link to YouTube (the rest).
  function demonstration(name, cue, side) {
    const stage = el('div', { class: 'stage' });
    const mannequin = () => {
      const canvas = el('canvas', { class: 'figure', role: 'img', 'aria-label': `Animation of ${name}` });
      stage.replaceChildren(canvas);
      cue.hidden = false;
      Figure.mount(canvas, name, (text) => { cue.textContent = text; }, side);
    };
    if (!DemoVideo.CLIPS[name]) {
      const href = `https://www.youtube.com/results?search_query=${encodeURIComponent('how to do ' + name)}`;
      const link = el('a', { href, target: '_blank', rel: 'noopener', class: 'video-icon', 'aria-label': 'Watch a demo on YouTube' });
      link.innerHTML = icon('video', 26);
      return { stage, start: mannequin, link };
    }
    const link = el('button', { class: 'video-icon' });
    link.innerHTML = icon('video', 26);
    const draw = () => {
      const video = showVideo && DemoVideo.has();
      link.setAttribute('aria-label', !DemoVideo.has() ? 'Add your video' : video ? 'Show the mannequin' : 'Watch the video');
      link.setAttribute('aria-pressed', String(video));
      if (video) {
        stage.replaceChildren(DemoVideo.player(name));
        cue.hidden = true;
      } else mannequin();
    };
    link.onclick = () => {
      if (!DemoVideo.has()) return DemoVideo.choose(() => { showVideo = true; draw(); });
      showVideo = !showVideo;
      draw();
    };
    return { stage, link, start: draw };
  }

  function finish(type, title, mins, rated) {
    releaseScreen();
    const done = (feel) => {
      if (!test) for (const [name, r] of rated) Plan.rate(state, name, r.feel, r.did);
      record({ date: today(), type, title, minutes: mins, feel });
      home();
    };
    show(
      el('h1', null, 'Done'),
      muted(`${title}, ${mins} min. How did it feel?`),
      small(type === 'strength'
        ? (rated.length ? 'Your faces set next time’s reps.' : 'Next time, tap a face on each exercise and I’ll set your reps from it.')
        : 'Three “easy” in a row and I’ll move you up. “Hard” and I’ll ease off.'),
      bottom(
        button('Easy', () => done('easy')),
        button('Just right', () => done('right'), 'primary'),
        button('Hard', () => done('hard'))),
    );
  }

  // ---------- walk or dance ----------
  function cardio() {
    const goal = Plan.PHASES[state.phase - 1].cardio;
    let activity = 'Walk';
    const field = (id, label, mode) => {
      const input = el('input', { type: 'number', inputmode: mode, min: '0', step: 'any', id });
      return { input, row: el('label', { for: id }, el('span', null, label), input) };
    };
    const mins = field('minutes', 'Minutes', 'numeric');
    const miles = field('miles', 'Miles', 'decimal');
    const choices = el('div', { class: 'choices' });
    const drawChoices = () => choices.replaceChildren(...['Walk', 'Dance'].map((name) =>
      el('button', { 'aria-pressed': String(activity === name), onclick: () => { activity = name; drawChoices(); } }, name)));

    const form = () => {
      drawChoices();
      show(
        backBar(home),
        el('h1', null, 'Walk or dance'),
        muted(goal ? `About ${goal} minutes at a pace where you can still talk.` : 'No target this month. Fill in either one, or both.'),
        choices,
        mins.row,
        miles.row,
        button('Time it for me', timing),
        bottom(
          button('Save', () => {
            const m = Math.max(0, Number(mins.input.value) || 0);
            const d = Math.max(0, Number(miles.input.value) || 0);
            if (!m && !d) return alert('Enter minutes or miles.');
            const entry = { date: today(), type: 'cardio', title: activity, minutes: Math.round(m) };
            if (d) entry.distance = d;
            record(entry);
            home();
          }, 'primary')),
      );
    };

    const timing = () => {
      const started = Date.now();
      const passed = () => Math.floor((Date.now() - started) / 1000);
      const clock = el('span', null, '0:00');
      show(
        el('h1', null, activity),
        muted('Tap Stop when you’re done.'),
        el('div', { class: 'big' }, clock),
        bottom(
          button('Stop', () => { mins.input.value = String(Math.max(1, Math.round(passed() / 60))); form(); }, 'primary'),
          button('Cancel', form, 'link')),
      );
      ticker = setInterval(() => {
        clock.textContent = `${Math.floor(passed() / 60)}:${String(passed() % 60).padStart(2, '0')}`;
      }, 500);
    };
    form();
  }

  function cardioHistory() {
    const recent = state.log.filter((l) => l.type === 'cardio').slice(-7).reverse();
    return el('div', { class: 'card' },
      recent.length
        ? el('ul', null, recent.map((l) => el('li', null,
          el('span', null, `${new Date(l.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${l.title}`),
          el('span', { class: 'muted' }, [l.minutes ? `${l.minutes} min` : '', l.distance ? `${l.distance} mi` : ''].filter(Boolean).join(' · ')))))
        : small('Your walks and dances will show here.'));
  }

  // ---------- progress ----------
  function progress() {
    const phase = Plan.PHASES[state.phase - 1];
    const ready = Plan.readiness(state, today());
    const change = (fn) => () => { fn(); save(); progress(); };
    const movePhase = (n) => change(() => {
      state.phase = n;
      state.phaseStarted = today();
    });
    const row = (label, value, good) => el('li', null, el('span', null, label), el('span', { class: good ? 'tick' : 'muted' }, value));

    const gear = el('button', { class: 'icon-button', 'aria-label': 'Settings', onclick: settings });
    gear.innerHTML = icon('gear', 26);

    show(
      backBar(moveTab),
      el('div', { class: 'title' }, el('h1', null, 'My progress'), gear),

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

      el('h2', null, 'Walks and dances'),
      cardioHistory(),
    );
  }

  // ---------- settings ----------
  const ICONS = {
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 10.5 22 7v10l-6-3.5z"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    person: '<circle cx="12" cy="5" r="2.5"/><path d="M5 10h14M12 10v5m0 0-4 6m4-6 4 6"/>',
    flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9"/>',
    save: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3"/>',
    meal: '<path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2 1-3.5 4-3.5 8h3.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    chart: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7"/>',
  };
  const icon = (name, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

  // One line in a settings group. `end` is an arrow, a switch or nothing.
  function setting(name, title, detail, onclick, end) {
    const badge = el('span', { class: 'badge' });
    badge.innerHTML = icon(name);
    return el('button', { class: 'row', onclick },
      badge,
      el('span', { class: 'text' }, el('b', null, title), detail ? el('small', null, detail) : null),
      end === undefined ? el('span', { class: 'arrow', 'aria-hidden': 'true' }, '›') : end);
  }

  function settings() {
    const has = DemoVideo.has();
    const toggle = el('span', { class: test ? 'switch on' : 'switch', 'aria-hidden': 'true' });
    const testRow = setting('flask', 'Test mode', 'Try any day. Nothing is saved.', test ? endTest : startTest, toggle);
    testRow.setAttribute('role', 'switch');
    testRow.setAttribute('aria-checked', String(!!test));

    show(
      backBar(goBack),
      el('h1', null, 'Settings'),

      el('h2', null, 'Your video'),
      el('div', { class: 'group' },
        setting('video', has ? 'Replace video' : 'Add your video',
          has ? 'Saved on this phone' : 'For the morning flow. Stays on this phone.',
          () => DemoVideo.choose(settings)),
        has ? setting('trash', 'Remove video', null, () => {
          if (confirm('Remove your video from this app?')) DemoVideo.remove().then(settings);
        }, null) : null),

      el('h2', null, 'Exercises'),
      el('div', { class: 'group' },
        setting('person', 'See every exercise', null, () => { location.href = 'samples.html'; }),
        testRow),

      el('h2', null, 'Meals'),
      el('div', { class: 'group' },
        setting('meal', 'Meal plan', state && state.meals ? 'Saved on this phone' : 'Paste a plan. It stays on this phone.', () => mealPlan(settings))),

      el('h2', null, 'Sleep'),
      el('div', { class: 'group' },
        setting('moon', 'Sleep plan', Sleep.schedule(state, nightOf()) ? `Step ${Sleep.schedule(state, nightOf()).phase} of ${Sleep.STEPS} · tonight ${Sleep.clock(Sleep.schedule(state, nightOf()).bed)}, wake ${Sleep.clock(Sleep.schedule(state, nightOf()).wake)}` : `Start your ${Sleep.STEPS}-step plan`, () => sleepPlan())),

      el('h2', null, 'App'),
      el('div', { class: 'group' },
        setting('save', 'Back up', 'Save or restore your progress', backup),
        setting('refresh', 'Get the latest version', null, update)),

      el('p', { class: 'muted small version' }, `Version ${VERSION}`),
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

  // Throw away the saved copy of the app (not your progress or video) and reload.
  async function update() {
    if (!navigator.onLine) return alert('Connect to the internet first.');
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('calisthenics-')).map((k) => caches.delete(k)));
    const worker = await navigator.serviceWorker.getRegistration();
    if (worker) await worker.update().catch(() => {});
    location.reload();
  }

  // ---------- sleep ----------
  const planLine = (p) => `Tonight ${Sleep.clock(p.bed)} to ${Sleep.clock(p.wake)} · ${Sleep.length(Sleep.duration(p.bed, p.wake))} · screens off ${Sleep.clock(p.screensAt)}`;

  function sleepCard() {
    const plan = Sleep.schedule(state, nightOf()); // tonight's targets
    if (!plan) {
      return el('div', { class: 'card' },
        el('p', null, el('b', null, 'Sleep')),
        small('A gentle plan toward your own bedtime each night, a 9:00 wake, and screens off before bed.'),
        button('See the sleep plan', () => sleepPlan(), 'primary'));
    }
    const p = Sleep.pending(state, Date.now());
    const last = Sleep.get(state, today());
    const screensOff = () => logged(`Screens off at ${Sleep.clock(nowTime())}`, () => Sleep.screensOff(state, nowTime(), Date.now()));
    const goingToSleep = () => logged(`Going to sleep at ${Sleep.clock(nowTime())}`, () => Sleep.start(state, nowTime(), Date.now()));
    const awake = () => {
      if (!Sleep.pending(state, Date.now()) || !Sleep.pending(state, Date.now()).bed) return sleepLog(nowTime(), 'No bedtime was saved. Set when you went to bed.');
      logged('Good morning. Night saved', () => Sleep.wake(state, today(), nowTime(), Date.now()));
    };
    const cancel = button('Cancel', () => logged('Cancelled', () => Sleep.cancel(state)), 'link');

    if (p && p.bed) {
      return el('div', { class: 'card' },
        el('p', null, el('b', null, 'Sleep')),
        el('p', { class: 'sleep-total' }, `Asleep since ${Sleep.clock(p.bed)}`),
        button('I’m awake', awake, 'primary'),
        cancel);
    }
    if (p && p.screens) {
      return el('div', { class: 'card' },
        el('p', null, el('b', null, 'Winding down')),
        el('p', { class: 'sleep-total' }, `Screens off at ${Sleep.clock(p.screens)}`),
        small(`Bedtime plan: ${Sleep.clock(plan.bed)}`),
        button('Going to sleep', goingToSleep, 'primary'),
        cancel);
    }
    if (last) {
      const typical = Sleep.typical(state, today());
      const was = Sleep.forWake(state, today()); // last night's targets
      return el('div', { class: 'card' },
        el('p', null, el('b', null, 'Last night'), el('span', { class: 'tick' }, ' ✓')),
        el('p', { class: 'sleep-total' }, Sleep.length(Sleep.duration(last.bed, last.wake))),
        small(`Bed ${Sleep.clock(last.bed)} (${Sleep.gap(Sleep.drift(was.bed, last.bed))}) · Up ${Sleep.clock(last.wake)} (${Sleep.gap(Sleep.drift(was.wake, last.wake))})`),
        last.screens ? small(`Screens off ${Sleep.duration(last.screens, last.bed)} min before bed`) : null,
        typical ? small(`A typical night lately: ${Sleep.length(typical.total)}`) : null,
        el('div', { class: 'choices' }, button('Screens off', screensOff), button('Going to sleep', goingToSleep)),
        button('Change', () => sleepLog(), 'link'));
    }
    return el('div', { class: 'card' },
      el('p', null, el('b', null, 'Sleep')),
      small(planLine(plan)),
      el('div', { class: 'choices' }, button('Screens off', screensOff), button('Going to sleep', goingToSleep), button('I’m awake', awake)),
      button('Enter times by hand', () => sleepLog(), 'link'));
  }

  function timeField(label, value) {
    const input = el('input', { type: 'time', value, 'aria-label': label });
    return { input, row: el('label', null, el('span', null, label), input) };
  }

  // Where you are among the steps, this step's bedtimes, and what moves you up. You make the final call.
  function sleepPlan() {
    const plan = Sleep.schedule(state, nightOf());
    const ready = Sleep.readiness(state, today());
    const change = (n) => () => { Sleep.setPhase(state, n, today()); save(); sleepPlan(); };
    const row = (c) => el('li', null, el('span', null, c.label),
      el('span', { class: c.have >= c.need ? 'tick' : 'muted' }, c.flag ? (c.have ? 'yes' : 'not yet') : `${Math.min(c.have, c.need)} / ${c.need}`));
    const days = Sleep.week(state) || [];
    const bar = el('div', { class: 'bar', 'aria-label': plan ? `Step ${plan.phase} of ${Sleep.STEPS}` : 'Steps' },
      Array.from({ length: Sleep.STEPS }, (_, i) => el('i', { class: plan && i + 1 < plan.phase ? 'done' : plan && i + 1 === plan.phase ? 'next' : '' })));

    show(
      backBar(goBack),
      el('h1', null, 'Sleep plan'),
      muted('Wake at 9:00 every day, and go to bed at your own time each night. Twelve small steps of about two weeks, 15 minutes at a time. Waking earlier comes first. Screens go off 45 minutes before bed by the end.'),
      plan ? [
        el('div', { class: 'card' },
          el('p', null, el('b', null, `Step ${plan.phase} of ${Sleep.STEPS}: ${plan.name}`)),
          bar,
          el('p', null, `Wake ${Sleep.clock(plan.wake)} every day`),
          small(`Screens off ${plan.screens} min before bed`)),
        el('h2', null, 'Bedtime by night: this step, then your goal'),
        el('div', { class: 'card' }, el('ul', null, days.map((d) => el('li', null,
          el('span', null, d.day),
          el('span', { class: d.now === d.goal ? 'tick' : 'muted' }, `${Sleep.clock(d.now)} → ${Sleep.clock(d.goal)}`))))),
      ] : null,
      plan && ready ? [
        el('h2', null, 'To move to the next step'),
        el('div', { class: 'card' },
          el('ul', null, ready.checks.map(row)),
          ready.ready ? button('Move me up', change(plan.phase + 1), 'primary') : null),
        ready.ready ? null : button('Move up anyway', change(plan.phase + 1), 'dim'),
      ] : null,
      plan && !ready ? small('You are on the final step. Keep your rhythm.') : null,
      plan && plan.phase > 1 ? button('Go back a step', change(plan.phase - 1), 'link') : null,
      !plan ? [
        el('div', { class: 'card' }, small('Your goals: Mon, Tue and Sun at 12:00 AM. Wed to Fri at 1:30 AM. Sat at 12:30 AM. A night counts for the evening it starts on.')),
        button('Start my sleep plan', () => { Sleep.startPlan(state, today()); save(); goBack(); }, 'primary'),
      ] : null);
  }

  function sleepLog(wakeNow, note) {
    const plan = Sleep.forWake(state, today()); // the night that ended this morning
    const last = Sleep.get(state, today());
    const bed = timeField('Went to bed', last ? last.bed : plan.bed);
    const wake = timeField('Woke up', typeof wakeNow === 'string' ? wakeNow : last ? last.wake : plan.wake);
    const screens = timeField('Screens off (optional)', last && last.screens || '');
    const total = small('');
    const update = () => {
      const ok = bed.input.value && wake.input.value && bed.input.value !== wake.input.value;
      total.textContent = ok ? `That is ${Sleep.length(Sleep.duration(bed.input.value, wake.input.value))} of sleep.` : '';
    };
    bed.input.oninput = wake.input.oninput = update;
    update();
    show(
      backBar(goBack),
      el('h1', null, 'Last night'),
      muted(note || `${planLine(plan).replace('Tonight', 'Plan')}. Set the times that actually happened.`),
      el('div', { class: 'card' }, bed.row, wake.row, screens.row, total),
      button('Save', () => {
        if (!bed.input.value || !wake.input.value || bed.input.value === wake.input.value) return alert('Pick two different times.');
        const entry = { bed: bed.input.value, wake: wake.input.value };
        if (screens.input.value) entry.screens = screens.input.value;
        Sleep.set(state, today(), entry);
        save();
        goBack();
      }, 'primary'),
      last ? button('Remove this night', () => { Sleep.set(state, today(), null); save(); goBack(); }) : null);
  }

  // ---------- hydration ----------
  function drinksCard() {
    const day = Hydration.get(state, today());
    const typical = Hydration.typical(state, today());
    const drink = (kind, label) => el('div', { class: 'drink' },
      el('span', { class: 'muted small' }, label),
      el('b', null, String(day[kind])),
      el('div', { class: 'adjust' },
        el('button', { class: 'minus', 'aria-label': `One less ${label.toLowerCase()}`, onclick: () => change(kind, -1) }, '−'),
        el('button', { class: 'plus', 'aria-label': `Add ${label.toLowerCase()}`, onclick: () => change(kind, 1) }, '+')));
    const change = (kind, n) => logged(`${kind === 'tea' ? 'Tea' : 'Water'}: ${Math.max(0, day[kind] + n)}`, () => Hydration.add(state, today(), kind, n));
    return el('div', { class: 'card' },
      el('p', null, el('b', null, 'Drinks today')),
      el('div', { class: 'drinks' }, drink('water', 'Water'), drink('tea', 'Tea')),
      typical ? small(`A typical day lately: ${typical.water} water · ${typical.tea} tea`) : small('Tap + each time you finish a glass or cup.'));
  }

  // ---------- meals ----------
  function mealsCard() {
    if (!state.meals) return null;
    const s = Meals.summary(state.meals, today());
    if (!s.total) return null;
    const next = s.next >= 0 ? Meals.slots(state.meals, today())[s.next] : null;
    return el('div', { class: 'card' },
      el('p', null, el('b', null, 'Meals'), s.logged === s.total ? el('span', { class: 'tick' }, ' ✓ all logged') : null),
      small(next ? `Next: ${next.label}${next.text ? ' · ' + next.text : ''} · ${s.logged} of ${s.total} logged` : `${s.logged} of ${s.total} logged`),
      button(next ? 'Log a meal' : 'See today’s meals', () => eatTab(), next ? 'primary' : ''));
  }

  const nowTime = () => new Date().toTimeString().slice(0, 5);

  function mealCards() {
    const date = today();
    const list = Meals.slots(state.meals, date);
    const log = (i, value) => logged(value ? `${list[i].label} logged` : 'Meal cleared', () => Meals.set(state.meals, date, i, value));

    const card = (slot, i) => {
      const done = Meals.entry(state.meals, date, i);
      if (done) {
        const time = el('input', { type: 'time', value: done.time || '', 'aria-label': 'Time eaten' });
        time.onchange = () => { done.time = time.value; save(); };
        const swapped = done.what && slot.text;
        return el('div', { class: 'card' },
          el('p', null, el('b', null, slot.label), done.status === 'done' ? el('span', { class: 'tick' }, ` ✓ ${Meals.AMOUNTS[done.amount]}`) : el('span', { class: 'muted' }, ' · skipped')),
          small(swapped ? `Had: ${done.what}` : done.what || slot.text || ''),
          swapped ? small(`Planned: ${slot.text}`) : null,
          done.status === 'done' ? el('label', null, el('span', { class: 'muted small' }, 'Time'), time) : null,
          button('Change', () => log(i, null), 'link'));
      }

      // What was eaten: the plan by default, another planned food, or anything typed in.
      const open = !slot.text;
      const other = el('input', { type: 'text', class: 'wide', placeholder: 'What was it?', 'aria-label': 'What you ate', });
      other.hidden = !open;
      const pick = el('select', { 'aria-label': 'What you ate instead' },
        el('option', { value: '' }, `As planned: ${slot.text}`),
        Meals.items(state.meals.plan).filter((t) => t !== slot.text).map((t) => el('option', { value: t }, t)),
        el('option', { value: '\u0000other' }, 'Something else…'));
      pick.hidden = true;
      pick.onchange = () => { other.hidden = pick.value !== '\u0000other'; if (!other.hidden) other.focus(); };
      const swap = button('Ate something else', () => { pick.hidden = false; swap.hidden = true; }, 'link');
      swap.hidden = open;
      const ate = () => (pick.value === '\u0000other' || open ? other.value.trim() : pick.value) || undefined;
      const time = el('input', { type: 'time', value: nowTime(), 'aria-label': 'Time eaten' });
      const choose = (amount) => log(i, { status: 'done', amount, time: time.value || nowTime(), what: ate() });
      return el('div', { class: 'card' },
        el('p', null, el('b', null, slot.label)),
        slot.text ? el('p', null, slot.text) : null,
        pick, other, swap,
        el('label', null, el('span', { class: 'muted small' }, 'Time'), time),
        el('div', { class: 'choices' }, Object.entries(Meals.AMOUNTS).map(([k, label]) => button(label, () => choose(k)))),
        button('Skipped', () => log(i, { status: 'skipped', what: ate() }), 'link'));
    };

    return list.map(card);
  }

  function eatTab() {
    const recent = [0, 1, 2, 3, 4, 5, 6].map((n) => [dateBack(n), Hydration.get(state, dateBack(n))]).filter(([, h]) => h.water + h.tea > 0);
    const planned = state.meals ? Meals.slots(state.meals, today()) : [];
    shell('eat',
      test ? testPanel() : null,
      titleRow('Eat & drink'),
      el('h2', null, 'Meals today'),
      !state.meals ? el('div', { class: 'card' },
        el('p', null, 'No meal plan yet.'),
        small('Paste the plan from your nutritionist. It stays on this phone.'),
        button('Add a meal plan', () => mealPlan(eatTab), 'primary'))
        : planned.length ? [muted('Tap how much it was once you have eaten. Change the time if it wasn’t just now.'), mealCards()]
          : el('div', { class: 'card' }, small('Nothing is planned for today.')),
      el('h2', null, 'Drinks'),
      drinksCard(),
      recent.length > 1 ? el('div', { class: 'card' },
        el('ul', null, recent.slice(1).map(([d, h]) => el('li', null, el('span', null, dayName(d)), el('span', { class: 'muted' }, `${h.water} water · ${h.tea} tea`))))) : null,
      state.meals ? button('Edit meal plan', () => mealPlan(eatTab), 'link') : null);
  }

  function sleepTab() {
    const plan = Sleep.schedule(state, nightOf());
    const typical = Sleep.typical(state, today());
    const nights = [0, 1, 2, 3, 4, 5, 6].map((n) => [dateBack(n), Sleep.get(state, dateBack(n))]).filter(([, e]) => e);
    shell('sleep',
      test ? testPanel() : null,
      titleRow('Sleep'),
      sleepCard(),
      el('h2', null, 'Recent nights'),
      el('div', { class: 'card' },
        nights.length
          ? el('ul', null, nights.map(([d, e]) => el('li', null,
            el('span', null, dayName(d)),
            el('span', { class: 'muted' }, `${Sleep.length(Sleep.duration(e.bed, e.wake))}${plan ? ' · bed ' + Sleep.gap(Sleep.drift(Sleep.forWake(state, d).bed, e.bed)) : ''}`))))
          : small('Your nights will show here.'),
        typical ? small(`A typical night lately: ${Sleep.length(typical.total)}${typical.bedDrift !== null ? ` · bedtime ${Sleep.gap(typical.bedDrift)}` : ''}`) : null),
      button('Sleep plan', () => sleepPlan(), 'dim'));
  }

  function weekTab() {
    const s = Weekly.summarize(state, today());
    const a = Weekly.advise(s);
    const card = (...kids) => el('div', { class: 'card' }, ...kids);
    const bullets = (items, none) => (items.length ? el('ul', { class: 'bullets' }, items.map((t) => el('li', null, t))) : small(none));
    const row = (label, value) => el('li', null, el('span', null, label), el('span', { class: 'muted' }, value));
    const { movement: m, meals: ml, drinks: d, sleep: sl } = s;
    const numbers = [
      row('Morning routine', `${m.morningDays} of 7 days`),
      row('Strength sessions', `${m.strengthDone} of ${m.strengthPlanned}`),
      row('Walks or dances', String(m.walks)),
      ml.planned ? row('Meals logged', `${ml.logged} of ${ml.planned}`) : null,
      ml.rated ? row('Just right · too little · too much', `${ml.right} · ${ml.little} · ${ml.much}`) : null,
      ml.skipped ? row('Skipped', String(ml.skipped)) : null,
      ml.swaps ? row('Swapped for something else', String(ml.swaps)) : null,
      row('Drinks tracked', `${d.days} of 7 days`),
      d.days ? row('A typical day', `${d.water} water · ${d.tea} tea`) : null,
      row('Nights logged', `${sl.nights} of 7`),
      sl.total ? row('Average sleep', Sleep.length(sl.total)) : null,
      sl.bedDrift !== null ? row('Bedtime vs plan', Sleep.gap(sl.bedDrift)) : null,
      sl.windDown ? row('Screens off before bed', `${sl.windDown.minutes} min`) : null,
    ];
    shell('week',
      test ? testPanel() : null,
      titleRow('This week'),
      small('The last 7 days, not counting today.'),
      s.empty ? card(el('p', null, 'Nothing to look back on yet.'), small('Use the app for a few days and this fills in. No streaks or scores, just a calm look at what happened.')) : [
        el('h2', null, 'What went well'), card(bullets(a.well, 'Nothing stood out yet. That is fine.')),
        el('h2', null, 'What drifted'), card(bullets(a.drifted, 'Nothing drifted.')),
        a.next ? [el('h2', null, 'One small thing to try'), el('div', { class: 'card highlight' }, el('p', null, a.next))] : null,
        el('h2', null, 'The numbers'), card(el('ul', null, numbers)),
        ml.notes.length ? [
          el('h2', null, 'For your nutritionist'),
          card(el('ul', { class: 'bullets' }, ml.notes.slice(-10).map((n) => el('li', null,
            `${dayName(n.date)} ${n.label.toLowerCase()}: ${n.had}${n.planned && n.had !== n.planned ? ` (planned ${n.planned})` : ''} · ${Meals.AMOUNTS[n.amount]}`))))] : null,
      ]);
  }

  function mealPlan(back) {
    back = typeof back === 'function' ? back : settings;
    const box = el('textarea', { 'aria-label': 'Meal plan', placeholder: 'Mon\nBreakfast: …\nLunch: …\nSnack:' });
    box.value = state.meals ? Meals.format(state.meals.plan) : '';
    show(
      backBar(back),
      el('h1', null, 'Meal plan'),
      muted('Paste your plan, one day at a time: the day name on its own line, then lines like “Lunch: soup”. Leave a snack blank to fill it in when you eat it.'),
      small('The plan is saved only on this phone. It is never uploaded.'),
      box,
      button('Save plan', () => {
        const r = Meals.parse(box.value);
        if (r.error) return alert(r.error);
        state.meals = state.meals ? { ...state.meals, plan: r.plan } : Meals.fresh(r.plan);
        save();
        back();
      }, 'primary'),
      state.meals ? button('Remove plan and history', () => {
        if (confirm('Remove the meal plan and everything you logged?')) { delete state.meals; save(); back(); }
      }) : null);
  }

  // ---------- backup ----------
  function backup() {
    const box = el('textarea', { 'aria-label': 'Backup text' });
    box.value = state ? JSON.stringify(state) : '';
    show(
      backBar(state ? settings : home),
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
    );
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  DemoVideo.load().then(home);
})();
