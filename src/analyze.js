// Morning analysis: which category (pillar) is working best right now, what not to repeat,
// and which video to link as "related".
import { ledger, rowsOf, writeJSON } from './lib.js';
import { recentUploads } from './youtube.js';

export function pillarOf(cfg, title) {
  const row = ledger.all().find(r => r.title === title);
  if (row) return row.pillar;
  const t = title.toLowerCase();
  let best = null, score = 0;
  for (const [id, pl] of Object.entries(cfg.channel.pillars)) {
    const s = pl.keywords.filter(k => t.includes(k)).length;
    if (s > score) { score = s; best = Number(id); }
  }
  return best;
}

export async function analyze(cfg, job) {
  const allLed = ledger.all(), led = rowsOf(cfg, allLed);   // rotation follows this track's own history; titles are avoided across all tracks
  let vids = [], note = '';
  try { if (!(cfg.publish.platforms || ['youtube']).includes('youtube')) throw new Error('this track does not post to YouTube'); vids = await recentUploads(cfg, cfg.analysis.recent_videos || 30); }
  catch (e) { note = `channel stats unavailable (${e.message.slice(0, 120)})`; }

  const now = Date.now();
  const scored = vids.map(v => {
    const ageDays = (now - new Date(v.published)) / 864e5;
    return { ...v, pillar: pillarOf(cfg, v.title), ageDays, vpd: v.views / Math.max(ageDays, 1) };
  });
  // fair comparison: only videos 2-45 days old, views per day (a 1-day-old video hasn't settled; old ones had more time)
  const fair = scored.filter(v => v.pillar && v.ageDays >= 2 && v.ageDays <= 45);
  const byPillar = {};
  for (const v of fair) (byPillar[v.pillar] ||= []).push(v);
  const ranking = Object.entries(byPillar)
    .filter(([, list]) => list.length >= (cfg.analysis.min_videos_per_pillar || 3))
    .map(([pl, list]) => ({ pillar: Number(pl), n: list.length, vpd: list.reduce((a, v) => a + v.vpd, 0) / list.length }))
    .sort((a, b) => b.vpd - a.vpd);

  let pillar, why;
  const lastTwo = led.slice(-2).map(r => r.pillar);
  const top = ranking.find(r => !(lastTwo.length === 2 && lastTwo.every(p => p === r.pillar)));   // no 3 in a row
  if (top) {
    pillar = top.pillar;
    why = `best recent category: ~${Math.round(top.vpd)} views/day over ${top.n} videos` + (ranking.length > 1 ? ` (next: pillar ${ranking[1].pillar}, ~${Math.round(ranking[1].vpd)}/day)` : '');
  } else {
    const ids = Object.keys(cfg.channel.pillars).map(Number);
    const lastUsed = id => { const i = [...led].reverse().findIndex(r => r.pillar === id); return i < 0 ? 1e9 : i; };
    pillar = ids.sort((a, b) => lastUsed(b) - lastUsed(a))[0];
    why = `not enough data per category yet, so rotating to the one used least recently${note ? `; ${note}` : ''}`;
  }

  const avoidTitles = [...new Set([...vids.map(v => v.title), ...allLed.map(r => r.title)])];
  const avoidPatterns = led.slice(-3).map(r => r.pattern).filter(Boolean);
  const same = scored.filter(v => v.pillar === pillar).sort((a, b) => b.vpd - a.vpd)[0];
  const related = same || scored[0] ? { title: (same || scored[0]).title, url: (same || scored[0]).url } : null;

  // posts.json: what exists already (kept with the job for reference)
  writeJSON(job.f('posts.json'), [
    ...vids.map(v => ({ when: v.published, kind: 'short', title: v.title, status: 'published', id: v.id })),
    ...allLed.filter(r => !vids.some(v => v.title === r.title)).map(r => ({ when: r.slot, kind: 'short', title: r.title, status: 'scheduled', id: r.postId || r.date })),
  ]);
  return { pillar, why, ranking, avoidTitles, avoidPatterns, related, videos: vids.length };
}
