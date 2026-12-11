// Humanization pass for spoken scripts: the bundled skill (skills/humanization) names the habits that make a script sound
// machine-written; its checker counts them. Used two ways: the writing rules are added to the script prompt, and a script
// with a cluster of tells is sent back for a rewrite. Needs python3 only; without it the check is skipped, never failing the run.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib.js';

const DIR = path.join(ROOT, 'skills', 'humanization');

// Writing rules for the ear, from the skill's references/voiceover.md (without its length table, which the style decides).
export function rules() {
  try {
    const t = fs.readFileSync(path.join(DIR, 'references', 'voiceover.md'), 'utf8');
    const body = t.slice(t.indexOf('## 1.'), t.indexOf('## 6.')) + t.slice(t.indexOf('## 9.'));
    return `\nWRITING FOR THE EAR (from the humanization skill). The narration is spoken by a synthetic voice, so it must read like a person talking, not like text. If any rule here conflicts with the style rules above (length, marks, beats), the style rules win.\n${body.trim()}\n`;
  } catch { return ''; }
}

// -> { hits: number, found: ["category: phrase", ...] } or null when the checker can't run
export function tells(script) {
  try {
    const file = path.join(ROOT, 'work', `.tells-${process.pid}.txt`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, script);
    let out;
    try { out = execFileSync('python3', ['-I', path.join(DIR, 'scripts', 'check_tells.py'), file, '--spoken', '--json'], { encoding: 'utf8', timeout: 20000 }); }
    finally { fs.rmSync(file, { force: true }); }
    const cats = JSON.parse(out).categories || {};
    const found = [];
    let hits = 0;
    for (const [name, c] of Object.entries(cats)) { hits += c.count || 0; for (const h of (c.hits || []).slice(0, 3)) found.push(`${name}: "${h.text}"`); }
    return { hits, found };
  } catch { return null; }
}
