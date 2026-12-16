// The next free posting slot for a (track's) schedule.
import { local, atLocal, rowsOf, today } from './lib.js';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function nextSlot(cfg) {
  const lead = Date.now() + (cfg.run.lead_hours ?? 3) * 36e5;
  const used = new Set(rowsOf(cfg).filter(r => !r.deleted).map(r => new Date(r.slot).getTime()));
  const l = local(cfg);
  for (let k = 0; k < 9; k++) {
    const day = new Date(Date.UTC(l.y, l.mo - 1, l.d + k));
    const times = [].concat(cfg.schedule[DAYS[day.getUTCDay()]] || []).map(String).sort();   // "18:00" or ["12:30", "20:00"]
    for (const hhmm of times) {
      const t = atLocal(cfg, day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hhmm);
      if (t.getTime() >= lead && !used.has(t.getTime())) return t;
    }
  }
  throw new Error('no free slot in the next 9 days');
}

// A track may wait for a date: `resume_on: "2027-01-01"` (a quoted YYYY-MM-DD in the channel's time zone) makes the track do nothing before that day
// and start by itself on it (e.g. while CI minutes are used up until the first of the month).
export const resumeDate = t => { const r = t?.resume_on; if (!r) return null; return r instanceof Date ? r.toISOString().slice(0, 10) : String(r); };
export const notYet = (tc, t) => { const r = resumeDate(t); return !!r && today(tc) < r; };

// Posts of this track that are scheduled for the future (not deleted) vs `max_queued` (default posts_per_day + 1). A track that makes a video
// every day but has fewer slots than days (a skipped weekday) would otherwise queue further and further ahead.
export const queuedFull = (tc, t) => notYet(tc, t) || rowsOf(tc).filter(r => !r.deleted && new Date(r.slot) > new Date()).length >= (t.max_queued ?? (t.posts_per_day || 1) + 1);
