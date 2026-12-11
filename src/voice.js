// Narration: speech.wav + words.json ([{word,start,end}] in seconds), from the first voice that works.
//   piper : local, free, offline. One file per sentence, word times spread by length inside each sentence.
//   edge  : Microsoft Edge read-aloud via the edge-tts package (unofficial, can break).
//   test  : silent placeholder at ~155 wpm. Only for dry runs; never publish it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { must, sh, p, findFile, readJSON, writeJSON } from './lib.js';

const dur = async f => Number((await must('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])).trim());

export async function narrate(cfg, job, script) {
  const order = cfg.voice.order || ['piper'];
  const errors = [];
  for (const name of order) {
    try {
      await VOICES[name](cfg, job, script);
      const words = readJSON(job.f('words.json'), []);
      if (words.length < script.split(/\s+/).length * 0.6) throw new Error(`only ${words.length} word timings`);
      return name;
    } catch (e) { errors.push(`${name}: ${e.message.slice(0, 200)}`); job.note(`voice ${name} failed: ${e.message.slice(0, 200)}`); }
  }
  throw new Error(`no voice worked → ${errors.join(' | ')}`);
}

const sentences = s => s.match(/[^.?!]+[.?!]+["')\]]*|[^.?!]+$/g).map(x => x.trim()).filter(Boolean);

const VOICES = {
  async piper(cfg, job, script) {
    const model = findFile(cfg.voice.piper.model);
    if (!fs.existsSync(model)) throw new Error(`voice model missing: ${cfg.voice.piper.model} (run deploy/setup.sh)`);
    const gap = cfg.voice.piper.sentence_gap ?? 0.18, parts = [], words = [];
    let t = 0;
    const list = sentences(script);
    for (let i = 0; i < list.length; i++) {
      const out = job.f(`tts_${i}.wav`);
      // identical sentences (same voice model) are spoken once and reused, e.g. by the other platform's version of a video
      const cache = path.join(path.dirname(job.dir), '.tts-cache', crypto.createHash('sha1').update(`${cfg.voice.piper.model}:${fs.statSync(model).mtimeMs}\n${list[i]}`).digest('hex') + '.wav');
      if (fs.existsSync(cache)) fs.copyFileSync(cache, out);
      else { await must('piper', ['--model', model, '--output_file', out], { input: list[i] }); fs.mkdirSync(path.dirname(cache), { recursive: true }); fs.copyFileSync(out, cache); }
      const d = await dur(out);
      // spread the sentence's words over its audio by character length (good enough for word-by-word captions)
      const toks = list[i].split(/\s+/), lead = 0.08, usable = Math.max(0.2, d - lead - 0.12);
      const weight = toks.map(w => w.replace(/[^\w]/g, '').length + 2), total = weight.reduce((a, b) => a + b, 0);
      let c = t + lead;
      toks.forEach((w, k) => { const len = usable * weight[k] / total; words.push({ word: w, start: +c.toFixed(3), end: +(c + len * 0.9).toFixed(3) }); c += len; });
      parts.push(out); t += d + gap;
    }
    const silence = job.f('gap.wav');
    const rate = (await must('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', parts[0]])).trim();
    await must('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `anullsrc=r=${rate}:cl=mono`, '-t', String(gap), silence]);
    fs.writeFileSync(job.f('concat.txt'), parts.map(f => `file '${f}'\nfile '${silence}'`).join('\n'));
    await must('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', job.f('concat.txt'), '-ar', '48000', '-ac', '1', job.f('speech.wav')]);
    writeJSON(job.f('words.json'), words);
  },

  async edge(cfg, job, script) {
    fs.writeFileSync(job.f('script_voice.txt'), script);
    const r = await sh('python3', [p('tools/edge_words.py'), job.f('script_voice.txt'), cfg.voice.edge.voice, cfg.voice.edge.rate || '+0%', job.f('speech.mp3'), job.f('words.json')], { timeoutMs: 180000 });
    if (r.code !== 0) throw new Error(r.stderr.trim().split('\n').pop());
    await must('ffmpeg', ['-y', '-loglevel', 'error', '-i', job.f('speech.mp3'), '-ar', '48000', '-ac', '1', job.f('speech.wav')]);
  },

  async test(cfg, job, script) {
    const toks = script.split(/\s+/), words = [];
    let t = 0.3;
    for (const w of toks) { const len = 0.22 + w.length * 0.025; words.push({ word: w, start: +t.toFixed(3), end: +(t + len).toFixed(3) }); t += len + (/[.?!]$/.test(w) ? 0.35 : /,$/.test(w) ? 0.15 : 0.05); }
    await must('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=48000', '-af', 'volume=0.02', '-t', String(t + 0.3), '-ac', '1', job.f('speech.wav')]);
    writeJSON(job.f('words.json'), words);
    job.set({ testVoice: true });
  },
};
