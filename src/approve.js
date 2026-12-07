// Ask on Telegram before scheduling: the video arrives with ✅ Schedule / ⏭ Skip buttons (or reply "yes" / "no").
// Works across runs: the question's time is kept in job state, and each run reads the bot's updates for an answer.
import fs from 'node:fs';
import path from 'node:path';
import { env, whenLocal } from './lib.js';

export const tg = cfg => ({ token: env(cfg.notify?.telegram_token_env), chat: env(cfg.notify?.telegram_chat_env) });
export const telegramReady = cfg => { const t = tg(cfg); return !!(t.token && t.chat); };

export async function call(token, method, body, form) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, form
    ? { method: 'POST', body: form }
    : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`telegram ${method}: ${j.description || r.status}`);
  return j.result;
}

// Sends the video with the two buttons. Returns the Telegram message id.
export async function ask(cfg, job, { deadline, onTimeout }) {
  const { token, chat } = tg(cfg), s = job.s;
  const text = `🎬 ${s.spec.title}\n📅 Goes live ${whenLocal(cfg, new Date(s.slot))}\n\n`
    + `✅ Schedule: it goes to YouTube automatically.\n⏭ Skip: nothing is posted.\n`
    + `No answer by ${whenLocal(cfg, deadline)} → ${onTimeout === 'skip' ? 'skipped' : 'scheduled anyway'}.\n\n`
    + `Your answer is picked up at the next check (up to ${cfg.run.runner === 'actions' ? 'the next hourly run' : `${cfg.run.poll_minutes || 20} min`}); I'll confirm here.`;
  const keyboard = { inline_keyboard: [[{ text: '✅ Schedule', callback_data: `ok:${job.date}` }, { text: '⏭ Skip', callback_data: `no:${job.date}` }]] };
  const file = job.f('final.mp4');
  if (fs.existsSync(file) && fs.statSync(file).size < 49e6) {
    const form = new FormData();
    form.append('chat_id', chat);
    form.append('caption', text.slice(0, 1000));
    form.append('supports_streaming', 'true');
    form.append('reply_markup', JSON.stringify(keyboard));
    form.append('video', new Blob([fs.readFileSync(file)], { type: 'video/mp4' }), path.basename(file));
    return (await call(token, 'sendVideo', null, form)).message_id;
  }
  return (await call(token, 'sendMessage', { chat_id: chat, text, reply_markup: keyboard })).message_id;
}

const END = '(?=$|[\\s.,!?])';   // word end that also works after an emoji
const YES = new RegExp(`^\\s*(yes|y|ok|okay|go|go ahead|schedule|post|haan|ha|👍|✅)${END}`, 'iu');
const NO = new RegExp(`^\\s*(no|n|skip|cancel|stop|nahi|👎|⏭️?)${END}`, 'iu');

// 'yes' | 'no' | null. Reads pending bot updates; button presses for this date, or a yes/no text after the question.
export async function decision(cfg, job) {
  const { token, chat } = tg(cfg), asked = job.s.approval?.askedAt ? new Date(job.s.approval.askedAt).getTime() / 1000 : 0;
  const updates = await call(token, 'getUpdates', { timeout: 0, allowed_updates: ['message', 'callback_query'] });
  let found = null, last = 0;
  for (const u of updates) {
    last = Math.max(last, u.update_id);
    const q = u.callback_query;
    const fresh = !q?.message?.date || q.message.date >= asked - 120;   // a button on an older question (same day, earlier video) doesn't count
    if (q && fresh && String(q.message?.chat?.id) === String(chat) && q.data?.endsWith(`:${job.date}`)) {
      found = { answer: q.data.startsWith('ok:') ? 'yes' : 'no', update: u.update_id };
      await call(token, 'answerCallbackQuery', { callback_query_id: q.id, text: found.answer === 'yes' ? 'Scheduling it' : 'Skipped' }).catch(() => {});
    }
    const m = u.message;
    if (m && String(m.chat?.id) === String(chat) && m.date >= asked && typeof m.text === 'string') {
      if (YES.test(m.text)) found = { answer: 'yes', update: u.update_id };
      else if (NO.test(m.text)) found = { answer: 'no', update: u.update_id };
    }
  }
  if (found) await call(token, 'getUpdates', { offset: last + 1, timeout: 0 }).catch(() => {});   // mark them read
  return found?.answer || null;
}

export async function say(cfg, text) {
  const { token, chat } = tg(cfg);
  if (token && chat) await call(token, 'sendMessage', { chat_id: chat, text }).catch(e => console.warn(e.message));
}

// The newest "idea: <topic>" (or "/idea <topic>") you sent the bot in the last 24 hours, or null.
export async function latestIdea(cfg) {
  const { token, chat } = tg(cfg);
  if (!token || !chat) return null;
  const updates = await call(token, 'getUpdates', { timeout: 0, allowed_updates: ['message', 'callback_query'] });
  const since = Date.now() / 1000 - 24 * 3600;
  let idea = null;
  for (const u of updates) {
    const m = u.message, hit = m?.text?.match(/^\s*\/?idea\b[:\s-]*(.+)/is);
    if (hit && String(m.chat?.id) === String(chat) && m.date >= since) idea = hit[1].trim().slice(0, 300);
  }
  return idea;
}
