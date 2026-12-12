// Scheduling the finished video. publish.platforms says where: [youtube], [instagram] or [youtube, instagram].
// Tried in config order:
//   uplika      : Uplika's REST API with an API key (UPLIKA_TOKEN): one post per platform. Any scheduler with an API
//                 can be added the same way.
//   youtube_api : your own API project. Only when `audited: true` (unaudited uploads are locked private).
//   notify      : sends you the file + metadata on Telegram to post yourself (fails if Telegram isn't set up).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { whenLocal, videoOf } from './lib.js';
import { uplikaKey, accountFor, uploadMedia, schedulePost, probe, PLATFORMS } from './uplika.js';
import { fullDescription, instagramCaption, instagramHashtags } from './spec.js';
import { uploadVideo } from './youtube.js';
import { tell } from './notify.js';
import { style } from './style.js';
import { outputsOf, outputFor, view } from './outputs.js';

const coverTime = () => { try { return style().meta?.cover_time ?? 1.6; } catch { return 1.6; } };

// ---------- Uplika (REST API, see uplika.js) ----------
export async function probeUplika(cfg) { await probe(cfg); }

export const platforms = cfg => {
  const p = (cfg.publish.platforms?.length ? cfg.publish.platforms : ['youtube']).map(x => String(x).toLowerCase());
  for (const x of p) if (!PLATFORMS[x]) throw new Error(`publish.platforms: unknown platform "${x}" (use youtube and/or instagram)`);
  return p;
};
// The video file for a platform's post: its own output, or the single final.mp4 for a style without outputs.
const outs = cfg => { try { return outputsOf(cfg, style()); } catch { return null; } };
export const fileFor = (cfg, job, platform, name = 'final.mp4') => view(job, outputFor(outs(cfg), platform)).f(name);
const fresh = m => m && (!m.expiresAt || new Date(m.expiresAt) - Date.now() > 2 * 36e5);

// Upload final.mp4 (and, for Instagram, the cover image) once and remember the media ids, so a later run
// (a fresh CI machine) needs no files.
export async function prepareUplika(cfg, job) {
  const split = !!outs(cfg);            // per-platform outputs: each platform gets its own file, uploaded once
  for (const pf of split ? platforms(cfg) : [null]) {
    const have = pf ? job.s.uplikaMedias?.[pf] : job.s.uplikaMedia;
    if (fresh(have)) continue;
    const qcOf = pf ? job.s.outputs?.[outputFor(outs(cfg), pf)]?.qc : job.s.qc;
    const m = await uploadMedia(cfg, pf ? fileFor(cfg, job, pf) : job.f('final.mp4'), { durationMs: Math.round((qcOf?.duration || job.s.qc?.duration || 0) * 1000) || undefined });
    job.set(pf ? { uplikaMedias: { ...(job.s.uplikaMedias || {}), [pf]: m }, uplikaMedia: job.s.uplikaMedia || m } : { uplikaMedia: m });
  }
  const wantCover = platforms(cfg).includes('instagram') && cfg.publish.instagram?.cover !== false;
  const coverFile = fileFor(cfg, job, 'instagram', 'cover.png');
  if (wantCover && !fresh(job.s.uplikaCover) && fs.existsSync(coverFile)) {
    try { job.set({ uplikaCover: await uploadMedia(cfg, coverFile, { contentType: 'image/png', fileName: 'cover.png' }) }); }
    catch (e) { job.note(`instagram cover upload failed (the Reel uses the cover frame instead): ${e.message.slice(0, 200)}`); }
  }
  return job.s.uplikaMedia;
}

const idOf = res => res.id || res.postId || res.post?.id || res.data?.id || null;

// One Uplika post per platform. A platform that fails doesn't stop the others; it's reported in the result.
// The Idempotency-Key: the same video and text always give the same key (a retry never posts twice), but a re-made video for the
// same day and slot gets a new one (Uplika answers 422 idempotency_key_reused when a key comes back with a different body).
// The `shorts-autopilot-` prefix is kept from the old repo name.
const postKey = (job, platform, meta, mediaId) => `shorts-autopilot-${job.date}-${platform}-${meta.publishAt}-${crypto.createHash('sha1').update(JSON.stringify([mediaId, meta.title, meta.description, meta.instagram?.caption || ''])).digest('hex').slice(0, 8)}`;

