'use strict';

const slides = [...document.querySelectorAll('.slide')];
const jump = document.querySelector('#jump');
const notes = document.querySelector('#notes');
const noteBtn = document.querySelector('#noteBtn');
const motionBtn = document.querySelector('#motionBtn');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const activeAnimations = new Set();
let current = 0;
let motionEnabled = true;
try { motionEnabled = localStorage.getItem('litreview.slides.motion') !== 'off'; } catch { /* Local file privacy mode. */ }

slides.forEach((slide, index) => {
  const option = document.createElement('option');
  option.value = index;
  option.textContent = `${String(index + 1).padStart(2, '0')} / ${slides.length} · ${slide.dataset.title}`;
  jump.append(option);
  slide.setAttribute('aria-label', `Slide ${index + 1}: ${slide.dataset.title}`);
});

function stopAnimations() {
  activeAnimations.forEach(animation => animation.cancel());
  activeAnimations.clear();
}

function animate(element, frames, options) {
  if (!element || typeof element.animate !== 'function') return;
  const animation = element.animate(frames, {
    duration: 400,
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    fill: 'backwards',
    ...options,
  });
  activeAnimations.add(animation);
  animation.finished.then(() => activeAnimations.delete(animation)).catch(() => activeAnimations.delete(animation));
}

function animateCurrent(direction = 1) {
  stopAnimations();
  if (!motionEnabled || document.hidden) return;
  const slide = slides[current];
  if (reducedMotion.matches) {
    animate(slide, [{ opacity: .7 }, { opacity: 1 }], { duration: 120, easing: 'linear' });
    return;
  }
  animate(slide, [
    { opacity: .4, transform: `translateX(${direction * 18}px)` },
    { opacity: 1, transform: 'translateX(0)' },
  ], { duration: 260 });
  const title = slide.querySelector('.slide-heading');
  if (title) animate(title, [
    { clipPath: 'inset(0 0 100% 0)' },
    { clipPath: 'inset(0 0 0% 0)' },
  ], { duration: 420, delay: 30 });

  // Reveal meaningful peers together; never stagger individual words or numbers.
  const body = slide.querySelector('.body');
  let groups;
  if (slide.classList.contains('cover')) {
    groups = [body.firstElementChild, ...slide.querySelectorAll('.paper-card')];
  } else {
    groups = [...slide.querySelectorAll(
      '.evidence-layout > *, .evidence-pair > *, .evidence-bridge, .product-layout > *, ' +
      '.workflow-step, .export-band, .body > table > tbody > tr, .body > .grid > *, ' +
      '.body.grid > *, .body > .three > *, .body.three > *, .two-col > *'
    )];
    if (!groups.length) groups = [...body.children];
  }
  groups.slice(0, 8).forEach((group, index) => {
    // Individual paper cards already carry a meaningful rotation in the cover.
    const paper = group.classList.contains('paper-card');
    const end = paper ? getComputedStyle(group).transform : 'translateY(0)';
    const start = paper ? `${end === 'none' ? '' : end} translateY(16px)` : 'translateY(12px)';
    animate(group, [{ opacity: 0, transform: start }, { opacity: 1, transform: end }], {
      duration: 420, delay: 70 + Math.min(index, 5) * 40,
    });
  });
  slide.querySelectorAll('.bar').forEach((bar, index) => {
    animate(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
      duration: 500, delay: 150 + Math.min(index, 4) * 45,
    });
  });
}

function show(index, { replay = false } = {}) {
  const next = Math.max(0, Math.min(slides.length - 1, Number(index) || 0));
  const direction = next < current ? -1 : 1;
  const changed = next !== current;
  current = next;
  stopAnimations();
  slides.forEach((slide, i) => {
    slide.classList.toggle('active', i === current);
    slide.setAttribute('aria-hidden', String(i !== current));
    slide.inert = i !== current;
  });
  jump.value = String(current);
  document.querySelector('#prev').disabled = current === 0;
  document.querySelector('#next').disabled = current === slides.length - 1;
  document.querySelector('#progress').style.width = `${(current + 1) / slides.length * 100}%`;
  document.querySelector('#noteText').textContent = slides[current].dataset.note;
  document.querySelector('#announcement').textContent = `Slide ${current + 1} trên ${slides.length}: ${slides[current].dataset.title}`;
  history.replaceState(null, '', `#${current + 1}`);
  if (changed || replay) animateCurrent(direction);
}

