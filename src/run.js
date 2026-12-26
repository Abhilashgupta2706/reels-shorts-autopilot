#!/usr/bin/env node
// reels-shorts-autopilot. One short video a day (YouTube Short and/or Instagram Reel), start to scheduled, with checkpoints so nothing is redone.
//   node src/run.js daily            the daily job (vm: loops until done; actions: one pass, cron re-runs it)
//   node src/run.js comments         housekeeping + comment replies (run every few hours)
//   node src/run.js produce <spec>   make a video from a spec file, no publishing (testing)
//   node src/run.js analyze | status | probe-uplika | youtube-auth
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig, Job, ledger, tracksOf, forTrack, rowsOf, today, local, atLocal, isoLocal, whenLocal, sleep, Wait, p, h, readJSON, writeJSON } from './lib.js';
import { analyze } from './analyze.js';
import { writeSpec, reviewSheet } from './brain.js';
import { check as checkSpec } from './spec.js';
import { rewriteRequest } from './rewrite.js';
import { loadStyle, style } from './style.js';
import { nextSlot, queuedFull, notYet, resumeDate } from './slots.js';
import { outputsOf, view, withOutput, checkCtx, forOutputs, outputFor } from './outputs.js';
import { pickVariant } from './variants.js';
let jobCtx = {};   // today's variant + platforms, for the style's check(spec, ctx)
const fingerprintOf = spec => { try { return style().mod.fingerprint?.(spec) || null; } catch { return null; } };   // optional style hook: a small JSON of how the video looked, kept on the ledger row so later videos can avoid looking alike
const check = spec => checkSpec(spec, style(), jobCtx);
import { stageVoice, stageBuild, stageRender, stageAudio } from './produce.js';
import { qc } from './qc.js';
import { publish, probeUplika, prepareUplika, postMeta } from './publish.js';
import { uplikaKey } from './uplika.js';
import { ask, decision, say, telegramReady } from './approve.js';
import { manage, announce, deleteJob, listJob, shortcuts, codeOf } from './manage.js';
import { runComments, housekeeping } from './comments.js';
import { tell, mirror } from './notify.js';
import { authorize } from './youtube.js';

class Fatal extends Error {}


// Pick today's variant (format, skin, hook, ending … as the style defines them) once; it is kept in job state.
function pickFor(cfg, job) {
  const def = style().variants;
  if (!def) return null;
  const v = pickVariant(def, rowsOf(cfg), { seed: job.date, platforms: outputsOf(cfg, style()) || (cfg.publish.platforms?.length ? cfg.publish.platforms : ['youtube']) });
  job.note(`variant: ${Object.entries(v).map(([a, x]) => `${a}=${typeof x === 'object' ? Object.entries(x).map(([p, y]) => `${p}:${y}`).join('/') : x}`).join(' ')}`);
  return v;
}

