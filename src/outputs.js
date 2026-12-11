// Per-platform outputs. A style that lists `outputs: ["youtube", "instagram"]` in style.json gets one build, render,
// mix and QC per platform that is in publish.platforms: build(ctx) receives ctx.platform, and each platform's files
// live in work/<date>/<platform>/ (final.mp4, cover.png …). A style without `outputs` is untouched: one video.
import fs from 'node:fs';
import path from 'node:path';

export function outputsOf(cfg, style) {
  const declared = style?.meta?.outputs;
  if (!Array.isArray(declared) || !declared.length) return null;
  const want = (cfg.publish?.platforms?.length ? cfg.publish.platforms : ['youtube']).map(x => String(x).toLowerCase());
  const outs = declared.map(x => String(x).toLowerCase()).filter(x => want.includes(x));
  return outs.length ? outs : null;
}

// Files the AI writes into the job folder before the platform split; every platform reads the same one.
const SHARED = ['spec.json', 'scene.custom.js'];

// A job whose files live in work/<date>/<platform>/ and whose `s.build` / `s.qc` are that platform's.
// Everything else (spec, slot, log, set(), note()) is the real job.
export function view(job, platform) {
  if (!platform) return job;
  const dir = path.join(job.dir, platform);
  fs.mkdirSync(dir, { recursive: true });
  return new Proxy(job, {
    get(t, k) {
      if (k === 'platform') return platform;
      if (k === 'dir') return dir;
      if (k === 'f') return (...a) => path.join(SHARED.includes(a[0]) ? t.dir : dir, ...a);
      if (k === 's') return { ...t.s, build: t.s.outputs?.[platform]?.build ?? t.s.build, qc: t.s.outputs?.[platform]?.qc ?? t.s.qc };
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
}

// Which output a platform's post uses: its own, or the first one when the style has no output for that platform.
export const outputFor = (outs, platform) => (!outs ? null : outs.includes(platform) ? platform : outs[0]);

// outputs[platform] = { build, qc }, saved in job state so a later run (fresh CI machine) knows each platform's result.
export const withOutput = (outputs, platform, patch) => ({ ...(outputs || {}), [platform]: { ...(outputs?.[platform] || {}), ...patch } });

// What the style's check(spec, ctx) and the spec word count need to know about today's job.
export const checkCtx = (cfg, job, style) => ({ variant: job.s.variant || null, platforms: outputsOf(cfg, style) || undefined });

// Run fn(job-or-view, platform) for each output (or once, with platform null, for a style without outputs).
export async function forOutputs(cfg, job, style, fn) {
  const outs = outputsOf(cfg, style) || [null], res = [];
  for (const pf of outs) res.push([pf, await fn(view(job, pf), pf)]);
  return res;
}
