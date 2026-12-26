'use strict';

// icons used thruout the app
const icons = {
  choice: '<path d="M10 6h11M10 12h11M10 18h11M3 10l3 2-3 2Z"/><path d="M4 6h.1M4 18h.1" stroke-width="2.6"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  saved: '<path d="M8 18H7a5 5 0 1 1-1-10 6.4 6.4 0 0 1 12.4 1.5 4.3 4.3 0 0 1 .6 8.5h-1"/><path d="m9 14 2.4 2.4 5-5"/>',
  undo: '<path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2"/>',
  redo: '<path d="m15 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v2"/>',
  play: '<path d="M6 4.8a1 1 0 0 1 1.5-.9l12 7.2a1.05 1.05 0 0 1 0 1.8l-12 7.2a1 1 0 0 1-1.5-.9Z"/>',
  start: '<path fill="currentColor" stroke-width="1" d="M6 4.8a1 1 0 0 1 1.5-.9l12 7.2a1.05 1.05 0 0 1 0 1.8l-12 7.2a1 1 0 0 1-1.5-.9Z"/>',
  end: '<rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="currentColor" stroke="none"/>',
  dialogue: '<path d="M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9l-5.1 3.1a.6.6 0 0 1-.9-.5V7a3 3 0 0 1 3-3Z"/><path d="M8 9h8m-8 4h5"/>',
  condition: '<path d="m11 3.4-7.6 7.5a1.6 1.6 0 0 0 0 2.2l7.6 7.5a1.5 1.5 0 0 0 2 0l7.6-7.5a1.6 1.6 0 0 0 0-2.2L13 3.4a1.5 1.5 0 0 0-2 0Z"/><path d="M10 10a2 2 0 1 1 3.2 1.6c-1 .7-1.2.8-1.2 1.5M12 16h.01"/>',
  interaction: '<rect x="3" y="4" width="18" height="16" rx="3" stroke-dasharray="4 3"/><path d="M8 9h8m-8 4h4"/>',
  grip: '<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke-width="3"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  back: '<path d="M20 12H4m7 7-7-7 7-7"/>',
  next: '<path d="M4 12h16m-7 7 7-7-7-7"/>',
  download: '<path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 3v12m-5-5 5 5 5-5"/>',
  upload: '<path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 15V3m-5 5 5-5 5 5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.65 2.65 0 1 1 4.2 2.2c-1.3 1-1.6 1.2-1.6 2.2m0 3h.01"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M8 15h8"/>',
  pointer: '<path d="M4 4 20 11l-6.6 2.4L11 20Z" fill="currentColor" stroke-width="1.4"/>',
  hand: '<path d="M6 12V6a1.7 1.7 0 0 1 3.4 0v5-7a1.7 1.7 0 1 1 3.4 0v7-6a1.7 1.7 0 0 1 3.4 0v7-4a1.7 1.7 0 0 1 3.4 0v6.5a7 7 0 0 1-7 7H12c-2.5 0-4.4-1.1-6-3.5l-3.5-5.3a1.7 1.7 0 0 1 2.8-1.9l2 2.5"/>',
  fit: '<path d="M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m6 0h4a1 1 0 0 0 1-1v-4"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Zm6-3v15m6-12v15"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7"/>',
  edit: '<path d="m4 16-1 5 5-1L20.5 7.5a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0ZM14 6l4 4"/>',
  flow: '<rect x="2" y="9" width="6" height="6" rx="1"/><rect x="16" y="3" width="6" height="6" rx="1"/><rect x="16" y="15" width="6" height="6" rx="1"/><path d="M8 12h4m4-6h-4v12h4"/>',
  text: '<path d="M5 4h14M5 9h14M5 14h14M5 19h8"/>',
  csv: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 10v10"/>',
  json: '<path d="M9 3H7a2 2 0 0 0-2 2v4a3 3 0 0 1-3 3 3 3 0 0 1 3 3v4a2 2 0 0 0 2 2h2M15 3h2a2 2 0 0 1 2 2v4a3 3 0 0 0 3 3 3 3 0 0 0-3 3v4a2 2 0 0 1-2 2h-2"/>',
  restart: '<path d="M3 10a9 9 0 1 1 2.2 8M3 4v6h6"/>',
  resize: '<path d="m6 19 13-13M13 19l6-6"/>',
};
function icon(name, size = 18) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">' + icons[name] + '</svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
