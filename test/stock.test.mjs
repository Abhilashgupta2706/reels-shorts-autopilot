import { cfg, home } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { loadStyle } = await import('../src/style.js');
const { writeSpec } = await import('../src/brain.js');
const { Job } = await import('../src/lib.js');
const c = cfg({ style: 'styles/minimal', theme: 'themes/default.json', brain: { order: ['stock'], manual: { inbox: 'inbox' } }, channel: { tz_offset: '+05:30', pillars: { 1: { name: 'AI', keywords: ['ai'] } } } });
await loadStyle(c);
const good = (t) => ({ title: `Video about ${t} for you`, pillar: 1, description: `A short plain description of ${t} that is long enough to pass.`, tags: ['a', 'b', 'c'], beats: [1, 2, 3].map((i) => ({ headline: `Step ${i} ${t}`, narration: `Plain sentence number ${i} about ${t} here. ${'This is another plain sentence with a handful of ordinary words in it. '.repeat(3)}` })) });
const put = (track, name, spec) => { const d = path.join(home, 'stock', track); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), typeof spec === 'string' ? spec : JSON.stringify(spec)); return d; };
const job = (date, over = {}) => { const j = new Job(c, date); j.set({ track: 'shorts', idea: null, ...over }); return j; };

test('stock: the first spec that passes check is used and marked .used; a broken one is left alone; other tracks are not touched', async () => {
  const d = put('shorts', '001-broken.json', '{not json');
  put('shorts', '002-ok.json', good('dns'));
  const o = put('instagram', '001-other.json', good('other'));
  const r = await writeSpec(c, job('2031-03-01'));
  assert.equal(r.brain, 'stock'); assert.match(r.spec.title, /dns/);
  assert.ok(fs.existsSync(path.join(d, '002-ok.json.used')) && fs.existsSync(path.join(d, '001-broken.json')));
  assert.ok(fs.existsSync(path.join(o, '001-other.json')));
});

test('stock: empty stock falls through, and a requested topic with no stock for its track fails without touching other stock', async () => {
  await assert.rejects(writeSpec(c, job('2031-03-02')), /every brain failed/);
  const d = put('long', '001.json', good('kept'));
  await assert.rejects(writeSpec(c, job('2031-03-03', { track: 'instagram-b', idea: 'my own topic' })), /every brain failed/);
  assert.ok(fs.existsSync(path.join(d, '001.json')));
});

test('stock: a search-autocomplete topic does not block the stock and is not logged as made', async () => {
  put('shorts', '010.json', good('search'));
  const j = job('2031-03-04', { idea: 'how does aws work', demand: { source: 'search' } });
  const r = await writeSpec(c, j);
  assert.equal(r.brain, 'stock'); assert.equal(j.s.idea, null); assert.equal(j.s.demand, null);
});

test('stock: a topic viewers or the owner asked for waits, then the stock is the last resort when every brain fails', async () => {
  for (const [date, demand] of [['2031-03-05', { source: 'comments', askers: 2 }], ['2031-03-06', undefined]]) {
    put('shorts', '020.json', good('fallback'));
    const j = job(date, { idea: 'asked topic', ...(demand ? { demand } : {}) });
    const r = await writeSpec(c, j);
    assert.equal(r.brain, 'stock'); assert.equal(j.s.idea, null);
    assert.ok(j.s.log.some(l => /requested topic wins/.test(l)));
  }
});

test('stock: no search topic is picked while a ready spec fits', async () => {
  put('shorts', '030.json', good('ready'));
  const on = { ...c, demand: { enabled: true, comments: false, max_per_week: 3, prefixes: ['how does'] } };
  const real = globalThis.fetch; let asked = 0;
  globalThis.fetch = async (u, o) => { if (/suggest|osjson|duckduckgo/.test(String(u))) asked++; return real(u, o); };
  try {
    const j = new Job(on, '2031-03-07'); j.set({ track: 'shorts', analysis: { pillar: 1, avoidTitles: [] } });
    const r = await writeSpec(on, j);
    assert.equal(r.brain, 'stock'); assert.equal(asked, 0); assert.equal(j.s.demand, undefined);
  } finally { globalThis.fetch = real; }
});
