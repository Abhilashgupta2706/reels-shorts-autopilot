// Shared helpers: config, shell, time (IST), job state, ledger, logging, waiting.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const p = (...a) => path.join(ROOT, ...a);              // engine files (this repo)
// Your channel's settings and data can live in a separate (private) folder: set AGP_HOME to it.
// It holds config.yaml, .env, themes/, queue/, inbox/, state/ and work/. Defaults to this repo.
export const HOME = path.resolve(process.env.AGP_HOME || ROOT);
export const h = (...a) => path.resolve(HOME, ...a);
export const findFile = rel => { const a = h(rel); return fs.existsSync(a) ? a : path.resolve(ROOT, rel); };   // your folder first, then this repo

export function loadConfig() {
  const file = process.env.AGP_CONFIG || (fs.existsSync(h('config.yaml')) ? h('config.yaml') : p('config.example.yaml'));
  const cfg = YAML.parse(fs.readFileSync(file, 'utf8'));
  loadDotEnv();
  if (process.env.AGP_RUNNER) cfg.run.runner = process.env.AGP_RUNNER;
  return cfg;
}
function loadDotEnv() {
  const f = h('.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
export const env = name => (name ? process.env[name] || '' : '');

// ---------- shell ----------
export function sh(cmd, args = [], { cwd = ROOT, input, timeoutMs = 0, env: extra = {}, quiet = true } = {}) {
  return new Promise(resolve => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...extra } });
    let out = '', err = '', timer;
    if (timeoutMs) timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', d => { out += d; if (!quiet) process.stdout.write(d); });
    child.stderr.on('data', d => { err += d; if (!quiet) process.stderr.write(d); });
    child.on('error', e => { err += String(e); });
    child.on('close', code => { clearTimeout(timer); resolve({ code, stdout: out, stderr: err }); });
    if (input !== undefined) child.stdin.end(input); else child.stdin.end();
  });
}
export async function must(cmd, args, opts) {
  const r = await sh(cmd, args, opts);
  if (r.code !== 0) throw new Error(`${cmd} ${args.slice(0, 2).join(' ')} failed (${r.code}): ${(r.stderr || r.stdout).trim().slice(-800)}`);
  return r.stdout;
}

