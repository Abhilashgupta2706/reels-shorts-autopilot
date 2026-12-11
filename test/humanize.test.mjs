import './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { tells, rules } = await import('../src/humanize.js');
const { check } = await import('../src/spec.js');

test('rules() returns the spoken-writing guidance', () => assert.match(rules(), /WRITING FOR THE EAR/));

test('a machine-sounding script has many tells, a plain one few', () => {
  const bad = tells("In today's fast-paced world, it's not just a phone. It's a revolution. Let's dive in. This is a testament to robust engineering that stands as a pivotal moment.");
  const good = tells('Your phone opens an app in under a second. It does that by keeping the last screen in memory. The cost is battery.');
  assert.ok(bad.hits >= 4, JSON.stringify(bad));
  assert.ok(good.hits <= 1, JSON.stringify(good));
});

test('spec check rejects a cluster of tells only when humanize is on', () => {
  const style = { dir: 'x', schema: null, meta: { words: [1, 200] }, mod: { segments: () => [{ text: "In today's digital landscape, it's not just a phone. It's a revolution. Let's dive in. A testament to robust, pivotal engineering." }] } };
  const spec = { title: 'A phone is not just a phone', pillar: 1, description: 'x'.repeat(50), tags: ['a', 'b', 'c'] };
  assert.equal(check(spec, style, {}).ok, true);
  const r = check(spec, style, { humanize: { max_tells: 2 } });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /machine-written/);
});
