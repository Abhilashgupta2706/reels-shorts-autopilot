import { calls, fake, cfg, keys, home } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { outputsOf, view, outputFor, withOutput, checkCtx } = await import('../src/outputs.js');
const { loadStyle } = await import('../src/style.js');
const { publish, fileFor } = await import('../src/publish.js');
const { scriptOf, check } = await import('../src/spec.js');

// a tiny style with per-platform outputs: the outro differs by platform
const sdir = path.join(home, 'styles', 'two');
fs.mkdirSync(sdir, { recursive: true });
fs.writeFileSync(path.join(sdir, 'style.json'), JSON.stringify({ name: 'two', words: [5, 40], outputs: ['youtube', 'instagram'] }));
fs.writeFileSync(path.join(sdir, 'prompt.md'), 'x');
fs.writeFileSync(path.join(sdir, 'variants.json'), JSON.stringify({ axes: { skin: { values: ['a', 'b'] } } }));
fs.writeFileSync(path.join(sdir, 'style.js'), `
export const segments = (spec, pf) => [{ id: 'a', text: spec.body }, { id: 'o', text: pf === 'instagram' ? spec.cta_ig : spec.cta_yt }];
export const build = async () => ({});
export const check = (spec, ctx) => (ctx.variant?.skin === 'b' && !spec.allowB ? ['skin b needs allowB'] : []);`);
const c = (platforms = ['youtube', 'instagram']) => { const x = cfg({ style: 'styles/two' }); x.publish.platforms = platforms; x.publish.instagram = {}; return x; };
const style = await loadStyle(c());
const spec = { pillar: 1, title: 'Why Postgres allows 100 connections', description: 'Each connection is a process, so the server caps them.', tags: ['a', 'b', 'c'],
  body: 'Each connection is a process.', cta_yt: 'Full breakdown in the linked video.', cta_ig: 'Save this and send it to a dev.' };

test('outputs: only platforms that are both declared by the style and published; none means one plain video', () => {
  assert.deepEqual(outputsOf(c(), style), ['youtube', 'instagram']);
  assert.deepEqual(outputsOf(c(['instagram']), style), ['instagram']);
  assert.equal(outputsOf(c(['tiktok'].filter(() => false)), { meta: {} }), null);
  assert.equal(outputsOf(c(), { meta: {} }), null);
  assert.equal(outputFor(['instagram'], 'youtube'), 'instagram');
  assert.equal(outputFor(null, 'youtube'), null);
});

test('the segments, and the word check, are per platform', () => {
  assert.match(scriptOf(spec, style, 'instagram').marked, /send it to a dev/);
  assert.match(scriptOf(spec, style, 'youtube').marked, /linked video/);
  assert.match(scriptOf(spec, style).marked, /Each connection/);   // no platform: the style's default
  const long = { ...spec, cta_ig: 'word '.repeat(60) };
  const r = check(long, style, { platforms: ['youtube', 'instagram'] });
  assert.ok(!r.ok && r.errors.some(e => /narration \(instagram\)/.test(e)) && !r.errors.some(e => /narration \(youtube\)/.test(e)), r.errors.join('|'));
});

test('the style\'s check() gets the variant', () => {
  assert.deepEqual(check(spec, style, { variant: { skin: 'a' } }).errors, []);
  assert.deepEqual(check(spec, style, { variant: { skin: 'b' } }).errors, ['skin b needs allowB']);
});

function fakeJob() {
  const dir = fs.mkdtempSync(path.join(home, 'job-'));
  const s = { spec, slot: '2030-01-01T12:30:00.000Z', slotIso: '2030-01-01T18:00:00+05:30', qc: { duration: 62 }, log: [], variant: { skin: 'a' } };
  const job = { date: '2030-01-01', dir, s, f: n => path.join(dir, n), set(o) { Object.assign(s, o); }, note(m) { s.log.push(m); } };
  fs.mkdirSync(path.join(dir, 'youtube')); fs.mkdirSync(path.join(dir, 'instagram'));
  fs.writeFileSync(path.join(dir, 'youtube', 'final.mp4'), Buffer.alloc(1000));
  fs.writeFileSync(path.join(dir, 'instagram', 'final.mp4'), Buffer.alloc(3000));
  fs.writeFileSync(path.join(dir, 'instagram', 'cover.png'), Buffer.alloc(512));
  s.outputs = withOutput(withOutput(null, 'youtube', { qc: { duration: 61 } }), 'instagram', { qc: { duration: 63 } });
  return job;
}

test('a view has its own folder, its own build/qc, and shares spec.json; set() still writes the real job', () => {
  const job = fakeJob(), v = view(job, 'instagram');
  assert.equal(v.f('final.mp4'), path.join(job.dir, 'instagram', 'final.mp4'));
  assert.equal(v.f('spec.json'), path.join(job.dir, 'spec.json'));
  assert.equal(v.s.qc.duration, 63); assert.equal(job.s.qc.duration, 62);
  v.set({ x: 1 }); v.note('hi');
  assert.equal(job.s.x, 1); assert.equal(job.s.log.at(-1), 'hi');
  assert.equal(view(job, null), job);
  assert.equal(v.platform, 'instagram');
  assert.deepEqual(checkCtx(c(), job, style), { variant: { skin: 'a' }, platforms: ['youtube', 'instagram'] });
});

test('publishing: each platform uploads and posts its own file; the Reel cover comes from the Instagram output', async () => {
  keys(); calls.length = 0; fake.accounts = [{ id: 'conn_yt', platform: 'youtube' }, { id: 'conn_ig', platform: 'instagram' }];
  const job = fakeJob();
  assert.equal(fileFor(c(), job, 'instagram', 'cover.png'), path.join(job.dir, 'instagram', 'cover.png'));
  const res = await publish(c(), job);
  assert.deepEqual(Object.keys(res.posts), ['youtube', 'instagram']);
  const presign = calls.filter(x => x.url.endsWith('/media/presign')).map(x => x.body.bytes);
  assert.deepEqual(presign, [1000, 3000, 512]);                    // youtube video, instagram video, instagram cover
  assert.deepEqual(Object.keys(job.s.uplikaMedias), ['youtube', 'instagram']);
  // a second call uploads nothing again and posts nothing twice
  calls.length = 0; await publish(c(), job);
  assert.equal(calls.filter(x => x.url.endsWith('/media/presign') || x.url.endsWith('/v1/posts')).length, 0);
});
