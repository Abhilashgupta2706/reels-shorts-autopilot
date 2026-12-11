// Narration: speech.wav + words.json ([{word,start,end}] in seconds), from the first voice that works.
//   kokoro: local, free, Apache-2.0 model, natural prosody (recommended). Same per-sentence method as piper.
//   piper : local, free, offline. One file per sentence, word times spread by length inside each sentence.
//   edge  : Microsoft Edge read-aloud via the edge-tts package (unofficial, can break).
//   test  : silent placeholder at ~155 wpm. Only for dry runs; never publish it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { must, sh, p, findFile, readJSON, writeJSON } from './lib.js';
import { alignWords } from './align.js';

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

// silences inside a sentence's wav, for word alignment (empty if ffmpeg can't tell: the estimate then falls back to length only)
async function silences_of(file) {
  const r = await sh('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-38dB:d=0.06', '-f', 'null', '-']);
  const out = [], txt = r.stderr || '';
  let st = null;
  for (const m of txt.matchAll(/silence_(start|end): (-?[\d.]+)/g)) { if (m[1] === 'start') st = Math.max(0, +m[2]); else if (st !== null) { out.push({ start: st, end: +m[2] }); st = null; } }
  if (st !== null) { const d = await dur(file); out.push({ start: st, end: d }); }   // silence runs to the end of the file
  return out;
}

const sentences = s => s.match(/[^.?!]+[.?!]+["')\]]*|[^.?!]+$/g).map(x => x.trim()).filter(Boolean);

// Shared by the sentence-by-sentence voices (piper, kokoro): one wav per sentence (identical sentences are spoken once and
// reused, e.g. by the other platform's version of a video), then one speech.wav and words.json. Word times inside each
// sentence come from align.js (real pauses + character length), good enough for word-by-word captions.
//   speak(todo: [{text, out}]) writes the missing wavs · gap(sentence) = seconds of silence after it · id = what makes a cached wav stale
async function bySentence(job, script, { id, speak, gap }) {
  const list = sentences(script), cacheDir = path.join(path.dirname(job.dir), '.tts-cache');
  const items = list.map((text, i) => ({ text, out: job.f(`tts_${i}.wav`), cache: path.join(cacheDir, crypto.createHash('sha1').update(`${id}\n${text}`).digest('hex') + '.wav') }));
  const todo = items.filter(x => !fs.existsSync(x.cache));
  if (todo.length) {
    await speak(todo);
    fs.mkdirSync(cacheDir, { recursive: true });
    for (const x of todo) { if (!fs.existsSync(x.out)) throw new Error('voice wrote no audio for: ' + x.text.slice(0, 40)); fs.copyFileSync(x.out, x.cache); }
  }
  const parts = [], words = [], silences = new Map();
  let t = 0;
  for (const x of items) {
    if (fs.existsSync(x.cache)) fs.copyFileSync(x.cache, x.out);
    const d = await dur(x.out), g = gap(x.text);
    const toks = x.text.split(/\s+/), times = alignWords(toks, d, await silences_of(x.out));
    toks.forEach((w, k) => words.push({ word: w, start: +(t + times[k][0]).toFixed(3), end: +(t + times[k][1]).toFixed(3) }));
    parts.push([x.out, g]); t += d + g;
  }
  const rate = (await must('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', parts[0][0]])).trim();
  for (const [, g] of parts) if (!silences.has(g)) {
    const f = job.f(`gap_${Math.round(g * 1000)}.wav`);
    await must('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `anullsrc=r=${rate}:cl=mono`, '-t', String(g), f]);
    silences.set(g, f);
  }
  fs.writeFileSync(job.f('concat.txt'), parts.map(([f, g]) => `file '${f}'\nfile '${silences.get(g)}'`).join('\n'));
  await must('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', job.f('concat.txt'), '-ar', '48000', '-ac', '1', job.f('speech.wav')]);
  writeJSON(job.f('words.json'), words);
}

const VOICES = {
  async piper(cfg, job, script) {
    const model = findFile(cfg.voice.piper.model);
    if (!fs.existsSync(model)) throw new Error(`voice model missing: ${cfg.voice.piper.model} (run deploy/setup.sh)`);
    const gap = cfg.voice.piper.sentence_gap ?? 0.18;
    await bySentence(job, script, {
      id: `${cfg.voice.piper.model}:${fs.statSync(model).mtimeMs}`, gap: () => gap,
      speak: async todo => { for (const x of todo) await must('piper', ['--model', model, '--output_file', x.out], { input: x.text }); },
    });
  },

  // Kokoro-82M (Apache-2.0 model, runs locally on CPU, much more natural than Piper). Needs `pip install kokoro-onnx soundfile`
  // and two files from the kokoro-onnx release (deploy/setup.sh downloads them).
  async kokoro(cfg, job, script) {
    const k = cfg.voice.kokoro || {};
    const model = findFile(k.model || 'voices/kokoro-v1.0.onnx'), vfile = findFile(k.voices || 'voices/voices-v1.0.bin');
    if (!fs.existsSync(model) || !fs.existsSync(vfile)) throw new Error('kokoro files missing: voices/kokoro-v1.0.onnx + voices/voices-v1.0.bin (run deploy/setup.sh)');
    const voice = k.voice || 'am_michael', speed = k.speed ?? 0.97, lang = k.lang || 'en-us';
    const gaps = { '.': k.sentence_gap ?? 0.30, '?': (k.sentence_gap ?? 0.30) + 0.05, '!': k.sentence_gap ?? 0.30 };
    await bySentence(job, script, {
      id: `kokoro:${voice}:${speed}:${lang}:${fs.statSync(model).size}`,
      gap: sentence => gaps[sentence.trim().slice(-1)] ?? gaps['.'],
      speak: async todo => {
        const jobs = job.f('kokoro_jobs.json');
        writeJSON(jobs, todo);
        await must('python3', [p('tools/kokoro_say.py'), model, vfile, voice, String(speed), lang, jobs], { timeoutMs: 600000 });
      },
    });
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