async function step(cfg, job) {
  const s = job.s;
  jobCtx = checkCtx(cfg, job, style());
  switch (job.stage) {
    case 'slot': {
      const t = nextSlot(cfg);
      return job.done('slot', { slot: t.toISOString(), slotIso: isoLocal(cfg, t) });
    }
    case 'analysis': {
      const a = await analyze(cfg, job);
      job.note(`pillar ${a.pillar}: ${a.why}`);
      return job.done('analysis', { analysis: a, ...(s.variant ? {} : { variant: pickFor(cfg, job) }) });
    }
    case 'spec': {
      const { spec, brain } = await writeSpec(cfg, job);
      job.note(`spec by ${brain}: "${spec.title}" (${check(spec).words} words)`);
      return job.done('spec', { spec, brain, specFeedback: null });
    }
    case 'voice': { const r = await forOutputs(cfg, job, style(), v => stageVoice(cfg, v)); return job.done('voice', r[0][1]); }
    case 'build': {
      const r = await forOutputs(cfg, job, style(), (v) => stageBuild(cfg, v, { useCustom: !s.noCustomScene }));
      let outputs = s.outputs;
      for (const [pf, b] of r) if (pf) outputs = withOutput(outputs, pf, { build: b });
      return job.done('build', { build: r[0][1], ...(outputs ? { outputs } : {}) });
    }
    case 'render': await forOutputs(cfg, job, style(), v => stageRender(cfg, v)); return job.done('render');
    case 'audio': await forOutputs(cfg, job, style(), v => stageAudio(cfg, v)); return job.done('audio');
    case 'qc': {
      const rs = await forOutputs(cfg, job, style(), v => qc(cfg, v));
      const multi = rs.length > 1 || rs[0][0];
      const r = !multi ? rs[0][1] : { ...rs[0][1], ok: rs.every(([, x]) => x.ok),
        errors: rs.flatMap(([pf, x]) => x.errors.map(e => `${pf}: ${e}`)), warnings: rs.flatMap(([pf, x]) => x.warnings.map(w => `${pf}: ${w}`)) };
      if (multi) { let outputs = s.outputs; for (const [pf, x] of rs) outputs = withOutput(outputs, pf, { qc: x }); job.set({ outputs }); }
      job.set({ qc: r });
      if (r.warnings.length) job.note(`qc warnings: ${r.warnings.join('; ')}`);
      if (r.ok) return job.done('qc');
      if (s.testVoice) throw new Fatal('made with the placeholder test voice; set up a real voice (piper/edge)');
      if (s.build.custom && !s.noCustomScene) { job.set({ noCustomScene: true }); return job.back('build', `qc failed with custom scene: ${r.errors.join('; ')}`); }
      throw new Error(`qc failed: ${r.errors.join('; ')}`);
    }
    case 'review': {
      const rr = cfg.review?.enabled ? await forOutputs(cfg, job, style(), v => reviewSheet(cfg, v)) : null;
      const r = !rr ? null : rr.length === 1 ? rr[0][1] : { ok: rr.every(([, x]) => !x || x.ok), issues: rr.flatMap(([pf, x]) => (x?.issues || []).map(i => `${pf}: ${i}`)) };
      job.set({ review: r });
      if (!r && cfg.review?.enabled && cfg.review.require) {
        const used = s.reviewWaits || 0, max = cfg.review.retries ?? 6;   // no reviewer answered (e.g. Gemini overloaded): wait and look again on a later run, a few times, before holding for good
        if (used < max) { job.set({ reviewWaits: used + 1 }); job.note(`no reviewer answered; trying again later (${used + 1}/${max})`); throw new Wait(`no reviewer answered (${used + 1}/${max})`, new Date(Date.now() + (cfg.review.retry_minutes ?? 30) * 60000)); }
        await tell(cfg, `👀 No reviewer (Claude or Gemini) could look at "${s.spec.title}". Held: not scheduled (review.require is on).`); throw new Fatal('held: no reviewer answered');
      }
      if (r && !r.ok) {
        await tell(cfg, `👀 Review found issues in "${s.spec.title}":\n- ${(r.issues || []).join('\n- ')}${cfg.review.block_on_fail ? '\nHeld: not scheduled.' : `\nIt will still be scheduled for ${whenLocal(cfg, new Date(s.slot))}${cfg.approval?.enabled ? '; tap ⏭ on the video if you agree' : '; tap 🗑 Delete on the video message if you agree'}.`}`);
        if (cfg.review.block_on_fail) throw new Fatal('held after review');
      }
      return job.done('review');
    }
    case 'approve': {                       // your OK on Telegram before scheduling (needs Uplika + Telegram)
      const A = cfg.approval || {};
      if (!A.enabled || !uplikaKey(cfg) || !telegramReady(cfg)) return job.done('approve', { approval: { decision: 'not asked' } });
      const l = local(cfg), endOfDay = atLocal(cfg, l.y, l.mo, l.d, A.latest || '23:00');
      const deadline = new Date(Math.min(new Date(s.slot) - (A.hours_before_slot ?? 2) * 36e5, endOfDay));
      if (!s.approval?.askedAt) {
        await prepareUplika(cfg, job);       // upload now, so later runs (fresh CI machines) need no video file
        await ask(cfg, view(job, outputsOf(cfg, style())?.[0]), { deadline, onTimeout: A.on_timeout });
        job.set({ approval: { askedAt: new Date().toISOString(), deadline: deadline.toISOString() } });
        job.note(`asked for your OK on Telegram (deadline ${isoLocal(cfg, deadline)})`);
      }
      const d = await decision(cfg, job);
      if (d === 'yes') { await say(cfg, `👍 Scheduling "${s.spec.title}" for ${whenLocal(cfg, new Date(s.slot))}.`); return job.done('approve', { approval: { ...s.approval, decision: 'yes', at: new Date().toISOString() } }); }
      if (d === 'no') { await say(cfg, `⏭ Skipped "${s.spec.title}". Nothing will be posted for ${whenLocal(cfg, new Date(s.slot))}.`); job.set({ approval: { ...s.approval, decision: 'no' } }); throw new Fatal('skipped by you on Telegram'); }
      if (Date.now() >= new Date(s.approval.deadline).getTime()) {
        if (A.on_timeout === 'skip') { await say(cfg, `⏭ No answer, so "${s.spec.title}" was skipped.`); throw new Fatal('no answer on Telegram by the deadline (on_timeout: skip)'); }
        await say(cfg, `⏰ No answer, so "${s.spec.title}" is being scheduled as planned.`);
        return job.done('approve', { approval: { ...s.approval, decision: 'timeout' } });
      }
      throw new Wait('waiting for your OK on Telegram', new Date(Math.min(Date.now() + (cfg.run.poll_minutes || 20) * 60000, new Date(s.approval.deadline).getTime())));
    }
    case 'publish': {
      if (new Date(s.slot) - Date.now() < 15 * 60000) {           // slot too close now → next free one
        const t = nextSlot(cfg); job.set({ slot: t.toISOString(), slotIso: isoLocal(cfg, t) }); job.note(`slot moved to ${s.slotIso}`);
      }
      const res = await publish(cfg, job);
      const row = { date: job.date, ...(s.track ? { track: s.track } : {}), ...(s.thumbnailFile ? { thumb: s.thumbnailFile } : {}), slot: s.slot, title: s.spec.title, pillar: s.spec.pillar, pattern: s.spec.pattern, ...(s.variant ? { variant: s.variant } : {}), ...(fingerprintOf(s.spec) ? { fp: fingerprintOf(s.spec) } : {}), ...(s.demand ? { demand: s.demand.source } : {}), via: res.via, postId: res.postId || null, posts: res.posts || null, videoId: res.videoId || null, url: res.url || null, accent: s.build.accent };
      row.code = codeOf(row);                // short unique ID shown in every Telegram message and used by 🗑 / ⏩
      ledger.add(row);
      const meta = { ...postMeta(cfg, job), failed: res.failed };
      const outs = outputsOf(cfg, style()), main = view(job, outs?.[0]), cov = view(job, outputFor(outs, 'instagram'));
      const extra = (outs || []).slice(1).map(pf => ({ file: view(job, pf).f('final.mp4'), label: pf }));
      if (res.via === 'uplika' && await announce(cfg, row, { video: main.f('final.mp4'), cover: fs.existsSync(main.f('thumbnail.jpg')) ? main.f('thumbnail.jpg') : cov.f('cover.png'), file: main.f('contact.jpg'), meta, extra }) && (await shortcuts(cfg).catch(() => {}), true)) return job.done('publish', { publish: res });
      if (!res.manual) await tell(cfg, `✅ Scheduled "${s.spec.title}" for ${s.slotIso} via ${res.via} (brain: ${s.brain}).\nCancel before then if you don't like it.${s.qc?.warnings?.length ? `\nQC notes: ${s.qc.warnings.join('; ')}` : ''}`, { file: main.f('contact.jpg') });
      return job.done('publish', { publish: res });
    }
    case 'post': {
      const row = ledger.all().find(r => r.date === job.date);
      if (row) job.note(`after publish: ${(await housekeeping(cfg, row).catch(e => [e.message])).join(', ') || 'video not on YouTube yet; the comments run will add it to its playlist'}`);
      return job.done('post');
    }
  }
}

