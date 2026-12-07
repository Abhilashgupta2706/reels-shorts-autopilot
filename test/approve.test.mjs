import { fake, cfg, keys, now } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { decision, latestIdea, telegramReady } = await import('../src/approve.js');

const job = (askedAt = new Date().toISOString()) => ({ date: '2030-01-01', s: { approval: { askedAt } } });
const tap = (data, id = 1, chat = 42) => ({ update_id: id, callback_query: { id: `q${id}`, data, message: { chat: { id: chat } } } });
const msg = (text, date = now() + 5, id = 9, chat = 42) => ({ update_id: id, message: { text, date, chat: { id: chat } } });

test('Telegram is "ready" only with both token and chat id', () => {
  keys(false); assert.equal(telegramReady(cfg()), false);
  keys(); assert.equal(telegramReady(cfg()), true);
});

test('no answer yet → null', async () => { keys(); fake.updates = []; assert.equal(await decision(cfg(), job()), null); });

test('✅ / ⏭ buttons for this date count; other dates and other chats do not', async () => {
  keys();
  fake.updates = [tap('ok:2029-12-31', 1), tap('ok:2030-01-01', 2, 7)];
  assert.equal(await decision(cfg(), job()), null);
  fake.updates = [tap('ok:2030-01-01')]; assert.equal(await decision(cfg(), job()), 'yes');
  fake.updates = [tap('no:2030-01-01')]; assert.equal(await decision(cfg(), job()), 'no');
});

test('a button on an older question (earlier video, same day) does not count', async () => {
  keys();
  const old = { update_id: 3, callback_query: { id: 'q3', data: 'ok:2030-01-01', message: { chat: { id: 42 }, date: now() - 3600 } } };
  fake.updates = [old]; assert.equal(await decision(cfg(), job()), null);
  fake.updates = [{ ...old, callback_query: { ...old.callback_query, message: { chat: { id: 42 }, date: now() } } }];
  assert.equal(await decision(cfg(), job()), 'yes');
});

test('typed answers after the question count; older messages do not', async () => {
  keys();
  for (const t of ['yes', 'Go ahead', 'schedule', 'ok', '✅']) { fake.updates = [msg(t)]; assert.equal(await decision(cfg(), job()), 'yes', t); }
  for (const t of ['no', 'Skip this one', 'cancel']) { fake.updates = [msg(t)]; assert.equal(await decision(cfg(), job()), 'no', t); }
  fake.updates = [msg('yes', 1000)]; assert.equal(await decision(cfg(), job()), null);
  fake.updates = [msg('nice video')]; assert.equal(await decision(cfg(), job()), null);
});

test('latest "idea:" from the last 24 h wins', async () => {
  keys();
  fake.updates = [msg('idea: old one', now() - 2 * 86400, 1), msg('idea: how DNS works', now(), 2), msg('/idea why Wi-Fi drops', now(), 3)];
  assert.equal(await latestIdea(cfg()), 'why Wi-Fi drops');
  fake.updates = [msg('hello')]; assert.equal(await latestIdea(cfg()), null);
});
