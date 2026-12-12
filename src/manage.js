// After a post is scheduled: the "✅ Scheduled" message with 🗑 Delete / ⏩ +1 day / ⏩ +2 days, and acting on those
// answers in later runs (also typed: "delete", "delay 3"). Telegram updates already handled are remembered in
// state/telegram-seen.json, so nothing is applied twice and the workflow can tell when there's something new.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { h, readJSON, writeJSON, ledger, isoLocal, whenLocal, videoOf } from './lib.js';
import { tg, call } from './approve.js';
import { reschedule, deletePost, uplikaKey } from './uplika.js';

const DAY = 864e5;
const seenFile = () => h('state', 'telegram-seen.json');
const say = (cfg, text) => { const { token, chat } = tg(cfg); return token && chat ? call(token, 'sendMessage', { chat_id: chat, text }).catch(e => console.warn(e.message)) : null; };

// Telegram wants a small JPEG as a video's thumbnail (≤ 320 px, ≤ 200 KB). Made from the cover frame; null if no ffmpeg.
function smallThumb(cover) {
  if (!cover || !fs.existsSync(cover)) return null;
  const out = cover.replace(/\.[a-z]+$/i, '') + '.tg.jpg';
  try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', cover, '-vf', 'scale=320:-2', '-q:v', '6', out]); return fs.statSync(out).size < 200e3 ? out : null; }
  catch { return null; }
}

const NAMES = { youtube: 'YouTube', instagram: 'Instagram' };
const where = row => Object.keys(postsOf(row)).map(p => NAMES[p] || p).join(' + ') || 'YouTube';

// What goes out, as readable messages (one per platform): YouTube title / description / tags; Instagram caption and
// the first comment (hashtags). Returns an array of message texts.
export function detailsText(cfg, row, meta = {}) {
  const when = whenLocal(cfg, new Date(row.slot)), on = meta.platforms || Object.keys(postsOf(row));
  const out = [];
  if (on.includes('youtube')) {
    const parts = [`📋 YouTube · ${when} (${meta.privacy || 'public'}, Shorts)`, '', `TITLE\n${meta.title || row.title}`];
    if (meta.description) parts.push('', `DESCRIPTION\n${meta.description}`);
    if (meta.tags?.length) parts.push('', `TAGS\n${meta.tags.join(', ')}`);
    out.push(parts.join('\n'));
  }
  if (on.includes('instagram') && meta.instagram) {
    const parts = [`📋 Instagram · ${when} (Reel, shared to feed)`, '', `CAPTION\n${meta.instagram.caption}`];
    if (meta.instagram.firstComment) parts.push('', `FIRST COMMENT\n${meta.instagram.firstComment}`);
    out.push(parts.join('\n'));
  }
  return out;
}

