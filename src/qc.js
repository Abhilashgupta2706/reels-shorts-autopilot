// Automatic checks on the finished file + a 12-frame contact sheet for the review step and for you.
import { sh, must, videoOf } from './lib.js';

// The review judges single stills, so a sample that lands mid-transition (a page turn, a camera move) looks broken and holds a good video.
// `motion` = [[seconds, mean pixel change], ...]. Only a sample that falls in unusually fast motion moves, to the nearest calm moment within
// 0.8 s; the opening frame never moves, and with no calm moment nearby the fixed time is kept.
export function sheetTimes(D, motion = [], reach = 0.8) {
  const base = Array.from({ length: 12 }, (_, i) => +(0.1 + (D - 0.3) * i / 11).toFixed(2));
  if (motion.length < 3) return base;
  const limit = Math.max(8, 3 * motion.map(m => m[1]).sort((a, b) => a - b)[motion.length >> 1]);
  const calm = motion.map((m, i) => [m[0], Math.max(m[1], motion[i + 1]?.[1] ?? 0)]);
  const near = t => calm.reduce((b, c) => (Math.abs(c[0] - t) < Math.abs(b[0] - t) ? c : b));
  return base.map((t, i) => {
    if (!i || near(t)[1] <= limit) return t;
    const ok = calm.filter(c => c[1] <= limit && Math.abs(c[0] - t) <= reach && c[0] < D - 0.1);
    return ok.length ? +ok.reduce((b, c) => (Math.abs(c[0] - t) < Math.abs(b[0] - t) ? c : b))[0].toFixed(2) : t;
  });
}

export async function qc(cfg, job) {
  const f = job.f('final.mp4'), errors = [], warnings = [], V = videoOf(cfg);
  const probe = JSON.parse(await must('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,width,height', '-of', 'json', f]));
  const v = probe.streams.find(s => s.codec_type === 'video'), a = probe.streams.find(s => s.codec_type === 'audio');
  const D = Number(probe.format.duration);
  if (!v || v.width !== V.width || v.height !== V.height) errors.push(`video is ${v?.width}x${v?.height}, expected ${V.width}x${V.height}`);
  if (!a) errors.push('no audio track');
  if (D < V.min_seconds || D > V.max_seconds) errors.push(`duration ${D.toFixed(1)} s is outside ${V.min_seconds}-${V.max_seconds} s`);
  else if (D > V.warn_over_seconds) warnings.push(`duration ${D.toFixed(1)} s (target under ${V.warn_over_seconds} s)`);

  // loudness + clipping
  const loud = await sh('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const summary = loud.stderr.slice(loud.stderr.lastIndexOf('Summary:'));
  const I = Number((summary.match(/I:\s+(-?[\d.]+) LUFS/) || [])[1]);
  if (Number.isFinite(I) && (I < -22 || I > -10)) errors.push(`loudness ${I} LUFS (want about -16)`);
  const vol = await sh('ffmpeg', ['-hide_banner', '-i', f, '-af', 'volumedetect', '-f', 'null', '-']);
  const peak = Number((vol.stderr.match(/max_volume:\s*(-?[\d.]+) dB/) || [])[1]);
  if (peak > -0.5) warnings.push(`peak ${peak} dB (close to clipping)`);

  // black bars baked into the frame (letterbox / pillarbox): the picture must fill the whole frame
  if (v && v.width === V.width && v.height === V.height) {
    const cd = await sh('ffmpeg', ['-hide_banner', '-i', f, '-vf', 'fps=1,cropdetect=limit=20:round=2:reset=1', '-an', '-f', 'null', '-']);
    const boxes = [...cd.stderr.matchAll(/crop=(\d+):(\d+):\d+:\d+/g)].map(m => [Number(m[1]), Number(m[2])]);
    if (boxes.length) {
      const med = i => boxes.map(b => b[i]).sort((x, y) => x - y)[Math.floor(boxes.length / 2)];
      if (med(0) < V.width * 0.96 || med(1) < V.height * 0.96) errors.push(`picture only fills ${med(0)}x${med(1)} of the ${V.width}x${V.height} frame (black bars)`);
    }
  }

  // long black or frozen stretches = something didn't draw
  const bd = await sh('ffmpeg', ['-hide_banner', '-i', f, '-vf', 'blackdetect=d=0.7:pix_th=0.06', '-an', '-f', 'null', '-']);
  const blacks = [...bd.stderr.matchAll(/black_start:([\d.]+)/g)].map(m => Number(m[1])).filter(t => t > 0.3);
  if (blacks.length) errors.push(`black screen at ${blacks.map(t => t.toFixed(1)).join(', ')} s`);
  const fz = await sh('ffmpeg', ['-hide_banner', '-i', f, '-vf', 'freezedetect=n=0.0008:d=4', '-an', '-f', 'null', '-']);
  const freezes = [...fz.stderr.matchAll(/freeze_start:\s*([\d.]+)/g)].map(m => Number(m[1]));
  if (freezes.length) warnings.push(`no motion for 4+ s at ${freezes.map(t => t.toFixed(1)).join(', ')} s`);

  // metadata limits (YouTube)
  const s = job.s.spec;
  if (s.title.length > 100) errors.push('title over 100 characters');
  if (s.tags.join(',').length > 480) errors.push('tags over 500 characters');
  if (job.s.testVoice) errors.push('placeholder test voice: not publishable');

  // contact sheet: 12 frames, 4 per row
  const mv = await sh('ffmpeg', ['-hide_banner', '-i', f, '-an', '-vf', 'fps=10,scale=108:-2,format=gray,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG', '-f', 'null', '-']);
  const motion = [...mv.stderr.matchAll(/pts_time:([\d.]+)[\s\S]*?YAVG=([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
  const times = sheetTimes(D, motion);
  const sel = times.map(t => `lt(prev_pts*TB\\,${t})*gte(pts*TB\\,${t})`).join('+');
  await sh('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-vf', `select='${sel}',scale=${V.width > V.height ? '480:270' : '270:480'},tile=4x3:padding=6:color=black`, '-frames:v', '1', '-vsync', 'vfr', job.f('contact.jpg')]);

  return { ok: errors.length === 0, errors, warnings, duration: +D.toFixed(2), loudness: I, peak };
}
