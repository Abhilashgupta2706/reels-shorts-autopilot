// Style packs: everything about how a video LOOKS lives in a style folder, not in the engine.
//
//   styles/<name>/
//     style.json   { name, description, words: [min, max], cover_time, claude_note?, outputs? }
//     variants.json  optional: axes the engine rotates without repeating (see variants.js)
//     prompt.md    the brief every brain gets (placeholders like {{name}}, {{pillar}}, {{output}})
//     schema.json  JSON Schema for the style's spec (on top of the core fields in spec.js)
//     style.js     ES module: segments(spec), check?(spec), build(ctx)  (see docs/STYLES.md)
//     engine/      optional overrides of engine/ scripts (e.g. your own sfx_engine.py)
//     …            anything else the style needs (runtime page, fonts you own, helpers)
//
// `style:` in config.yaml points at the folder; it is looked up in your AGP_HOME first, then in this repo.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { findFile, readJSON } from './lib.js';

let cached = null;
export async function loadStyle(cfg) {
  const dir = findFile(cfg.style || 'styles/minimal');
  if (cached?.dir === dir) return cached;
  for (const f of ['style.json', 'prompt.md', 'style.js'])
    if (!fs.existsSync(path.join(dir, f))) throw new Error(`style ${dir} is missing ${f} (see docs/STYLES.md)`);
  const mod = await import(pathToFileURL(path.join(dir, 'style.js')).href);
  for (const fn of ['segments', 'build']) if (typeof mod[fn] !== 'function') throw new Error(`style.js must export ${fn}()`);
  cached = {
    dir, mod,
    meta: readJSON(path.join(dir, 'style.json'), {}),
    schema: readJSON(path.join(dir, 'schema.json'), null),
    variants: readJSON(path.join(dir, 'variants.json'), null),
    prompt: fs.readFileSync(path.join(dir, 'prompt.md'), 'utf8'),
  };
  return cached;
}
export function style() {
  if (!cached) throw new Error('style not loaded yet (call loadStyle first)');
  return cached;
}
