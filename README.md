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

Cadence listens while you speak and coaches six things:

| Meter | What it measures |
| --- | --- |
| **Loudness** | How far you sit from the level you chose, in decibels |
| **Rashness** | Sudden jumps in loudness once a phrase has already started |
| **Pace** | Words per minute, and whether you leave a silence |
| **Melody** | How far your pitch moves |
| **Articulation** | On the Diction drill, how closely your words match the script; otherwise, consonant energy |
| **Warmth** | Acknowledgement, questions, and blame in the language you actually use |

Pick a drill, speak for about a minute, then read the one note. Do the drill again and change only that.

## Drills

- **Level**: hold one volume through the last word.
- **Unrush**: leave the silences in, around 130-160 words a minute.
- **Diction**: finish the edges of the words on a script.
- **Warmth**: answer a hard moment with clarity and care.
- **Open**: your own words, every meter.

An example pass is built in, so you can see the room before you grant the microphone. It is not your voice and it is not saved.

## Privacy

- Loudness, pitch, rashness, and rhythm are measured **in the browser**. Cadence does not upload your voice and has no account.
- Transcripts, fillers, diction matching, and warmth use the speech recognizer built into the browser. **In Chrome, that recognizer sends audio to Google.** Transcription starts off. Enable **Transcribe my words** before a pass for English wording feedback. Acoustic coaching still runs.
- You can pick the **transcription language**. Word pace and the acoustic meters work in any language the recognizer supports; wording feedback (warmth, fillers, script match) is built for English and stays off for other languages.
- **Export as JSON** on the Progress page takes your saved passes out of the browser so you can check the scores against a listener.
- Saved sessions stay in `localStorage` on that browser. Clear them from the Progress page.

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

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server on port 3847 |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next route types, then `tsc --noEmit` |
| `npm test` | Unit tests for signal, frame, text, metrics, cues, storage, and settings |
| `npm run test:e2e` | Build, then run the browser end-to-end and accessibility suite |

Continuous integration runs lint, typecheck, tests, and the production build on
Node 20 and 22 for every push and pull request (`.github/workflows/ci.yml`).

A second CI job runs the production build in headless Chromium (Playwright): it
drives a full practice pass through to the review using the built-in example,
opens a real microphone pass against Chromium's fake audio device to exercise the
live engine, checks navigation, saved history, and export, runs a CPU-throttled
main-thread performance check, and runs an axe accessibility audit (WCAG 2.1 AA)
on the Practice, Progress, Method, review, and live-meter states.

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

The numeric bands are practice heuristics, not thresholds calibrated against listener judgment, and Cadence has not run a calibration study. The Method page lists the research behind its cautious framing and the paired-rehearsal check to run before trusting any score.
