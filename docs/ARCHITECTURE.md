# Architecture

## One job a day, as a state machine

`src/run.js daily` creates `state/jobs/<date>.json` and walks these stages. Each stage writes its result
before the next starts, so a crash, reboot or usage limit resumes at the right place.

| Stage | Module | Output |
|---|---|---|
| `slot` | run.js | the next posting time at least `lead_hours` away that isn't taken |
| `analysis` | analyze.js | best category by views/day (videos 2–45 days old), titles to avoid, a related video |
| `spec` | brain.js | `spec.json`, validated by `spec.js` (schema + word count + content rules) |
| `voice` | voice.js | `speech.wav`, `words.json`, then `captions.json` + `hl.json` (engine scripts) |
| `build` | the style pack's `build()` | `short.html` (a page that draws any frame) + sound cues |
| `render` | produce.js | frames → `silent.mp4` (resumable: existing frames are skipped) |
| `audio` | produce.js | SFX + original beat + mix → `final.mp4`, `cover.png`, `source.zip` |
| `qc` | qc.js | checks + `contact.jpg` |
| `review` | brain.js | a vision model reads the contact sheet |
| `publish` | publish.js | scheduled post (adapter chain) + ledger row |
| `post` | comments.js | playlist (the comments job finishes it later if YouTube isn't ready) |

Two kinds of failure:
- **`Wait`** (a usage limit, waiting for your spec): the job sleeps until the given time (`runner: vm`) or
  exits and lets the next cron run continue (`runner: actions`).
- **Errors**: the stage is retried up to `max_attempts_per_stage` times, then you get an alert.

## Why a spec

Models are good at ideas and words and unreliable at timing code. So the model writes **only** a JSON spec.
The style pack turns the spec into a page using real word timings from the voice (docs/STYLES.md). A style may
let Claude write a richer custom scene; if it fails to load or fails QC, the engine rebuilds without it.

## Claude usage limits

`claude -p --session-id <uuid>` starts one session per video. On a limit message the reset time is
parsed (`parseReset`); if it is within `max_wait_hours` the job sleeps, then calls
`claude -p --resume <uuid>` with "continue from where you stopped". On GitHub Actions the session files
are carried between runs in `state/claude-projects/`.

## Ledger

`state/ledger.json` holds every video the agent made (slot, title, category, accent, ids). It prevents
double-posting, rotates accents, avoids repeated topics, and drives the comments job.
