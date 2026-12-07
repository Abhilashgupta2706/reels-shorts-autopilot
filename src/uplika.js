// Uplika over its REST API (https://uplika.com/en/docs): an API key from Dashboard → API Keys, sent as a bearer token.
// Video flow: presign → PUT the bytes → complete → POST /posts with scheduledAt (Uplika holds it until then).
// Scheduled posts can be moved (PATCH scheduledAt) or deleted (DELETE) until they go out.
import fs from 'node:fs';
import { env } from './lib.js';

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

export async function accounts(cfg) { return list(await api(cfg, 'GET', '/accounts')); }

// The configured account if Uplika knows it, else the only YouTube account.
export async function youtubeAccount(cfg) {
  const want = cfg.publish.uplika.account_id, all = await accounts(cfg);
  const yt = all.filter(a => /youtube/i.test(JSON.stringify([a.platform, a.provider, a.type, a.network, a.channel])));
  const hit = all.find(a => [a.id, a.connectionId, a.connection_id].includes(want)) || (yt.length === 1 ? yt[0] : null);
  if (!hit) throw new Error(`no YouTube account found in Uplika (${yt.length} YouTube of ${all.length}); set publish.uplika.account_id (see: npm run probe-uplika)`);
  return hit.id;
}

// Upload final.mp4; returns the media id (publish only accepts confirmed media).
export async function uploadMedia(cfg, file, { durationMs } = {}) {
  const bytes = fs.statSync(file).size;
  const pre = await api(cfg, 'POST', '/media/presign', { fileName: 'short.mp4', contentType: 'video/mp4', bytes, width: 1080, height: 1920, ...(durationMs ? { durationMs } : {}) });
  if (!pre.id || !pre.uploadUrl) throw new Error(`uplika presign: no id/uploadUrl in ${JSON.stringify(pre).slice(0, 200)}`);
  const up = await fetch(pre.uploadUrl, { method: 'PUT', headers: { 'content-type': pre.contentType || 'video/mp4' }, body: fs.readFileSync(file) });
  if (!up.ok) throw new Error(`uplika upload → ${up.status}`);
  await api(cfg, 'POST', `/media/${pre.id}/complete`);
  return { id: pre.id, expiresAt: pre.mediaExpiresAt || null };
}

// Schedule the post on Uplika's side (scheduledAt): it waits in Uplika (Dashboard → Scheduled) and goes to YouTube
// at that time, so it can still be deleted or moved without anything reaching YouTube.
// The Idempotency-Key makes a retry return the first answer instead of posting twice.
export async function schedulePost(cfg, { accountId, mediaId, title, description, tags, scheduledAt, key }) {
  const res = await api(cfg, 'POST', '/posts', {
    content: description, accountIds: [accountId], mediaIds: [mediaId], scheduledAt,
    options: { youtube: { title: title.slice(0, 100), tags, privacyStatus: cfg.publish.privacy || 'public' } },
  }, { 'Idempotency-Key': key });
  const failed = JSON.stringify(res).match(/"status"\s*:\s*"failed"[^}]*"error"\s*:\s*"([^"]+)/);
  if (failed) throw new Error(`uplika post failed: ${failed[1]}`);
  return res;
}

// Move a scheduled post (same rules as create: 10 minutes to a year out).
export async function reschedule(cfg, postId, scheduledAt) {
  return api(cfg, 'PATCH', `/posts/${postId}`, { scheduledAt });
}

// Delete a post. Scheduled: nothing has gone out. Already sent: Uplika also removes it from the channel.
export async function deletePost(cfg, postId) {
  return api(cfg, 'DELETE', `/posts/${postId}`);
}

export async function probe(cfg) {
  const all = await accounts(cfg);
  console.log(`Uplika key works. ${all.length} connected account(s):`);
  for (const a of all) console.log(`- ${a.id}  ${a.platform || a.provider || ''}  ${a.name || a.handle || a.username || ''}`);
  console.log('\nPut the YouTube id in config.yaml → publish.uplika.account_id');
}
