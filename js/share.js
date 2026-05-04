// share.js — Web Share API with file fallback.

function extFromMime(mime) {
  if (!mime) return 'webm';
  if (mime.includes('mp4')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('wav')) return 'wav';
  return 'audio';
}

export async function shareTake(take, { withMetadata = false } = {}) {
  const ext = extFromMime(take.mimeType);
  const file = new File([take.audioBlob], `${take.name}.${ext}`, { type: take.mimeType });

  const files = [file];
  if (withMetadata) {
    const meta = {
      name: take.name,
      bpm: take.bpm,
      instrument: take.instrument,
      recordedAt: take.recordedAt,
      durationSec: take.durationSec,
      clickMode: take.clickMode,
    };
    const metaBlob = new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' });
    files.push(new File([metaBlob], `${take.name}.json`, { type: 'application/json' }));
  }

  const payload = {
    files,
    title: take.name,
    text: `${take.name} — ${take.bpm} bpm`,
  };

  if (navigator.canShare && navigator.canShare(payload)) {
    try {
      await navigator.share(payload);
      return { ok: true, method: 'share' };
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, method: 'share', cancelled: true };
      // fall through to download
    }
  }

  // Fallback: download.
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, method: 'download' };
}
