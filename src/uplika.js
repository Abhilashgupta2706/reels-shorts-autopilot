// Uplika over its REST API (https://uplika.com/en/docs): an API key from Dashboard → API Keys, sent as a bearer token.
// Video flow: presign → PUT the bytes → complete → POST /posts with scheduledAt (Uplika holds it until then).
// One post per platform (YouTube Short, Instagram Reel), all from the same uploaded video.
// Scheduled posts can be moved (PATCH scheduledAt) or deleted (DELETE) until they go out.
import fs from 'node:fs';
import { env, videoOf } from './lib.js';

const base = cfg => (cfg.publish.uplika.api || 'https://api.uplika.com/v1').replace(/\/$/, '');
export const uplikaKey = cfg => env(cfg.publish?.uplika?.token_env || 'UPLIKA_TOKEN');

async function api(cfg, method, route, body, headers = {}) {
  const key = uplikaKey(cfg);
  if (!key) throw new Error(`no ${cfg.publish.uplika.token_env || 'UPLIKA_TOKEN'}: create an API key in Uplika (Dashboard → API Keys)`);
  const r = await fetch(`${base(cfg)}${route}`, {
    method, headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = { text }; }
  if (!r.ok) throw new Error(`uplika ${method} ${route} → ${r.status}: ${text.slice(0, 300)}`);
  return json;
}

const list = x => (Array.isArray(x) ? x : x?.data || x?.items || x?.accounts || x?.results || []);

// Comments under a post (Instagram Reels; also works for the other channels). GET /posts/{id}/replies: the success body is not in
// Uplika's OpenAPI, so the parser accepts the usual shapes ({replies|comments|data|items:[…]} or a bare array).
export async function replies(cfg, postId, accountId) {
  const r = await api(cfg, 'GET', `/posts/${encodeURIComponent(postId)}/replies${accountId ? `?accountId=${encodeURIComponent(accountId)}` : ''}`);
  const arr = Array.isArray(r) ? r : r?.replies || r?.comments || r?.thread?.replies || r?.data || r?.items || [];
  return (Array.isArray(arr) ? arr : []).map(x => ({
    id: x.id || x.replyId || null,
    text: String(x.text ?? x.content ?? x.message ?? x.body ?? ''),
    author: String(x.authorId ?? x.author?.id ?? x.userId ?? x.username ?? x.author?.username ?? x.author?.handle ?? x.handle ?? x.from?.id ?? x.from?.username ?? ''),
    likes: Number(x.likes ?? x.likeCount ?? x.like_count ?? 0) || 0,
  }));
}

export async function accounts(cfg) { return list(await api(cfg, 'GET', '/accounts')); }

export const PLATFORMS = { youtube: 'YouTube', instagram: 'Instagram' };
const platformOf = a => (JSON.stringify([a.platform, a.provider, a.type, a.network, a.channel]).match(/youtube|instagram/i) || [''])[0].toLowerCase();

// The configured account for a platform if Uplika knows it, else the only connected account of that platform.
// Config: publish.uplika.accounts.<platform>, or (YouTube, older configs) publish.uplika.account_id.
export async function accountFor(cfg, platform) {
  const U = cfg.publish.uplika || {}, want = U.accounts?.[platform] || (platform === 'youtube' ? U.account_id : '');
  const all = await accounts(cfg), same = all.filter(a => platformOf(a) === platform);
  const hit = (want && all.find(a => [a.id, a.connectionId, a.connection_id].includes(want))) || (same.length === 1 ? same[0] : null);
  if (!hit) throw new Error(`no ${PLATFORMS[platform] || platform} account found in Uplika (${same.length} ${platform} of ${all.length}); connect it in Uplika → Connections, or set publish.uplika.accounts.${platform} (see: npm run probe-uplika)`);
  return hit.id;
}
export const youtubeAccount = cfg => accountFor(cfg, 'youtube');

// Upload a file (final.mp4, or cover.png for the Reel cover); returns the media id (posts only accept confirmed media).
// Uplika sits behind Cloudflare and sometimes answers 5xx/524 on presign (seen 2026-12-12 on a 170 MB long video): the whole
// presign → PUT → complete sequence is retried up to 4 times (a spare presign is harmless; the post itself is NOT retried here).
export async function uploadMedia(cfg, file, opts = {}) {
  let err;
  for (let i = 0; i < 4; i++) {
    try { return await uploadMediaOnce(cfg, file, opts); }
    catch (e) { err = e; if (/no UPLIKA|no id\/uploadUrl/.test(e.message)) throw e; await new Promise(r => setTimeout(r, (process.env.AGP_RETRY_MS ? +process.env.AGP_RETRY_MS : 15000) * (i + 1))); }
  }
  throw err;
}
async function uploadMediaOnce(cfg, file, { durationMs, contentType = 'video/mp4', fileName = 'short.mp4' } = {}) {
  const bytes = fs.statSync(file).size;
  const pre = await api(cfg, 'POST', '/media/presign', { fileName, contentType, bytes, width: videoOf(cfg).width, height: videoOf(cfg).height, ...(durationMs ? { durationMs } : {}) });
  if (!pre.id || !pre.uploadUrl) throw new Error(`uplika presign: no id/uploadUrl in ${JSON.stringify(pre).slice(0, 200)}`);
  const up = await fetch(pre.uploadUrl, { method: 'PUT', headers: { 'content-type': pre.contentType || contentType }, body: fs.readFileSync(file) });
  if (!up.ok) throw new Error(`uplika upload → ${up.status}`);
  await api(cfg, 'POST', `/media/${pre.id}/complete`);
  return { id: pre.id, expiresAt: pre.mediaExpiresAt || null };
}

// Schedule the post on Uplika's side (scheduledAt): it waits in Uplika (Dashboard → Scheduled) and goes out at that
// time, so it can still be deleted or moved before anything reaches the platform.
// platform 'youtube' (default): a Short with title + tags. platform 'instagram': a Reel with its own caption,
// optional cover image and hashtags in the first comment.
// The Idempotency-Key makes a retry return the first answer instead of posting twice.
export async function schedulePost(cfg, { platform = 'youtube', accountId, mediaId, title, description, tags, scheduledAt, key, instagram = {} }) {
  const body = platform === 'instagram'
    ? { content: instagram.caption || description, accountIds: [accountId], mediaIds: [mediaId], scheduledAt,
        options: { instagram: {
          contentType: 'reel', shareToFeed: cfg.publish.instagram?.share_to_feed !== false,
          ...(instagram.coverMediaId ? { coverMediaId: instagram.coverMediaId } : instagram.thumbOffsetMs != null ? { thumbOffsetMs: instagram.thumbOffsetMs } : {}),
          ...(instagram.firstComment ? { firstComment: instagram.firstComment } : {}),
        } } }
    : { content: description, accountIds: [accountId], mediaIds: [mediaId], scheduledAt,
        options: { youtube: { title: title.slice(0, 100), tags, privacyStatus: cfg.publish.privacy || 'public' } } };
  let res;
  try { res = await api(cfg, 'POST', '/posts', body, { 'Idempotency-Key': key }); }
  catch (e) {   // the key was used before with a different body (a video made again): it is a new post, so send it under a fresh key, once
    if (!/idempotency_key_reused/i.test(e.message)) throw e;
    res = await api(cfg, 'POST', '/posts', body, { 'Idempotency-Key': `${key}-${Date.now().toString(36)}` });
  }
  const failed = JSON.stringify(res).match(/"status"\s*:\s*"failed"[^}]*"error"\s*:\s*"([^"]+)/);
  if (failed) throw new Error(`uplika post failed: ${failed[1]}`);
  return res;
}

// Move a scheduled post (same rules as create: 10 minutes to a year out).
export async function reschedule(cfg, postId, scheduledAt) {
  return api(cfg, 'PATCH', `/posts/${postId}`, { scheduledAt });
}

// One post, as Uplika has it (used to check that a post the ledger calls scheduled still exists there). The success body is not
// in Uplika's OpenAPI, so callers only rely on it not being a 404.
export async function getPost(cfg, postId) { return api(cfg, 'GET', `/posts/${encodeURIComponent(postId)}`); }

// Delete a post. Scheduled: nothing has gone out. Already sent: Uplika also removes it from the channel.
export async function deletePost(cfg, postId) {
  return api(cfg, 'DELETE', `/posts/${postId}`);
}

export async function probe(cfg) {
  const all = await accounts(cfg);
  console.log(`Uplika key works. ${all.length} connected account(s):`);
  for (const a of all) console.log(`- ${a.id}  ${platformOf(a) || a.platform || a.provider || ''}  ${a.name || a.handle || a.username || ''}`);
  console.log('\nIf you have more than one account of a platform, put its id in config.yaml → publish.uplika.accounts.<youtube|instagram>');
}
