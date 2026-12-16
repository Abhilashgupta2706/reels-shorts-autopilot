import { cfg, home } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { tracksOf, forTrack, rowsOf, ledger, isoLocal } = await import('../src/lib.js');
const { nextSlot } = await import('../src/slots.js');

const day = d => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d];
const every = v => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [day(d), v]));
const c = () => cfg({
  schedule: every('18:00'), run: { runner: 'actions', lead_hours: 0 }, publish: { platforms: ['youtube', 'instagram'] },
  tracks: {
    shorts: { platforms: ['youtube'], posts_per_day: 1 },
    reels: { platforms: ['instagram'], posts_per_day: 2, style: 'styles/reels', schedule: every(['20:30', '12:15']), channel: { promise: 'quick tech Reels' } },
  },
});

test('no tracks → no track config (the old single daily video)', () => {
  assert.equal(tracksOf(cfg()), null);
});

test('a track overrides schedule, platforms, style and channel wording, and leaves the rest', () => {
  const t = forTrack(c(), 'reels');
  assert.deepEqual(t.publish.platforms, ['instagram']);
  assert.equal(t.style, 'styles/reels'); assert.equal(t.channel.promise, 'quick tech Reels');
  assert.deepEqual(t.schedule.mon, ['20:30', '12:15']);
  assert.equal(forTrack(c(), 'shorts').schedule.mon, '18:00');       // no own schedule → the shared one
  assert.throws(() => forTrack(c(), 'nope'), /unknown track/);
});

test('ledger rows are per track; rows from before tracks existed belong to the first track', () => {
  const rows = [{ date: 'a', title: 'old' }, { date: 'b', track: 'reels', title: 'r' }, { date: 'c', track: 'shorts', title: 's' }];
  assert.deepEqual(rowsOf(forTrack(c(), 'shorts'), rows).map(r => r.date), ['a', 'c']);
  assert.deepEqual(rowsOf(forTrack(c(), 'reels'), rows).map(r => r.date), ['b']);
  assert.equal(rowsOf(cfg(), rows).length, 3);
});

test('a schedule can list several times a day; each free slot is used once, in time order, per track', () => {
  const t = forTrack(c(), 'reels');
  const first = nextSlot(t);
  ledger.add({ date: 'x-reels-1', track: 'reels', slot: first.toISOString() });
  const second = nextSlot(t);
  assert.ok(second > first, 'the second Reel gets a later slot');
  assert.notEqual(second.getTime(), first.getTime());
  // the other track's slots are independent: the Shorts track still gets its own 18:00
  const s = nextSlot(forTrack(c(), 'shorts'));
  assert.match(isoLocal(c(), s), /T18:00:00/);
  assert.match(isoLocal(c(), first), /T(12:15|20:30):00/);
  ledger.add({ date: 'y-shorts-1', track: 'shorts', slot: s.toISOString() });
  assert.notEqual(nextSlot(forTrack(c(), 'shorts')).getTime(), s.getTime());
});

test('kind: long makes a landscape long video: its own size, length limits and no #shorts', async () => {
  const { videoOf } = await import('../src/lib.js');
  const { fullDescription } = await import('../src/spec.js');
  const x = cfg({ schedule: every('18:00'), tracks: { s: { platforms: ['youtube'] }, deep: { kind: 'long', platforms: ['youtube'], video: { max_seconds: 1800 } } } });
  assert.deepEqual([videoOf(forTrack(x, 's')).width, videoOf(forTrack(x, 's')).height], [1080, 1920]);
  const v = videoOf(forTrack(x, 'deep'));
  assert.deepEqual([v.width, v.height, v.min_seconds, v.max_seconds, v.shorts_tag], [1920, 1080, 120, 1800, false]);
  assert.equal(videoOf(cfg()).width, 1080);
  const spec = { description: 'Some words about it that are long enough to pass.', hashtags: [] };
  assert.match(fullDescription(spec, {}), /#shorts$/);
  assert.equal(fullDescription(spec, { shorts: false }), spec.description);
  assert.throws(() => forTrack(cfg({ tracks: { a: { kind: 'huge' } } }), 'a'), /kind must be/);
});

test('a track stops making videos once enough posts are queued (default posts_per_day + 1, or max_queued)', async () => {
  const { queuedFull } = await import('../src/slots.js');
  const x = cfg({ schedule: every('18:00'), tracks: { q: { platforms: ['instagram'], posts_per_day: 1 } } });
  const t = forTrack(x, 'q'), spec = x.tracks.q;
  const future = h => new Date(Date.now() + h * 36e5).toISOString();
  ledger.add({ date: 'q1', track: 'q', slot: future(30) });
  assert.equal(queuedFull(t, spec), false);                      // 1 queued, cap 2
  ledger.add({ date: 'q2', track: 'q', slot: future(54) });
  assert.equal(queuedFull(t, spec), true);                       // 2 queued
  assert.equal(queuedFull(t, { ...spec, max_queued: 3 }), false);
  ledger.add({ date: 'q3', track: 'q', slot: future(78), deleted: true });   // deleted posts don't count
  ledger.add({ date: 'q4', track: 'q', slot: new Date(Date.now() - 36e5).toISOString() });   // already posted
  assert.equal(queuedFull(t, { ...spec, max_queued: 3 }), false);
});

test('resume_on: a track does nothing before that day (channel time zone) and starts by itself on it', async (t) => {
  const { queuedFull, notYet, resumeDate } = await import('../src/slots.js');
  const x = cfg({ schedule: every('18:00'), tracks: { r: { platforms: ['instagram'], posts_per_day: 1, resume_on: '2027-01-01' } } });
  const tc = forTrack(x, 'r'), spec = x.tracks.r;
  const at = iso => t.mock.timers.enable({ apis: ['Date'], now: new Date(iso) });
  at('2026-12-31T12:00:00Z');                                   // still December wherever the channel is
  assert.equal(notYet(tc, spec), true); assert.equal(queuedFull(tc, spec), true);
  t.mock.timers.reset();
  const { atLocal } = await import('../src/lib.js'); const midnight = atLocal(tc, 2027, 1, 1, '00:00');   // local midnight in the channel's zone (+05:30 in the test config)
  at(new Date(midnight.getTime() - 60000).toISOString()); assert.equal(notYet(tc, spec), true, 'one minute before local midnight'); t.mock.timers.reset();
  at(new Date(midnight.getTime() + 60000).toISOString()); assert.equal(notYet(tc, spec), false, 'one minute after local midnight'); assert.equal(queuedFull(tc, spec), false); t.mock.timers.reset();
  assert.equal(resumeDate({}), null); assert.equal(resumeDate({ resume_on: new Date('2027-01-01T00:00:00Z') }), '2027-01-01');   // an unquoted YAML date is read as a Date
  assert.equal(queuedFull(tc, { ...spec, resume_on: undefined }), false);   // no resume_on = old behaviour
});
