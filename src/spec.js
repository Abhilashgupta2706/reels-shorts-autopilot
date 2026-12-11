// The spec: the ONE JSON a brain (Claude, Gemini, a local model, you) produces for a video.
// Core fields are checked here; everything else belongs to the style pack (its schema.json + check()).
import Ajv from 'ajv';
import { tells } from './humanize.js';

const CORE = {
  type: 'object',
  required: ['title', 'pillar', 'description', 'tags'],
  properties: {
    title: { type: 'string', minLength: 10, maxLength: 100 },
    pillar: { type: 'integer', minimum: 1, maximum: 9 },
    pattern: { type: 'string' },
    description: { type: 'string', minLength: 40, maxLength: 4500 },
    full_list: { type: 'string', maxLength: 3000 },
    tags: { type: 'array', minItems: 3, maxItems: 15, items: { type: 'string', maxLength: 40 } },
    hashtags: { type: 'array', maxItems: 4, items: { type: 'string', pattern: '^#' } },
  },
};
const ajv = new Ajv({ allErrors: true, strict: false });
const coreValidate = ajv.compile(CORE);
const styleValidators = new Map();

// Caption marks (same rules as engine/mark_keywords.py): a mark opens at the start of a token and closes at its end.
// [word] accent · {word} gold · <word> idea · !word! bad · +word+ good
const PAIRS = { '[': ']', '{': '}', '<': '>', '!': '!', '+': '+' };
export function stripMarks(text) {
  let close = null;
  return text.split(/\s+/).filter(Boolean).map(tok => {
    let core = tok;
    if (!close && PAIRS[core[0]]) { close = PAIRS[core[0]]; core = core.slice(1); }
    if (close) {
      const m = core.match(new RegExp(`\\${close}([^\\w]*)$`));
      if (m) { core = core.slice(0, m.index) + m[1]; close = null; }
    }
    return core;
  }).join(' ');
}
export const wordCount = t => stripMarks(t).split(/\s+/).filter(Boolean).length;

// Narration segments in spoken order, with token offsets (one token = one caption word).
// `platform` is only set for styles with per-platform outputs; segments(spec, platform) may then differ (e.g. the outro).
export function scriptOf(spec, style, platform) {
  const segs = style.mod.segments(spec, platform).filter(s => s.text && s.text.trim()).map(s => ({ ...s, text: s.text.trim() }));
  let idx = 0;
  for (const s of segs) { s.from = idx; s.tokens = stripMarks(s.text).split(' ').filter(Boolean); idx += s.tokens.length; }
  return { marked: segs.map(s => s.text).join(' '), segs, tokens: idx };
}

const HYPE = /game[- ]changer|revolutionary|fast-paced world|unlock the power|\bdelve\b/i;
// ctx (optional): { variant, platforms, humanize } of today's job, handed to the style's check(spec, ctx).
// ctx.humanize = { max_tells } turns on the spoken-script check of skills/humanization (a cluster of machine-writing habits sends the script back).
export function check(spec, style, ctx = {}) {
  const errors = [];
  if (!spec || typeof spec !== 'object') return { ok: false, errors: ['spec is not a JSON object'] };
  if (!coreValidate(spec)) errors.push(...coreValidate.errors.map(e => `${e.instancePath || '(root)'} ${e.message}`));
  if (style.schema) {
    let v = styleValidators.get(style.dir);
    if (!v) { v = ajv.compile(style.schema); styleValidators.set(style.dir, v); }
    if (!v(spec)) errors.push(...v.errors.map(e => `${e.instancePath || '(root)'} ${e.message}`));
  }
  if (errors.length) return { ok: false, errors };
  try { errors.push(...(style.mod.check?.(spec, ctx) || [])); } catch (e) { errors.push(`style check failed: ${e.message}`); }
  const [lo, hi] = style.meta.words || [90, 200], pfs = ctx.platforms?.length ? ctx.platforms : [undefined];
  let wc = 0;
  for (const pf of pfs) {
    const script = scriptOf(spec, style, pf).marked, n = wordCount(script), tag = pf && pfs.length > 1 ? ` (${pf})` : '';
    if (!wc) wc = n;
    if (n < lo || n > hi) errors.push(`narration${tag} is ${n} words; this style wants ${lo}-${hi}`);
    if (HYPE.test(script)) errors.push(`narration${tag} uses banned hype words`);
    if (ctx.humanize && !pf?.skipTells) {
      const t = tells(stripMarks(script));
      if (t && t.hits > (ctx.humanize.max_tells ?? 2)) errors.push(`narration${tag} sounds machine-written (${t.hits} tells: ${t.found.slice(0, 5).join('; ')}). Rewrite those lines the way a person would say them: say the plain fact, no contrast frames, no stock phrases, no hype`);
    }
  }
  if (/[<>]/.test(spec.title)) errors.push('title cannot contain < or >');
  return { ok: errors.length === 0, errors, words: wc };
}

// YouTube chapters for a long video's description: [{ t: seconds, title }] -> "0:00 Intro\n1:12 ...". YouTube only makes chapters when the first
// is at 0:00, there are at least three, and each lasts at least 10 s: so the first is moved to 0:00 and a chapter too close to the one before is dropped.
export function chapterList(chapters) {
  if (!Array.isArray(chapters)) return '';
  const out = [];
  for (const c of [...chapters].sort((a, b) => a.t - b.t)) {
    const t = out.length ? Math.floor(c.t) : 0, title = String(c.title || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!title || (out.length && t - out[out.length - 1].t < 10)) continue;
    out.push({ t, title });
  }
  if (out.length < 3) return '';
  const fmt = t => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60, ss = String(s).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`; };
  return out.map(c => `${fmt(c.t)} ${c.title}`).join('\n');
}

export function fullDescription(spec, extra = {}) {
  const shorts = extra.shorts !== false;     // long videos don't get #shorts
  const tags = (spec.hashtags?.length ? spec.hashtags : shorts ? ['#shorts'] : []).join(' ');
  let d = spec.description.trim();
  if (spec.full_list) d += `\n\n${spec.full_list.trim()}`;
  const chap = chapterList(extra.chapters);
  if (chap) d += `\n\nChapters:\n${chap}`;
  if (extra.related) d += `\n\nRelated: ${extra.related.title} → ${extra.related.url}`;
  return `${d}\n\n${!shorts || tags.includes('#shorts') ? tags : tags + ' #shorts'}`.trimEnd();
}

// Instagram Reel text. A style may give spec.instagram = { caption, hashtags }; otherwise it's built from the spec.
// Caption ≤ 2,200 characters (Instagram's limit); hashtags go in the first comment so the caption stays clean.
export function instagramCaption(spec) {
  const own = spec.instagram?.caption?.trim();
  let c = own || [spec.title, spec.description?.trim(), spec.full_list?.trim()].filter(Boolean).join('\n\n');
  if (c.length > 2200) c = c.slice(0, 2190).replace(/\s+\S*$/, '') + ' …';
  return c;
}
export function instagramHashtags(spec, max = 15) {
  const raw = spec.instagram?.hashtags?.length ? spec.instagram.hashtags
    : [...(spec.hashtags || []).filter(h => !/^#shorts$/i.test(h)), ...(spec.tags || []), 'reels'];
  const seen = new Set(), out = [];
  for (const r of raw) {
    const h = '#' + String(r).replace(/^#/, '').replace(/[^\p{L}\p{N}_]/gu, '');
    if (h.length > 1 && !seen.has(h.toLowerCase())) { seen.add(h.toLowerCase()); out.push(h); }
  }
  return out.slice(0, max).join(' ');
}
