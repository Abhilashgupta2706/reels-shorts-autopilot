// Gemini overload (429/5xx/network) is retried with waits, then the next model is tried; a bad key or unknown model is not retried on the same model.
import { cfg } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const { loadStyle } = await import('../src/style.js');
const { reviewSheet } = await import('../src/brain.js');
const { Job } = await import('../src/lib.js');
const mk = () => { const c = cfg({ style: 'styles/minimal', theme: 'themes/default.json' });
  c.brain = { ...(c.brain || {}), order: ['gemini'], gemini: { model: 'm1', fallback_models: ['m2'], api_key_env: 'GK_TEST', retry_waits_seconds: [0, 0] } }; return c; };
const job = (c, d) => { const j = new Job(c, d); fs.mkdirSync(j.dir, { recursive: true }); j.set({ spec: { title: 'T' } }); fs.writeFileSync(j.f('contact.jpg'), Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACv/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64')); return j; };
const ok = { candidates: [{ content: { parts: [{ text: '{"ok": true, "issues": []}' }] } }] };
const seq = (replies) => { const urls = []; globalThis.fetch = async (u) => { urls.push(String(u)); const x = replies.shift(); if (x instanceof Error) throw x; return { status: x.s, ok: x.s < 300, json: async () => x.b }; }; return urls; };
const c = mk(); await loadStyle(c); process.env.GK_TEST = 'k';
test('503 twice then ok: the same model is retried', async () => {
  const urls = seq([{ s: 503, b: {} }, { s: 503, b: {} }, { s: 200, b: ok }]);
  assert.equal((await reviewSheet(c, job(c, '2033-01-01'))).ok, true); assert.equal(urls.length, 3); assert.ok(urls.every(u => u.includes('/m1:')));
});
test('m1 overloaded on every try: falls to model m2', async () => {
  const urls = seq([{ s: 503, b: {} }, { s: 429, b: {} }, { s: 503, b: {} }, { s: 200, b: ok }]);
  assert.equal((await reviewSheet(c, job(c, '2033-01-02'))).ok, true); assert.ok(urls[3].includes('/m2:'));
});
test('network error is retried too', async () => {
  const urls = seq([new Error('fetch failed'), { s: 200, b: ok }]);
  assert.equal((await reviewSheet(c, job(c, '2033-01-03'))).ok, true); assert.equal(urls.length, 2);
});
test('unknown model (404) is not retried, next model is used', async () => {
  const urls = seq([{ s: 404, b: { error: {} } }, { s: 200, b: ok }]);
  assert.equal((await reviewSheet(c, job(c, '2033-01-04'))).ok, true); assert.equal(urls.length, 2); assert.ok(urls[1].includes('/m2:'));
});
test('everything fails: no review (null), so the stage waits and retries later', async () => {
  seq(Array(8).fill({ s: 503, b: {} }));
  assert.equal(await reviewSheet(c, job(c, '2033-01-05')), null);
});
test('a hung call times out and the next model is used (no same-model retry)', async () => {
  const urls = []; const replies = [{ hang: true }, { s: 200, b: ok }];
  globalThis.fetch = async (u, o) => { urls.push(String(u)); const x = replies.shift();
    if (x.hang) return new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(o.signal.reason)));
    return { status: x.s, ok: true, json: async () => x.b }; };
  const ch = mk(); ch.brain.gemini.timeout_seconds = 0.2; await loadStyle(ch);
  assert.equal((await reviewSheet(ch, job(ch, '2033-01-06'))).ok, true);
  assert.equal(urls.length, 2); assert.ok(urls[0].includes('/m1:') && urls[1].includes('/m2:'));
});
