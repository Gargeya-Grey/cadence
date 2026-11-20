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
- Transcripts, fillers, diction matching, and warmth use the speech recognizer built into the browser. **In Chrome, that recognizer sends audio to Google.** Turn **Transcript** off before a pass to keep the session on the device. Acoustic coaching still runs.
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
- Chrome or Edge will transcribe. Firefox and Safari still get loudness, rashness, melody, and a rhythm estimate of pace.
- The microphone needs a secure page (`https`, or `localhost`).
- Cadence asks the browser to turn auto-gain off, so the loudness you hear is the loudness you made.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server on port 3847 |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm test` | Unit tests for signal, text, metrics, and cue logic |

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
