import { calls, fake, cfg, keys, home, now } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { manage, parseCommand, announce, codeOf, listText } = await import('../src/manage.js');
const { ledger } = await import('../src/lib.js');

const H = 36e5;
const reset = rows => { fs.mkdirSync(path.join(home, 'state'), { recursive: true }); fs.writeFileSync(ledger.file, JSON.stringify(rows)); fs.rmSync(path.join(home, 'state', 'telegram-seen.json'), { force: true }); calls.length = 0; };
let n = 0;
const row = (date, inHours, extra = {}) => ({ date, code: `KB${'CDFGHJLMNPQRSTVWXZ'[n++ % 18]}${(n % 8) + 2}`, slot: new Date(Math.floor((Date.now() + inHours * H) / 6e4) * 6e4).toISOString(), title: `Video ${date}`, via: 'uplika', postId: `post_${date}`, ...extra });
const tap = (data, id) => ({ update_id: id, callback_query: { id: `q${id}`, data, message: { chat: { id: 42 }, date: now() } } });
const msg = (text, id) => ({ update_id: id, message: { text, date: now(), chat: { id: 42 } } });
const uplika = () => calls.filter(c => c.url.includes('/v1/posts/'));
const said = () => calls.filter(c => c.url.endsWith('/sendMessage')).map(c => c.body.text).join('\n');

const ID = r => codeOf(r);

test('commands are recognised; chat and approvals are not', () => {
  assert.deepEqual(parseCommand(tap('del:A7K2'.replace('A', 'B'), 1)), { op: 'delete', code: 'B7K2', button: true });
  assert.deepEqual(parseCommand(tap('dly2:b7k2', 1)), { op: 'delay', days: 2, code: 'B7K2', button: true });
  assert.deepEqual(parseCommand(msg('delay B7K2 5', 1)), { op: 'delay', code: 'B7K2', days: 5 });
  assert.deepEqual(parseCommand(msg('Delay b7k2 by 3 days', 1)), { op: 'delay', code: 'B7K2', days: 3 });
  assert.deepEqual(parseCommand(msg('delay B7K2', 1)), { op: 'delay', code: 'B7K2', days: 1 });
  assert.deepEqual(parseCommand(msg('delete B7K2', 1)), { op: 'delete', code: 'B7K2', confirm: false });
  assert.deepEqual(parseCommand(msg('delete B7K2 confirm', 1)), { op: 'delete', code: 'B7K2', confirm: true });
  assert.deepEqual(parseCommand(msg('delete confirm B7K2', 1)), { op: 'delete', code: 'B7K2', confirm: true });
  assert.deepEqual(parseCommand(msg('list', 1)), { op: 'list' });
  // no ID → still a command (so it can be refused out loud), never a guess
  assert.deepEqual(parseCommand(msg('delete', 1)), { op: 'delete', code: null, confirm: false });
  assert.deepEqual(parseCommand(msg('delete it', 1)), { op: 'delete', code: null, confirm: false });
  assert.deepEqual(parseCommand(msg('delay 3', 1)), { op: 'delay', code: null, days: 3 });
  // a button from an older message carries a job name, not an ID
  assert.deepEqual(parseCommand(tap('del:2030-01-01', 1)), { op: 'delete', code: null, button: true });
  for (const t of ['yes', 'no', 'skip', 'idea: how DNS works', 'delete my account please']) assert.equal(parseCommand(msg(t, 1)), null, t);
  assert.equal(parseCommand(tap('ok:2030-01-01', 1)), null);
});

test('codeOf: stable, short, never a word, unique among live posts', () => {
  const rows = Array.from({ length: 300 }, (_, i) => ({ date: 'd', slot: `s${i}`, title: `t${i}`, via: 'uplika', posts: { youtube: `post_${i}` } }));
  const codes = rows.map(r => codeOf(r, rows));
  assert.equal(new Set(codes).size, 300);
  for (const c of codes) assert.match(c, /^[BCDFGHJKLMNPQRSTVWXZ2-9]{4,8}$/);
  assert.equal(codeOf(rows[0], rows), codes[0]);
  assert.equal(codeOf({ ...rows[0], code: 'ZZ99' }, rows), 'ZZ99');
});

test('🗑 button deletes exactly the post with that ID', async () => {
  keys(); reset([row('2030-01-01', 5), row('2030-01-02', 6)]);
  const [a, b] = ledger.all();
  fake.updates = [tap(`del:${b.code}`, 10)];
  assert.equal(await manage(cfg()), 1);
  assert.equal(uplika()[0].method, 'DELETE');
  assert.match(uplika()[0].url, new RegExp(`post_${b.date}$`));
  assert.equal(ledger.all()[0].deleted, undefined);
  assert.equal(ledger.all()[1].deleted, true);
  assert.match(said(), new RegExp(`Deleted .*ID ${b.code}.*Nothing will be posted`));
});

