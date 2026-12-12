// After a post is scheduled: the "✅ Scheduled" message with 🗑 Delete / ⏩ +1 day / ⏩ +2 days, and acting on those
// answers in later runs (also typed: "delete", "delay 3"). Telegram updates already handled are remembered in
// state/telegram-seen.json, so nothing is applied twice and the workflow can tell when there's something new.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { h, readJSON, writeJSON, ledger, isoLocal, whenLocal, videoOf } from './lib.js';
import { tg, call } from './approve.js';
import { reschedule, deletePost, getPost, uplikaKey } from './uplika.js';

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

// ---------- IDs: every scheduled post has a short unique ID, shown in every message about it ----------
// Buttons and typed commands act on this ID and nothing else. (Job names are reused when a video is re-made, and "the next
// upcoming post" is a guess, so neither is safe to act on.) Letters are consonants only, so an ID never spells a word.
const ALPHA = 'BCDFGHJKLMNPQRSTVWXZ23456789';
const ID_RE = '(?=[^\\s]*[BCDFGHJKLMNPQRSTVWXZ])[BCDFGHJKLMNPQRSTVWXZ2-9]{4,8}';
const hashCode = (seed, len) => {
  let n = BigInt('0x' + crypto.createHash('sha1').update(seed).digest('hex').slice(0, 14)), out = '';
  for (let i = 0; i < len; i++) { out += ALPHA[Number(n % BigInt(ALPHA.length))]; n /= BigInt(ALPHA.length); }
  return out;
};
const seedOf = r => Object.values(postsOf(r)).sort().join('|') || `${r.date}|${r.slot}|${r.title}`;
const plain = c => /[BCDFGHJKLMNPQRSTVWXZ]/.test(c);
// The ID of a ledger row: the stored one, else derived from its Uplika post ids (so older rows get a stable ID too).
// Longer on the rare clash with another live post.
export function codeOf(row, rows = ledger.all()) {
  if (row.code) return row.code;
  for (let len = 4; len <= 8; len++) {
    const c = hashCode(seedOf(row), len);
    if (plain(c) && !rows.some(r => !r.deleted && seedOf(r) !== seedOf(row) && (r.code || hashCode(seedOf(r), len)) === c)) return c;
  }
  return hashCode(seedOf(row), 8);
}
const live = rows => rows.filter(r => !r.deleted);
const byCode = (rows, code) => live(rows).find(r => codeOf(r, rows) === code);
const tag = (row, rows) => `🔖 ID ${codeOf(row, rows)}`;
// The upcoming posts with their IDs, as a message.
export function listText(cfg, rows = ledger.all()) {
  const up = live(rows).filter(r => usable(r) && new Date(r.slot) > Date.now()).sort((a, b) => new Date(a.slot) - new Date(b.slot));
  if (!up.length) return '📅 No upcoming scheduled videos.';
  return '📅 Scheduled videos (ID · when · where · title):\n' + up.map(r => `${codeOf(r, rows)} · ${whenLocal(cfg, new Date(r.slot))} · ${where(r)} · ${r.title}`).join('\n');
}

