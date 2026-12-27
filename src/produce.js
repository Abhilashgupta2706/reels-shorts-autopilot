// spec.json → final.mp4. The engine does voice, captions, frame capture, sound, mix and packaging;
// the style pack (src/style.js) decides what every frame looks like.
// Stages: voice → build → render → audio. Each one checkpoints, so a restart skips finished work.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { must, sh, p, h, findFile, readJSON, writeJSON, ledger } from './lib.js';
import { scriptOf } from './spec.js';
import { narrate } from './voice.js';
import { loadStyle } from './style.js';

// engine scripts; a style can override any of them with a file of the same name in <style>/engine/
const SCRIPTS = { render: 'render_frames.py', encode: 'encode_video.sh', sfx: 'sfx_engine.py', bed: 'beat_bed.py',
  mix: 'final_mix.sh', captions: 'captions_from_words.py', marks: 'mark_keywords.py' };
export function script(style, key) {
  const name = SCRIPTS[key] || key, own = path.join(style.dir, 'engine', name);
  return fs.existsSync(own) ? own : p('engine', name);
}
const run = (style, key, args, opts) => {
  const f = script(style, key);
  return f.endsWith('.sh') ? must('sh', [f, ...args], opts) : must('python3', [f, ...args], opts);
};
export const themeFile = cfg => findFile(cfg.theme || 'themes/default.json');
export function theme(cfg) { return readJSON(themeFile(cfg), {}); }

// ---------- voice + captions + keyword boxes ----------
export async function stageVoice(cfg, job) {
  const style = await loadStyle(cfg), spec = job.s.spec, { marked } = scriptOf(spec, style, job.platform);
  fs.writeFileSync(job.f('script_marked.txt'), marked + '\n');
  const plain = (await run(style, 'marks', ['strip', job.f('script_marked.txt')])).trim();
  fs.writeFileSync(job.f('script.txt'), plain + '\n');
  const voice = await narrate(cfg, job, plain);
  fs.writeFileSync(job.f('captions.json'), await run(style, 'captions', [job.f('words.json'), job.f('script.txt')]));
  const map = await sh('python3', [script(style, 'marks'), 'map', job.f('script_marked.txt'), job.f('captions.json')]);
  fs.writeFileSync(job.f('hl.json'), map.stdout.trim() || '{}');
  if (/warning/.test(map.stderr)) job.note(map.stderr.trim());
  return { voice };
}

// ---------- the style builds the page that draws every frame ----------
export async function stageBuild(cfg, job, { useCustom = true } = {}) {
  const style = await loadStyle(cfg), spec = job.s.spec, T = theme(cfg);
  const caps = readJSON(job.f('captions.json'));
  const { segs, tokens } = scriptOf(spec, style, job.platform);
  if (caps.words.length !== tokens) job.note(`warning: ${tokens} script tokens vs ${caps.words.length} caption words`);

  // accent: rotate through the theme's accents, never the same as the previous video
  const accents = T.accents?.length ? T.accents : ['blue', 'green', 'amber'];
  const last = ledger.all().slice(-1)[0]?.accent;
  let accent = accents[ledger.all().length % accents.length];
  if (accent === last && accents.length > 1) accent = accents[(accents.indexOf(accent) + 1) % accents.length];

  const out = await style.mod.build({
    platform: job.platform || null, variant: job.s.variant || null,
    spec, segs, words: caps.words, captions: caps, hl: readJSON(job.f('hl.json'), {}), theme: T, themeFile: themeFile(cfg), accent, useCustom,
    styleDir: style.dir, job: { dir: job.dir, f: (...a) => job.f(...a), note: m => job.note(m) },
    engine: { sh, must, run: (key, args, opts) => run(style, key, args, opts) },
  });
  if (!out?.html || !fs.existsSync(out.html)) throw new Error('style build() did not return an html page');
  writeJSON(job.f('cues.json'), out.cues || []);
  // smoke test: the page must load and report its duration (catches scene errors before rendering)
  const info = await sh('python3', [script(style, 'render'), out.html, '--info'], { timeoutMs: 120000 });
  if (info.code !== 0 || !/DURATION=/.test(info.stdout)) {
    if (out.custom && useCustom) { job.note('custom scene failed to load → building without it'); return stageBuild(cfg, job, { useCustom: false }); }
    throw new Error(`renderer page failed: ${(info.stderr || info.stdout).trim().slice(-600)}`);
  }
  return { DURATION: out.DURATION, sceneStarts: out.sceneStarts || [], accent, custom: !!out.custom, html: path.basename(out.html),
    files: (out.files || []).map(f => path.basename(f)), frames: Number(info.stdout.match(/=(\d+)\s*$/m)?.[1] || 0),
    ...(out.chapters?.length ? { chapters: out.chapters.map(c => ({ t: +Number(c.t).toFixed(2), title: String(c.title) })) } : {}), ...(out.thumbnail ? { thumbnail: true } : {}), ...(out.cover ? { cover: true } : {}) };
}