// Sent right after scheduling, in this order: the cover frame, the details per platform, then the video itself
// with the 🗑 / ⏩ buttons. Falls back to the contact sheet or plain text if the video can't be sent.
// Returns true if Telegram took the message with the buttons.
export async function announce(cfg, row, { video, file, cover, meta, extra = [] } = {}) {
  const { token, chat } = tg(cfg);
  if (!token || !chat) return false;
  const failed = Object.keys(meta?.failed || {}).map(p => NAMES[p] || p);
  let text = `✅ Scheduled "${row.title}" on ${where(row)} for ${whenLocal(cfg, new Date(row.slot))}.\n\n`
    + (failed.length ? `⚠️ Not scheduled on ${failed.join(' + ')}: ${Object.values(meta.failed).join(' | ').slice(0, 300)}\n\n` : '')
    + `🗑 Delete: removed before it goes out (nothing is posted).\n⏩ Delay: moves it by whole days, same time.\n`
    + `${Object.keys(postsOf(row)).length > 1 ? 'Both act on every platform. ' : ''}Or reply "delete" or "delay 3". Your tap is applied at the next check.`;
  const thumb = smallThumb(cover);
  const fits = f => f && fs.existsSync(f) && fs.statSync(f).size < 49e6;   // Telegram bot upload limit is 50 MB
  // A video too big for Telegram: with AGP_WATCH_LINK=1 on GitHub Actions, say where to watch it (this run's page; the workflow
  // attaches the file as an artifact at the end of the run, so the download appears a few minutes after this message).
  const runUrl = process.env.AGP_WATCH_LINK === '1' && process.env.GITHUB_RUN_ID && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : '';
  const watch = runUrl && video && !fits(video)
    ? `\n\n▶️ Too big for Telegram. Watch it: ${runUrl}\nOpen it, wait until the run shows finished (a few minutes), then download the video under "Artifacts" at the bottom (GitHub login needed).` : '';
  text += watch;
  if (cover && fs.existsSync(cover)) {
    const form = new FormData();
    form.append('chat_id', chat);
    const isThumb = /thumbnail\.jpg$/.test(cover);
    form.append('caption', isThumb ? `🖼 Thumbnail: "${row.title}"\nThe engine sets it on the video once it is live. If YouTube refuses (custom thumbnails need a verified channel), upload this image in YouTube Studio.`
      : `🖼 Cover: "${row.title}"\n${postsOf(row).instagram ? 'Instagram uses it as the Reel cover. ' : ''}${postsOf(row).youtube ? 'On Shorts YouTube picks the frame (you can change it in the YouTube app).' : ''}`);
    form.append('photo', new Blob([fs.readFileSync(cover)], { type: isThumb ? 'image/jpeg' : 'image/png' }), path.basename(cover));
    await call(token, 'sendPhoto', null, form).catch(e => console.warn('announce cover:', e.message));
  }
  if (meta) for (const d of detailsText(cfg, row, meta)) {
    for (let i = 0; i < d.length; i += 3900) await call(token, 'sendMessage', { chat_id: chat, text: d.slice(i, i + 3900), disable_web_page_preview: true }).catch(e => console.warn('announce details:', e.message));
  }
  for (const x of extra) {                       // the other platforms' versions (styles with per-platform outputs), no buttons
    if (!x.file || !fs.existsSync(x.file) || fs.statSync(x.file).size >= 49e6) continue;
    const form = new FormData();
    form.append('chat_id', chat); form.append('caption', `📱 ${NAMES[x.label] || x.label} version of "${row.title}"`);
    form.append('supports_streaming', 'true'); form.append('width', String(videoOf(cfg).width)); form.append('height', String(videoOf(cfg).height));
    form.append('video', new Blob([fs.readFileSync(x.file)], { type: 'video/mp4' }), path.basename(x.file));
    await call(token, 'sendVideo', null, form).catch(e => console.warn('announce extra video:', e.message));
  }
  const reply_markup = { inline_keyboard: [[
    { text: '🗑 Delete', callback_data: `del:${row.date}` },
    { text: '⏩ +1 day', callback_data: `dly1:${row.date}` },
    { text: '⏩ +2 days', callback_data: `dly2:${row.date}` },
  ]] };
  try {
    if (fits(video)) {
      const form = new FormData();
      form.append('chat_id', chat); form.append('caption', text); form.append('reply_markup', JSON.stringify(reply_markup));
      form.append('supports_streaming', 'true'); form.append('width', String(videoOf(cfg).width)); form.append('height', String(videoOf(cfg).height));
      form.append('video', new Blob([fs.readFileSync(video)], { type: 'video/mp4' }), path.basename(video));
      if (thumb) form.append('thumbnail', new Blob([fs.readFileSync(thumb)], { type: 'image/jpeg' }), 'thumb.jpg');
      try { await call(token, 'sendVideo', null, form); return true; }
      catch (e) { console.warn('announce video:', e.message); }               // too big / refused → contact sheet
    }
    if (fits(file)) {
      const form = new FormData();
      form.append('chat_id', chat); form.append('caption', text); form.append('reply_markup', JSON.stringify(reply_markup));
      form.append('photo', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), path.basename(file));
      await call(token, 'sendPhoto', null, form);
    } else await call(token, 'sendMessage', { chat_id: chat, text, reply_markup });
    return true;
  } catch (e) { console.warn('announce:', e.message); return false; }
}

// What a Telegram update asks for, or null. Buttons carry the job date; typed commands target the next upcoming post.
export function parseCommand(u) {
  const data = u.callback_query?.data;
  if (data) {
    let m = data.match(/^del:(.+)$/); if (m) return { op: 'delete', date: m[1] };
    m = data.match(/^dly(\d+):(.+)$/); if (m) return { op: 'delay', days: Number(m[1]), date: m[2] };
    return null;
  }
  const text = u.message?.text?.trim() || '';
  let m = text.match(/^(?:delete|remove)(?:\s+(?:it|post|video))?(\s+confirm)?\s*[.!]?$/i);
  if (m) return { op: 'delete', confirm: !!m[1] };
  m = text.match(/^(?:delay|postpone|push)(?:\s+(?:it|by))?(?:\s+(\d{1,3}))?(?:\s*(?:d|day|days))?\s*[.!]?$/i);
  if (m) return { op: 'delay', days: Number(m[1] || 1) };
  return null;
}

