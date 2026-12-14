const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const preview = document.querySelector('#preview');
const motion = document.querySelector('#motion');
const audio = document.querySelector('#audio');
const menu = document.querySelector('#menu');
const nav = document.querySelector('#nav');

function updateButton(button, icon, label) {
  button.querySelector('use').setAttribute('href', '#' + icon);
  button.setAttribute('aria-label', label);
  button.title = label;
}

function toggleMenu(open) {
  nav.classList.toggle('open', open);
  updateButton(menu, open ? 'close' : 'bars', open ? 'Close navigation' : 'Open navigation');
  menu.setAttribute('aria-expanded', open);
  if (open) nav.querySelector('a').focus();
}

document.addEventListener('focusin', event => {
  if (nav.classList.contains('open') && !nav.contains(event.target) && event.target !== menu) toggleMenu(false);
});

document.addEventListener('click', event => {
  if (menu.contains(event.target)) toggleMenu(!nav.classList.contains('open'));
  else if (nav.classList.contains('open')) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});

// Lines cross at different points to form a single decorative sound ribbon.
const waves = document.querySelector('.ribbon g');
for (let i = 0; i < 27; i++) {
  const t = i / 26;
  const path = document.createElementNS(waves.namespaceURI, 'path');
  path.setAttribute('d', `M-10 ${78 + t * 55}
    C200 ${165 - t * 164} 270 ${25 + t * 189} 570 ${100 - t * 11}
    C760 ${147 - t * 145} 825 ${144 - t * 147} 1020 ${84 + t * 17}
    C1190 ${31 + t * 125} 1300 ${175 - t * 67} 1450 ${47 + t * 20}`);
  path.setAttribute('opacity', i === 26 ? .7 : .13 + t * .16);
  waves.append(path);
}

function playPreview() {
  preview.play().catch(() => updateButton(motion, 'play', 'Play preview'));
}

preview.addEventListener('play', () => updateButton(motion, 'pause', 'Pause preview'));
preview.addEventListener('pause', () => updateButton(motion, 'play', 'Play preview'));
preview.addEventListener('volumechange', () => {
  if (preview.muted) updateButton(audio, 'mute', 'Unmute preview');
  else updateButton(audio, 'sound', 'Mute preview');
});
motion.onclick = () => preview.paused ? playPreview() : preview.pause();
audio.onclick = () => {
  preview.muted = !preview.muted;
  if (!preview.muted && preview.paused) playPreview();
};
if (!reducedMotion.matches) playPreview();

// IDs match the filenames in the original project gallery.
const samples = [
  [15, 'At the bar', 5], [26, 'Forest elf', 2], [27, 'Talking cat', 2],
  [20, 'Profile portrait', 5], [34, 'Silver hair', 6], [23, 'Pencil sketch', 5],
  [1, 'Studio portrait', 9], [38, 'Nezha', 9], [5, 'In the rain', 9],
  [17, 'Neon lights', 5], [7, 'In the kitchen', 5], [3, 'Makeup tutorial', 9],
  [11, 'Broccoli', 5], [2, 'Headphones', 7], [8, 'Storm clouds', 4],
  [9, 'Holiday greeting', 5], [22, 'Robot', 5], [4, 'In the forest', 5],
  [16, 'Candy character', 5], [19, 'City lights', 2], [13, 'Football player', 5],
  [35, 'On the hillside', 3], [24, 'Workshop', 5], [30, 'Headscarf', 9]
];
const realistic = new Set([15, 20, 1, 5, 17, 3, 2, 9, 4, 19, 13, 24, 30]);
const clips = document.querySelector('.clips');
const filters = document.querySelectorAll('.filters button');
const [previous, next] = document.querySelectorAll('.gallery .arrows button');

function updateArrows() {
  previous.disabled = clips.scrollLeft < 2;
  next.disabled = clips.scrollLeft + clips.clientWidth >= clips.scrollWidth - 2;
}

function showSamples(filter) {
  for (const tab of filters) tab.setAttribute('aria-pressed', tab.dataset.filter === filter);
  clips.replaceChildren();
  for (const [id, name, seconds] of samples) {
    if (filter !== 'all' && realistic.has(id) !== (filter === 'realistic')) continue;
    const clip = document.createElement('button');
    clip.className = 'clip';
    clip.setAttribute('aria-label', 'Play ' + name);
    clip.innerHTML = `
      <img src="assets/posters/${id}.webp" alt="" loading="lazy">
      <span class="circle"><svg><use href="#play"/></svg></span>
      <small>0:${String(seconds).padStart(2, '0')}</small>`;
    clip.onclick = () => showPlayer(id, name);
    clips.append(clip);
  }
  clips.scrollLeft = 0;
  updateArrows();
}

