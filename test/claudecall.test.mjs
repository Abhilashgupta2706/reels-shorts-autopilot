// The prompt reaches `claude -p` on stdin (a long prompt as an argument fails with ENAMETOOLONG on Windows). A fake `claude` on PATH records what it gets.
import { cfg, home } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { loadStyle } = await import('../src/style.js');
const { claudeCall } = await import('../src/brain.js');
const { Job } = await import('../src/lib.js');

const c = cfg({ style: 'styles/minimal', theme: 'themes/default.json' });
c.brain = { ...(c.brain || {}), claude_code: { model: 'sonnet' } };
await loadStyle(c);

test('claudeCall sends the prompt on stdin and not in the arguments', async () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fakeclaude-')), out = path.join(bin, 'seen.json');
  fs.writeFileSync(path.join(bin, 'claude'), `#!/usr/bin/env node
let s = ''; process.stdin.on('data', d => s += d).on('end', () => { require('fs').writeFileSync(${JSON.stringify(out)}, JSON.stringify({ argv: process.argv.slice(2), stdin: s })); console.log(JSON.stringify({ result: 'ok', is_error: false })); });
`, { mode: 0o755 });
  const old = process.env.PATH; process.env.PATH = `${bin}${path.delimiter}${old}`;
  try {
    const prompt = 'LONG PROMPT '.repeat(8000);   // about 96 KB
    await claudeCall(c, new Job(c, '2030-03-01'), prompt);
    const seen = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.equal(seen.stdin, prompt);
    assert.ok(!seen.argv.some(a => a.includes('LONG PROMPT')), 'the prompt must not be an argument');
    assert.equal(seen.argv[0], '-p');
  } finally { process.env.PATH = old; }
});
