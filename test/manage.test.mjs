import { calls, fake, cfg, keys, home, now } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { manage, parseCommand, announce } = await import('../src/manage.js');
const { ledger } = await import('../src/lib.js');

const H = 36e5;
const reset = rows => { fs.mkdirSync(path.join(home, 'state'), { recursive: true }); fs.writeFileSync(ledger.file, JSON.stringify(rows)); fs.rmSync(path.join(home, 'state', 'telegram-seen.json'), { force: true }); calls.length = 0; };
const row = (date, inHours, extra = {}) => ({ date, slot: new Date(Math.floor((Date.now() + inHours * H) / 6e4) * 6e4).toISOString(), title: `Video ${date}`, via: 'uplika', postId: `post_${date}`, ...extra });
const tap = (data, id) => ({ update_id: id, callback_query: { id: `q${id}`, data, message: { chat: { id: 42 }, date: now() } } });
const msg = (text, id) => ({ update_id: id, message: { text, date: now(), chat: { id: 42 } } });
const uplika = () => calls.filter(c => c.url.includes('/v1/posts/'));
const said = () => calls.filter(c => c.url.endsWith('/sendMessage')).map(c => c.body.text).join('\n');

test('commands are recognised; chat and approvals are not', () => {
  assert.deepEqual(parseCommand(tap('del:2030-01-01', 1)), { op: 'delete', date: '2030-01-01' });
  assert.deepEqual(parseCommand(tap('dly2:2030-01-01', 1)), { op: 'delay', days: 2, date: '2030-01-01' });
  assert.deepEqual(parseCommand(msg('delay 5', 1)), { op: 'delay', days: 5 });
  assert.deepEqual(parseCommand(msg('Delay by 3 days', 1)), { op: 'delay', days: 3 });
  assert.deepEqual(parseCommand(msg('delay', 1)), { op: 'delay', days: 1 });
  assert.deepEqual(parseCommand(msg('delete', 1)), { op: 'delete', confirm: false });
  assert.deepEqual(parseCommand(msg('delete confirm', 1)), { op: 'delete', confirm: true });
  for (const t of ['yes', 'no', 'skip', 'idea: how DNS works', 'delete my account please']) assert.equal(parseCommand(msg(t, 1)), null, t);
  assert.equal(parseCommand(tap('ok:2030-01-01', 1)), null);
});

test('🗑 button deletes the post in Uplika and frees the slot', async () => {
  keys(); reset([row('2030-01-01', 5)]);
  fake.updates = [tap('del:2030-01-01', 10)];
  assert.equal(await manage(cfg()), 1);
  assert.equal(uplika()[0].method, 'DELETE');
  assert.equal(ledger.all()[0].deleted, true);
  assert.match(said(), /Deleted .*Nothing was posted/);
});

test('⏩ +2 days button moves it by exactly 2 days, same time', async () => {
  keys(); const r = row('2030-01-01', 5); reset([r]);
  fake.updates = [tap('dly2:2030-01-01', 11)];
  await manage(cfg());
  const p = uplika()[0];
  assert.equal(p.method, 'PATCH');
  assert.equal(new Date(p.body.scheduledAt).getTime() - new Date(r.slot).getTime(), 2 * 864e5);
  assert.equal(new Date(ledger.all()[0].slot).getTime(), new Date(p.body.scheduledAt).getTime());
  assert.match(said(), /Moved/);
});

test('typed "delay 3" targets the next upcoming post', async () => {
  keys(); reset([row('2030-01-01', -20), row('2030-01-02', 30), row('2030-01-03', 6)]);
  fake.updates = [msg('delay 3', 12)];
  await manage(cfg());
  assert.match(uplika()[0].url, /post_2030-01-03$/);
});

test('an already-live post is not deleted without "delete confirm", and cannot be delayed', async () => {
  keys(); reset([row('2030-01-01', -2)]);
  fake.updates = [tap('del:2030-01-01', 13)];
  await manage(cfg());
  assert.equal(uplika().length, 0); assert.match(said(), /already live/);
  reset([row('2030-01-01', -2)]); fake.updates = [msg('delete confirm', 14)];
  await manage(cfg());
  assert.equal(uplika()[0].method, 'DELETE');
  reset([row('2030-01-01', -2)]); fake.updates = [tap('dly1:2030-01-01', 15)];
  await manage(cfg());
  assert.equal(uplika().length, 0); assert.match(said(), /can't be delayed/);
});

test('each Telegram update is applied once', async () => {
  keys(); reset([row('2030-01-01', 5)]);
  fake.updates = [tap('dly1:2030-01-01', 16)];
  await manage(cfg()); await manage(cfg());
  assert.equal(uplika().length, 1);
});

test('Uplika refuses → you are told, nothing marked as changed', async () => {
  keys(); reset([row('2030-01-01', 5)]);
  fake.status = { '/v1/posts/': 409 }; fake.updates = [tap('del:2030-01-01', 17)];
  await manage(cfg());
  fake.status = {};
  assert.equal(ledger.all()[0].deleted, undefined);
  assert.match(said(), /Couldn't delete/);
});

test('announce sends the ✅ message with Delete / +1 / +2 buttons', async () => {
  keys(); calls.length = 0;
  assert.equal(await announce(cfg(), row('2030-01-01', 5)), true);
  const kb = calls.at(-1).body.reply_markup.inline_keyboard[0].map(b => b.callback_data);
  assert.deepEqual(kb, ['del:2030-01-01', 'dly1:2030-01-01', 'dly2:2030-01-01']);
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