function scrollSamples(direction) {
  clips.scrollBy({ left: direction * clips.clientWidth, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

for (const tab of filters) tab.onclick = () => showSamples(tab.dataset.filter);
previous.onclick = () => scrollSamples(-1);
next.onclick = () => scrollSamples(1);
clips.addEventListener('scroll', updateArrows);
new ResizeObserver(updateArrows).observe(clips);
showSamples('all');

// Play exactly one video at a time, including when a sample opens over the page.
const player = document.querySelector('#player');
const video = player.querySelector('video');
const comparison = document.querySelector('#comparison-video');
const playComparison = document.querySelector('#compare-play');
const watch = document.querySelector('#watch');
const playbackError = document.querySelector('#playback-error');
const quality = document.querySelector('#film-quality');
let resumePreview = false;

async function playFilm(signal) {
  const url = watch.dataset.hls;
  const Hls = await import('../vendor/hls.min.js').then(() => window.Hls, () => null);
  if (signal.aborted) return;

  let stream;
  function release() {
    stream?.destroy();
    stream = null;
    quality.hidden = true;
  }

  function fallback() {
    const time = video.currentTime;
    release();
    playbackError.hidden = true;
    video.src = watch.href;
    if (time) video.currentTime = time;
    startPlayback(signal);
  }

  signal.addEventListener('abort', release, { once: true });
  if (Hls?.isSupported()) {
    stream = new Hls({ maxBufferLength: 18, maxMaxBufferLength: 24, backBufferLength: 12 });
    stream.once(Hls.Events.MANIFEST_PARSED, (_, { levels }) => {
      if (levels.length > 1) {
        quality.replaceChildren(new Option('Auto', '-1'), ...levels.map((level, index) =>
          new Option(level.height + 'p', index)));
        quality.hidden = false;
      }
      startPlayback(signal);
    });
    quality.addEventListener('change', () => {
      if (stream) stream.currentLevel = Number(quality.value);
    }, { signal });
    stream.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal && stream) fallback();
    });
    stream.loadSource(url);
    stream.attachMedia(video);
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.addEventListener('error', fallback, { once: true, signal });
    video.src = url;
    startPlayback(signal);
  } else {
    fallback();
  }
}

function startPlayback(signal) {
  video.play().catch(error => {
    if (!signal.aborted && error.name !== 'AbortError' && error.name !== 'NotAllowedError') playbackError.hidden = false;
  });
}

function showPlayer(id, title) {
  const film = id === 'film';
  const src = film ? watch.href : 'assets/' + id + '.mp4';
  resumePreview = !preview.paused;
  preview.pause();
  comparison.pause();
  document.querySelector('#player-title').textContent = title;
  player.querySelector('a').hidden = !film;
  document.querySelector('#direct').href = src;
  playbackError.hidden = true;
  video.poster = 'assets/posters/' + id + '.webp';
  video.loop = !film;
  player.showModal();
  const session = new AbortController();
  player.addEventListener('close', () => {
    session.abort();
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (resumePreview) playPreview();
  }, { once: true });
  if (film) playFilm(session.signal);
  else {
    video.src = src;
    startPlayback(session.signal);
  }
}

watch.onclick = event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  showPlayer('film', 'FantasyTalking');
};
player.querySelector('button').onclick = () => player.close();
player.addEventListener('click', event => {
  if (event.target === player) player.close();
});

const comparisons = [
  ['crowd', 'Street interview'],
  ['presenter', 'Presenter'],
  ['broccoli', 'Broccoli'],
  ['glasses', 'Woman with glasses'],
  ['nezha', 'High and low motion intensity'],
  ['smoke', 'Smoke'],
  ['doll', 'Doll'],
  ['vendor', 'Ice cream vendor'],
  ['driver', 'Young driver']
];
const [back, forward] = document.querySelectorAll('#comparison .arrows button');
const position = document.querySelector('#position');
let current = 0;

function showComparison(index) {
  current = (index + comparisons.length) % comparisons.length;
  const [id, title] = comparisons[current];
  position.textContent = (current + 1) + ' / ' + comparisons.length;
  comparison.pause();
  comparison.controls = false;
  comparison.poster = 'assets/posters/' + id + '.webp';
  comparison.src = 'assets/comparison/' + id + '.mp4';
  comparison.setAttribute('aria-label', title + ', OmniHuman-1 and FantasyTalking');
  playComparison.setAttribute('aria-label', 'Play comparison, ' + title);
  playComparison.hidden = false;
}
back.onclick = () => showComparison(current - 1);
forward.onclick = () => showComparison(current + 1);
playComparison.onclick = () => {
  playComparison.hidden = true;
  comparison.controls = true;
  comparison.focus({ preventScroll: true });
  comparison.play().catch(() => { playComparison.hidden = false; });
};
comparison.addEventListener('loadedmetadata', () => {
  comparison.style.setProperty('--ratio', comparison.videoHeight / comparison.videoWidth);
});
comparison.addEventListener('play', () => preview.pause());
preview.addEventListener('play', () => comparison.pause());
showComparison(0);

// A manually paused preview stays paused when scrolling back to the top.
let autoPaused = false;
const observer = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) {
      if (target === preview && !preview.paused) autoPaused = true;
      target.pause();
    }
  }
  const returning = entries.some(entry => entry.target === preview && entry.isIntersecting);
  if (returning && autoPaused && !player.open && comparison.paused) {
    autoPaused = false;
    playPreview();
  }
});
observer.observe(preview);
observer.observe(comparison);

const copy = document.querySelector('#copy');
let copyTimeout;
copy.onclick = async () => {
  const code = document.querySelector('#BibTeX code');
  const label = copy.querySelector('span');
  try {
    await navigator.clipboard.writeText(code.textContent);
    label.textContent = 'Copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(code);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    label.textContent = 'Text selected';
  }
  clearTimeout(copyTimeout);
  copyTimeout = setTimeout(() => { label.textContent = 'Copy BibTeX'; }, 2000);
};



