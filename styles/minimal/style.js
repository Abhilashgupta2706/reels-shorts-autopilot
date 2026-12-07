// The "minimal" style: a starter you can copy. Flat background, one big headline per beat,
// word-by-word captions with highlighted words, a progress bar and an end card.
// Contract (see docs/STYLES.md): segments(spec), check(spec), build(ctx).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const r2 = x => Math.round(x * 100) / 100;

// Narration in spoken order. Each segment becomes one scene.
export function segments(spec) {
  const segs = spec.beats.map((b, i) => ({ id: `beat${i}`, text: b.narration, beat: i }));
  if (spec.outro) segs.push({ id: 'outro', text: spec.outro, beat: spec.beats.length });
  return segs;
}

// Extra rules on top of schema.json.
export function check(spec) {
  const errors = [];
  spec.beats.forEach((b, i) => {
    if (b.headline.trim().toLowerCase() === b.narration.trim().toLowerCase()) errors.push(`beats[${i}].headline just repeats the narration`);
  });
  if (/\b(comment|dm)\b/i.test(spec.outro || '')) errors.push('outro must not ask viewers to comment a keyword or DM');
  return errors;
}

// Turn the spec + real word timings into a self-contained page that draws any frame.
export async function build({ spec, segs, words, captions, hl, theme, accent, job }) {
  const at = i => words[Math.min(Math.max(i, 0), words.length - 1)][0];
  const END_T = r2(words[words.length - 1][1] + 0.5);
  const DURATION = r2(END_T + 2.6);
  const beats = segs.map((s, k) => ({
    start: k === 0 ? 0 : r2(at(s.from)),
    end: k + 1 < segs.length ? r2(at(segs[k + 1].from)) : END_T,
    headline: s.beat < spec.beats.length ? spec.beats[s.beat].headline : (spec.outro_headline || 'Follow for more'),
    kicker: spec.beats[s.beat]?.kicker || '',
    index: s.beat,
  }));

  const cues = [{ t: 0.05, type: 'impact', gain: 0.3 }];
  beats.forEach((b, k) => { if (k) cues.push({ t: b.start, type: 'cut', gain: 0.4 }); cues.push({ t: r2(b.start + 0.15), type: 'pop', gain: 0.35 }); });
  cues.push({ t: END_T, type: 'impact', gain: 0.45 });

  const config = {
    DURATION, END_T, beats, total: spec.beats.length,
    words, captions: captions.captions, hl,
    theme: { name: theme.name || 'Channel', tagline: theme.tagline || '', colors: theme.colors || {} },
    accent,
  };
  const html = job.f('short.html');
  const tpl = fs.readFileSync(path.join(DIR, 'page.html'), 'utf8');
  fs.writeFileSync(html, tpl.replace('/*__CONFIG__*/', `const CFG = ${JSON.stringify(config)};`));
  return { html, DURATION, cues, sceneStarts: beats.slice(1).map(b => b.start) };
}
