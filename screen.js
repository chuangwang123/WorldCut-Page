const get = id => document.getElementById(id);
const play = get('play'), seek = get('seek'), rate = get('rate'), cue = get('cue');
const scenes = [...document.querySelectorAll('article')];
const fps = 24;
let current, videos = [], active = false, loaded = false, request, attempt = 0;
function clock(seconds) {
  return '0:' + String(Math.floor(seconds)).padStart(2,'0');
}
function display(frame) {
  seek.value = frame;
  get('time').value = clock(frame / fps) + ' / ' + clock(current.dataset.length);
  seek.setAttribute('aria-valuetext', (frame/fps).toFixed(2) + ' seconds');
}
function align(frame) {
  display(frame);
  loaded = true;
  for (const v of videos) v.currentTime = (frame + 0.04) / fps;
}
function pause() {
  attempt++;
  active = false;
  cancelAnimationFrame(request);
  for (const v of videos) v.pause();
  play.querySelector('span').textContent = 'Play all';
  play.querySelector('path').setAttribute('d','M6 4v16l14-8Z');
}
function sync() {
  if (!active) return;
  const lead = videos[0];
  if (lead.ended) {
    pause();
    align(+seek.max);
    return;
  }
  if (!lead.seeking) {
    display(Math.floor(lead.currentTime * fps));
    for (const v of videos.slice(1)) {
      if (!v.seeking && Math.abs(lead.currentTime-v.currentTime)>0.07) v.currentTime=lead.currentTime;
    }
  }
  request=requestAnimationFrame(sync);
}
async function start(frame) {
  pause();
  const run = attempt;
  active = true;
  get('error').textContent='';
  play.querySelector('span').textContent='Pause';
  play.querySelector('path').setAttribute('d','M6 4h4v16H6zm8 0h4v16h-4Z');
  align(frame);
  try {
    await Promise.all(videos.map(v => {
      v.playbackRate=+rate.value;
      return v.play();
    }));
    if (attempt!==run) return;
    const positions=videos.map(v=>v.currentTime);
    if (Math.max(...positions)-Math.min(...positions)>0.065) align(frame);
    sync();
  } catch {
    if (attempt!==run) return;
    pause();
    get('error').textContent='Playback interrupted. Select Play all to retry.';
  }
}
function choose() {
  const target=scenes.find(el=>'#'+el.id===location.hash) || (!current && scenes[0]);
  if (!target || target===current) return;
  pause();
  current=target;
  for (const item of scenes) item.hidden=item!==target;
  for (const link of document.querySelectorAll('nav a')) link.setAttribute('aria-current',String(link.hash==='#'+target.id));
  videos = [...current.querySelectorAll('video')];
  seek.max=+current.dataset.length * fps - 1;
  const frame=+current.dataset.key;
  display(frame);
  seek.parentNode.style.setProperty('--cue',(100*frame/+seek.max)+'%');
  loaded=false;
  if (videos.some(v=>v.readyState>0)) {
    align(frame);
    loaded=false;
  }
  get('error').textContent='';
}
play.onclick = () => {
  if (active) {
    pause();
    align(+seek.value);
  } else start(!loaded ? +current.dataset.start * fps : seek.value===seek.max ? 0 : +seek.value);
};
get('reset').onclick = () => start(0);
cue.onclick = () => {pause();align(+current.dataset.key);};
seek.oninput = () => {pause();align(+seek.value);};
rate.onchange = () => videos.forEach(v=>v.playbackRate=+rate.value);
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause();});
window.addEventListener('hashchange',choose);
choose();
