// The review sheet must not sample a page turn or camera move: such a still looks blank or cut off and held good videos (2 Jan 2027).
import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetTimes } from '../src/qc.js';

const D = 57.3, motion = (fast) => Array.from({ length: 573 }, (_, i) => [i / 10, fast.some(([a, b]) => i / 10 >= a && i / 10 <= b) ? 40 : 2]);

test('a sample inside a fast move goes to the nearest calm moment; the others stay put', () => {
  const base = sheetTimes(D), got = sheetTimes(D, motion([[5, 5.6]]));
  assert.ok(got[1] < 5 || got[1] > 5.6, `still mid-move at ${got[1]}`);
  assert.ok(Math.abs(got[1] - base[1]) <= 0.8);
  assert.deepEqual(got.filter((_, i) => i !== 1), base.filter((_, i) => i !== 1));
});

test('the opening frame never moves, and a long fast stretch keeps the fixed time', () => {
  const base = sheetTimes(D);
  assert.deepEqual(sheetTimes(D, motion([[0, 0.5], [3, 8]])), base);
});
