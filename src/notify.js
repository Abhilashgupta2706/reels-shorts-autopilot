// Tells you what happened: Telegram messages/files, and (optionally) a Firestore mirror for the web panel.
import fs from 'node:fs';
import path from 'node:path';
import { env } from './lib.js';

let fb = null;
async function firestore(cfg) {
  if (!cfg.notify?.firestore) return null;
  if (fb) return fb;
  try {
    const admin = (await import('firebase-admin')).default;
    const sa = JSON.parse(env(cfg.notify.firebase_service_account_env) || '{}');
    if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(sa) });
    fb = admin.firestore();
  } catch (e) { console.warn('firestore off:', e.message); fb = null; }
  return fb;
}

// Returns true only when Telegram confirmed delivery (and the file, if one was given and fits).
// Telegram sometimes drops a connection ("fetch failed"): try again twice before giving up. Replies from Telegram itself (even errors) are not retried.
async function tgFetch(url, init) {
  for (let i = 0; ; i++) {
    try { return await fetch(url, init); }
    catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
  }
}

export async function tell(cfg, text, { file } = {}) {
  console.log(`📣 ${text}`);
  const token = env(cfg.notify?.telegram_token_env), chat = env(cfg.notify?.telegram_chat_env);
  let delivered = false;
  if (token && chat) {
    try {
      if (file && fs.existsSync(file) && fs.statSync(file).size < 49e6) {
        const form = new FormData();
        form.append('chat_id', chat);
        const long = text.length > 1000;                       // captions max out at 1024: send the text once, after the file
        if (!long) form.append('caption', text);
        form.append('document', new Blob([fs.readFileSync(file)]), path.basename(file));
        const r = await tgFetch(`https://api.telegram.org/bot${token}/sendDocument`, { method: 'POST', body: form });
        const j = await r.json().catch(() => ({}));
        if (!j.ok) throw new Error(`sendDocument: ${j.description || r.status}`);
        delivered = true;
        if (long) await send(token, chat, text);
      } else delivered = await send(token, chat, text);
    } catch (e) { console.warn('telegram failed:', e.message); }
  }
  const db = await firestore(cfg);
  if (db) await db.collection('events').add({ at: new Date().toISOString(), text }).catch(() => {});
  return delivered;
}
async function send(token, chat, text) {
  let ok = true;
  for (let i = 0; i < text.length; i += 3900) {
    const r = await tgFetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: text.slice(i, i + 3900), disable_web_page_preview: true }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { ok = false; console.warn('telegram failed:', j.description || r.status); }
  }
  return ok;
}

// Mirror the job's state for the panel (stage, slot, title, log tail).
export async function mirror(cfg, job) {
  const db = await firestore(cfg);
  if (!db) return;
  const s = job.s;
  await db.collection('jobs').doc(job.date).set({
    stage: s.stage, slot: s.slot || null, title: s.spec?.title || null, brain: s.brain || null,
    publish: s.publish || null, qc: s.qc || null, log: s.log.slice(-30), updated: s.updated,
  }, { merge: true }).catch(() => {});
}

// Inbox from the panel: a pasted spec for today, or a veto.
export async function panelInbox(cfg, date) {
  const db = await firestore(cfg);
  if (!db) return {};
  const doc = await db.collection('inbox').doc(date).get().catch(() => null);
  return doc?.exists ? doc.data() : {};
}