async function viaUplika(cfg, job, meta) {
  if (!uplikaKey(cfg)) throw new Error(`no ${cfg.publish.uplika.token_env || 'UPLIKA_TOKEN'}: Uplika API key not set up`);
  const want = platforms(cfg);
  const posts = { ...(job.s.uplikaPosts || {}), ...(job.s.uplikaPost && !job.s.uplikaPosts ? { youtube: job.s.uplikaPost } : {}) };
  const failed = {}, already = want.every(p => posts[p]);
  if (!already) await prepareUplika(cfg, job);
  for (const platform of want) {
    if (posts[platform]) continue;
    try {
      const accountId = await accountFor(cfg, platform);
      const res = await schedulePost(cfg, {
        platform, accountId, mediaId: (job.s.uplikaMedias?.[platform] || job.s.uplikaMedia).id, title: meta.title, description: meta.description, tags: meta.tags,
        scheduledAt: meta.publishAtLocal, key: postKey(job, platform, meta, (job.s.uplikaMedias?.[platform] || job.s.uplikaMedia).id),
        instagram: { caption: meta.instagram.caption, firstComment: meta.instagram.firstComment, coverMediaId: job.s.uplikaCover?.id,
          thumbOffsetMs: Math.round(coverTime() * 1000) },
      });
      posts[platform] = idOf(res) || 'scheduled';
      job.set({ uplikaPosts: posts, ...(platform === 'youtube' ? { uplikaPost: posts.youtube } : {}) });
    } catch (e) { failed[platform] = e.message.slice(0, 300); job.note(`publish uplika ${platform} failed: ${failed[platform]}`); }
  }
  const done = want.filter(p => posts[p]);
  if (!done.length) throw new Error(Object.entries(failed).map(([p, m]) => `${p}: ${m}`).join(' | ') || 'nothing scheduled');
  return { via: 'uplika', postId: posts.youtube || posts[done[0]], posts, failed, ...(already ? { note: 'already scheduled earlier' } : {}) };
}

async function viaYouTube(cfg, job, meta) {
  if (!platforms(cfg).includes('youtube')) throw new Error('youtube_api skipped: YouTube is not in publish.platforms');
  if (!cfg.publish.youtube_api.audited) throw new Error('youtube_api skipped: project not audited (uploads would be locked private)');
  const r = await uploadVideo(cfg, { file: fileFor(cfg, job, 'youtube'), title: meta.title, description: meta.description, tags: meta.tags, publishAt: meta.publishAt });
  return { via: 'youtube_api', ...r };
}

async function viaNotify(cfg, job, meta) {
  const file = fileFor(cfg, job, 'youtube');
  if (!fs.existsSync(file)) throw new Error('no video file on this machine to send');
  const when = whenLocal(cfg, new Date(meta.publishAt));
  const sent = await tell(cfg, `🎬 Ready to post · ${when}\n${meta.title}\n\n(Couldn't schedule automatically. Title, description and tags follow as separate messages: long-press → Copy.)`, { file });
  if (!sent) throw new Error('Telegram did not deliver the video: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID (and message the bot once)');
  await tell(cfg, meta.title);
  await tell(cfg, meta.description);
  await tell(cfg, meta.tags.join(', '));
  return { via: 'notify', manual: true };
}

const ADAPTERS = { uplika: viaUplika, youtube_api: viaYouTube, notify: viaNotify };

export function postMeta(cfg, job) {
  const spec = job.s.spec;
  return {
    title: spec.title, tags: spec.tags, publishAt: new Date(job.s.slot).toISOString(), publishAtLocal: job.s.slotIso,
    description: fullDescription(spec, { related: job.s.analysis?.related, shorts: videoOf(cfg).shorts_tag, chapters: job.s.build?.chapters }), privacy: cfg.publish.privacy || 'public', platforms: platforms(cfg),
    instagram: { caption: instagramCaption(spec), firstComment: cfg.publish.instagram?.hashtags_in_first_comment === false ? '' : instagramHashtags(spec) },
  };
}

export async function publish(cfg, job) {
  const meta = postMeta(cfg, job);
  for (const name of cfg.publish.order) {
    try { return await ADAPTERS[name](cfg, job, meta); }
    catch (e) { job.note(`publish ${name} failed: ${e.message.slice(0, 300)}`); }
  }
  throw new Error('no publish method worked');
}
