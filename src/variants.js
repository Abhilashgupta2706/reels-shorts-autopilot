// Variants: a style can ask the engine to pick, for each video, one value per "axis" (format, hook, skin, ending …)
// without repeating itself. The engine knows nothing about what the values mean: the style gives them meaning
// (prompt text, scene code, colours). The pick is made by code from the ledger history, not by the AI, and is
// saved in job state, so a retry on a fresh CI machine gets the same answer.
//
// <style>/variants.json
//   {
//     "axes": {                                   // picked in this order; later axes can be constrained by earlier ones
//       "format": { "avoidLast": 2, "values": { "countdown": { "weight": 3, "brief": "text for {{variant_format_brief}}" }, "myth": {} } },
//       "skin":   { "values": ["grid", "dots", "scan"] },                       // array = all weight 1
//       "ending": { "per": "platform", "values": { "save-send": { "platforms": ["instagram"] }, "linked-video": { "platforms": ["youtube"] } } }
//     },
//     "rules": [ { "when": { "format": "myth" }, "forbid": { "hook": ["number-gap"] } } ],
//     "pairs": ["format", "skin"],               // this combination is not repeated within …
//     "pairWindow": 10                           // … the last 10 videos
//   }
import crypto from 'node:crypto';

const norm = vals => (Array.isArray(vals) ? Object.fromEntries(vals.map(v => [v, {}])) : vals || {});

// small deterministic generator: the same seed text always gives the same sequence
function rng(seed) {
  let a = crypto.createHash('sha256').update(seed).digest().readUInt32LE(0);
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const used = (history, axis, platform) => history.map(r => {
  const v = r?.variant?.[axis];
  return platform && v && typeof v === 'object' ? v[platform] : v;
});

function chooseOne({ axis, def, history, platform, picked, rules, rand, relax }) {
  const all = Object.entries(norm(def.values)).filter(([, o]) => !platform || !o.platforms || o.platforms.includes(platform)).map(([k, o]) => [k, o]);
  if (!all.length) throw new Error(`variants: axis "${axis}" has no value${platform ? ` for ${platform}` : ''}`);
  const past = used(history, axis, platform);
  const K = Math.min(def.avoidLast ?? 2, all.length - 1);
  const banned = new Set();
  if (relax < 2) for (const r of rules) {
    if (!Object.entries(r.when || {}).every(([a, v]) => picked[a] === v)) continue;
    for (const v of r.forbid?.[axis] || []) banned.add(v);
  }
  let pool = all.filter(([k]) => !banned.has(k));
  if (relax < 1) { const recent = new Set(past.slice(Math.max(0, past.length - K)).filter(Boolean)); const f = pool.filter(([k]) => !recent.has(k)); if (f.length) pool = f; }
  if (!pool.length) pool = all;
  const since = k => { const i = past.lastIndexOf(k); return i < 0 ? 20 : Math.min(20, past.length - 1 - i); };   // videos since last use, 20 = never
  const score = pool.map(([k, o]) => (o.weight ?? 1) * (1 + since(k) / 10));
  let x = rand() * score.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { x -= score[i]; if (x <= 0) return pool[i][0]; }
  return pool[pool.length - 1][0];
}

// pickVariant(def, history, { seed, platforms }) → { format: 'myth', skin: 'dots', ending: { youtube: 'linked-video', instagram: 'save-send' } }
// `history` is the ledger rows (oldest first); each may carry a `variant`.
export function pickVariant(def, history, { seed, platforms = [] } = {}) {
  if (!def?.axes) return null;
  const rules = def.rules || [], pairs = def.pairs || [], win = def.pairWindow ?? 10;
  const recentPairs = new Set(history.slice(-win).filter(r => r.variant).map(r => pairs.map(a => JSON.stringify(r.variant[a] ?? null)).join('|')));
  let out;
  for (let salt = 0; salt < 8; salt++) {
    const rand = rng(`${seed}#${salt}`), relax = salt >= 6 ? 1 : 0;   // as a last resort, allow a repeat of a recent value
    out = {};
    for (const [axis, d] of Object.entries(def.axes)) {
      const args = { axis, def: d, history, picked: out, rules, rand, relax };
      out[axis] = d.per === 'platform' ? Object.fromEntries(platforms.map(pf => [pf, chooseOne({ ...args, platform: pf })])) : chooseOne(args);
    }
    if (!pairs.length || !recentPairs.has(pairs.map(a => JSON.stringify(out[a] ?? null)).join('|'))) break;
  }
  return out;
}

// Text for prompt.md: {{variant}} (one line), {{variant_<axis>}}, {{variant_<axis>_<platform>}} and {{variant_<axis>_brief}}
// (the `brief` of the chosen value, for axes that are not per platform).
export function variantFill(def, variant) {
  const f = { variant: '' };
  if (!variant) return f;
  const parts = [];
  for (const [axis, v] of Object.entries(variant)) {
    if (v && typeof v === 'object') {
      for (const [pf, x] of Object.entries(v)) { f[`variant_${axis}_${pf}`] = x; f[`variant_${axis}_${pf}_brief`] = norm(def?.axes?.[axis]?.values)[x]?.brief || ''; }
      parts.push(`${axis}: ${Object.entries(v).map(([pf, x]) => `${pf}=${x}`).join(', ')}`);
    } else { f[`variant_${axis}`] = v; f[`variant_${axis}_brief`] = norm(def?.axes?.[axis]?.values)[v]?.brief || ''; parts.push(`${axis}: ${v}`); }
  }
  f.variant = parts.join('; ');
  return f;
}
