# AGENTS.md: working on the reels-shorts-autopilot engine

**Any AI or person changing this repo reads this file first.** It covers what the project is, where things live,
how to test, and the rules a change must follow. Human contributors: see also [CONTRIBUTING.md](CONTRIBUTING.md).

## What this is

A self-hosted agent that makes one short vertical video a day and posts it as a YouTube Short, an Instagram Reel, or both (`publish.platforms`). It picks a topic, writes a script (a JSON **spec**),
voices it, renders it frame by frame from a **style pack**, mixes original sound, checks it, asks the owner on
Telegram (✅ / ⏭), then schedules it through Uplika. This repo is the **engine only**. It has no channel's look.
A channel's look, settings and data live in the owner's own private folder or repo (`AGP_HOME`).

**Don't confuse the two:**
- **Engine change** (this repo): generic behaviour any channel benefits from, such as a new voice, brain,
  scheduler, stage, check or fix.
- **Channel change** (someone's private repo): how *their* videos look or flow. That goes in their style pack,
  never here. A private channel repo has its own `AGENTS.md` with its change map.

## Map

| Path | What |
|---|---|
| `src/run.js` | CLI and the daily state machine: slot → analysis → spec → voice → build → render → audio → qc → review → **approve** → publish → post |
| `src/lib.js` | config, `AGP_HOME`, time zone helpers, `Job` (checkpointed state), `ledger`, `Wait` |
| `src/brain.js` | writes the spec: owner input first (`inbox/`, Telegram `idea:`), then (optional `stock`: ready specs from `stock/<track>/`) Claude Code → Gemini → Ollama → manual/queue; also the review |
| `src/spec.js` | validation (core schema + the style's schema + `style.check()`); YouTube description, Instagram caption and first-comment hashtags built from the spec |
| `src/style.js` | loads a style pack (`style.json`, `prompt.md`, `schema.json`, `variants.json`, `style.js`) |
| `src/slots.js` | next free posting slot for a track's schedule (a time or a list of times per weekday) |
| `src/variants.js` | picks one value per axis of a style's `variants.json` from the ledger history (no repeats), and fills the prompt placeholders |
| `src/outputs.js` | per-platform outputs: which platforms a style renders, and a job *view* with its own folder, build and QC |
| `src/produce.js` | voice → build (style's `build()`) → render → audio; engine scripts can be overridden by `<style>/engine/` |
| `src/voice.js` | Piper / Edge / test voice + word timings |
| `src/qc.js` | resolution, black bars (picture must fill the frame), duration, loudness, black/frozen frames, contact sheet |
| `src/approve.js` | Telegram ✅ / ⏭ question, reading answers across runs, `idea:` messages |
| `src/manage.js` | after scheduling: the `✅ Scheduled` message with 🗑 Delete / ⏩ delay, and applying those later (`telegram-seen.json`) |
| `src/uplika.js`, `src/publish.js` | Uplika REST (presign → upload → complete → post with `scheduledAt`; PATCH to move, DELETE to remove), one post per platform in `publish.platforms` (YouTube, Instagram); adapter chain Uplika → YouTube API → Telegram hand-off |
| `src/notify.js` | Telegram messages (returns whether it was delivered) + optional Firestore mirror |
| `src/demand.js` | audience-driven topic (comments → labels → clusters, search autocomplete), caps, safety filters; called from `brain.js` `ownerInput` |
| `src/comments.js`, `src/analyze.js`, `src/youtube.js` | comments job, category ranking, YouTube API |
| `engine/` | Python/shell: frame capture, captions, keyword marks, SFX, beat, mix, metadata |
| `styles/minimal/` | the only bundled style (a plain starter) |
| `test/` | unit tests with fake Telegram + Uplika (`test/fake.mjs`) |
| `docs/` | ARCHITECTURE, STYLES (style pack contract), OPERATIONS (user's day), TROUBLESHOOTING |
| `deploy/` | VM setup + systemd timers, GitHub Actions template |

## Commands

```bash
npm install && pip install playwright numpy scipy && python -m playwright install chromium
npm run test:unit      # seconds, no keys, no network: run after every change
npm test               # renders examples/spec-example.json with a placeholder voice (QC "placeholder test voice" is expected)
node --check src/*.js  # syntax
```

## Rules for a change

1. **Scope:** do exactly what was asked. No unrelated refactors, renames or reformatting. If more seems needed,
   say so first.
2. **Generic only:** nothing channel-specific (names, colours, IDs, a channel's format) in the engine. Branding
   comes from themes and style packs.
3. **Fail loudly:** an external call that didn't succeed is an error, never a quiet success. In particular, a
   post or message that wasn't confirmed must throw (see `notify.tell()` and `viaNotify()`).
4. **Checkpoints stay honest:** every stage must be safe to re-run after a crash or on a fresh CI machine. Store
   what later stages need in job state (`job.set`). Never assume `work/` files survive between GitHub Actions runs.
5. **No double posts:** anything that publishes is idempotent: job state (`uplikaPosts`, one per platform) plus an `Idempotency-Key`.
6. **Secrets** only from the environment (`env(...)`), never in files, logs or Telegram messages.
7. **Every external service is optional.** A missing key switches off one feature and never crashes the run.
   Document it in the README's "Accounts and keys you need" table, `.env.example` and
   `deploy/github-actions/README.md`.
8. **Tests:** if you touch `approve.js`, `manage.js`, `uplika.js`, `publish.js`, `notify.js` or `brain.js`, add or update a
   test in `test/`. `npm run test:unit` and `npm test` must pass.
9. **Docs in the same change:**
   - a new message the bot sends goes in `docs/OPERATIONS.md`;
   - a new way to fail goes in `docs/TROUBLESHOOTING.md`;
   - a new stage or contract goes in `docs/ARCHITECTURE.md` / `docs/STYLES.md`;
   - a new setting goes in `config.example.yaml`;
   - and add a line to `CHANGELOG.md`.
10. **Everything drawn in code:** no bundled third-party images, clips, fonts, music or samples.
11. **Workflow files** (`.github/workflows/`) need a token with the `workflow` scope; some automated tools can't
    push them. Say so instead of skipping the change silently.

## Before you say "done"

- `npm run test:unit` passes, and `npm test` renders `work/test-spec-example/final.mp4`.
- The docs listed in rule 9 are updated.
- You state what you tested and what you couldn't test (for example "Uplika path tested against the fake server
  only").
