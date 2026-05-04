// library.js — render saved-take list.

import { listTakes, deleteTake } from './storage.js';
import { shareTake } from './share.js';

function fmtDur(sec) {
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function fmtDate(ts) {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch { return ''; }
}

export async function renderLibrary({ listEl, emptyEl }) {
  const takes = await listTakes();
  listEl.innerHTML = '';
  if (!takes.length) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  for (const t of takes) {
    const row = document.createElement('div');
    row.className = 'library-item';
    row.innerHTML = `
      <div>
        <h3></h3>
        <div class="meta"></div>
      </div>
      <div class="library-item-actions">
        <button data-act="play"   aria-label="Play">▶</button>
        <button data-act="share"  aria-label="Share">↗</button>
        <button data-act="delete" aria-label="Delete">🗑</button>
      </div>
    `;
    row.querySelector('h3').textContent = t.name;
    row.querySelector('.meta').textContent =
      `${t.bpm} bpm · ${t.instrument || 'instrument'} · ${fmtDur(t.durationSec)} · ${fmtDate(t.recordedAt)}`;

    row.querySelector('[data-act="play"]').addEventListener('click', () => {
      const url = URL.createObjectURL(t.audioBlob);
      const audio = new Audio(url);
      audio.play().catch(() => {});
      audio.onended = () => URL.revokeObjectURL(url);
    });
    row.querySelector('[data-act="share"]').addEventListener('click', () => {
      shareTake(t);
    });
    row.querySelector('[data-act="delete"]').addEventListener('click', async () => {
      if (!confirm(`Delete "${t.name}"? This can't be undone.`)) return;
      await deleteTake(t.id);
      renderLibrary({ listEl, emptyEl });
    });

    listEl.appendChild(row);
  }
}