// Claude Code keeps sessions in ~/.claude/projects; GitHub Actions machines are wiped, so carry them in state/.
const CLAUDE_PROJECTS = path.join(os.homedir(), '.claude', 'projects');
function carryClaude(cfg, dir) {
  if (cfg.run.runner !== 'actions') return;
  const store = h('state', 'claude-projects');
  const [from, to] = dir === 'in' ? [store, CLAUDE_PROJECTS] : [CLAUDE_PROJECTS, store];
  if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true });
}

// The daily job. Without `tracks:` in the config it makes today's one video. With tracks, each track (Shorts, Reels, …) has its
// own posts_per_day, schedule and platforms; its jobs run one after the other (<date>-<track>-1, -2 …), and a track that is
// waiting (usage limit, your answer) doesn't hold up the others.
async function daily(cfg) {
  await manage(cfg).catch(e => console.warn('manage:', e.message));   // 🗑 / ⏩ answers for posts already scheduled
  const tr = tracksOf(cfg);
  if (!tr) return void await runDay(cfg, today(cfg));
  for (const [name, t] of tr) {
    const tc = forTrack(cfg, name);
    await loadStyle(tc);
    for (let n = 1; n <= (t.posts_per_day || 1); n++) {
      const key = trackJobKey(cfg, tr, name, n);
      // a track doesn't run ahead of its schedule: with fewer slots than days (e.g. a skipped weekday) it would queue up for ever
      if (!fs.existsSync(h('state', 'jobs', `${key}.json`)) && queuedFull(tc, t)) { console.log(notYet(tc, t) ? `${name}: paused until ${resumeDate(t)}, not making a video yet` : `${name}: enough posts already queued, not making another yet`); break; }
      const st = await runDay(tc, key);
      if (st === 'waiting') break;           // the next post of this track starts after this one is scheduled
    }
  }
}

