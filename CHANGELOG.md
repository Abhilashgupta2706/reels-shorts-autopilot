# Changelog

## 0.1.0 (unreleased)

- Review contact sheet: a frame that would fall inside a page turn or camera move is taken from the nearest calm moment (within 0.8 s). Such stills looked blank or cut off and held good videos. The opening frame never moves

- Encoder: always write limited (tv) range. FFmpeg 7+ kept the JPEG frames' full range, so on a newer CI image a dark background failed QC as "black bars"

- Stock: a search-autocomplete topic no longer makes the stock be skipped (it did, so a day with no working AI produced nothing although ready specs were waiting), and the stock is now the last resort for a requested topic when every brain fails. A refused Gemini/Ollama spec now logs why

- Tracks: `resume_on: "YYYY-MM-DD"` keeps a track idle until that day (channel time zone) and then it starts by itself, no config change needed (`notYet` / `queuedFull` in `src/slots.js`; the daily job and `idle` both honour it; unit-tested with a mocked clock around local midnight)

- `claude -p` gets the prompt on stdin instead of as an argument (a long prompt as an argument fails with ENAMETOOLONG on Windows, about 32 KB; tested with a fake `claude` and a 96 KB prompt)

- Spec rewrites: when a style's build stage rejects an AI-written spec (an Error carrying `specFeedback`, e.g. a render preflight: overlaps, empty stage, pacing), the job goes back to the spec stage and the writer (claude_code / gemini / ollama) gets the findings and writes the spec again, up to `run.max_spec_rewrites` (default 2) times; before this the same build failed three times in a row and the day was lost. Specs pasted, queued or put in the inbox are never rewritten (`src/rewrite.js`, `test/rewrite.test.mjs`)

- Telegram commands waiting together are applied deletes first (a delete beats a delay for the same ID, a delay for a post deleted in the same batch is dropped); a delete/delay for an already-deleted ID says so in one line instead of listing IDs; deleting a post Uplika no longer has (404) marks it deleted and says so instead of failing

- Telegram shortcuts keyboard (`shortcuts()` in manage.js): `delete <ID>` / `delay <ID> 1` / `list` buttons per upcoming post that send the command as the owner's own message, so a tap is visibly received before the next run answers it. Rebuilt after each schedule, delete and `list`

- Telegram 🗑 / ⏩ act by a short unique ID per scheduled post (`codeOf`, stored as `code` in the ledger, shown in every message about the post, `list` command and `node src/run.js list` with an Uplika existence check). Buttons carry the ID; typed `delete <ID>` / `delay <ID> N` need it; a bare `delete`, an unknown ID or an old job-name button is refused with the list of IDs. Fixes a real mix-up: job names are reused when a video is re-made and a bare `delete` hit "the next upcoming post", so a typed delete removed a different video than the one tapped. The manage step now logs the updates it receives and how it reads each

- `demand:` grouping and search: comment labels are grouped by meaning by the AI (labels only, never raw comments; word-overlap fallback with plurals folded) so differently worded requests count together, and the search step now reads autocomplete from YouTube, Google, Bing and DuckDuckGo (`search_engines`) and ranks phrases several engines agree on. With no comment or search topic, the writer is asked for the topic with the biggest proven audience. A one-word topic only matches the same word

- Audience-driven topics (`demand:` in config, off by default, `docs/DEMAND.md`): when you gave no idea, the topic can come from viewer comments (YouTube; an AI turns them into short labels, a topic needs `min_askers` different people, the script may open with "you asked about …") or else from YouTube search autocomplete filtered to your categories. Capped at `max_per_week` and one a day; comments are never shown to the writer, only a checked label; already-covered topics are skipped; Instagram Reels' comments can be read too (`demand.instagram_comments`, Uplika `GET /posts/{id}/replies`); the owner is told on Telegram which topic was chosen and why

- Long videos (`kind: long` tracks): rendered at 1920x1080 end to end. A video over 3,000 frames (about 100 s) is rendered and encoded in chunks of 1,800 frames: each chunk becomes a small segment mp4 and its JPEG frames are deleted at once (a 10 min video is 18,000 frames, several GB), and the segments are joined without re-encoding; a finished segment is skipped on a re-run. `encode_video.sh` takes an optional start frame and frame count for this. Shorts and Reels (under 3,000 frames) render exactly as before
- A style can draw its own thumbnail: `build()` returns `thumbnail: true` and its page exposes `window.renderThumb()`; the engine makes `thumbnail.jpg` (1280x720, under 2 MB) with `render_frames.py <page> --thumb out.png`, sends it on Telegram instead of the cover, keeps a copy in `state/thumbnails/` and the comments job sets it on the video (`thumbnails.set`) once it is live. If YouTube refuses (custom thumbnails need a verified channel) the run notes it and you set the image by hand
- A style can return `chapters: [{ t, title }]` from `build()`: the YouTube description gets a `Chapters:` list (first at 0:00, at least three, each at least 10 s; shorter ones are dropped)