// ---------- time (fixed offset, IST by default) ----------
export function offsetMin(cfg) {
  const m = (cfg.channel.tz_offset || '+05:30').match(/([+-])(\d\d):(\d\d)/);
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}
export function local(cfg, d = new Date()) {   // wall-clock parts in the channel's zone
  const x = new Date(d.getTime() + offsetMin(cfg) * 60000);
  return { y: x.getUTCFullYear(), mo: x.getUTCMonth() + 1, d: x.getUTCDate(), h: x.getUTCHours(), mi: x.getUTCMinutes(), dow: x.getUTCDay() };
}
export function atLocal(cfg, y, mo, d, hhmm) {   // Date for a wall-clock time in the channel's zone
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - offsetMin(cfg) * 60000);
}
export function isoLocal(cfg, date) {           // 2026-12-07T18:00:00+05:30
  const l = local(cfg, date), z = n => String(n).padStart(2, '0');
  return `${l.y}-${z(l.mo)}-${z(l.d)}T${z(l.h)}:${z(l.mi)}:00${cfg.channel.tz_offset}`;
}
export function whenLocal(cfg, date) {          // Tue 8 Dec, 18:00
  const l = local(cfg, date), z = n => String(n).padStart(2, '0');
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][l.dow]} ${l.d} ${M[l.mo - 1]}, ${z(l.h)}:${z(l.mi)}`;
}
export const today = cfg => { const l = local(cfg), z = n => String(n).padStart(2, '0'); return `${l.y}-${z(l.mo)}-${z(l.d)}`; };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- waiting / control flow ----------
export class Wait extends Error {          // "not now, try again at `until`"
  constructor(reason, until) { super(reason); this.until = until; }
}

// ---------- JSON files ----------
export const readJSON = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
export const writeJSON = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1)); };

// ---------- job state (one job per day) ----------
export const STAGES = ['slot', 'analysis', 'spec', 'voice', 'build', 'render', 'audio', 'qc', 'review', 'approve', 'publish', 'post', 'done'];
export class Job {
  constructor(cfg, date) {
    this.cfg = cfg; this.date = date;
    this.file = h('state', 'jobs', `${date}.json`);
    this.dir = h('work', date);
    fs.mkdirSync(this.dir, { recursive: true });
    this.s = readJSON(this.file, { date, stage: 'slot', attempts: {}, log: [] });
  }
  get stage() { return this.s.stage; }
  done(stage, data = {}) {
    Object.assign(this.s, data);
    this.s.stage = STAGES[STAGES.indexOf(stage) + 1];
    this.note(`✓ ${stage}`); this.save();
  }
  set(data) { Object.assign(this.s, data); this.save(); }
  back(stage, why) { this.s.stage = stage; this.note(`↩ back to ${stage}: ${why}`); this.save(); }
  attempt(stage) { this.s.attempts[stage] = (this.s.attempts[stage] || 0) + 1; this.save(); return this.s.attempts[stage]; }
  note(msg) { const line = `${new Date().toISOString()} ${msg}`; this.s.log.push(line); console.log(`[${this.date}] ${msg}`); }
  save() { this.s.updated = new Date().toISOString(); writeJSON(this.file, this.s); }
  f(...a) { return path.join(this.dir, ...a); }
}

// ---------- ledger: every video the agent has made ----------
export const ledger = {
  get file() { return h('state', 'ledger.json'); },
  all() { return readJSON(this.file, []); },
  add(row) { const a = this.all(); a.push(row); writeJSON(this.file, a); },
  update(date, patch) { const a = this.all(); const r = [...a].reverse().find(x => x.date === date && !x.deleted) || [...a].reverse().find(x => x.date === date); if (r) Object.assign(r, patch); writeJSON(this.file, a); },   // a job re-made under the same name has two rows: patch the live (newest not deleted) one, not the old deleted one
};

// ---------- tracks: separate daily streams (e.g. Shorts, Instagram Reels, long videos) ----------
// `tracks:` in config.yaml gives each stream its own posting times, platforms, posts per day and (optionally) style, theme
// and channel wording. No `tracks:` = the single daily video of old. A track's jobs are named <date>-<track>-<n>.
export const tracksOf = cfg => (cfg.tracks && Object.keys(cfg.tracks).length ? Object.entries(cfg.tracks) : null);
// What the finished file must be. Default: a vertical Short/Reel. `kind: long` (or `video:` in a track) makes a landscape long video.
const VIDEO = {
  short: { width: 1080, height: 1920, min_seconds: 25, max_seconds: 120, warn_over_seconds: 70, shorts_tag: true },
  long: { width: 1920, height: 1080, min_seconds: 120, max_seconds: 3600, warn_over_seconds: 3600, shorts_tag: false },
};
export const videoOf = cfg => cfg._video || VIDEO.short;
export function forTrack(cfg, name) {
  const t = cfg.tracks?.[name];
  if (!t) throw new Error(`unknown track "${name}"`);
  if (t.kind && !VIDEO[t.kind]) throw new Error(`track ${name}: kind must be short or long`);
  return { ...cfg, _track: name, _video: { ...VIDEO[t.kind || 'short'], ...(t.video || {}) }, _firstTrack: Object.keys(cfg.tracks)[0],
    ...(t.style ? { style: t.style } : {}), ...(t.theme ? { theme: t.theme } : {}),
    schedule: t.schedule || cfg.schedule, channel: { ...cfg.channel, ...(t.channel || {}) },
    publish: { ...cfg.publish, platforms: t.platforms?.length ? t.platforms : cfg.publish.platforms } };
}
// the ledger rows of this track (rows from before tracks existed belong to the first track)
export const rowsOf = (cfg, rows = ledger.all()) => (cfg._track ? rows.filter(r => (r.track ?? cfg._firstTrack) === cfg._track) : rows);