test('two rows with the same job name (a re-made video): only the ID picks the right one', async () => {
  keys(); reset([row('2030-01-01', 5, { code: 'BDFG', title: 'Old take', deleted: true, postId: 'post_old' }), row('2030-01-01', 5, { code: 'KLMN', title: 'New take', postId: 'post_new' })]);
  fake.updates = [tap('del:BDFG', 11)];            // the old take's button: already deleted, must not hit the new one
  await manage(cfg());
  assert.equal(uplika().length, 0); assert.match(said(), /already deleted/);
  fake.updates = [tap('del:KLMN', 12)];
  await manage(cfg());
  assert.match(uplika()[0].url, /post_new$/);
  assert.equal(ledger.all()[1].deleted, true);
});

test('a bare "delete" or an old job-name button is refused and lists the IDs; nothing is changed', async () => {
  keys(); reset([row('2030-01-01', 5), row('2030-01-02', 30)]);
  const [a, b] = ledger.all();
  fake.updates = [msg('delete', 13), msg('delete it', 14), tap('del:2030-01-01', 15)];
  assert.equal(await manage(cfg()), 3);
  assert.equal(uplika().length, 0);
  const t = said();
  assert.match(t, /needs the ID/); assert.match(t, /older message/);
  assert.ok(t.includes(a.code) && t.includes(b.code) && t.includes('Video 2030-01-01'));
  assert.equal(ledger.all().some(r => r.deleted), false);
});

test('an unknown ID is refused', async () => {
  keys(); reset([row('2030-01-01', 5)]);
  fake.updates = [msg('delete QQQQ', 16)];
  await manage(cfg());
  assert.equal(uplika().length, 0); assert.match(said(), /No scheduled video has the ID QQQQ/);
});

test('"list" shows the upcoming posts with their IDs', async () => {
  keys(); reset([row('2030-01-01', -20), row('2030-01-02', 30), row('2030-01-03', 6)]);
  fake.updates = [msg('list', 17)];
  await manage(cfg());
  const t = said(), [past, x, y] = ledger.all();
  assert.ok(t.includes(x.code) && t.includes(y.code) && !t.includes(past.code));
  assert.ok(t.indexOf(y.code) < t.indexOf(x.code), 'soonest first');
});

test('⏩ +2 days button moves exactly that post by 2 days, same time', async () => {
  keys(); const r = row('2030-01-01', 5); reset([r]);
  fake.updates = [tap(`dly2:${r.code}`, 18)];
  await manage(cfg());
  const p = uplika()[0];
  assert.equal(p.method, 'PATCH');
  assert.equal(new Date(p.body.scheduledAt).getTime() - new Date(r.slot).getTime(), 2 * 864e5);
  assert.equal(new Date(ledger.all()[0].slot).getTime(), new Date(p.body.scheduledAt).getTime());
  assert.match(said(), /Moved .*ID /);
});

test('typed "delay <ID> 3" moves that post, not the next upcoming one', async () => {
  keys(); reset([row('2030-01-01', -20), row('2030-01-02', 30), row('2030-01-03', 6)]);
  const far = ledger.all()[1];
  fake.updates = [msg(`delay ${far.code} 3`, 19)];
  await manage(cfg());
  assert.match(uplika()[0].url, /post_2030-01-02$/);
});

