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

function seekVideo(v, targetSec) {
  const apply = () => {
    const maxT = Number.isFinite(v.duration) && v.duration > 0 ? Math.max(0, v.duration - 0.05) : targetSec;
    try { v.currentTime = Math.min(targetSec, maxT); } catch {}
  };
  if (v.readyState >= 1) {
    apply();
  } else {
    v.addEventListener('loadedmetadata', apply, { once: true });
    v.load();
  }
}

function align(frame) {
  display(frame);
  loaded = true;
  const target = (frame + 0.04) / fps;
  for (const v of videos) seekVideo(v, target);
}

function pause() {
  attempt++;
  active = false;
  cancelAnimationFrame(request);
  for (const v of videos) {
    try { v.pause(); } catch {}
  }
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
      if (!v.seeking && v.readyState >= 3 && Math.abs(lead.currentTime - v.currentTime) > 0.22) {
        try { v.currentTime = lead.currentTime; } catch {}
      }
    }
  }
  request = requestAnimationFrame(sync);
}

function start(frame) {
  pause();
  const run = attempt;
  active = true;
  loaded = true;
  setStatus('Loading synchronized views…');
  play.querySelector('span').textContent = 'Pause';
  play.querySelector('path').setAttribute('d', 'M6 4h4v16H6zm8 0h4v16h-4Z');
  display(frame);
  const target = (frame + 0.04) / fps;
  const plays = videos.map(v => {
    v.muted = true;
    v.playbackRate = +rate.value;
    if (v.readyState >= 1) {
      try { v.currentTime = target; } catch {}
    } else {
      v.addEventListener('loadedmetadata', () => {
        if (attempt === run) {
          try { v.currentTime = target; } catch {}
        }
      }, { once: true });
    }
    const p = v.play();
    return p && typeof p.then === 'function' ? p : Promise.resolve();
  });
  Promise.all(plays).then(() => {
    if (attempt !== run) return;
    setStatus('');
    sync();
  }).catch(() => {
    if (attempt !== run) return;
    pause();
    setStatus('Tap Play all or play any clip directly.');
  });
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