// What goes out, as readable messages (one per platform): YouTube title / description / tags; Instagram caption and
// the first comment (hashtags). Returns an array of message texts.
export function detailsText(cfg, row, meta = {}) {
  const when = whenLocal(cfg, new Date(row.slot)), on = meta.platforms || Object.keys(postsOf(row));
  const out = [];
  if (on.includes('youtube')) {
    const parts = [`📋 YouTube · ${when} (${meta.privacy || 'public'}, Shorts) · ${tag(row)}`, '', `TITLE\n${meta.title || row.title}`];
    if (meta.description) parts.push('', `DESCRIPTION\n${meta.description}`);
    if (meta.tags?.length) parts.push('', `TAGS\n${meta.tags.join(', ')}`);
    out.push(parts.join('\n'));
  }
  if (on.includes('instagram') && meta.instagram) {
    const parts = [`📋 Instagram · ${when} (Reel, shared to feed) · ${tag(row)}`, '', `CAPTION\n${meta.instagram.caption}`];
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
  const id = codeOf(row);
  let text = `✅ Scheduled "${row.title}" on ${where(row)} for ${whenLocal(cfg, new Date(row.slot))}.\n🔖 ID ${id}\n\n`
    + (failed.length ? `⚠️ Not scheduled on ${failed.join(' + ')}: ${Object.values(meta.failed).join(' | ').slice(0, 300)}\n\n` : '')
    + `🗑 Delete: removed before it goes out (nothing is posted).\n⏩ Delay: moves it by whole days, same time.\n`
    + `${Object.keys(postsOf(row)).length > 1 ? 'Both act on every platform. ' : ''}Or type "delete ${id}" or "delay ${id} 3". The ID is required: a bare "delete" is refused. Your tap is applied at the next check (up to an hour), and you get a reply saying what was changed.`;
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
    form.append('caption', isThumb ? `🖼 Thumbnail: "${row.title}" · ${tag(row)}\nThe engine sets it on the video once it is live. If YouTube refuses (custom thumbnails need a verified channel), upload this image in YouTube Studio.`
      : `🖼 Cover: "${row.title}" · ${tag(row)}\n${postsOf(row).instagram ? 'Instagram uses it as the Reel cover. ' : ''}${postsOf(row).youtube ? 'On Shorts YouTube picks the frame (you can change it in the YouTube app).' : ''}`);
    form.append('photo', new Blob([fs.readFileSync(cover)], { type: isThumb ? 'image/jpeg' : 'image/png' }), path.basename(cover));
    await call(token, 'sendPhoto', null, form).catch(e => console.warn('announce cover:', e.message));
  }
  if (meta) for (const d of detailsText(cfg, row, meta)) {
    for (let i = 0; i < d.length; i += 3900) await call(token, 'sendMessage', { chat_id: chat, text: d.slice(i, i + 3900), disable_web_page_preview: true }).catch(e => console.warn('announce details:', e.message));
  }
  for (const x of extra) {                       // the other platforms' versions (styles with per-platform outputs), no buttons
    if (!x.file || !fs.existsSync(x.file) || fs.statSync(x.file).size >= 49e6) continue;
    const form = new FormData();
    form.append('chat_id', chat); form.append('caption', `📱 ${NAMES[x.label] || x.label} version of "${row.title}" · ${tag(row)}`);
    form.append('supports_streaming', 'true'); form.append('width', String(videoOf(cfg).width)); form.append('height', String(videoOf(cfg).height));
    form.append('video', new Blob([fs.readFileSync(x.file)], { type: 'video/mp4' }), path.basename(x.file));
    await call(token, 'sendVideo', null, form).catch(e => console.warn('announce extra video:', e.message));
  }
  const reply_markup = { inline_keyboard: [[
    { text: `🗑 Delete ${id}`, callback_data: `del:${id}` },
    { text: '⏩ +1 day', callback_data: `dly1:${id}` },
    { text: '⏩ +2 days', callback_data: `dly2:${id}` },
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

// What a Telegram update asks for, or null. Everything that changes a post names its ID: buttons carry it, a typed command
// must type it. A command without an ID (or a button from an older message that carries a job name) comes back with
// `code: null` and is refused with the list of IDs; it never falls back to "the next post".
const IDRE = new RegExp(`^${ID_RE}$`, 'i');
export function parseCommand(u) {
  const data = u.callback_query?.data;
  if (data) {
    let m = data.match(/^del:(.+)$/); if (m) return { op: 'delete', code: IDRE.test(m[1]) ? m[1].toUpperCase() : null, button: true };
    m = data.match(/^dly(\d+):(.+)$/); if (m) return { op: 'delay', days: Number(m[1]), code: IDRE.test(m[2]) ? m[2].toUpperCase() : null, button: true };
    return null;
  }
  const text = (u.message?.text || '').trim().replace(/[.!?]+$/, '');
  if (/^(?:list|ids|scheduled|upcoming|what'?s scheduled)$/i.test(text)) return { op: 'list' };
  const m = text.match(/^(delete|remove|delay|postpone|push)\b(.*)$/i);
  if (!m) return null;
  const op = /^(?:delete|remove)$/i.test(m[1]) ? 'delete' : 'delay';
  let code = null, confirm = false, days = null;
  for (const t of m[2].split(/\s+/).filter(Boolean)) {
    if (/^confirm$/i.test(t)) confirm = true;
    else if (/^(?:it|post|video|this|by|day|days|d)$/i.test(t)) continue;
    else if (/^\d{1,3}d?$/i.test(t) && op === 'delay') days = Number(t.replace(/d$/i, ''));
    else if (IDRE.test(t) && !code) code = t.toUpperCase();
    else return null;                                  // some other sentence that starts with "delete …": not a command
  }
  return op === 'delete' ? { op, code, confirm } : { op, code, days: days || 1 };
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
  const fresh = updates.filter(u => !seen.has(u.update_id));
  // Logged so a "my tap did nothing" can be traced: which updates Telegram handed over, and what each one was taken for.
  console.log(`manage: Telegram returned ${updates.length} update(s), ${fresh.length} new${fresh.length ? ` (ids ${fresh.map(u => u.update_id).join(', ')})` : ''}`);
  const todo = [];
  for (const u of fresh) {
    seen.add(u.update_id);
    const fromChat = String(u.callback_query?.message?.chat?.id ?? u.message?.chat?.id) === String(chat);
    const cmd = fromChat ? parseCommand(u) : null;
    console.log(`manage: update ${u.update_id} ${u.callback_query ? `tap "${u.callback_query.data}"` : `message "${String(u.message?.text || '').slice(0, 40)}"`} → ${cmd ? JSON.stringify(cmd) : fromChat ? 'not a command' : 'other chat, ignored'}`);
    if (cmd) todo.push({ u, cmd });
  }
  // Several commands waiting at once (e.g. a few shortcut taps): deletes first, so a delete always wins over a delay for the
  // same ID, and a delay for a post deleted in this same batch is dropped (the delete's own reply already says it is gone).
  const rank = { delete: 0, delay: 1, list: 2 };
  todo.sort((a, b) => (rank[a.cmd.op] ?? 3) - (rank[b.cmd.op] ?? 3));
  const deletedNow = new Set();
  let done = 0;
  for (const { u, cmd } of todo) {
    if (u.callback_query) await call(token, 'answerCallbackQuery', { callback_query_id: u.callback_query.id, text: cmd.code ? `${cmd.op === 'delete' ? 'Delete' : 'Delay'} ${cmd.code}: working on it` : 'No ID on this button' }).catch(() => {});
    if (cmd.op === 'delay' && cmd.code && deletedNow.has(cmd.code)) { console.log(`manage: delay ${cmd.code} dropped, it was deleted in this batch`); done++; continue; }
    await apply(cfg, cmd).then(r => { if (cmd.op === 'delete' && r === 'deleted') deletedNow.add(cmd.code); }, e => say(cfg, `⚠️ Couldn't ${cmd.op}${cmd.code ? ` ${cmd.code}` : ''}: ${e.message.slice(0, 200)}\nYou can still do it in Uplika → Scheduled.`));
    done++;
  }
  writeJSON(seenFile(), [...seen].slice(-500));
  return done;
}

// `node src/run.js delete <job>`: delete one scheduled post from Uplika by its job name (same as the 🗑 button; refuses a post that is already live).
// With a re-made job two rows can share the name, so it refuses unless exactly one live row has it.
export const deleteJob = (cfg, date) => {
  if (!date) return Promise.reject(new Error('usage: node src/run.js delete <job name, e.g. 2026-12-12-long-1> or <ID>'));
  const rows = ledger.all(), hits = live(rows).filter(r => r.date === date || codeOf(r, rows) === date.toUpperCase());
  if (hits.length !== 1) return Promise.reject(new Error(`${hits.length} live posts match "${date}"; use the ID from Telegram instead`));
  return apply(cfg, { op: 'delete', code: codeOf(hits[0], rows) });
};

// Tap-to-send shortcuts. An inline 🗑 button only tells the bot, and the bot can't answer until its next run, so a tap looks like
// nothing happened. A reply-keyboard button instead sends its own text into the chat as your message ("delete K7B4"), so you see
// at once that the command was sent; the bot answers when it next runs. One keyboard per chat, rebuilt from the upcoming posts
// (delete / delay 1 day per post, plus list); with nothing upcoming the keyboard is removed.
export async function shortcuts(cfg, rows = ledger.all()) {
  const { token, chat } = tg(cfg);
  if (!token || !chat) return;
  const up = live(rows).filter(r => usable(r) && new Date(r.slot) > Date.now()).sort((a, b) => new Date(a.slot) - new Date(b.slot)).slice(0, 6);
  const reply_markup = up.length
    ? { keyboard: [...up.map(r => [{ text: `delete ${codeOf(r, rows)}` }, { text: `delay ${codeOf(r, rows)} 1` }]), [{ text: 'list' }]], resize_keyboard: true, is_persistent: true }
    : { remove_keyboard: true };
  const text = up.length ? `⌨️ Shortcuts: tapping a button below sends that command as your message. Applied at the next check, then I reply.\n\n${listText(cfg, rows)}` : '⌨️ Nothing upcoming, shortcuts removed.';
  await call(token, 'sendMessage', { chat_id: chat, text, reply_markup }).catch(e => console.warn('shortcuts:', e.message));
}

// `node src/run.js list`: the upcoming posts with their IDs, each checked against Uplika (does the post still exist there?), sent to Telegram.
export async function listJob(cfg) {
  const rows = ledger.all();
  let text = listText(cfg, rows);
  if (uplikaKey(cfg)) {
    const checks = [];
    for (const r of live(rows).filter(x => usable(x) && new Date(x.slot) > Date.now()))
      for (const [p, pid] of Object.entries(postsOf(r)))
        checks.push(`${codeOf(r, rows)} ${NAMES[p] || p}: ${await getPost(cfg, pid).then(() => 'found in Uplika', e => /→ 404/.test(e.message) ? '⚠️ NOT in Uplika (404)' : `could not check (${e.message.slice(0, 80)})`)}`);
    if (checks.length) text += `\n\nUplika check:\n${checks.join('\n')}`;
  }
  console.log(text);
  await say(cfg, text);
  await shortcuts(cfg, rows);
}

const refuse = (cfg, why) => say(cfg, `🛑 ${why} Nothing was changed.\n\n${listText(cfg)}\n\nType "delete <ID>" or "delay <ID> 3" with an ID from this list.`);

async function apply(cfg, cmd) {
  const rows = ledger.all(), now = Date.now();
  if (cmd.op === 'list') return say(cfg, listText(cfg, rows));
  if (!cmd.code) return refuse(cfg, cmd.button ? 'That button comes from an older message and does not say which video it is for.' : `"${cmd.op}" needs the ID of the video (the 🔖 ID in its Scheduled message).`);
  const row = byCode(rows, cmd.code);
  if (!row) {
    const gone = rows.find(r => r.deleted && codeOf(r, rows) === cmd.code);
    if (gone) return say(cfg, `ℹ️ "${gone.title}" (ID ${cmd.code}) is already deleted, so there is nothing to ${cmd.op}.`);
    return refuse(cfg, `No scheduled video has the ID ${cmd.code} (a typo?).`);
  }
  const id = codeOf(row, rows), label = `"${row.title}" (ID ${id})`;
  if (!usable(row)) return say(cfg, `${label} wasn't scheduled through Uplika by me, so I can't change it. Use Uplika directly.`);
  if (!uplikaKey(cfg)) return say(cfg, 'UPLIKA_TOKEN is missing, so I can\'t change the post. Use Uplika directly.');
  const isLive = new Date(row.slot) <= now;
  const patch = p => { const all = ledger.all(), r = all.find(x => !x.deleted && codeOf(x, all) === id); if (r) { Object.assign(r, { code: id }, p); writeJSON(ledger.file, all); } };

  if (cmd.op === 'delete') {
    if (isLive && !cmd.confirm) return say(cfg, `${label} is already live on ${where(row)}. Reply "delete ${id} confirm" to remove it there too.`);
    const missing = [];                                   // a post Uplika no longer has (404) is already gone: that is what was asked for
    await eachPost(row, (pid, pf) => deletePost(cfg, pid).catch(e => { if (/→ 404/.test(e.message)) missing.push(NAMES[pf] || pf); else throw e; }));
    patch({ deleted: true, deletedAt: new Date().toISOString() });
    await say(cfg, (isLive ? `🗑 Removed ${label} from ${where(row)}.` : `🗑 Deleted ${label} on ${where(row)}. Nothing will be posted for ${whenLocal(cfg, new Date(row.slot))}.`) + (missing.length ? `\n(${missing.join(' + ')} was no longer in Uplika (404), so there was nothing to remove there.)` : ''));
    await shortcuts(cfg);
    return 'deleted';
  }
  if (isLive) return say(cfg, `${label} has already gone out, so it can't be delayed.`);
  const days = Math.max(1, Math.min(365, cmd.days || 1));
  const to = new Date(new Date(row.slot).getTime() + days * DAY);
  await eachPost(row, pid => reschedule(cfg, pid, isoLocal(cfg, to)));
  patch({ slot: to.toISOString(), delayedDays: (row.delayedDays || 0) + days });
  const clash = ledger.all().find(r => !r.deleted && codeOf(r) !== id && new Date(r.slot).getTime() === to.getTime());
  return say(cfg, `⏩ Moved ${label} to ${whenLocal(cfg, to)}.${clash ? `\nNote: "${clash.title}" (ID ${codeOf(clash)}) is also scheduled then.` : ''}`);
}
