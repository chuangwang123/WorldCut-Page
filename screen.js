const get = id => document.getElementById(id);
const play = get('play'), seek = get('seek'), rate = get('rate'), cue = get('cue');
const scenes = [...document.querySelectorAll('article')];
const fps = 24;
let current, videos = [], active = false, loaded = false, request, attempt = 0;

function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}

function setStatus(msg) {
  const el = get('error');
  if (el) el.textContent = msg || '';
}

function display(frame) {
  const clamped = Math.max(0, Math.min(+seek.max || 0, frame));
  seek.value = clamped;
  get('time').value = clock(clamped / fps) + ' / ' + clock(+current.dataset.length);
  seek.setAttribute('aria-valuetext', (clamped / fps).toFixed(2) + ' seconds');
}

function ensureLoaded(v) {
  if (v.readyState >= 1) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onOk = () => { cleanup(); resolve(); };
    const onErr = () => { cleanup(); reject(new Error('media load error')); };
    const cleanup = () => {
      v.removeEventListener('loadedmetadata', onOk);
      v.removeEventListener('canplay', onOk);
      v.removeEventListener('error', onErr);
    };
    v.addEventListener('loadedmetadata', onOk, { once: true });
    v.addEventListener('canplay', onOk, { once: true });
    v.addEventListener('error', onErr, { once: true });
    if (v.preload === 'none') v.preload = 'auto';
    v.load();
  });
}

async function align(frame) {
  const run = attempt;
  display(frame);
  loaded = true;
  const target = (frame + 0.04) / fps;
  await Promise.all(videos.map(async v => {
    try {
      await ensureLoaded(v);
      if (attempt !== run) return;
      const maxT = Number.isFinite(v.duration) && v.duration > 0 ? Math.max(0, v.duration - 0.05) : target;
      v.currentTime = Math.min(target, maxT);
    } catch {}
  }));
}

function pause() {
  attempt++;
  active = false;
  cancelAnimationFrame(request);
  for (const v of videos) v.pause();
  play.querySelector('span').textContent = 'Play all';
  play.querySelector('path').setAttribute('d', 'M6 4v16l14-8Z');
}

function sync() {
  if (!active) return;
  const lead = videos[0];
  if (!lead) return;
  if (lead.ended) {
    pause();
    align(+seek.max);
    return;
  }
  const buffering = videos.some(v => v.readyState < 3 && !v.ended);
  setStatus(buffering ? 'Buffering synchronized views…' : '');
  if (!lead.seeking && lead.readyState >= 2) {
    display(Math.floor(lead.currentTime * fps));
    for (const v of videos.slice(1)) {
      if (!v.seeking && v.readyState >= 3 && Math.abs(lead.currentTime - v.currentTime) > 0.16) {
        v.currentTime = lead.currentTime;
      }
    }
  }
  request = requestAnimationFrame(sync);
}

async function start(frame) {
  pause();
  const run = attempt;
  active = true;
  setStatus('Loading synchronized views…');
  play.querySelector('span').textContent = 'Pause';
  play.querySelector('path').setAttribute('d', 'M6 4h4v16H6zm8 0h4v16h-4Z');
  try {
    await align(frame);
    if (attempt !== run) return;
    await Promise.all(videos.map(v => {
      v.playbackRate = +rate.value;
      return v.play();
    }));
    if (attempt !== run) return;
    setStatus('');
    sync();
  } catch {
    if (attempt !== run) return;
    pause();
    setStatus('Playback interrupted. Select Play all to retry.');
  }
}

function bindVideoClicks() {
  for (const v of videos) {
    v.onclick = () => play.click();
  }
}

function choose() {
  const target = scenes.find(el => '#' + el.id === location.hash) || (!current && scenes[0]);
  if (!target || target === current) return;
  pause();
  current = target;
  for (const item of scenes) item.hidden = item !== target;
  for (const link of document.querySelectorAll('nav a')) {
    link.setAttribute('aria-current', String(link.hash === '#' + target.id));
  }
  videos = [...current.querySelectorAll('video')];
  bindVideoClicks();
  seek.max = +current.dataset.length * fps - 1;
  const frame = +current.dataset.key;
  display(frame);
  seek.parentNode.style.setProperty('--cue', (100 * frame / +seek.max) + '%');
  loaded = false;
  setStatus('');
}

play.onclick = () => {
  if (active) {
    pause();
    align(+seek.value);
  } else {
    start(!loaded ? +current.dataset.start * fps : +seek.value >= +seek.max ? 0 : +seek.value);
  }
};
get('reset').onclick = () => start(0);
cue.onclick = () => { pause(); align(+current.dataset.key); };
seek.oninput = () => { pause(); align(+seek.value); };
rate.onchange = () => videos.forEach(v => { v.playbackRate = +rate.value; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('hashchange', choose);
choose();
