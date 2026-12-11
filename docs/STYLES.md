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
}
```

**The page contract.** `html` must contain `<canvas id="c" width="1080" height="1920">` and set:
`window.DURATION` (seconds), `window.renderFrame(t)` (draw the frame at time `t`, deterministic: same `t`,
same picture), and `window.rendererReady` (a Promise that resolves when fonts and assets are loaded).
The engine opens the page with `?capture=1`, calls `renderFrame` for every frame and encodes the result.

**Cues** feed `engine/sfx_engine.py`: `[{ "t": 3.2, "type": "pop", "gain": 0.4 }, …]`; see the cue list at
the top of that file. **sceneStarts** let the background beat land its downbeats on your cuts.

## Tips

- Copy `styles/minimal` to start; it's about 150 lines.
- Open your built `short.html` in a browser: without `?capture=1` it plays in a loop.
- Something should move every second or QC will flag "no motion".
- Keep everything drawn in code, or ship assets you own. The engine never downloads media.