// ---------- frames (resumable: existing frames are skipped) ----------
// A long video (more than SEGMENT_FRAMES frames, i.e. about 100 s) is rendered and encoded in chunks: each chunk's frames become one small
// segment mp4 and are deleted at once (a 10 min video is 18,000 frames, several GB of JPEGs), and the segments are joined without re-encoding.
// A finished segment is skipped on a re-run, so a crash or a timeout resumes at the chunk it stopped in.
const SEGMENT_FRAMES = 3000, SEGMENT_CHUNK = 1800;
export async function stageRender(cfg, job) {
  const style = await loadStyle(cfg), total = job.s.build.frames;
  const workers = String(Math.max(1, Math.min(4, os.cpus().length)));
  const html = job.f(job.s.build.html), frames = job.f('frames');
  if (total <= SEGMENT_FRAMES) {
    const chunk = 600;
    for (let a = 0; a < total; a += chunk) {
      await run(style, 'render', [html, frames, String(a), String(Math.min(total, a + chunk)), '--workers', workers], { timeoutMs: 40 * 60000 });
      job.note(`frames ${Math.min(total, a + chunk)}/${total}`);
    }
    await run(style, 'encode', [frames, job.f('silent.mp4')]);
    return;
  }
  const segs = [];
  for (let a = 0, k = 0; a < total; a += SEGMENT_CHUNK, k++) {
    const b = Math.min(total, a + SEGMENT_CHUNK), seg = job.f(`seg_${String(k).padStart(3, '0')}.mp4`);
    segs.push(seg);
    if (fs.existsSync(seg)) continue;
    await run(style, 'render', [html, frames, String(a), String(b), '--workers', workers], { timeoutMs: 40 * 60000 });
    await run(style, 'encode', [frames, seg + '.part.mp4', '30', String(a), String(b - a)]);
    fs.renameSync(seg + '.part.mp4', seg);
    fs.rmSync(frames, { recursive: true, force: true });
    job.note(`frames ${b}/${total}`);
  }
  fs.writeFileSync(job.f('segments.txt'), segs.map(s => `file '${s.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
  await must('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', job.f('segments.txt'), '-c', 'copy', '-movflags', '+faststart', job.f('silent.mp4')]);
  for (const s of segs) fs.rmSync(s, { force: true });
}

// ---------- effects + beat + mix + cover ----------
export async function stageAudio(cfg, job) {
  const style = await loadStyle(cfg), D = job.s.build.DURATION, spec = job.s.spec, T = theme(cfg);
  await run(style, 'sfx', [job.f('cues.json'), String(D), job.f('sfx.wav')]);
  await run(style, 'bed', [String(D), job.f('bed.wav'), '--cuts', job.s.build.sceneStarts.join(',')]);
  await run(style, 'mix', [job.f('silent.mp4'), job.f('speech.wav'), job.f('sfx.wav'), job.f('bed.wav'), job.f('final.mp4'), spec.title],
    { env: { BRAND_NAME: T.name || cfg.channel.name || '', BRAND_URL: T.url || '' } });
  await must('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(style.meta.cover_time ?? 1.6), '-i', job.f('final.mp4'), '-frames:v', '1', job.f('cover.png')]);
  if (job.s.build.cover) await drawCover(style, job);
  if (job.s.build.thumbnail) await makeThumbnail(style, job);
  fs.rmSync(job.f('frames'), { recursive: true, force: true });   // keep the disk small
  // source archive: proof the video is yours if someone re-uploads it
  const keep = ['script_marked.txt', 'script.txt', 'words.json', 'captions.json', 'cues.json', 'hl.json', 'spec.json', job.s.build.html, ...(job.s.build.files || [])];
  await sh('zip', ['-qj', job.f('source.zip'), ...keep.map(f => job.f(f)).filter(fs.existsSync)]);
}

// A style may draw its own cover (build() returns cover: true; `render <page> --thumb <out.png>`). It replaces the video frame;
// if drawing fails, the frame stays, so a cover problem never stops a video.
async function drawCover(style, job) {
  const tmp = job.f('cover.drawn.png');
  try {
    await run(style, 'render', [job.f(job.s.build.html), '--thumb', tmp], { timeoutMs: 180000 });
    if (!fs.existsSync(tmp) || !fs.statSync(tmp).size) throw new Error('no file written');
    fs.renameSync(tmp, job.f('cover.png'));
  } catch (e) { job.note(`custom cover failed (${String(e.message).split('\n')[0].slice(0, 120)}): using the video frame`); }
}

// A style that draws its own thumbnail (build() returns thumbnail: true, the page has window.renderThumb()) gets a 1280x720 JPEG under 2 MB.
// A copy is kept in state/thumbnails/ because work/ does not survive between GitHub Actions runs: the comments job sets it on the video once it is live.
async function makeThumbnail(style, job) {
  const png = job.f('thumbnail.png'), jpg = job.f('thumbnail.jpg');
  await run(style, 'render', [job.f(job.s.build.html), '--thumb', png], { timeoutMs: 120000 });
  await must('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=1280:720:flags=lanczos', '-q:v', '3', jpg]);
  if (fs.statSync(jpg).size > 2e6) throw new Error('thumbnail is over 2 MB (YouTube limit)');
  const keep = path.join(h('state', 'thumbnails'), `${job.date}.jpg`);
  fs.mkdirSync(path.dirname(keep), { recursive: true }); fs.copyFileSync(jpg, keep);
  job.set({ thumbnailFile: path.relative(h('.'), keep) });
}
