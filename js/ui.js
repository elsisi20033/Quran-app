// Small UI helpers: icons, sheets, toasts, steppers, toggles.
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  brain: '<path d="M9.5 3A3.5 3.5 0 0 0 6 6.5v.2A3.5 3.5 0 0 0 4 13a3.5 3.5 0 0 0 3 5.5A3 3 0 0 0 12 20V5.5A2.5 2.5 0 0 0 9.5 3z"/><path d="M14.5 3A3.5 3.5 0 0 1 18 6.5v.2A3.5 3.5 0 0 1 20 13a3.5 3.5 0 0 1-3 5.5A3 3 0 0 1 12 20V5.5A2.5 2.5 0 0 1 14.5 3z"/><path d="M8 9.5h1.5M16 9.5h-1.5M8.5 14.5H10M15.5 14.5H14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>',
  chevD: '<path d="m6 9 6 6 6-6"/>',
  updown: '<path d="m7 15 5 5 5-5M7 9l5-5 5 5"/>',
  alert: '<path d="M12 7v6M12 17h.01"/>',
  alertC: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
  speaker: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  dots: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  down: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  up: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  pen: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  chart: '<path d="M3 3v18h18M7 16v-5M12 16V8M17 16v-8"/>',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let sheetEl = null;
export function openSheet(html, { title = '', cls = '' } = {}) {
  closeSheet(true);
  sheetEl = document.createElement('div');
  sheetEl.className = 'sheet-wrap';
  sheetEl.innerHTML = `<div class="sheet-bg" data-act="close-sheet"></div>
    <div class="sheet ${cls}" role="dialog" aria-modal="true">
      <div class="grab"></div>
      ${title ? `<div class="sheet-head"><button class="cbtn" data-act="close-sheet" aria-label="إغلاق">${icon('x')}</button><h3>${title}</h3><span></span></div>` : ''}
      <div class="sheet-body">${html}</div>
    </div>`;
  document.body.appendChild(sheetEl);
  requestAnimationFrame(() => sheetEl && sheetEl.classList.add('open'));
  // drag the handle / header down to close
  const sh = sheetEl.querySelector('.sheet');
  let y0 = null, dy = 0;
  sh.addEventListener('touchstart', (e) => {
    if (!e.target.closest('.grab, .sheet-head') && sh.scrollTop > 0) return;
    if (!e.target.closest('.grab, .sheet-head, .sheet-body')) return;
    y0 = e.touches[0].clientY; dy = 0;
  }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0 && sh.scrollTop <= 0) { sh.style.transition = 'none'; sh.style.transform = `translate(-50%, ${dy}px)`; } else dy = 0;
  }, { passive: true });
  sh.addEventListener('touchend', () => {
    if (y0 === null) return;
    sh.style.transition = ''; sh.style.transform = '';
    if (dy > 90) closeSheet();
    y0 = null;
  });
  return sheetEl;
}
export function closeSheet(now) {
  if (!sheetEl) return;
  const el = sheetEl;
  sheetEl = null;
  if (now) { el.remove(); return; }
  el.classList.remove('open');
  setTimeout(() => el.remove(), 250);
}
export const sheetOpen = () => !!sheetEl;

let toastT;
export function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

export const stepper = (id, label, { min = false, max = false } = {}) => `
  <div class="stepper">
    <button class="rbtn" data-act="step" data-id="${id}" data-d="1" ${max ? 'disabled' : ''} aria-label="زيادة">${icon('plus')}</button>
    <b>${label}</b>
    <button class="rbtn" data-act="step" data-id="${id}" data-d="-1" ${min ? 'disabled' : ''} aria-label="نقص">${icon('minus')}</button>
  </div>`;

export const toggle = (id, on) => `<button class="tgl ${on ? 'on' : ''}" data-act="toggle" data-id="${id}" role="switch" aria-checked="${on}"><i></i></button>`;

export function confirmSheet(msg, okLabel, onOk, danger = true) {
  openSheet(`<p class="cmsg">${msg}</p>
    <button class="btn ${danger ? 'danger' : 'primary'} wide" data-act="confirm-ok">${okLabel}</button>
    <button class="btn ghost wide" data-act="close-sheet">إلغاء</button>`);
  window.__confirm = onOk;
}
