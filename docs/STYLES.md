# Style packs

The engine automates; a **style pack** decides how a video looks and how its script is shaped.
The repo ships one deliberately plain style, `styles/minimal`. Your own style belongs in your own
(private, if you like) folder, next to your config. See `AGP_HOME` in the README.

```
my-channel/styles/my-style/
  style.json    name, description, words: [min, max], cover_time, claude_note (optional)
  prompt.md     the brief every AI gets
  schema.json   JSON Schema for this style's spec (optional but recommended)
  style.js      segments(spec) · check(spec) · build(ctx)
  engine/       optional: your own versions of engine scripts (e.g. sfx_engine.py with your sound logo)
  …             your renderer page, helpers, anything else
```

Point `style:` in `config.yaml` at the folder. Paths are looked up in `AGP_HOME` first, then in this repo.

## `prompt.md`

Plain text with placeholders filled in for every video:

| Placeholder | Value |
|---|---|
| `{{name}}` `{{handle}}` `{{promise}}` `{{audience}}` `{{voice}}` | from `channel:` in the config / the theme |
| `{{slot}}` | posting time, e.g. `2026-12-08T18:00:00+05:30` |
| `{{pillar}}` `{{pillarName}}` `{{pillarWhy}}` | today's category and why it was picked |
| `{{avoid}}` `{{avoidPatterns}}` | titles and idea patterns not to repeat |
| `{{research}}` `{{extra}}` `{{output}}` | filled by the brain (web research hint, `claude_note`, where to write the answer) |
| `{{styleDir}}` | absolute path of the style folder |
| any text field of the theme | e.g. `{{tagline}}` |

The answer must be one JSON object (the **spec**). The engine always checks `title`, `pillar`, `description`,
`tags` (+ optional `pattern`, `hashtags`, `full_list`); everything else is yours, checked by `schema.json` and `check()`.

For Instagram (`publish.platforms` includes `instagram`), the spec may also carry
`"instagram": { "caption": "…", "hashtags": ["#…"] }`. Ask for it in `prompt.md` and allow it in `schema.json` if
you want captions written for Instagram (hook line first, no "subscribe", no links, ≤ 2,200 characters). Without
it, the caption is built from `title` + `description` + `full_list`, and the hashtags from `hashtags` + `tags`.

## `style.js`

```js
// Narration in spoken order. Text may carry caption marks: [accent] {gold} <idea> !bad! +good+
export function segments(spec) { return [{ id: 'beat0', text: '…' }, …]; }

// Extra rules beyond schema.json. Return a list of problems (empty = fine).
export function check(spec) { return []; }

// Optional: keep videos from looking alike. fingerprint(spec) returns a small JSON of how the video looked; the engine saves it on the
// ledger row (field fp). promptExtra({variant, history, track, idea, seed}) returns text added to the writer's prompt (history = the fp of the last 5
// videos of the same track, oldest first; idea = the topic label when one is already chosen, else empty; seed = a stable string of this video, for reproducible random choices); check(spec, ctx) gets the same list as ctx.history. Both are skipped if the style has no such export.
export function fingerprint(spec) { return null; }
export function promptExtra({ variant, history, track, idea, seed }) { return ''; }

// Build a self-contained HTML page that can draw any frame.
export async function build(ctx) {
  // ctx.spec, ctx.segs        the spec, and segments with .from (first word index) and .tokens
  // ctx.words                 [[start, end, word, captionIndex], …] real timings from the voice
  // ctx.captions, ctx.hl      caption phrases; { wordIndex: 'acc'|'gold'|'idea'|'bad'|'good' }
  // ctx.theme, ctx.themeFile  the theme JSON and its path
  // ctx.accent                this video's accent colour name (rotated by the engine)
  // ctx.useCustom             false when a Claude-written custom scene failed and must be skipped
  // ctx.job.f(name)           path inside this video's work folder · ctx.job.note(msg)
  // ctx.engine.must/sh/run    helpers to run commands / engine scripts
  return { html, DURATION, cues, sceneStarts, custom: false, files: [] };
  // optional, for long videos: chapters: [{ t: 0, title: 'Intro' }, { t: 62.4, title: '…' }], thumbnail: true
}
```

**The page contract.** `html` must contain `<canvas id="c" width="1080" height="1920">` and set:
`window.DURATION` (seconds), `window.renderFrame(t)` (draw the frame at time `t`, deterministic: same `t`,
same picture), and `window.rendererReady` (a Promise that resolves when fonts and assets are loaded).
The engine opens the page with `?capture=1`, calls `renderFrame` for every frame and encodes the result.

