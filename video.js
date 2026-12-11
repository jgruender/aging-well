// Your own demo video, kept only on this phone (never uploaded), played one move at a time.
(function (root) {
  'use strict';

  // Where each move sits in the video: [start, end] in seconds.
  const CLIPS = {
    'Heel lifts': [5.5, 7.9],
    'Body waves': [8.3, 13.9],
    'Trunk twists': [14.3, 22.1],
    'Arm waves': [22.6, 28.0],
    'Dead arms': [28.4, 33.0],
    'Golf swings': [33.3, 38.6],
    'Marches': [38.8, 46.8],
    'Ballet squats': [47.1, 53.0],
    'Horse stance': [53.3, 59.8],
  };

  let url = null;

  function store(mode, action) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('calisthenics', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('files');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('files', mode);
        const request = action(tx.objectStore('files'));
        tx.oncomplete = () => { open.result.close(); resolve(request.result); };
        tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error); };
      };
    });
  }

  function use(file) {
    if (url) URL.revokeObjectURL(url);
    url = file ? URL.createObjectURL(file) : null;
  }

  const load = () => store('readonly', (s) => s.get('video')).then((file) => use(file || null)).catch(() => {});

  async function save(file) {
    await store('readwrite', (s) => s.put(file, 'video'));
    use(file);
    // Ask the phone not to clear it when space runs low.
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  async function remove() {
    await store('readwrite', (s) => s.delete('video'));
    use(null);
  }

  // Open the phone's file picker. `done` runs once the video is saved.
  function choose(done) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'video/*';
    input.id = 'video-picker';
    input.hidden = true;
    input.onchange = () => {
      const file = input.files[0];
      input.remove();
      if (file) save(file).then(done, () => alert('That video could not be saved. Check your phone has space.'));
    };
    const old = document.getElementById('video-picker');
    if (old) old.remove();
    document.body.append(input);
    input.click();
  }

  // A <video> that loops just one move.
  function player(name) {
    const [start, end] = CLIPS[name];
    const video = document.createElement('video');
    video.className = 'clip';
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-label', `Video of ${name}`);
    const restart = () => { video.currentTime = start; video.play().catch(() => {}); };
    video.onloadedmetadata = restart;
    video.ontimeupdate = () => { if (video.currentTime >= end || video.currentTime < start - 0.5) restart(); };
    video.onended = restart;
    video.onclick = () => (video.paused ? video.play() : video.pause());
    video.src = url;
    return video;
  }

  const api = { CLIPS, load, remove, choose, player, has: () => !!url };
  if (typeof module !== 'undefined') module.exports = api;
  else root.DemoVideo = api;
})(this);
