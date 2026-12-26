<div align="center">

# Cadence

**A practice room for a clearer, kinder, more deliberate voice.**

Speak for a minute. Get one note. Change one thing.

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![No account](https://img.shields.io/badge/account-none-2ea44f)

</div>

---

## What it does

Cadence listens while you speak and coaches five things:

| Meter | What it measures |
| --- | --- |
| **Loudness** | Whether your volume holds, comparing a few seconds of speech at a time |
| **Pauses** | How many silences you leave, and the longest stretch without one |
| **Pace** | Words per minute from the first word to the last, pauses included |
| **Melody** | How far your pitch moves |
| **Articulation** | On the Diction drill, how closely your words match the script |

The Warmth drill has no score. It shows you your own first words and asks one question about them.

Paste your script or type the question you expect, and say it. Listen back, read the one note, and say it again. Then choose the take you would keep, and Cadence tells you whether the thing in the note changed. Or pick a drill for one skill.

## Drills

- **Your words**: a script or a question you bring, with playback and a second take to compare.
- **Level**: hold one volume through the last word.
- **Unrush**: leave the silences in, around 130-160 words a minute.
- **Diction**: finish the edges of the words on a script.
- **Warmth**: answer a hard moment with clarity and care.
- **Open**: your own words, every meter.

An example pass is built in, so you can see the room before you grant the microphone. It is not your voice and it is not saved.

## Privacy

- Loudness, pitch, and pauses are measured **in the browser**. Cadence does not upload your voice and has no account.
- With **Your words**, the last two takes are kept in the memory of the open page so you can listen back. Cadence does not save or send them, and they are gone when you close or reload the page, choose a drill, or start new words. The drills keep no audio.
- Transcripts, words a minute, fillers, and diction matching use the speech recognizer built into the browser. **In Chrome, that recognizer sends audio to Google.** Transcription starts off. Enable **Transcribe my words** before a pass to have your words counted. Diction and Warmth ask before they start. Without it you still get a note about your voice.
- You can pick the **transcription language**. Words are counted in every language on the list. Fillers, the script match, and the words-a-minute targets are built for English and stay off for other languages.
- **Export as JSON** on the Progress page takes your saved passes out of the browser so you can check the scores against a listener.
- Saved sessions, with the words you brought, stay in `localStorage` on that browser, without a limit of ours. When the browser is full, Cadence says so and points to the export. Clear them from the Progress page.

## Quick start

```bash
npm install
npm test
npm run dev
```

Then open <http://localhost:3847>.

Tips:

- Use headphones if the room is noisy.
- Leave a short silence before the first word so Cadence can hear the room.
- Transcription depends on browser and service availability. Acoustic meters work independently.
- The microphone needs a secure page (`https`, or `localhost`).
- Cadence asks the browser to turn auto-gain off, so the loudness you hear is the loudness you made.

## Online

Every push to `main` that passes its checks is published as plain files on GitHub Pages, at
<https://gargeya-grey.github.io/cadence/>. There is no server, no analytics, and nothing to configure.
GitHub logs the address of each visit, as it does for every site it hosts.

Check the published copy with the recorded reader as the microphone, at computer and phone size:

```bash
CADENCE_URL=https://gargeya-grey.github.io/cadence/ npm run test:published
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server on port 3847 |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next route types, then `tsc --noEmit` |
| `npm test` | Unit tests for signal, frame, text, metrics, cues, storage, and settings |
| `npm run test:e2e` | Build the files that are published, then run the browser end-to-end and accessibility suite on them |
| `npm run test:published` | Run the same browser suite against the copy at `CADENCE_URL` |

Continuous integration runs lint, typecheck, tests, and the production build on
Node 20 and 22 for every push and pull request (`.github/workflows/ci.yml`).

A second CI job runs the production build in headless Chromium (Playwright): it
drives a full practice pass through to the review using the built-in example,
opens a real microphone pass with a recorded reader as the microphone to exercise
the live engine, checks navigation, saved history, and export, runs a CPU-throttled
main-thread performance check, and runs an axe accessibility audit (WCAG 2.1 AA)
on the Practice, Progress, Method, review, and live-meter states.

The volume and pause measures are tested on 40 people reading aloud, stored as
loudness and pitch only (`src/lib/coach/fixtures/voices.json`), and on one 13-second
recording (`e2e/voice-5694.wav`). Both come from [LibriSpeech](https://www.openslr.org/12/)
by Vassil Panayotov and others, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Project layout

```
src/
  app/          Pages: practice room, progress, method
  components/   Meters, waveform, session review, UI primitives
  hooks/        useVoiceSession
  lib/
    audio/      Microphone engine, signal analysis, speech recognition
    coach/      Metrics, text analysis, and the one-note cue logic
    drills.ts   Drill definitions
    storage.ts  Local session storage
```

## Built with

Next.js, React, TypeScript, Tailwind CSS, Base UI, and the Web Audio and Web Speech APIs.

## What it is not

Not a medical evaluation, not a lie detector, and not a verdict on whether you are a kind person. The Method page in the app says what each number is allowed to mean.

The numeric bands are practice heuristics. The volume and pause limits were tested on recorded readers, but none are calibrated against listener judgment, and Cadence has not run a calibration study. The Method page lists the research behind its cautious framing and the paired-rehearsal check to run before trusting any score.
