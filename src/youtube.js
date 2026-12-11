// YouTube Data API: reading the channel (API key), and with OAuth: playlists, comments, and (only if your
// API project passed Google's audit) uploads. Unaudited projects' uploads are locked private, so
// publishing normally goes through Uplika instead (see publish.js).
import fs from 'node:fs';
import http from 'node:http';
import { env, writeJSON, h } from './lib.js';

const API = 'https://www.googleapis.com/youtube/v3';
export async function ytGet(cfg, endpoint, params) {
  const key = env(cfg.youtube.api_key_env);
  const auth = key ? null : await oauth(cfg).catch(() => null);
  if (!key && !auth) throw new Error(`no ${cfg.youtube.api_key_env}`);
  const q = new URLSearchParams({ ...params, ...(key ? { key } : {}) });
  const r = await fetch(`${API}/${endpoint}?${q}`, { headers: auth ? { authorization: `Bearer ${(await auth.getAccessToken()).token}` } : {} });
  const b = await r.json();
  if (!r.ok) throw new Error(`YouTube ${endpoint} ${r.status}: ${b.error?.message}`);
  return b;
}

export async function recentUploads(cfg, max = 30) {
  const ch = await ytGet(cfg, 'channels', { part: 'contentDetails,statistics', forHandle: cfg.channel.handle.replace(/^@/, '') });
  const uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw new Error('channel not found');
  const pl = await ytGet(cfg, 'playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: String(Math.min(50, max)) });
  const ids = pl.items.map(i => i.contentDetails.videoId);
  if (!ids.length) return [];
  const v = await ytGet(cfg, 'videos', { part: 'snippet,statistics,contentDetails', id: ids.join(',') });
  return v.items.map(x => ({
    id: x.id, title: x.snippet.title, published: x.snippet.publishedAt, url: `https://youtu.be/${x.id}`,
    views: Number(x.statistics.viewCount || 0), likes: Number(x.statistics.likeCount || 0), comments: Number(x.statistics.commentCount || 0),
    duration: x.contentDetails.duration,
  }));
}

// ---------- OAuth (your channel) ----------
let client = null;
export async function oauth(cfg) {
  if (client) return client;
  const { google } = await import('googleapis');
  const raw = JSON.parse(env(cfg.youtube.oauth_client_env) || 'null');
  const tok = JSON.parse(env(cfg.youtube.oauth_token_env) || 'null') || JSON.parse(fs.existsSync(h('state/youtube-token.json')) ? fs.readFileSync(h('state/youtube-token.json'), 'utf8') : 'null');
  if (!raw || !tok) throw new Error('YouTube OAuth not set up (run: npm run youtube-auth)');
  const c = raw.installed || raw.web;
  client = new google.auth.OAuth2(c.client_id, c.client_secret, 'http://127.0.0.1:53682');
  client.setCredentials(tok);
  return client;
}
export async function yt(cfg) { const { google } = await import('googleapis'); return google.youtube({ version: 'v3', auth: await oauth(cfg) }); }

// One-time: `npm run youtube-auth` on any computer with a browser → saves state/youtube-token.json
export async function authorize(cfg) {
  const { google } = await import('googleapis');
  const raw = JSON.parse(env(cfg.youtube.oauth_client_env) || fs.readFileSync(h('state/oauth-client.json'), 'utf8'));
  const c = raw.installed || raw.web;
  const o = new google.auth.OAuth2(c.client_id, c.client_secret, 'http://127.0.0.1:53682');
  const url = o.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: ['https://www.googleapis.com/auth/youtube.force-ssl', 'https://www.googleapis.com/auth/youtube.upload'] });
  console.log(`Open this link, allow access, and come back:\n${url}`);
  const code = await new Promise(res => {
    const s = http.createServer((req, rsp) => { const q = new URL(req.url, 'http://x').searchParams; rsp.end('Done. You can close this tab.'); s.close(); res(q.get('code')); }).listen(53682);
  });
  const { tokens } = await o.getToken(code);
  writeJSON(h('state/youtube-token.json'), tokens);
  console.log('Saved state/youtube-token.json. Put its contents in the YOUTUBE_OAUTH_TOKEN secret for the server.');
}

// Set a custom thumbnail (JPG/PNG up to 2 MB). Only works on a verified channel and once the video exists; the caller records the failure.
export async function setThumbnail(cfg, videoId, file) {
  const api = await yt(cfg);
  await api.thumbnails.set({ videoId, media: { mimeType: /\.png$/i.test(file) ? 'image/png' : 'image/jpeg', body: fs.createReadStream(file) } });
}

export async function uploadVideo(cfg, { file, title, description, tags, publishAt }) {
  const api = await yt(cfg);
  const r = await api.videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: { title, description, tags, categoryId: cfg.publish.category_id || '28', defaultLanguage: 'en', defaultAudioLanguage: 'en' },
      status: { privacyStatus: 'private', publishAt, selfDeclaredMadeForKids: false, containsSyntheticMedia: false },
    },
    media: { body: fs.createReadStream(file) },
  });
  return { videoId: r.data.id, url: `https://youtu.be/${r.data.id}` };
}
export async function addToPlaylist(cfg, playlistId, videoId) {
  const api = await yt(cfg);
  await api.playlistItems.insert({ part: ['snippet'], requestBody: { snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } } } });
}
export async function comment(cfg, videoId, text) {
  const api = await yt(cfg);
  const r = await api.commentThreads.insert({ part: ['snippet'], requestBody: { snippet: { videoId, topLevelComment: { snippet: { textOriginal: text } } } } });
  return r.data.id;
}
export async function reply(cfg, parentId, text) {
  const api = await yt(cfg);
  await api.comments.insert({ part: ['snippet'], requestBody: { snippet: { parentId, textOriginal: text } } });
}
export async function threads(cfg, videoId) {
  const api = await yt(cfg);
  const r = await api.commentThreads.list({ part: ['snippet', 'replies'], videoId, maxResults: 100, order: 'time' });
  return r.data.items || [];
}
export async function findByTitle(cfg, title) {
  const v = await recentUploads(cfg, 15).catch(() => []);
  return v.find(x => x.title.trim() === title.trim()) || null;
}
