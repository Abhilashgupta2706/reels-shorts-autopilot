// Runs every few hours: after-publish housekeeping + comment replies.
//  - finds the YouTube id of videos scheduled through Uplika, adds them to their pillar's playlist
//  - drafts or answers viewers' questions; never touches anything else
import fs from 'node:fs';
import { ledger, readJSON, writeJSON, h } from './lib.js';
import { findByTitle, addToPlaylist, setThumbnail, reply, threads } from './youtube.js';
import { quickText } from './brain.js';
import { tell } from './notify.js';
import { theme } from './produce.js';

export async function housekeeping(cfg, row) {
  const done = [];
  if (!row.videoId) {
    const v = await findByTitle(cfg, row.title).catch(() => null);
    if (!v) return done;
    ledger.update(row.date, { videoId: v.id, url: v.url }); Object.assign(row, { videoId: v.id, url: v.url });
    done.push('found video');
  }
  if (row.thumb && !row.thumbSet) {              // a long video with a thumbnail the style drew (state/thumbnails/): set it once the video is on YouTube
    const file = h(row.thumb);
    if (fs.existsSync(file) && (row.thumbTries || 0) < 3) {
      try { await setThumbnail(cfg, row.videoId, file); ledger.update(row.date, { thumbSet: true }); done.push('thumbnail set'); }
      catch (e) { ledger.update(row.date, { thumbTries: (row.thumbTries || 0) + 1 }); done.push(`thumbnail failed (set it in YouTube Studio, the image was sent on Telegram): ${e.message.slice(0, 120)}`); }
    }
  }
  const pl = cfg.playlists?.[row.pillar];
  if (pl && !row.playlisted) {
    try { await addToPlaylist(cfg, pl, row.videoId); ledger.update(row.date, { playlisted: true }); done.push('playlist'); }
    catch (e) { done.push(`playlist failed: ${e.message.slice(0, 80)}`); }
  }
  return done;
}

export async function runComments(cfg) {
  if (!cfg.comments?.enabled) return;
  const seenFile = h('state', 'comments-seen.json'), seen = new Set(readJSON(seenFile, []));
  const cutoff = Date.now() - (cfg.comments.days_back || 14) * 864e5;
  const rows = ledger.all().filter(r => new Date(r.slot).getTime() > cutoff);
  let replies = 0; const drafts = [];
  for (const row of rows) {
    const hk = await housekeeping(cfg, row).catch(e => [`housekeeping failed: ${e.message}`]);
    if (hk.length) console.log(`${row.title}: ${hk.join(', ')}`);
    if (!row.videoId || new Date(row.slot) > new Date()) continue;
    for (const th of await threads(cfg, row.videoId).catch(() => [])) {
      const top = th.snippet.topLevelComment, id = top.id, s = top.snippet;
      if (seen.has(id) || th.snippet.totalReplyCount > 0) { seen.add(id); continue; }
      if (replies >= (cfg.comments.max_replies_per_run || 20)) break;
      const text = s.textOriginal || '';
      seen.add(id);
      if (/\?/.test(text) && cfg.comments.questions !== 'off') {
        const answer = await quickText(cfg, `You run the YouTube channel ${theme(cfg).name || cfg.channel.name} (${cfg.channel.voice || 'calm, precise, friendly, no hype'}).
A viewer commented on the Short "${row.title}": """${text.slice(0, 600)}"""
Write a reply of at most 2 short sentences. If the question is unclear, off-topic, rude or you are not sure of the answer, reply exactly SKIP.`);
        if (!answer || /^SKIP/i.test(answer)) drafts.push(`• "${text.slice(0, 120)}" (${row.url}) → needs you`);
        else if (cfg.comments.questions === 'auto') await reply(cfg, id, answer).then(() => replies++).catch(() => {});
        else drafts.push(`• "${text.slice(0, 120)}"\n  draft: ${answer}\n  ${row.url}`);
      }
    }
  }
  writeJSON(seenFile, [...seen].slice(-5000));
  if (drafts.length) await tell(cfg, `💬 Comments for you (${drafts.length}):\n${drafts.join('\n')}`);
  console.log(`comments: ${replies} replies, ${drafts.length} for you`);
}
