# Architecture

## One job a day, as a state machine

`src/run.js daily` creates `state/jobs/<date>.json` and walks these stages. Each stage writes its result
before the next starts, so a crash, reboot or usage limit resumes at the right place.

| Stage | Module | Output |
|---|---|---|
| `slot` | run.js | the next posting time at least `lead_hours` away that isn't taken |
| `analysis` | analyze.js | best category by views/day (videos 2–45 days old), titles to avoid, a related video |
| `spec` | brain.js | `spec.json`, validated by `spec.js` (schema + word count + content rules). Your input wins: `inbox/<date>.json` is used as-is; an idea (Telegram `idea: …`, `inbox/<date>.txt`, `inbox/next.txt`) becomes the topic |
| `voice` | voice.js | `speech.wav`, `words.json`, then `captions.json` + `hl.json` (engine scripts) |
| `build` | the style pack's `build()` | `short.html` (a page that draws any frame) + sound cues |
| `render` | produce.js | frames → `silent.mp4` (resumable: existing frames are skipped; over 3,000 frames: chunks encoded to `seg_NNN.mp4` and joined) |
| `audio` | produce.js | SFX + original beat + mix → `final.mp4`, `cover.png` (a video frame, or the style's own cover) (+ `thumbnail.jpg` if the style draws one), `source.zip` |
| `qc` | qc.js | checks + `contact.jpg` |
| `review` | brain.js | a vision model reads the contact sheet (12 frames; one that would land mid-transition is taken from the nearest calm moment, `sheetTimes` in qc.js) |
| `approve` | approve.js | uploads the video to the scheduler, sends it to you on Telegram with ✅ / ⏭, then waits for the answer (or the deadline) across runs |
| `publish` | publish.js + uplika.js | one scheduled post per platform in `publish.platforms` (YouTube Short, Instagram Reel with cover + first comment); adapter chain Uplika REST → YouTube API → Telegram hand-off; ledger row with `posts: {youtube, instagram}`; then the `✅ Scheduled` messages with 🗑 / ⏩ (manage.js) |
| `spec` (topic) | demand.js | when no owner idea exists and `demand.enabled`: comment or search topic, see DEMAND.md |
| `post` | comments.js | playlist (the comments job finishes it later if YouTube isn't ready) |

Two kinds of failure:
- **`Wait`** (a usage limit, waiting for your spec): the job sleeps until the given time (`runner: vm`) or
  exits and lets the next cron run continue (`runner: actions`).
- **Errors**: the stage is retried up to `max_attempts_per_stage` times, then you get an alert.
- **Spec rewrites**: a style may reject an AI-written spec in the build stage (e.g. a render preflight: overlaps, empty stage, pacing) by throwing an Error with `specFeedback`. The job goes back to the spec stage, the writer (claude_code/gemini/ollama) gets the findings and writes the spec again, up to `max_spec_rewrites` (default 2) times; then it fails like any other stage. Specs you pasted or queued are never rewritten (`src/rewrite.js`).

On a fresh machine (every GitHub Actions run), work files are gone. The job goes back to `voice` and rebuilds
from the saved spec, unless the video is already uploaded to the scheduler: then `approve` and `publish` need
no file.

## After scheduling: delete and delay

`manage.js` runs at the start of every daily and comments run. It reads new Telegram updates (remembered in
`state/telegram-seen.json`), and for 🗑 / ⏩ taps or `delete <ID>` / `delay <ID> N` replies it finds the post by its short ID (`code` in the ledger, derived from the Uplika post ids; never by job name or "next upcoming") and calls Uplika
(`DELETE /posts/{id}`, `PATCH /posts/{id}` with a new `scheduledAt`) for every platform's post and updates the
ledger (`deleted`, `slot`). On GitHub Actions the workflow's gate step runs the job when Telegram has input the
engine hasn't seen, even if today's video is done.

## What the user sees

Every message the bot can send, and what to do about it, is in [OPERATIONS.md](OPERATIONS.md). Failures and
fixes are in [TROUBLESHOOTING.md](TROUBLESHOOTING.md). If you add a message, a stage or a failure mode, add it
there too.

## Why a spec

Models are good at ideas and words and unreliable at timing code. So the model writes **only** a JSON spec.
The style pack turns the spec into a page using real word timings from the voice (docs/STYLES.md). A style may
let Claude write a richer custom scene; if it fails to load or fails QC, the engine rebuilds without it.

## Claude usage limits

`claude -p --session-id <uuid>` starts one session per video. On a limit message the reset time is
parsed (`parseReset`); if it is within `max_wait_hours` the job sleeps, then calls
`claude -p --resume <uuid>` with "continue from where you stopped". On GitHub Actions the session files
are carried between runs in `state/claude-projects/`.

## Tracks

With `tracks:` in the config, `daily` loops over the tracks; each track gets a config view (`forTrack`: its schedule, platforms, style, channel
wording and video size) and runs its jobs named `<date>-<track>-<n>` through the same state machine. Because the job key is the job's `date`,
the ledger, Telegram buttons and idempotency keys are per post without further changes. See docs/TRACKS.md.

## Variants and per-platform outputs

`src/variants.js` picks one value per axis from the style's `variants.json` during the `analysis` stage (saved as `variant` in job state, copied to
the ledger row). `src/outputs.js` gives each platform a *view* of the job: the same state, but files in `work/<date>/<platform>/` and that
platform's `build` and `qc` (kept in `outputs.<platform>` in job state so a fresh CI machine knows them). The stage functions are unchanged; the
state machine just runs voice, build, render, audio, QC and review once per output. See docs/STYLES.md.

## Ledger

`state/ledger.json` holds every video the agent made (slot, title, category, accent, ids). It prevents
double-posting, rotates accents, avoids repeated topics, and drives the comments job.
