import './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { pickVariant, variantFill } = await import('../src/variants.js');

const def = {
  axes: {
    format: { avoidLast: 2, values: { countdown: { weight: 3, brief: 'N things' }, myth: { brief: 'Not X' }, walk: {} } },
    hook: { values: ['number', 'claim', 'scene'] },
    skin: { values: ['grid', 'dots', 'scan', 'plain'] },
    ending: { per: 'platform', values: { save: { platforms: ['instagram'] }, linked: { platforms: ['youtube'] }, loop: {} } },
  },
  rules: [{ when: { format: 'myth' }, forbid: { hook: ['number'] } }],
  pairs: ['format', 'skin'], pairWindow: 6,
};
const run = (days, d = def, platforms = ['youtube', 'instagram']) => {
  const hist = [];
  for (let i = 0; i < days; i++) hist.push({ date: `2030-01-${String(i + 1).padStart(2, '0')}`, variant: pickVariant(d, hist, { seed: `2030-01-${String(i + 1).padStart(2, '0')}`, platforms }) });
  return hist;
};

test('same date and history give the same pick; no definition gives null', () => {
  const a = pickVariant(def, [], { seed: '2030-01-01', platforms: ['youtube', 'instagram'] });
  assert.deepEqual(a, pickVariant(def, [], { seed: '2030-01-01', platforms: ['youtube', 'instagram'] }));
  assert.equal(pickVariant(null, [], { seed: 'x' }), null);
});

test('a value is not reused within avoidLast videos, and a forbidden pair never appears', () => {
  const h = run(60);
  for (let i = 2; i < h.length; i++) {
    const f = h[i].variant.format;
    assert.ok(f !== h[i - 1].variant.format && f !== h[i - 2].variant.format, `format repeated on day ${i}`);
  }
  for (const r of h) if (r.variant.format === 'myth') assert.notEqual(r.variant.hook, 'number');
});

test('the format + skin combination is not repeated within the pair window', () => {
  const h = run(60);
  for (let i = 6; i < h.length; i++) {
    const key = r => `${r.variant.format}|${r.variant.skin}`;
    assert.ok(!h.slice(i - 6, i).some(r => key(r) === key(h[i])), `pair repeated on day ${i}`);
  }
});

test('every value gets used', () => {
  const h = run(120);
  for (const a of ['format', 'hook', 'skin']) assert.equal(new Set(h.map(r => r.variant[a])).size, Object.keys(Array.isArray(def.axes[a].values) ? Object.fromEntries(def.axes[a].values.map(v => [v, 1])) : def.axes[a].values).length, a);
});

test('a heavier weight is used more often (needs avoidLast below the pool size minus one, or rotation is forced)', () => {
  const w = { axes: { format: { avoidLast: 1, values: { countdown: { weight: 4 }, myth: {}, walk: {} } } } };
  const h = run(300, w, []);
  const n = k => h.filter(r => r.variant.format === k).length;
  assert.ok(n('countdown') > n('myth') * 1.4 && n('countdown') > n('walk') * 1.4, `${n('countdown')} / ${n('myth')} / ${n('walk')}`);
  // with avoidLast 2 and 3 values only one value is left each day, so the weights cannot matter
  const forced = run(30, { axes: { format: { avoidLast: 2, values: { a: { weight: 9 }, b: {}, c: {} } } } }, []);
  assert.deepEqual(forced.slice(3, 9).map(r => r.variant.format).slice(0, 3), forced.slice(6, 12).map(r => r.variant.format).slice(0, 3));
});

test('per-platform axes pick one value per platform, only from values allowed for it', () => {
  for (const r of run(40)) {
    assert.ok(['linked', 'loop'].includes(r.variant.ending.youtube));
    assert.ok(['save', 'loop'].includes(r.variant.ending.instagram));
  }
});

test('a pool of one value, or too few values to avoid repeats, still returns something', () => {
  const tiny = { axes: { format: { avoidLast: 3, values: ['only'] }, skin: { values: ['a', 'b'] } }, pairs: ['format', 'skin'], pairWindow: 10 };
  const h = run(8, tiny, []);
  assert.ok(h.every(r => r.variant.format === 'only' && ['a', 'b'].includes(r.variant.skin)));
});

test('the prompt gets {{variant}}, {{variant_<axis>}} and the chosen value\'s brief', () => {
  const f = variantFill(def, { format: 'myth', hook: 'claim', skin: 'dots', ending: { youtube: 'linked', instagram: 'save' } });
  assert.equal(f.variant_format, 'myth'); assert.equal(f.variant_format_brief, 'Not X');
  assert.equal(f.variant_ending_instagram, 'save');
  assert.match(f.variant, /format: myth; hook: claim; skin: dots; ending: youtube=linked, instagram=save/);
  assert.deepEqual(variantFill(def, null), { variant: '' });
});
