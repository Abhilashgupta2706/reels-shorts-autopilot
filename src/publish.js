// Scheduling the finished Short. Tried in config order:
//   uplika      : Uplika's MCP server called directly (needs its URL + token). Uplika is a social scheduler; any MCP-capable scheduler can be added the same way.
//   youtube_api : your own API project. Only when `audited: true` (unaudited uploads are locked private).
//   notify      : sends you the file + metadata on Telegram to post yourself (fails if Telegram isn't set up).
import fs from 'node:fs';
import { env } from './lib.js';
import { fullDescription } from './spec.js';
import { uploadVideo } from './youtube.js';
import { tell } from './notify.js';

// ---------- Uplika over MCP ----------
async function mcp(cfg) {
  const url = env(cfg.publish.uplika.url_env), token = env(cfg.publish.uplika.token_env);
  if (!url) throw new Error(`no ${cfg.publish.uplika.url_env}: Uplika direct access not set up`);
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const client = new Client({ name: 'shorts-autopilot', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: token ? { authorization: `Bearer ${token}` } : {} } }));
  const call = async (name, args) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content || []).map(c => c.text || '').join('\n');
    if (r.isError) throw new Error(`uplika ${name}: ${text.slice(0, 300)}`);
    try { return JSON.parse(text); } catch { return { text }; }
  };
  return { client, call };
}
const findKey = (o, re) => { if (!o || typeof o !== 'object') return null; for (const [k, v] of Object.entries(o)) { if (re.test(k) && typeof v === 'string') return v; const d = findKey(v, re); if (d) return d; } return null; };

export async function probeUplika(cfg) {
  const { client } = await mcp(cfg);
  const { tools } = await client.listTools();
  for (const t of tools) console.log(`\n## ${t.name}\n${t.description || ''}\n${JSON.stringify(t.inputSchema)}`);
  await client.close();
}

async function viaUplika(cfg, job, meta) {
  const U = cfg.publish.uplika, { client, call } = await mcp(cfg);
  try {
    // never double-post: is this title already there?
    const posts = await call('list_posts', { workspaceId: U.workspace_id, status: 'scheduled,publishing,published', limit: 50 }).catch(() => null);
    if (posts && JSON.stringify(posts).includes(meta.title)) return { via: 'uplika', note: 'already scheduled earlier' };
    const link = await call('media_upload_link', { workspaceId: U.workspace_id, fileName: 'short.mp4', contentType: 'video/mp4' });
    const url = findKey(link, /upload_?url|^url$|signed/i), mediaId = findKey(link, /media_?id|^id$/i);
    if (!url) throw new Error(`no upload URL in media_upload_link reply: ${JSON.stringify(link).slice(0, 300)}`);
    const body = fs.readFileSync(job.f('final.mp4'));
    let up = await fetch(url, { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body });
    if (!up.ok) { const form = new FormData(); form.append('file', new Blob([body], { type: 'video/mp4' }), 'short.mp4'); up = await fetch(url, { method: 'POST', body: form }); }
    if (!up.ok) throw new Error(`upload to Uplika failed: ${up.status}`);
    let media = mediaId;
    for (let i = 0; i < 30; i++) {
      const s = await call('media_upload_status', { workspaceId: U.workspace_id, ...(mediaId ? { mediaId } : {}) });
      media = media || findKey(s, /media_?id|^id$/i);
      if (/ready|complete|processed|uploaded/i.test(JSON.stringify(s))) break;
      await new Promise(r => setTimeout(r, 10000));
    }
    const res = await call('publish', {
      workspaceId: U.workspace_id, accountIds: [U.account_id], mediaIds: [media], content: meta.description, scheduledAt: meta.publishAt,
      options: { youtube: { title: meta.title, tags: meta.tags, defaultLanguage: 'en-US', madeForKids: false, privacyStatus: cfg.publish.privacy || 'public' } },
    });
    return { via: 'uplika', postId: findKey(res, /post_?id|^id$/i), raw: JSON.stringify(res).slice(0, 500) };
  } finally { await client.close().catch(() => {}); }
}

async function viaYouTube(cfg, job, meta) {
  if (!cfg.publish.youtube_api.audited) throw new Error('youtube_api skipped: project not audited (uploads would be locked private)');
  const r = await uploadVideo(cfg, { file: job.f('final.mp4'), title: meta.title, description: meta.description, tags: meta.tags, publishAt: meta.publishAt });
  return { via: 'youtube_api', ...r };
}

async function viaNotify(cfg, job, meta) {
  const sent = await tell(cfg, `🎬 Ready to post (couldn't schedule automatically).\nPost at: ${meta.publishAtLocal}\n\nTITLE\n${meta.title}\n\nDESCRIPTION\n${meta.description}\n\nTAGS\n${meta.tags.join(', ')}`, { file: job.f('final.mp4') });
  if (!sent) throw new Error('Telegram did not deliver the video: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID (and message the bot once)');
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
