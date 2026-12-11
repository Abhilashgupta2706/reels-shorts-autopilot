// Long videos: YouTube chapters in the description, and the segment-render helpers' contract (see src/spec.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterList, fullDescription } from '../src/spec.js';

test('chapterList: first chapter is moved to 0:00, formats m:ss and h:mm:ss', () => {
  const out = chapterList([{ t: 3.2, title: 'Intro' }, { t: 72, title: 'Caches' }, { t: 3725, title: 'Late' }]);
  assert.equal(out, '0:00 Intro\n1:12 Caches\n1:02:05 Late');
});

test('chapterList: a chapter less than 10 s after the previous one is dropped, fewer than 3 chapters gives nothing', () => {
  assert.equal(chapterList([{ t: 0, title: 'A' }, { t: 5, title: 'B' }, { t: 40, title: 'C' }, { t: 90, title: 'D' }]), '0:00 A\n0:40 C\n1:30 D');
  assert.equal(chapterList([{ t: 0, title: 'A' }, { t: 30, title: 'B' }]), '');
  assert.equal(chapterList(undefined), '');
});

test('fullDescription: a long video gets the chapter list and no #shorts', () => {
  const spec = { description: 'A long explainer about how DNS works, for developers.', hashtags: ['#DNS'] };
  const d = fullDescription(spec, { shorts: false, chapters: [{ t: 0, title: 'Intro' }, { t: 40, title: 'One' }, { t: 100, title: 'Two' }] });
  assert.match(d, /\n\nChapters:\n0:00 Intro\n0:40 One\n1:40 Two\n\n#DNS$/);
  assert.doesNotMatch(d, /#shorts/);
});
