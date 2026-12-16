# Tracks: Reels, Shorts, long videos, or any mix

The engine does the automation. **What** gets made (topics, hooks, ideas, brand, look, voice, posting times) comes from *your* config and
style pack, which can live in your own private repo (`AGP_HOME`). Nothing about a channel is built into the engine, and nobody else's
settings or ideas are visible to you.

A **track** is one stream of videos with its own schedule, platforms and style. Without `tracks:` you get the classic setup: one
video a day to `publish.platforms`. With `tracks:`, pick the combination you want:

| You want | `tracks:` |
|---|---|
| Shorts only | one track, `platforms: [youtube]` |
| Reels only | one track, `platforms: [instagram]` |
| The same video as Short and Reel | no tracks, `publish.platforms: [youtube, instagram]` (optionally a style with `outputs`, see STYLES.md) |
| Shorts and Reels as separate streams | two tracks (below): different times, different number of posts a day, different content |
| Shorts + long videos | a `short` track and a `kind: long` track |
| All three | three tracks |

```yaml
tracks:
  shorts:
    platforms: [youtube]
    posts_per_day: 1
    # style, theme, schedule, channel: all optional; missing ones fall back to the top-level settings
  reels:
    platforms: [instagram]
    posts_per_day: 2
    # max_queued: 3                # optional: how many future posts may be scheduled before it pauses
    # resume_on: "2027-01-01"       # optional: do nothing before this day (quoted YYYY-MM-DD, channel time zone), start by itself on it
    style: styles/reels           # its own style pack: hooks, formats, prompt, look
    schedule: { mon: ["12:15", "20:30"], tue: ["12:15", "20:30"] }   # a time or a list of times per weekday
    channel: { promise: "one tech idea in 40 seconds" }              # overrides channel wording for this track
  deep-dives:
    kind: long                    # landscape 1920x1080, 2-60 min, no #shorts
    platforms: [youtube]
    posts_per_day: 1
    schedule: { sun: "10:00" }
    video: { max_seconds: 1800 }  # optional: width, height, min_seconds, max_seconds, warn_over_seconds, shorts_tag
```

## How it runs

- Each run goes through the tracks in order. A track's posts are made one after the other (`<date>-<track>-1`, `-2` …); a track that is waiting
  (usage limit, your answer on Telegram) doesn't hold up the others.
- Each post gets the **next free slot of its own track's schedule** (at least `run.lead_hours` ahead). `posts_per_day` limits how many are
  *started* per day; `schedule` says when they go out.
- **Rotation is per track.** The category rotation and the style's `variants.json` look at that track's own history, so a Reel is not
  forced to differ from yesterday's Short, only from the last Reels. Topics are avoided across all tracks, so the same title is not made twice.
- `resume_on: "YYYY-MM-DD"` keeps a track idle until that day in the channel's time zone and then lets it run by itself (the daily job and `idle` both honour it), e.g. while CI minutes are used up until the first of the month. Always quote the date.
- A track doesn't run ahead of its schedule: it makes a new video only while fewer than `max_queued` of its posts are scheduled for the future
  (default `posts_per_day + 1`). Without this, a track with fewer slots than days (a weekday left out of its schedule) would queue further
  and further ahead until no slot is free.
- `node src/run.js idle` exits 0 when a run would do nothing (every job of today finished, failed or waiting, and no track needs a new
  one). The GitHub Actions workflow uses it to skip its long setup on a check-in with nothing to do.
- Everything keyed by a post (🗑 / ⏩ buttons, `delete`, `delay N`, the ledger) works **per post**: deleting one Reel leaves the Short alone.
- Ledger rows from before you added tracks count as the first track's, and a job already started today under the old single-video name carries on as the first track's first post (so switching mid-day doesn't make a second video).
- A track that doesn't post to YouTube skips the YouTube channel stats.
- Inbox files are per post: `inbox/<date>-<track>-<n>.json` (or `.txt` with an idea).

## What stays private

Your tracks, times, styles, prompts, hooks, pillars and ideas live in your own `config.yaml` and style packs. The public repo has none of
them, and a different channel using the same engine sees none of yours.

## Costs

Every post is a full run: one AI script, voice, render, mix and QC (about 5 minutes on a GitHub runner for a 65 s video with a heavy 3D
style). Two tracks with three posts a day is about three times the compute of one video a day. Long videos render roughly in proportion to
their length (frames), so they need a longer job timeout.

## Long videos

A long-video style (landscape page, chapters, a longer prompt) is something you write in your style pack. The engine sizes, checks and
publishes the file (QC dimensions and length, no `#shorts`) and does the heavy parts for it:

- **Chunked render.** A video over 3,000 frames (about 100 s) is rendered in chunks of 1,800 frames; each chunk is encoded to a segment mp4 and its
  JPEG frames are deleted, then the segments are joined without re-encoding. Disk stays small (an 18,000-frame, 10 min video would otherwise leave
  several GB of JPEGs) and a crash resumes at the chunk it stopped in. Measured on a 4-core machine: about 32 frames/s at 1920x1080 with a canvas
  page, so a 10 min video renders in about 10 minutes; a 2-core GitHub runner is roughly half as fast.
- **Chapters.** `build()` may return `chapters: [{ t, title }]` (seconds); the description gets a `Chapters:` list YouTube turns into chapters.
- **Thumbnail.** `build()` may return `thumbnail: true`; the page then exposes `window.renderThumb()` (returns a PNG data URL). See docs/STYLES.md.
- **Telegram** cannot take a video over 50 MB: a long video's contact sheet comes instead, then the thumbnail.
- Plan the job timeout: the Actions template gives a run 120 minutes; a 10 min video needs about 40-60 including the script, voice and QC.