// job names: <date>-<track>-<n>; switching to tracks mid-day lets today's unfinished single-video job (named just <date>) carry on as the first track's first post
function trackJobKey(cfg, tr, name, n) {
  const legacy = n === 1 && name === tr[0][0] && fs.existsSync(h('state', 'jobs', `${today(cfg)}.json`));
  return legacy ? today(cfg) : `${today(cfg)}-${name}-${n}`;
}
// `node src/run.js idle`: exit 0 when a run would do nothing (every job of today is finished, failed or waiting, and no track needs a
// new one), so a CI workflow can skip its long setup. Waiting on new Telegram input is for the workflow to check.
function idle(cfg) {
  const tr = tracksOf(cfg), jobDone = key => {
    const s = readJSON(h('state', 'jobs', `${key}.json`));
    return s && (s.stage === 'done' || s.failed || (s.waitUntil && new Date(s.waitUntil) > new Date()));
  };
  if (!tr) return jobDone(today(cfg));
  for (const [name, t] of tr) {
    const tc = forTrack(cfg, name);
    for (let n = 1; n <= (t.posts_per_day || 1); n++) {
      const key = trackJobKey(cfg, tr, name, n);
      if (jobDone(key)) continue;
      if (!fs.existsSync(h('state', 'jobs', `${key}.json`)) && queuedFull(tc, t)) break;
      return false;
    }
  }
  return true;
}

