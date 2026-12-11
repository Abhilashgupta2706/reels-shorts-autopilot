import test from 'node:test';
import assert from 'node:assert/strict';
import { alignWords } from '../src/align.js';

const toks = 'Here are three ways, and number one is the one you won\'t notice.'.split(' ');

test('a comma is timed against the real pause inside the sentence', () => {
  const t = alignWords(toks, 3.41, [{ start: 1.05, end: 1.35 }, { start: 3.33, end: 3.41 }]);
  const ways = toks.indexOf('ways,');
  assert.ok(t[ways][1] <= 1.05, `"ways," must end before the pause (${t[ways][1]})`);
  assert.ok(t[ways + 1][0] >= 1.35, `"and" must start after the pause (${t[ways + 1][0]})`);
  assert.ok(t.at(-1)[1] <= 3.33, 'last word ends where the trailing silence starts');
});

test('without silence info it still spreads the words in order over the sentence', () => {
  const t = alignWords(toks, 3.0, []);
  for (let i = 1; i < t.length; i++) assert.ok(t[i][0] >= t[i - 1][1] - 1e-6, 'words do not overlap');
  assert.ok(t[0][0] < 0.2 && t.at(-1)[1] <= 3.0);
});

test('a leading silence moves the first word later', () => {
  const t = alignWords(toks, 3.0, [{ start: 0, end: 0.25 }]);
  assert.ok(t[0][0] >= 0.25);
});

test('fewer real pauses than commas does not crash', () => {
  const t = alignWords('One, two, three, four.'.split(' '), 2, [{ start: 0.8, end: 1.0 }]);
  assert.equal(t.length, 4);
  assert.ok(t.every(x => x[1] > x[0]));
});
