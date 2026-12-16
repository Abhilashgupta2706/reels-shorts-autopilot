import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rewriteRequest, rewriteText } from '../src/rewrite.js';

const err = (fb) => Object.assign(new Error('preflight failed'), fb === undefined ? {} : { specFeedback: fb });
const job = (o = {}) => ({ stage: 'build', s: { brain: 'claude_code', ...o } });
const cfg = (o) => ({ run: o || {} });

test('a build error with findings on a machine-written spec asks for a rewrite', () => {
  const r = rewriteRequest(cfg(), job(), err('OVERLAP head vs card'));
  assert.deepEqual(r, { used: 0, max: 2, feedback: 'OVERLAP head vs card' });
});
test('a plain build error (no findings) is an ordinary failure', () => assert.equal(rewriteRequest(cfg(), job(), err()), null));
test('only the build stage rewrites (a voice error with findings does not)', () => assert.equal(rewriteRequest(cfg(), job({}) && { stage: 'voice', s: { brain: 'claude_code' } }, err('x')), null));
test('a spec you pasted, queued or put in the inbox is never rewritten by a machine', () => {
  for (const b of ['manual', 'you (inbox)', undefined]) assert.equal(rewriteRequest(cfg(), job({ brain: b }), err('x')), null, String(b));
});
test('gemini and ollama specs are rewritten too', () => { for (const b of ['gemini', 'ollama']) assert.ok(rewriteRequest(cfg(), job({ brain: b }), err('x'))); });
test('stops after max_spec_rewrites (default 2, configurable)', () => {
  assert.ok(rewriteRequest(cfg(), job({ specRewrites: 1 }), err('x')));
  assert.equal(rewriteRequest(cfg(), job({ specRewrites: 2 }), err('x')), null);
  assert.equal(rewriteRequest(cfg({ max_spec_rewrites: 0 }), job(), err('x')), null);
  assert.ok(rewriteRequest(cfg({ max_spec_rewrites: 3 }), job({ specRewrites: 2 }), err('x')));
});
test('feedback is capped so a huge log cannot blow up the prompt', () => assert.equal(rewriteRequest(cfg(), job(), err('y'.repeat(9000))).feedback.length, 3000));
test('the writer message carries the findings', () => assert.match(rewriteText('EMPTY stage at 3 s'), /EMPTY stage at 3 s/));
test('run.js and brain.js are wired to it (regression: findings reach the writer, a rewrite clears them)', () => {
  const run = fs.readFileSync(new URL('../src/run.js', import.meta.url), 'utf8'), brain = fs.readFileSync(new URL('../src/brain.js', import.meta.url), 'utf8');
  assert.match(run, /rewriteRequest\(cfg, job, e\)/); assert.match(run, /job\.back\('spec'/); assert.match(run, /specFeedback: null/);
  assert.match(brain, /rewriteText\(fb\)/g); assert.equal((brain.match(/job\.s\.specFeedback/g) || []).length, 2);
});
