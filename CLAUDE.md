# Musiketch — context for Claude

A PWA for capturing musical sketches that get auto-locked to a tempo grid.
See `SPEC.md` for the full product spec.

## Status

**v0.1 spike** — the bare flow (record → detect → click → re-record → save → share)
runs end-to-end against pure-JS tempo detection (no external libs yet).

## Stack

- Vanilla HTML/CSS/JS, ES modules. No build step.
- Web Audio API (MediaRecorder + AudioContext) for record + click.
- IndexedDB for local-first storage.
- Web Share API for sharing, with file-download fallback.
- Service worker for offline app shell.

## File layout

```
index.html              Single-page shell with all screens (idle, recording,
                        analyzing, tempo, clickmode, countin, review, library, settings)
style.css               Eddie-flavored tokens, dark by default w/ light variant
manifest.webmanifest    PWA manifest
sw.js                   Cache-first service worker for app shell
icons/icon.svg          App icon
js/app.js               Orchestrator + state machine wiring
js/state.js             Screen show/hide, settings persistence, time formatting
js/recorder.js          MediaRecorder wrapper, level meter, blob → Float32 decoder
js/tempo.js             Onset envelope + autocorrelation BPM, instrument heuristic
js/click.js             Web Audio scheduled click + count-in (audio/light/haptic)
js/storage.js           IndexedDB CRUD for takes
js/library.js           Library list rendering + per-row actions
js/share.js             Web Share API with file-download fallback
js/naming.js            Sensible + fun-mode auto-naming
SPEC.md                 Full product spec
```

## Known v0.1 gaps (per spec)

- Tempo detection is a hand-rolled spike — replace with aubio.js / Essentia.js
  / web-audio-beat-detector after solo-instrument validation (Spec §8 Q1).
- Instrument detection is a low-confidence spectral heuristic; YAMNet via TF.js
  is the production target (Spec §4.6).
- No click-bleed mitigation yet (Spec §4.4 — stretch goal).
- No Eleventy build pipeline yet (Spec §5) — files are flat static.
- Fun-name wordlist is ~50×50 starter; final lists are Brad-curated (Spec §8 Q5).

## Running

Static files. Serve from any HTTP server (microphone API and service worker
require https or localhost):

```sh
cd /Users/brad/Sites/_labs/musiketch
python3 -m http.server 8080
# open http://localhost:8080
```
