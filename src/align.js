// Word times inside one spoken sentence (no timestamps from the voice, so this is an estimate, anchored on the audio itself):
//  - speech starts where the leading silence ends and stops where the trailing silence starts (not a fixed margin);
//  - a clause break (a word ending in , ; :) is matched to a real pause found inside the sentence's audio, so the words
//    before and after it are timed against the actual gap instead of drifting across it;
//  - inside each stretch, words share the time by length.
// sil = [{ start, end }] silences in the sentence wav, from `ffmpeg silencedetect`.
export function alignWords(toks, dur, sil = [], { minPause = 0.07 } = {}) {
  const lead = sil.find(s => s.start <= 0.02), tail = sil.find(s => s.end >= dur - 0.02 && s !== lead);
  const t0 = lead ? Math.min(lead.end, dur * 0.4) : 0.04, t1 = Math.max(t0 + 0.2, tail ? tail.start : dur - 0.06);
  const inner = sil.filter(s => s !== lead && s !== tail && s.start > t0 + 0.12 && s.end < t1 - 0.12 && s.end - s.start >= minPause);
  const brk = toks.map((w, i) => i < toks.length - 1 && /[,;:]["')\]]*$/.test(w) ? i : -1).filter(i => i >= 0);
  // pick the longest `brk.length` pauses, back in time order, and pair them with the breaks in order
  const pick = inner.slice().sort((a, b) => (b.end - b.start) - (a.end - a.start)).slice(0, brk.length).sort((a, b) => a.start - b.start);
  const anchors = brk.length && pick.length ? brk.slice(0, pick.length).map((i, k) => ({ after: i, from: pick[k].start, to: pick[k].end })) : [];
  const w = toks.map(x => x.replace(/[^\w]/g, '').length + 2);
  const out = []; let first = 0, cur = t0;
  const stretch = (a, b, s, e) => {           // words a..b-1 share [s, e]
    const tot = w.slice(a, b).reduce((x, y) => x + y, 0); let c = s;
    for (let k = a; k < b; k++) { const len = (e - s) * w[k] / tot; out[k] = [+c.toFixed(3), +(c + len * 0.9).toFixed(3)]; c += len; }
  };
  for (const an of anchors) { stretch(first, an.after + 1, cur, an.from); first = an.after + 1; cur = an.to; }
  stretch(first, toks.length, cur, t1);
  return out;
}
