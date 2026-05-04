// state.js — tiny screen state machine.
const SCREENS = ['idle', 'recording', 'analyzing', 'tempo', 'clickmode', 'countin', 'review', 'library', 'settings'];

export function showScreen(name) {
  for (const s of SCREENS) {
    const el = document.querySelector(`[data-screen="${s}"]`);
    if (el) el.hidden = (s !== name);
  }
}

export function announce(text) {
  const el = document.getElementById('announcer');
  if (!el) return;
  el.textContent = '';
  // Re-set after a tick so SR re-announces if same text.
  setTimeout(() => { el.textContent = text; }, 30);
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

const SETTINGS_KEY = 'musiketch:settings';
const defaults = {
  clickMode: 'audio',
  photoAck: false,
  funNaming: false,
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...defaults };
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return { ...defaults };
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {}
}