// The Uplika post ids of a ledger row, per platform. Older rows only have postId (YouTube).
export const postsOf = r => {
  const p = r.posts || (r.postId ? { youtube: r.postId } : {});
  return Object.fromEntries(Object.entries(p).filter(([, id]) => id && id !== 'scheduled'));
};
const usable = r => r.via === 'uplika' && Object.keys(postsOf(r)).length && !r.deleted;
// Run one Uplika call per platform; all must succeed, else the error names the ones that didn't.
async function eachPost(row, fn) {
  const errs = [];
  for (const [p, id] of Object.entries(postsOf(row))) await fn(id, p).catch(e => errs.push(`${NAMES[p] || p}: ${e.message}`));
  if (errs.length) throw new Error(errs.join(' | '));
}

// Apply new Delete / Delay requests. Safe to call on every run.
export async function manage(cfg) {
  const { token, chat } = tg(cfg);
  if (!token || !chat) return 0;
  const seen = new Set(readJSON(seenFile(), []));
  const updates = await call(token, 'getUpdates', { timeout: 0, allowed_updates: ['message', 'callback_query'] });
  let done = 0;
  for (const u of updates) {
    if (seen.has(u.update_id)) continue;
    seen.add(u.update_id);
    const fromChat = String(u.callback_query?.message?.chat?.id ?? u.message?.chat?.id) === String(chat);
    const cmd = fromChat ? parseCommand(u) : null;
    if (!cmd) continue;
    if (u.callback_query) await call(token, 'answerCallbackQuery', { callback_query_id: u.callback_query.id }).catch(() => {});
    await apply(cfg, cmd).catch(e => say(cfg, `⚠️ Couldn't ${cmd.op} it: ${e.message.slice(0, 200)}\nYou can still do it in Uplika → Scheduled.`));
    done++;
  }
  writeJSON(seenFile(), [...seen].slice(-500));
  return done;
}

// `node src/run.js delete <job>`: delete one scheduled post from Uplika by its job name (same as the 🗑 button; refuses a post that is already live).
export const deleteJob = (cfg, date) => date ? apply(cfg, { op: 'delete', date }) : Promise.reject(new Error('usage: node src/run.js delete <job name, e.g. 2026-12-12-long-1>'));

async function apply(cfg, cmd) {
  const rows = ledger.all(), now = Date.now();
  const row = cmd.date
    ? rows.find(r => r.date === cmd.date && !r.deleted)
    : rows.filter(r => usable(r) && new Date(r.slot) > now).sort((a, b) => new Date(a.slot) - new Date(b.slot))[0]
      || (cmd.confirm ? rows.filter(usable).sort((a, b) => new Date(b.slot) - new Date(a.slot))[0] : null);
  if (!row) return say(cfg, cmd.date ? 'That video was already deleted or not found.' : 'No upcoming scheduled video found.');
  if (!usable(row)) return say(cfg, `"${row.title}" wasn't scheduled through Uplika by me (or was deleted), so I can't change it. Use Uplika directly.`);
  if (!uplikaKey(cfg)) return say(cfg, 'UPLIKA_TOKEN is missing, so I can\'t change the post. Use Uplika directly.');
  const live = new Date(row.slot) <= now;

  if (cmd.op === 'delete') {
    if (live && !cmd.confirm) return say(cfg, `"${row.title}" is already live on ${where(row)}. Reply "delete confirm" to remove it there too.`);
    await eachPost(row, id => deletePost(cfg, id));
    ledger.update(row.date, { deleted: true, deletedAt: new Date().toISOString() });
    return say(cfg, live ? `🗑 Removed "${row.title}" from ${where(row)}.` : `🗑 Deleted "${row.title}" (${where(row)}). Nothing was posted for ${whenLocal(cfg, new Date(row.slot))}.`);
  }
  if (live) return say(cfg, `"${row.title}" has already gone out, so it can't be delayed.`);
  const days = Math.max(1, Math.min(365, cmd.days || 1));
  const to = new Date(new Date(row.slot).getTime() + days * DAY);
  await eachPost(row, id => reschedule(cfg, id, isoLocal(cfg, to)));
  ledger.update(row.date, { slot: to.toISOString(), delayedDays: (row.delayedDays || 0) + days });
  const clash = ledger.all().find(r => r.date !== row.date && !r.deleted && new Date(r.slot).getTime() === to.getTime());
  return say(cfg, `⏩ Moved "${row.title}" to ${whenLocal(cfg, to)}.${clash ? `\nNote: "${clash.title}" is also scheduled then.` : ''}`);
}