- Word timings (piper/kokoro): inside each sentence the words are now timed against the real audio, not just by length: the speech start and end come from the leading/trailing silence, and a word ending in , ; : is matched to the actual pause in the sentence (`src/align.js`, `ffmpeg silencedetect`), so word-by-word captions no longer drift across a pause. Still an estimate (the voices give no timestamps), typically within about 0.1 s
- `node src/run.js produce <spec> --track=<name>` renders with that track's style, theme and platforms (the daily job already did)
- Uplika: the idempotency key now includes a hash of the video and text, and a 422 `idempotency_key_reused` is retried once with a fresh key, so a re-made video for the same day and slot is scheduled instead of failing; Telegram sends retry twice on a dropped connection
- QC: a render whose picture does not fill the frame (black bars baked in, e.g. a square video padded to 9:16) now fails; the size already had to match the track (`kind: short` 1080x1920, `kind: long` 1920x1080)
- Kokoro voice (`voice.order: [kokoro, …]`, `voice.kokoro.voice/speed/sentence_gap`): free, local, Apache-2.0, far more natural than Piper; sentence gaps depend on the punctuation. Piper and Kokoro share one per-sentence method (cache, word timings). `deploy/setup.sh` and the Actions template install it
- Humanization: `skills/humanization/` (an Agent Skill: patterns, writing for the ear, a tell counter) is bundled; the brain prompt gets its spoken-writing rules and a script with more than `brain.humanize.max_tells` (default 2) machine-writing tells is sent back for a rewrite. `brain.humanize: false` turns it off

- Tracks: a track pauses while `max_queued` (default `posts_per_day + 1`) of its posts are already scheduled, so a track with fewer slots than days doesn't queue for ever; `node src/run.js idle` (exit 0 = nothing to do) and the Actions workflow gate use it, because track jobs are named `<date>-<track>-<n>`

- Tracks: switching to `tracks:` mid-day continues today's existing single-video job as the first track's first post instead of starting a second one

- Tracks (`tracks:` in config, docs/TRACKS.md): separate streams such as Shorts, Reels and long videos, each with its own schedule (a time or a list of times per weekday), `posts_per_day`, platforms and optionally style, theme and channel wording. Jobs are named `<date>-<track>-<n>`; slots, category rotation and variants follow each track's own history; 🗑 / ⏩ act per post. `kind: long` sets landscape size, length limits and no `#shorts` (QC, upload size, description). Without `tracks:` nothing changes

- Variants: a style can ship `variants.json` (axes such as format, hook, skin, ending, each with values, weights and rules). The engine picks one value per axis for each video from the ledger history, never repeating within `avoidLast` videos, honouring rules and not repeating a combination within `pairWindow`; the pick is deterministic per date, saved in job state and the ledger, and reaches the prompt (`{{variant_format}}`, `{{variant_format_brief}}` …), `check(spec, ctx)` and `build(ctx)` (`ctx.variant`). `produce --variant=format:myth` forces values for a test render
- Per-platform outputs: `style.json` `outputs: ["youtube", "instagram"]` makes one voice/build/render/mix/QC per published platform (`work/<date>/<platform>/`); `segments(spec, platform)` and `build(ctx.platform)` let a style change the outro, layout and end card per platform; each post uploads its own file; Telegram sends the other platforms' videos too. A style without `outputs` behaves as before. Identical Piper sentences are spoken once and reused

- Starter style `minimal` asks for an optional Instagram caption + hashtags
- Renamed from shorts-autopilot to reels-shorts-autopilot (it posts Instagram Reels too). Old GitHub links redirect; systemd units are now `reels-shorts-autopilot-*`
- Daily loop with checkpoints: slot → analysis → spec → voice → build → render → audio → QC → review → approve → publish → post
- Brain chain: Claude Code (waits for usage resets and resumes the same session), Gemini free tier, Ollama, manual + backup queue
- Style packs: the engine has no look of its own; `styles/minimal` ships as a starter (docs/STYLES.md)
- Engine: frame capture of any canvas page, caption alignment, synthesized SFX and original beat, mix, metadata
- Voices: Piper (local), Edge (optional), placeholder test voice
- Publishing: Uplika REST API with an API key, YouTube Data API (audited projects only), Telegram hand-off (fails loudly if not delivered)
- Approval: the video arrives on Telegram with ✅ Schedule / ⏭ Skip (or reply yes/no); on timeout it publishes or skips, as configured.
  `approval.enabled: false` schedules without asking
- After scheduling: `✅ Scheduled` message with 🗑 Delete / ⏩ +1 / +2 days (or reply `delete`, `delay N`); posts wait in
  Uplika (`scheduledAt`) so they can be deleted or moved before anything reaches YouTube
- Actions workflow gate runs the job when Telegram has new input, even after the day's video is done
- After scheduling, Telegram gets the thumbnail, the YouTube details (title, description, tags) and the video with the 🗑 / ⏩ buttons
  (contact sheet only as a fallback); review notes are text only; long messages with a file are no longer sent twice
- `run.start_after` (default 06:00): a delayed scheduled run on Actions won't start a new day's video at night
- Actions schedule moved off :00 (GitHub drops many runs there) with extra morning check-ins
- Instagram Reels: `publish.platforms: [youtube]`, `[instagram]` or both. Same video and time; Reels get their own caption
  (`spec.instagram.caption` or built from the spec), the cover image and hashtags in the first comment. 🗑 / ⏩ act on every platform
- Your idea first: send the bot `idea: <topic>`, or use `inbox/next.txt`, `inbox/<date>.txt` or a full `inbox/<date>.json`
- Comments job: playlists, drafted or automatic answers to questions
- Unit tests (`npm run test:unit`) with fake Telegram + Uplika servers
- Docs: OPERATIONS.md (a normal day, every bot message, taking control) and TROUBLESHOOTING.md
