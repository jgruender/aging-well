(function () {
  'use strict';
  const KEY = 'calisthenics.v1';
  const app = document.getElementById('app');
  const fresh = () => ({ profile: null, done: 0, adjust: 0, history: [] });

  let state = load();
  let ticker = null;
  let wakeLock = null;
  let audio = null;

  function load() {
    try {
      return Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY)));
    } catch (e) {
      return fresh();
    }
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
    node.append(...kids.flat(Infinity).filter((c) => c !== null && c !== false));
    return node;
  }
  const button = (label, onclick, cls) => el('button', { class: cls || '', onclick }, label);

  function show(...kids) {
    clearInterval(ticker);
    app.replaceChildren(...kids.flat(Infinity).filter(Boolean));
    window.scrollTo(0, 0);
  }

  // ---------- setup ----------
  const QUESTIONS = [
    ['age', 'Your age', [['18-29', '18-29'], ['30-39', '30-39'], ['40-49', '40-49'], ['50+', '50+']]],
    ['level', 'Your level', [['new', 'Beginner'], ['some', 'Some'], ['strong', 'Fit']]],
    ['goal', 'Main goal', Object.entries(Plan.GOALS)],
    ['days', 'Workouts per week', [[3, '3'], [4, '4'], [5, '5']]],
  ];

  function setup() {
    const answers = Object.assign({ age: '30-39', level: 'new', goal: 'strength', days: 3 }, state.profile);
    const draw = () => show(
      el('h1', null, 'Build your plan'),
      el('p', { class: 'muted' }, '4 weeks, no equipment. Stop if anything hurts.'),
      QUESTIONS.map(([key, label, options]) => [
        el('h2', null, label),
        el('div', { class: 'choices' }, options.map(([value, text]) =>
          el('button', {
            'aria-pressed': String(answers[key] === value),
            onclick: () => { answers[key] = value; draw(); },
          }, text))),
      ]),
      el('div', { class: 'bottom' },
        button(state.profile ? 'Save and restart plan' : 'Create my plan', () => {
          state.profile = answers;
          state.done = 0;
          state.adjust = 0;
          save();
          home();
        }, 'primary'),
        state.profile ? button('Cancel', home, 'link') : null),
    );
    draw();
  }

  // ---------- home ----------
  function home() {
    releaseScreen();
    const p = state.profile;
    if (!p) return setup();
    const total = Plan.totalDays(p);
    const finished = state.done >= total;
    const stats = el('div', { class: 'stats' },
      stat(Plan.weekStreak(state.history.map((h) => h.date), today()), 'week streak'),
      stat(state.history.length, 'workouts'),
      stat(state.history.reduce((s, h) => s + h.minutes, 0), 'minutes'));
    const dots = el('div', { class: 'dots', style: `--per-week:${p.days}` },
      Array.from({ length: total }, (_, i) =>
        el('i', { class: i < state.done ? 'done' : i === state.done ? 'next' : '' })));

    if (finished) {
      return show(
        el('h1', null, 'Plan complete'),
        stats, dots,
        el('div', { class: 'bottom' }, button('Start a new plan', setup, 'primary'), button('Backup', backup, 'link')),
      );
    }

    const w = Plan.buildWorkout(p, state.done, state.adjust);
    show(
      el('p', { class: 'muted' }, `Week ${w.week} of ${Plan.WEEKS} · Workout ${state.done + 1} of ${total}`),
      el('h1', null, w.title),
      el('div', { class: 'card' },
        el('p', { class: 'muted small' }, `About ${Plan.estimateMinutes(w)} min · ${w.rounds} rounds`),
        el('ul', null, w.exercises.map((e) =>
          el('li', null, el('span', null, e.name), el('span', { class: 'muted' }, amountText(e)))))),
      button('Start workout', () => play(w), 'primary'),
      stats,
      dots,
      el('div', { class: 'bottom' }, button('Change my plan', setup, 'link'), button('Backup', backup, 'link')),
    );
  }

  const stat = (n, label) => el('div', null, el('b', null, String(n)), el('span', null, label));
  const amountText = (e) => (e.kind === 'reps' ? `${e.amount} reps` : `${e.amount} sec`);

  // ---------- workout player ----------
  function play(w) {
    const steps = [];
    for (let r = 0; r < w.rounds; r++) w.exercises.forEach((e) => steps.push({ e, round: r + 1 }));
    const started = Date.now();
    let i = 0;
    holdScreen();
    // Sound must be unlocked by a tap on iPhone.
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx && !audio) audio = new Ctx();
    if (audio) audio.resume();

    const header = () => [
      el('div', { class: 'bar' }, el('i', { style: `width:${(i / steps.length) * 100}%` })),
      el('p', { class: 'muted' }, `Round ${steps[i].round} of ${w.rounds}`),
    ];
    const quit = () => button('End workout', () => { if (confirm('End without saving?')) home(); }, 'link');
    const next = () => {
      i += 1;
      if (i >= steps.length) return finish(w, Math.max(1, Math.round((Date.now() - started) / 60000)));
      rest();
    };

    function exercise() {
      const { e } = steps[i];
      const big = el('div', { class: 'big' }, String(e.amount), el('small', null, e.kind === 'reps' ? 'reps' : 'seconds'));
      const demo = `https://www.youtube.com/results?search_query=${encodeURIComponent('how to do ' + e.name)}`;
      const main = e.kind === 'reps'
        ? button('Done', next, 'primary')
        : button('Start timer', () => {
          main.textContent = 'Skip';
          main.onclick = next;
          countdown(e.amount, big.firstChild, next);
        }, 'primary');
      show(
        header(),
        el('h1', null, e.name),
        el('p', { class: 'muted' }, e.how),
        el('a', { href: demo, target: '_blank', rel: 'noopener', class: 'small' }, 'Watch a demo'),
        big,
        el('div', { class: 'bottom' }, main, quit()),
      );
    }

    function rest() {
      const big = el('div', { class: 'big' }, String(w.rest), el('small', null, 'rest'));
      show(
        header(),
        el('h1', null, `Next: ${steps[i].e.name}`),
        big,
        el('div', { class: 'bottom' }, button('Skip rest', exercise, 'primary'), quit()),
      );
      countdown(w.rest, big.firstChild, exercise);
    }

    exercise();
  }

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

  function finish(w, minutes) {
    releaseScreen();
    const record = (change) => {
      state.history.push({ date: today(), title: w.title, minutes });
      state.done += 1;
      state.adjust = Math.max(-3, Math.min(3, state.adjust + change));
      save();
      home();
    };
    show(
      el('h1', null, 'Workout done'),
      el('p', { class: 'muted' }, `${w.title}, ${minutes} min. How did it feel?`),
      el('div', { class: 'bottom' },
        button('Too easy', () => record(1)),
        button('Just right', () => record(0), 'primary'),
        button('Too hard', () => record(-1))),
    );
  }

  // ---------- backup ----------
  function backup() {
    const box = el('textarea', { 'aria-label': 'Backup text' });
    box.value = JSON.stringify(state);
    show(
      el('h1', null, 'Backup'),
      el('p', { class: 'muted' }, 'Copy this text and keep it in Notes. To restore, paste it here and tap Restore.'),
      box,
      button('Copy', () => { box.select(); navigator.clipboard.writeText(box.value).catch(() => {}); }, 'primary'),
      button('Restore', () => {
        let data;
        try { data = JSON.parse(box.value); } catch (e) { data = null; }
        if (!data || !data.profile || !Array.isArray(data.history)) return alert('That is not a backup from this app.');
        state = Object.assign(fresh(), data);
        save();
        home();
      }),
      el('div', { class: 'bottom' }, button('Back', home, 'link')),
    );
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  home();
})();