**Optional: own cover.** `build()` may return `cover: true`: the engine then runs `render_frames.py <page> --thumb cover.png` and uses that image
(the video's size) as `cover.png` instead of the frame at `cover_time`. If drawing fails, the frame is used.

**Optional: chapters and thumbnail (long videos).** `build()` may also return `chapters: [{ t, title }]` (seconds from the start): the YouTube
description gets a `Chapters:` list (first at 0:00, at least three, each at least 10 s apart: shorter ones are dropped). And `thumbnail: true`: the page
must then define `window.renderThumb()` that draws the thumbnail on the canvas and returns `canvas.toDataURL('image/png')` (1920x1080 is fine, the engine
scales it to 1280x720 JPEG, under 2 MB). `render_frames.py <page> --thumb out.png` is what the engine runs. The thumbnail is sent on Telegram, kept in
`state/thumbnails/`, and the comments job sets it on the video once it is live (`thumbnails.set`; needs the YouTube OAuth token and, on YouTube's side,
a verified channel). A page without `renderThumb()` and `thumbnail: true` is an error.

**Long renders** (over 3,000 frames) are rendered and encoded in chunks (see docs/TRACKS.md); an `engine/encode_video.sh` override of your own must accept
`<frames_dir> <out.mp4> [fps] [start_number] [frame_count]`.

**Cues** feed `engine/sfx_engine.py`: `[{ "t": 3.2, "type": "pop", "gain": 0.4 }, …]`; see the cue list at
the top of that file. **sceneStarts** let the background beat land its downbeats on your cuts.

## Variants: rotate the look without repeating

A style that wants its videos to vary (format, hook type, skin, ending …) ships `variants.json`. The **engine picks**, not the AI,
so the choice follows the history instead of the model's habits. The style gives the values their meaning.

```json
{
  "axes": {
    "format": { "avoidLast": 2, "values": { "countdown": { "weight": 3, "brief": "an N-things countdown" }, "myth": { "brief": "Not X, not Y, Z" } } },
    "skin":   { "values": ["grid", "dots", "plain"] },
    "ending": { "per": "platform", "values": { "save-send": { "platforms": ["instagram"] }, "linked-video": { "platforms": ["youtube"] } } }
  },
  "rules": [ { "when": { "format": "myth" }, "forbid": { "hook": ["number-gap"] } } ],
  "pairs": ["format", "skin"], "pairWindow": 10
}
```

- Axes are picked **in order**; a rule only constrains axes that come after the one it names.
- A value is not reused within the last `avoidLast` videos (default 2). If that leaves nothing, the rule is relaxed rather than failing.
  **Weights only matter when `avoidLast` is smaller than the number of values minus one**: with 3 values and `avoidLast: 2` exactly one value is
  allowed each day, so the order just cycles.
- Among the allowed values, the pick is weighted by `weight` and by how long ago the value was last used.
- `pairs` / `pairWindow`: the same combination (here format + skin) is redrawn if it appeared in the last N videos.
- `"per": "platform"` picks a value for each platform; `platforms` on a value limits where it can be used.
- The pick uses the date as its seed, is saved in job state (`variant`) and in the ledger row, and is the same on a retry.

The style receives it as `ctx.variant` in `build()`, as `ctx.variant` in `check(spec, ctx)`, and in `prompt.md` as `{{variant}}`,
`{{variant_<axis>}}`, `{{variant_<axis>_<platform>}}` and `{{variant_<axis>_brief}}` (the `brief` text of the chosen value).
Test one render with a chosen value: `node src/run.js produce spec.json --voice=test --variant=format:myth,skin:dots`.

## One video per platform

`style.json` may list `"outputs": ["youtube", "instagram"]`. For every platform in that list that is also in `publish.platforms`, the engine
runs voice, build, render, audio and QC separately, in `work/<date>/<platform>/`:

- `segments(spec, platform)` and `check(spec, ctx)` may differ per platform (for example the outro); each platform's word count is checked.
- `build(ctx)` gets `ctx.platform` so the page can use that platform's safe areas and end card.
- Each Uplika post uploads and uses its own `final.mp4`; the Instagram cover comes from the Instagram output's `cover.png`. A published platform that
  the style has no output for uses the first output.
- Telegram sends the cover, the details, the other platforms' videos (no buttons), then the first platform's video with 🗑 / ⏩.
- `spec.json` and `scene.custom.js` (written by the AI) are shared by all platforms. A style with outputs should either ignore a custom scene
  or make it respect `ctx.platform`.
- Piper speaks identical sentences once per day and reuses them for the other platform.
- Cost: one extra render, mix and QC per platform (about 3 minutes for a 65 s video with a heavy 3D style on a GitHub runner, under a minute for the minimal style) and, if `review.enabled`, one
  review call per platform. No extra script is written: put the per-platform lines in the same spec.

A style without `outputs` makes one `final.mp4` for every platform, exactly as before.

## Tips

- Copy `styles/minimal` to start; it's about 150 lines.
- Open your built `short.html` in a browser: without `?capture=1` it plays in a loop.
- Something should move every second or QC will flag "no motion".
- Keep everything drawn in code, or ship assets you own. The engine never downloads media.
