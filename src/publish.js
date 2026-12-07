// Scheduling the finished Short. Tried in config order:
//   uplika      : Uplika's REST API with an API key (UPLIKA_TOKEN). Any scheduler with an API can be added the same way.
//   youtube_api : your own API project. Only when `audited: true` (unaudited uploads are locked private).
//   notify      : sends you the file + metadata on Telegram to post yourself (fails if Telegram isn't set up).
import fs from 'node:fs';
import { whenLocal } from './lib.js';
import { uplikaKey, youtubeAccount, uploadMedia, schedulePost, probe } from './uplika.js';
import { fullDescription } from './spec.js';
import { uploadVideo } from './youtube.js';
import { tell } from './notify.js';

// ---------- Uplika (REST API, see uplika.js) ----------
export async function probeUplika(cfg) { await probe(cfg); }

// Upload final.mp4 once and remember the media id, so a later run (a fresh CI machine) needs no video file.
export async function prepareUplika(cfg, job) {
  const m = job.s.uplikaMedia;
  if (m && (!m.expiresAt || new Date(m.expiresAt) - Date.now() > 2 * 36e5)) return m;
  const media = await uploadMedia(cfg, job.f('final.mp4'), { durationMs: Math.round((job.s.qc?.duration || 0) * 1000) || undefined });
  job.set({ uplikaMedia: media });
  return media;
}

async function viaUplika(cfg, job, meta) {
  if (job.s.uplikaPost) return { via: 'uplika', postId: job.s.uplikaPost, note: 'already scheduled earlier' };
  if (!uplikaKey(cfg)) throw new Error(`no ${cfg.publish.uplika.token_env || 'UPLIKA_TOKEN'}: Uplika API key not set up`);
  const accountId = await youtubeAccount(cfg);
  const media = await prepareUplika(cfg, job);
  const res = await schedulePost(cfg, {
    accountId, mediaId: media.id, title: meta.title, description: meta.description, tags: meta.tags, scheduledAt: meta.publishAtLocal,
    key: `shorts-autopilot-${job.date}-${meta.publishAt}`,
  });
  const postId = res.id || res.postId || res.post?.id || res.data?.id || null;
  job.set({ uplikaPost: postId || 'scheduled' });
  return { via: 'uplika', postId, raw: JSON.stringify(res).slice(0, 500) };
}

async function viaYouTube(cfg, job, meta) {
  if (!cfg.publish.youtube_api.audited) throw new Error('youtube_api skipped: project not audited (uploads would be locked private)');
  const r = await uploadVideo(cfg, { file: job.f('final.mp4'), title: meta.title, description: meta.description, tags: meta.tags, publishAt: meta.publishAt });
  return { via: 'youtube_api', ...r };
}

async function viaNotify(cfg, job, meta) {
  if (!fs.existsSync(job.f('final.mp4'))) throw new Error('no video file on this machine to send');
  const when = whenLocal(cfg, new Date(meta.publishAt));
  const sent = await tell(cfg, `🎬 Ready to post · ${when}\n${meta.title}\n\n(Couldn't schedule automatically. Title, description and tags follow as separate messages: long-press → Copy.)`, { file: job.f('final.mp4') });
  if (!sent) throw new Error('Telegram did not deliver the video: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID (and message the bot once)');
  await tell(cfg, meta.title);
  await tell(cfg, meta.description);
  await tell(cfg, meta.tags.join(', '));
  return { via: 'notify', manual: true };
}

const ADAPTERS = { uplika: viaUplika, youtube_api: viaYouTube, notify: viaNotify };

export async function publish(cfg, job) {
  const spec = job.s.spec;
  const meta = {
    title: spec.title, tags: spec.tags, publishAt: new Date(job.s.slot).toISOString(), publishAtLocal: job.s.slotIso,
    description: fullDescription(spec, { related: job.s.analysis?.related }),
  };
  for (const name of cfg.publish.order) {
    try { return await ADAPTERS[name](cfg, job, meta); }
    catch (e) { job.note(`publish ${name} failed: ${e.message.slice(0, 300)}`); }
  }
  throw new Error('no publish method worked');
}