function fit() {
  const scale = Math.min(innerWidth / 1280, (innerHeight - 60) / 720);
  const viewport = document.querySelector('#viewport');
  viewport.style.width = `${1280 * scale}px`;
  viewport.style.height = `${720 * scale}px`;
  viewport.style.marginTop = `${Math.max(0, (innerHeight - 60 - 720 * scale) / 2)}px`;
  document.querySelector('#stage').style.transform = `scale(${scale})`;
}

function toggleNotes(force) {
  const open = typeof force === 'boolean' ? force : !notes.classList.contains('open');
  notes.classList.toggle('open', open);
  noteBtn.setAttribute('aria-expanded', String(open));
}

function updateMotionButton() {
  motionBtn.textContent = !motionEnabled ? 'Hiệu ứng: Tắt' : reducedMotion.matches ? 'Hiệu ứng: Nhẹ' : 'Hiệu ứng: Bật';
  motionBtn.setAttribute('aria-pressed', String(motionEnabled));
  document.querySelector('#replayBtn').disabled = !motionEnabled;
}

function toggleMotion() {
  motionEnabled = !motionEnabled;
  stopAnimations();
  try { localStorage.setItem('litreview.slides.motion', motionEnabled ? 'on' : 'off'); } catch { /* Optional preference. */ }
  updateMotionButton();
  if (motionEnabled) animateCurrent();
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { document.querySelector('#announcement').textContent = 'Có thể dùng F11 để mở toàn màn hình.'; }
}

document.querySelector('#prev').onclick = () => show(current - 1);
document.querySelector('#next').onclick = () => show(current + 1);
jump.onchange = () => show(Number(jump.value));
noteBtn.onclick = () => toggleNotes();
document.querySelector('#closeNotes').onclick = () => { toggleNotes(false); noteBtn.focus(); };
motionBtn.onclick = toggleMotion;
document.querySelector('#replayBtn').onclick = () => animateCurrent();
document.querySelector('#fullBtn').onclick = fullscreen;
document.querySelector('#printBtn').onclick = () => { stopAnimations(); window.print(); };
addEventListener('beforeprint', stopAnimations);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAnimations(); });
reducedMotion.addEventListener('change', () => { stopAnimations(); updateMotionButton(); });

addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || ['SELECT', 'INPUT', 'TEXTAREA', 'BUTTON', 'A'].includes(document.activeElement.tagName)) return;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(event.key)) { event.preventDefault(); show(current + 1); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) { event.preventDefault(); show(current - 1); }
  else if (event.key === 'Home') { event.preventDefault(); show(0); }
  else if (event.key === 'End') { event.preventDefault(); show(slides.length - 1); }
  else if (event.key.toLowerCase() === 'n') toggleNotes();
  else if (event.key.toLowerCase() === 'f') fullscreen();
  else if (event.key.toLowerCase() === 'm') toggleMotion();
  else if (event.key.toLowerCase() === 'r') animateCurrent();
  else if (event.key === 'Escape') toggleNotes(false);
});

let touchX = 0;
let touchY = 0;
const stage = document.querySelector('#stage');
stage.addEventListener('touchstart', event => {
  touchX = event.changedTouches[0].clientX;
  touchY = event.changedTouches[0].clientY;
}, { passive: true });
stage.addEventListener('touchend', event => {
  const dx = event.changedTouches[0].clientX - touchX;
  const dy = event.changedTouches[0].clientY - touchY;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) show(current + (dx < 0 ? 1 : -1));
}, { passive: true });
addEventListener('resize', fit);
addEventListener('hashchange', () => show((parseInt(location.hash.slice(1), 10) || 1) - 1));
fit();
updateMotionButton();
show((parseInt(location.hash.slice(1), 10) || 1) - 1, { replay: true });