// → 'done' | 'failed' | 'waiting'
async function runDay(cfg, date) {
  const job = new Job(cfg, date);
  if (job.stage === 'done' || job.s.failed) { console.log(`${date}: ${job.s.failed ? 'failed earlier: ' + job.s.failed : 'done'}`); return job.s.failed ? 'failed' : 'done'; }
  const l = local(cfg), giveUp = atLocal(cfg, l.y, l.mo, l.d, cfg.run.give_up_at || '21:00');
  if (job.s.waitUntil && new Date(job.s.waitUntil) > new Date() && cfg.run.runner === 'actions' && process.env.AGP_FORCE !== '1') { console.log(`${date}: waiting until ${job.s.waitUntil}`); return 'waiting'; }
  // Actions: a delayed or stray scheduled run must not start tomorrow's video in the middle of the night.
  // A manual "Run workflow" (or AGP_START_NOW=1) still starts it at any time.
  const startAfter = cfg.run.start_after || '06:00', hm = `${String(l.h).padStart(2, '0')}:${String(l.mi).padStart(2, '0')}`;
  if (job.stage === 'slot' && cfg.run.runner === 'actions' && hm < startAfter
      && process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' && process.env.AGP_START_NOW !== '1') {
    console.log(`${date}: not starting before ${startAfter} (now ${hm}); a manual run starts it any time`); return 'waiting';
  }
  if (cfg._track && job.s.track !== cfg._track) job.set({ track: cfg._track });
  carryClaude(cfg, 'in');
  // a fresh machine (GitHub Actions) has no work files: redo production from the voice, keeping the spec
  const v0 = view(job, outputsOf(cfg, style())?.[0]);   // with per-platform outputs, the files are in work/<date>/<platform>/
  const needs = { build: 'captions.json', render: v0.s.build?.html || 'short.html', audio: 'silent.mp4', qc: 'final.mp4', review: 'final.mp4', approve: 'final.mp4', publish: 'final.mp4' };
  const uploaded = job.s.uplikaMedia && ['approve', 'publish'].includes(job.stage) && (job.s.approval?.askedAt || job.stage === 'publish');
  if (needs[job.stage] && !uploaded && !fs.existsSync(v0.f(needs[job.stage]))) {
    writeJSON(job.f('spec.json'), job.s.spec);
    job.back('voice', 'work files missing on this machine');
  }
  try {
    while (job.stage !== 'done') {
      try {
        await step(cfg, job);
        job.set({ waitUntil: null });
      } catch (e) {
        if (e instanceof Wait) {
          job.note(`⏸ ${e.message} → until ${isoLocal(cfg, e.until)}`);
          job.set({ waitUntil: e.until.toISOString() });
          if (e.until > giveUp && STAGES_BEFORE_PUBLISH.includes(job.stage)) {
            if (e.limit && !job.s.brainFailed?.includes('claude_code')) {  // limit resets after today's cut-off → don't wait, use the next brain
              job.set({ brainFailed: [...(job.s.brainFailed || []), 'claude_code'] }); continue;
            }
            throw new Fatal(`still waiting at the ${cfg.run.give_up_at} cut-off (${e.message})`);
          }
          await mirror(cfg, job);
          if (cfg.run.runner === 'actions') return 'waiting';
          await sleep(Math.max(60000, e.until - Date.now()));
          continue;
        }
        if (e instanceof Fatal) throw e;
        const rw = rewriteRequest(cfg, job, e);   // the render stage rejected a machine-written spec: the writer gets the findings once or twice
        if (rw) { job.note(`✗ ${job.stage}: ${e.message.slice(0, 300)}`); job.set({ specRewrites: rw.used + 1, specFeedback: rw.feedback }); job.back('spec', `render stage rejected the spec, asking the writer to fix it (${rw.used + 1}/${rw.max})`); continue; }
        const n = job.attempt(job.stage);
        job.note(`✗ ${job.stage} (attempt ${n}): ${e.message.slice(0, 500)}`);
        if (n >= (cfg.run.max_attempts_per_stage || 3)) throw new Fatal(`${job.stage}: ${e.message.slice(0, 300)}`);
        await sleep(20000);
      } finally { await mirror(cfg, job); }
    }
    job.note('done for today');
    return 'done';
  } catch (e) {
    job.set({ failed: e.message });
    await tell(cfg, `❌ ${cfg._track ? `The ${cfg._track} video (${date})` : "Today's video"} stopped: ${e.message}\nLog: state/jobs/${date}.json`);
    return 'failed';
  } finally { carryClaude(cfg, 'out'); }
}
const STAGES_BEFORE_PUBLISH = ['slot', 'analysis', 'spec', 'voice', 'build', 'render', 'audio', 'qc', 'review'];