test('an already-live post is not deleted without "confirm", and cannot be delayed', async () => {
  keys(); let r = row('2030-01-01', -2); reset([r]);
  fake.updates = [tap(`del:${r.code}`, 20)];
  await manage(cfg());
  assert.equal(uplika().length, 0); assert.match(said(), /already live/);
  reset([r]); fake.updates = [msg(`delete ${r.code} confirm`, 21)];
  await manage(cfg());
  assert.equal(uplika()[0].method, 'DELETE');
  reset([r]); fake.updates = [tap(`dly1:${r.code}`, 22)];
  await manage(cfg());
  assert.equal(uplika().length, 0); assert.match(said(), /can't be delayed/);
});

test('each Telegram update is applied once', async () => {
  keys(); const r = row('2030-01-01', 5); reset([r]);
  fake.updates = [tap(`dly1:${r.code}`, 23)];
  await manage(cfg()); await manage(cfg());
  assert.equal(uplika().length, 1);
});

test('Uplika refuses → you are told, nothing marked as changed', async () => {
  keys(); const r = row('2030-01-01', 5); reset([r]);
  fake.status = { '/v1/posts/': 409 }; fake.updates = [tap(`del:${r.code}`, 24)];
  await manage(cfg());
  fake.status = {};
  assert.equal(ledger.all()[0].deleted, undefined);
  assert.match(said(), /Couldn't delete/);
});

test('announce: every message carries the ID and the buttons act by ID', async () => {
  keys(); calls.length = 0;
  const r = row('2030-01-01', 5), c = path.join(home, 'cover.png'); fs.writeFileSync(c, Buffer.alloc(512));
  assert.equal(await announce(cfg(), r, { cover: c, meta: { title: 'T', platforms: ['youtube'] } }), true);
  const tg = calls.filter(x => x.url.includes('api.telegram.org'));
  const kb = tg.at(-1).body.reply_markup.inline_keyboard[0].map(b => b.callback_data);
  assert.deepEqual(kb, [`del:${r.code}`, `dly1:${r.code}`, `dly2:${r.code}`]);
  assert.match(tg.at(-1).body.text, new RegExp(`ID ${r.code}`));
  assert.match(tg.at(-1).body.text, new RegExp(`delete ${r.code}`));
  assert.ok(tg.filter(x => x.url.endsWith('/sendMessage')).every(x => x.body.text.includes(r.code)), 'details message has the ID');
});

test('announce sends the video itself when there is one, with the buttons', async () => {
  keys(); calls.length = 0;
  const v = path.join(home, 'final.mp4'); fs.writeFileSync(v, Buffer.alloc(1024));
  assert.equal(await announce(cfg(), row('2030-01-01', 5), { video: v, file: path.join(home, 'none.jpg') }), true);
  assert.match(calls.at(-1).url, /\/sendVideo$/);
});

test('after scheduling: thumbnail, then the YouTube details, then the video with the buttons', async () => {
  keys(); calls.length = 0;
  const v = path.join(home, 'final.mp4'), c = path.join(home, 'cover.png');
  fs.writeFileSync(v, Buffer.alloc(1024)); fs.writeFileSync(c, Buffer.alloc(512));
  const meta = { title: 'T1', description: 'Line one\n\n#shorts', tags: ['a', 'b'], privacy: 'public' };
  assert.equal(await announce(cfg(), row('2030-01-01', 5), { video: v, cover: c, meta }), true);
  const seq = calls.filter(x => x.url.includes('api.telegram.org')).map(x => x.url.split('/').pop());
  assert.deepEqual(seq, ['sendPhoto', 'sendMessage', 'sendVideo']);
  const details = calls.find(x => x.url.endsWith('/sendMessage')).body.text;
  assert.match(details, /TITLE\nT1/); assert.match(details, /DESCRIPTION\nLine one/); assert.match(details, /TAGS\na, b/);
});

test('listJob: IDs listed, each post checked in Uplika, sent to Telegram', async () => {
  keys(); reset([row('2030-01-01', 5), row('2030-01-02', 9)]);
  const { listJob } = await import('../src/manage.js');
  await listJob(cfg());
  const t = said(), [a, b] = ledger.all();
  assert.ok(t.includes(a.code) && t.includes(b.code)); assert.match(t, /Uplika check/);
});

test('shortcuts: a reply keyboard per upcoming post (delete / delay 1) so a tap sends the command as a visible message; removed when nothing is upcoming', async () => {
  keys(); reset([row('2030-01-01', 5), row('2030-01-02', -9)]);
  const { shortcuts } = await import('../src/manage.js');
  await shortcuts(cfg());
  const m = calls.filter(c => c.url.endsWith('/sendMessage')).at(-1).body.reply_markup;
  const a = ledger.all()[0];
  assert.deepEqual(m.keyboard[0].map(b => b.text), [`delete ${a.code}`, `delay ${a.code} 1`]);
  assert.deepEqual(m.keyboard.at(-1), [{ text: 'list' }]); assert.equal(m.keyboard.length, 2);
  for (const b of m.keyboard.flat()) assert.ok(b.text === 'list' || parseCommand(msg(b.text, 1)).code === a.code, b.text);
  reset([row('2030-01-02', -9)]); await shortcuts(cfg());
  assert.deepEqual(calls.filter(c => c.url.endsWith('/sendMessage')).at(-1).body.reply_markup, { remove_keyboard: true });
});

test('delete wins over delay for the same ID, whatever the order they were sent in', async () => {
  keys(); reset([row('2030-01-01', 5), row('2030-01-02', 9)]);
  const [a, b] = ledger.all();
  fake.updates = [msg(`delay ${a.code} 1`, 30), msg(`delete ${a.code}`, 31), msg(`delay ${b.code} 1`, 32), msg(`delete ${b.code}`, 33)];
  await manage(cfg());
  assert.deepEqual(uplika().map(c => c.method), ['DELETE', 'DELETE']);       // no PATCH at all
  assert.ok(ledger.all().every(r => r.deleted));
});

test('a delay or delete for an already-deleted ID is a quiet no-op', async () => {
  keys(); reset([row('2030-01-01', 5, { deleted: true })]);
  const a = ledger.all()[0];
  fake.updates = [msg(`delay ${a.code} 1`, 34), msg(`delete ${a.code}`, 35)];
  await manage(cfg());
  assert.equal(uplika().length, 0); assert.match(said(), /already deleted/); assert.doesNotMatch(said(), /Scheduled videos/);
});

test('delete of a post Uplika no longer has (404): marked deleted, told so, not an error', async () => {
  keys(); const r = row('2030-01-01', 5); reset([r]);
  fake.status = { '/v1/posts/': 404 }; fake.updates = [msg(`delete ${r.code}`, 36)];
  await manage(cfg());
  fake.status = {};
  assert.equal(ledger.all()[0].deleted, true);
  assert.match(said(), /Deleted/); assert.match(said(), /404/); assert.doesNotMatch(said(), /Couldn't/);
});
