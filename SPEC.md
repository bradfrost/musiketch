---
amendments:
  - date: 2026-05-04
    author: Brad Frost
    summary: |
      Retroactive Eddie audit during Quick-mode v0.1 spike.
      Filed 5 consumer findings as bradfrost/musiketch#1–#5
      and 5 upstream findings as Brad-Frost-Web/eddie-design-system#709–#713.
      Dual-filed pairs:
        musiketch#1, musiketch#4 ↔ eddie-design-system#709  (transport icons)
        musiketch#2              ↔ eddie-design-system#710  (ed-media-scrubber primitive)
        musiketch#3              ↔ eddie-design-system#711  (ed-r-chunky-radio recipe)
        musiketch#4              ↔ eddie-design-system#712  (ed-r-transport-button recipe)
        musiketch#2              ↔ eddie-design-system#713  (ed-r-audio-player recipe)
      musiketch#5 is consumer-only (token swap, no upstream blocker).
      See [open audit findings](https://github.com/bradfrost/musiketch/issues?q=is%3Aissue+label%3Abfw%2Feddie).
---

# Musiketch — Software Specification

**Status:** Draft v0.1
**Owner:** Brad Frost (Brad Frost Web LLC)
**Stack:** PWA (vanilla HTML/CSS/JS), Eleventy + Netlify, Eddie Design System
**Mode:** Quick mode prototype → Full mode once shape is locked

---

## 1. The pitch

A Progressive Web App for capturing musical sketches that get **automatically locked to a tempo grid** without breaking flow.

Open the app on phone/tablet/laptop → hit record → play whatever (bass, uke, piano, guitar, drums, voice, kazoo) → stop. Musiketch detects the tempo, sets a click, and lets you re-record the same idea against that click. The locked take is saved with tempo metadata, an auto-generated name, and a guess at the instrument. Share it out via the native share sheet to text it to a collaborator.

**The problem it solves:** Voice memos capture the *idea* but not the *grid*. Every musician has dozens of half-formed sketches that nobody can ever play along to because they wander in tempo. Musiketch turns "I had a thing" into "here's a click-locked thing you can drop into a session."

**What it is NOT (yet):**
- A DAW
- A multitrack recorder
- The full Git-for-Music collaboration platform
- A loop pedal replacement

---

## 2. Core user story

> As Brad, I want to grab my phone, hit a big record button, play a riff, stop, get told the tempo, immediately re-record it against a click in my preferred form (audio click, light flash, or both), and then text the locked take to a friend — all without leaving the app or thinking about file management.

**Non-negotiable feel:** This should be FASTER than firing up Voice Memos. If it isn't, it's failed.

---

## 3. The flow (MVP)

```
[Open app]
    ↓
[BIG RECORD BUTTON]
    ↓
[Take 1: free-time sketch] ──→ stop
    ↓
[Tempo analysis] (~1–3 seconds)
    ↓
[Detected: 96 BPM] [Use this] [Adjust ±] [Re-detect]
    ↓
[Choose click mode: 🔊 Audio | 💡 Light | 🔊+💡 Both | 🔇 Silent]
    ↓
[Count-in 4 clicks → Take 2 begins]
    ↓
[Take 2: locked performance] ──→ stop
    ↓
[Auto-name + instrument detection + tempo metadata]
    ↓
[Playback / Save / Share]
    ↓
[Native share sheet] → text, AirDrop, email, save to Drive, etc.
```

---

## 4. Feature requirements

### 4.1 Recording (MVP)

- Single big tap-to-record button. No setup, no menus, no track selection.
- Microphone permission requested on first record only.
- Mono recording, 44.1 or 48 kHz, lossless intermediate (WAV) → export as compressed (m4a/AAC or Opus) for sharing.
- Visual recording feedback: waveform or simple level meter.
- Hard cap on take length: 10 minutes per take. Locking into a groove takes time — 2 minutes was too tight. 10 gives you room to settle in without turning Musiketch into a DAW.
- Background-tab recording handled gracefully (warn if user tabs away).

### 4.2 Tempo detection

- Runs immediately on stop. Show a "listening for tempo" state — should feel snappy (under 3s on modern phones).
- Library candidates: **`aubio.js`** (WASM port), **`Essentia.js`**, or **`web-audio-beat-detector`**. Decision deferred to spike — pick whichever gives best results on solo instrument input.
- Output: detected BPM as integer, plus confidence score.
- If confidence is low: surface "we're not sure — pick one" with 2–3 candidate BPMs (e.g., 96 vs 192 vs 48 — half/double-time ambiguity is common).
- Manual override always available: ± buttons and tap-tempo fallback.

### 4.3 Click track + count-in

- Count-in: 4 clicks at detected tempo before Take 2 begins.
- Click delivery modes (user-selectable per take, sticky preference saved):
  - **Audio click** — standard metronome through speaker or headphones.
  - **Light flash** — full-screen color pulse on the beat (silent option for live/quiet contexts).
  - **Both** — audio + flash combined.
  - **Haptic** — phone vibration on the beat (mobile only, where supported).
  - **Silent** — no click, just record (escape hatch for "I can hear it in my head").
- Click sound should be a clean wood-block-style tick. Accent on beat 1.
- For headphone-required clarity, detect headphone presence where the API allows and surface a gentle "speaker bleed will be in your recording — consider headphones" warning when audio click is selected without headphones.

### 4.4 Click bleed handling

The trickiest mobile recording problem. Solutions in priority order:

1. **Headphones (cleanest)** — no bleed, no problem.
2. **Light/haptic-only** — silent click, zero bleed. Recommended default for phone-without-headphones use.
3. **Speaker mode with bleed** — recorded as-is, with optional post-processing.
4. **AI click removal (stretch goal)** — since the click is generated by Musiketch at known timestamps, we already know exactly where every transient is. A targeted spectral subtraction or notch filter at click timestamps should be feasible without full ML. *Stretch:* run a model (e.g., on-device or server-side) to remove residual click. Defer to v1.1+ unless trivial.

### 4.5 Auto-naming

Each saved take gets a name. Format options:

- **Sensible default:** `{instrument}-{key?}-{bpm}bpm-{date}` → e.g. `bass-94bpm-2026-05-02`
- **Random-fun mode:** Generate from a curated word-pair list → e.g. `Velvet-Otter-94bpm`, `Spicy-Telegram-128bpm`. (Brad would dig this. Keep wordlists tasteful and surprising.)
- User can rename inline before sharing.

### 4.6 Instrument detection (best-effort)

- Light-touch classifier on Take 2 audio. Goal: bass / guitar / ukulele / piano / drums / voice / "other."
- Library candidates: **YAMNet** (TensorFlow Lite, runs in-browser via TF.js), or a simpler hand-rolled spectral fingerprint check.
- If confidence is low, just label "instrument" — don't guess wrong.
- This is a NICE-TO-HAVE, not a blocker. Ship without it if it adds delay.

### 4.7 Storage

- **Local-first.** All takes live in IndexedDB (audio as Blob) on the device.
- Optional cloud backup is a v1.1+ feature, not MVP.
- Library view: list of takes, sortable by date / BPM / instrument. Each row: name, waveform thumb, BPM, length, share button.
- Delete is permanent (but confirm).

### 4.8 Sharing (MVP)

- **Web Share API** (`navigator.share()`) with the audio file as an attachment.
  - Works on iOS Safari (16.4+) and Android Chrome — passes the file to the OS share sheet.
  - From there: text, AirDrop, email, Slack, Drive upload, whatever the user picks.
- Fallback for browsers without Web Share Level 2 (file sharing): direct download link.
- Sidecar metadata: a `.json` companion file with `{name, bpm, instrument, recordedAt, takeCount}` — optional, only included if user toggles "share with metadata."

### 4.9 PWA requirements

- Installable to home screen (iOS + Android).
- Service worker for offline app shell — recording must work with NO network connection.
- Lighthouse PWA score ≥ 90.
- App icon, splash screen, theme color via web manifest.
- iOS quirks handled: silent-mode override for click playback (use Web Audio API, not `<audio>`), home-screen-launch standalone mode, audio resume after lock screen.

---

## 5. Tech stack

Per BFW defaults:

- **Languages:** Vanilla HTML, CSS, JavaScript. No framework.
- **UI:** Eddie Design System web components + Eddie tokens. Build any Musiketch-specific patterns (record button, waveform display, BPM display, click flash overlay) as recipes in `eddie-recipes`.
- **Build:** Eleventy for the app shell + static assets. (Yes, an 11ty-built PWA is unconventional but fine — it's just static files.)
- **Hosting:** Netlify.
- **Audio:** Web Audio API (AudioContext, MediaRecorder, AnalyserNode).
- **Storage:** IndexedDB via a thin wrapper (consider `idb` from Jake Archibald — single-purpose, tiny, no framework lock-in).
- **Tempo detection:** TBD via spike — `aubio.js` is the leading candidate.
- **Instrument detection:** TBD — TF.js + YAMNet if shipping in MVP, otherwise punt.
- **Service worker:** Hand-rolled or Workbox (lean toward hand-rolled for transparency).

**Escalation triggers (would push to Nuxt):**
- User accounts and auth
- Server-side audio processing
- Cross-device sync
- Multi-user collaboration

None apply for MVP. Stay vanilla.

---

## 6. Accessibility (WCAG 2.1 AA baseline)

- Record button is a real `<button>`, keyboard-activatable, with clear focus state.
- Live region announces state changes ("Recording", "Stopped, analyzing tempo", "Tempo detected: 96 BPM").
- Light-flash click mode includes a **photosensitivity warning** on first use and a setting to disable. Critical — bright full-screen flashing at musical tempos is a real seizure risk.
- All controls reachable without gestures requiring fine motor precision (big tap targets — record button is the star).
- Captions/labels for waveform and BPM (don't rely on color alone).
- Respects `prefers-reduced-motion` for waveform animation.

---

## 7. Out of scope (explicitly punted)

- Multitrack / overdub stacking
- Editing (trim, crop, fades)
- Effects, EQ, compression
- MIDI export
- Cloud sync, accounts, auth
- The Git-for-Music collaboration platform (sharing in MVP is just "send the file")
- Stems separation
- Lyrics or chord detection
- Windows/desktop-specific features (PWA on desktop is a free win, but we're not optimizing for it)

---

## 8. Open questions

1. **Tempo detection library:** Spike `aubio.js` vs `Essentia.js` vs `web-audio-beat-detector` on solo bass and solo uke samples. Whichever survives ships.
2. **AI click removal:** Is the spectral-subtraction-at-known-timestamps approach good enough that we don't need a model? Could be a simple, satisfying win.
3. **iOS audio session category:** Need to validate that recording survives screen lock and silent-mode toggle on iOS Safari. Known historical pain point.
4. **Take 1 vs Take 2 lifecycle:** Do we discard Take 1 after Take 2 lands, or keep both? Probably keep both with Take 2 as primary, Take 1 as "the original idea."
5. **Wordlist for fun-mode names:** Curated by Brad. Probably 200 adjectives × 200 nouns, hand-picked. (This is a fun afternoon task.)
6. **Git-for-Music handoff:** When that platform exists, what does the upgrade path look like? "Share to Git-for-Music" becomes a share-sheet target. Worth designing the file format with that future in mind.

---

## 9. Success metrics (post-launch)

- Time from app open → Take 2 saved should be under 3 minutes for a 60-second sketch (overhead is the metric, not total time).
- Zero-touch tempo accuracy ≥ 80% on solo instrument input (the rest gets caught by manual override).
- Brad uses it instead of Voice Memos for at least 7 consecutive days.
- One sketch successfully shared to a collaborator without Brad having to explain anything.

---

## 10. Phased roadmap

**v0.1 — Spike (1–2 weekends)**
- Web Audio recording works on iOS Safari and Android Chrome
- Tempo detection library picked and validated
- Bare-bones single-page UI, no design polish

**v1.0 — MVP**
- Full flow: record → detect → click options → re-record → save → share
- Eddie DS applied
- PWA installable and offline-capable
- Auto-naming (sensible mode)
- Web Share API integration

**v1.1**
- Random-fun naming
- Instrument detection
- Click bleed mitigation (spectral subtraction)
- Take library improvements (sort, filter, search)

**v1.2+**
- Optional cloud backup
- Git-for-Music share target
- AI-based click removal
- Stretch features (chord detection, key detection, etc.)