async function produce(cfg, specFile, opts) {   // test path: spec → final.mp4, no publish
  const spec = readJSON(specFile);
  const job = new Job(cfg, `test-${path.basename(specFile, '.json')}`);
  let variant = job.s.variant;
  if (!variant && style().variants) {            // test render: today's pick, or --variant=format:myth,skin:dots to force values
    variant = pickFor(cfg, job);
    for (const kv of String(opts.variant || '').split(',').filter(Boolean)) { const [a, v] = kv.split(':'); if (a && v) variant[a] = v; }
  }
  job.set({ variant: variant || null });
  jobCtx = checkCtx(cfg, job, style());
  const c = check(spec);
  if (!c.ok) { console.error('spec problems:\n- ' + c.errors.join('\n- ')); process.exit(1); }
  if (opts.voice) cfg.voice.order = [opts.voice];
  if (job.stage === 'slot' || job.stage === 'done' || JSON.stringify(job.s.spec) !== JSON.stringify(spec)) {   // new or changed spec → start over
    job.set({ slot: new Date(Date.now() + 864e5).toISOString(), slotIso: isoLocal(cfg, new Date(Date.now() + 864e5)), spec, analysis: { pillar: spec.pillar }, outputs: null, stage: 'voice', attempts: {} });
    writeJSON(job.f('spec.json'), spec);
    if (!fs.existsSync(job.f('posts.json'))) writeJSON(job.f('posts.json'), []);
  }
  for (const st of ['voice', 'build', 'render', 'audio', 'qc']) {
    if (job.stage !== st) continue;
    const t0 = Date.now();
    await step(cfg, job).catch(e => { if (st === 'qc' && job.s.qc) return; throw e; });
    console.log(`  ${st} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  console.log(JSON.stringify(job.s.qc, null, 1));
  for (const pf of outputsOf(cfg, style()) || [null]) console.log(`→ ${view(job, pf).f('final.mp4')}\n→ ${view(job, pf).f('contact.jpg')}`);
}

const [cmd, arg, ...rest] = process.argv.slice(2);
const flags = Object.fromEntries(rest.concat(arg || []).filter(x => x.startsWith('--')).map(x => x.slice(2).split('=')));
// `produce spec.json --track=instagram` renders with that track's style, theme and platforms (the daily job does this on its own)
const cfg = cmd === 'produce' && flags.track ? forTrack(loadConfig(), flags.track) : loadConfig();
await loadStyle(cfg);
switch (cmd) {
  case 'daily': await daily(cfg); break;
  case 'idle': process.exit(idle(cfg) ? 0 : 1);
  case 'comments': await manage(cfg).catch(e => console.warn('manage:', e.message)); await runComments(cfg); break;
  case 'produce': await produce(cfg, path.resolve(process.env.AGP_CWD || process.cwd(), arg), flags); break;
  case 'analyze': { const j = new Job(cfg, `analyze-${today(cfg)}`); console.log(await analyze(cfg, j)); break; }
  case 'status': {
    const dir = h('state', 'jobs'), names = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.startsWith(today(cfg)) && f.endsWith('.json')).sort() : [];
    for (const f of names) { const j = readJSON(path.join(dir, f)); console.log(`${j.date} · ${j.stage} · ${j.spec?.title || ''}\n${j.log.slice(-15).join('\n')}`); }
    if (!names.length) console.log('no job today yet');
    break;
  }
  case 'delete': await deleteJob(cfg, arg); break;
  case 'list': await listJob(cfg); break;
  case 'probe-uplika': await probeUplika(cfg); break;
  case 'youtube-auth': await authorize(cfg); break;
  default: console.log('usage: node src/run.js daily|comments|idle|list|delete <job or ID>|produce <spec.json> [--voice=test]|analyze|status|probe-uplika|youtube-auth');
}
