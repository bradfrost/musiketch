# Musiketch

A PWA for capturing musical sketches that get auto-locked to a tempo grid.

Big record button → free-time sketch → auto tempo detect → click + count-in →
re-record against the click → save / share. See [SPEC.md](./SPEC.md) for the full product spec.

**Status:** v0.1 spike — full flow runs end-to-end, no build step.

## Run locally

```sh
npm run dev
# → http://localhost:8080
```

(Microphone access requires `localhost` or `https`. The dev server gives you `localhost`.)

No `npm install` needed — `npx serve` fetches its server on demand.

## Deploy to Netlify

This repo is a publish-from-root static site. Two ways to ship it:

### Drag-and-drop

1. Zip the contents of this directory (or just drag the folder).
2. Drop on https://app.netlify.com/drop — done.

### Connect a Git repo (recommended)

1. `git init && git add . && git commit -m "musiketch v0.1"`
2. Push to a GitHub repo.
3. In Netlify: **Add new site → Import from Git → pick the repo**.
4. Netlify reads `netlify.toml` — no build command, publish = repo root.
5. Hit **Deploy**.

### CLI

```sh
npm install -g netlify-cli
netlify login
netlify deploy --prod
```

Pick "Create & configure a new site" the first time. It uses `netlify.toml` for config.

## Use it on your phone

Once deployed:

1. Open the Netlify URL in **Safari** (iOS) or **Chrome** (Android).
2. Grant microphone permission the first time you tap record.
3. **Install to home screen** for the full PWA experience:
   - **iOS:** Share → Add to Home Screen
   - **Android:** menu → Install app
4. Launching from the home screen runs it standalone (no browser chrome) and works offline after first load.

## Notes for v0.1

- Tempo detection is a hand-rolled onset+autocorrelation in pure JS (no WASM).
  Production target is `aubio.js` / `Essentia.js` after solo-instrument validation
  (Spec §8 Q1).
- Instrument detection is a low-confidence spectral heuristic. YAMNet via TF.js
  is the production target (Spec §4.6).
- No click-bleed mitigation yet (Spec §4.4 — stretch).
- Fun-name wordlist is a starter. Final lists are Brad-curated (Spec §8 Q5).

## Stack

Vanilla HTML/CSS/JS, ES modules, Web Audio API, IndexedDB, Web Share API,
service worker. Zero dependencies at runtime. See [CLAUDE.md](./CLAUDE.md)
for module-level notes.
