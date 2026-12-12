// Test helpers: a private AGP_HOME and a fake fetch for Telegram + Uplika. Import this FIRST in every test.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agp-test-'));
process.env.AGP_HOME = home;

export const calls = [];
export const fake = { suggest: {}, updates: [], accounts: [{ id: 'conn_yt', platform: 'youtube', name: 'chan' }], postStatus: 'scheduled', status: {} };

const json = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o) });

globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : null;
  calls.push({ method: opts.method || 'GET', url, body, headers: opts.headers || {} });
  for (const [frag, code] of Object.entries(fake.status)) if (url.includes(frag)) return json({ error: 'forced' }, code);
  if (/\/posts\/[^/]+\/replies/.test(url)) return json(fake.replies || { replies: [] }, fake.repliesStatus || 200);
  if (url.includes('api.bing.com/osjson')) { const q = new URL(url).searchParams.get('query'); return json([q, fake.suggestBing?.[q] || []]); }
  if (url.includes('duckduckgo.com/ac')) { const q = new URL(url).searchParams.get('q'); return json((fake.suggestDdg?.[q] || []).map(phrase => ({ phrase }))); }
  if (url.includes('suggestqueries.google.com')) { const q = new URL(url).searchParams.get('q'); return json([q, fake.suggest[q] || []]); }
  if (url.includes('api.telegram.org')) {
    if (url.endsWith('/getUpdates')) return json({ ok: true, result: body?.offset ? [] : fake.updates });
    return json({ ok: true, result: { message_id: 1 } });
  }
  if (url.endsWith('/accounts')) return json({ data: fake.accounts });
  if (url.endsWith('/media/presign')) return json({ id: 'med_1', uploadUrl: 'https://upload.test/put', mediaExpiresAt: new Date(Date.now() + 864e5).toISOString() });
  if (url === 'https://upload.test/put') return json({});
  if (url.endsWith('/complete')) return json({});
  if (/\/posts\/[^/]+$/.test(url) && (opts.method === 'PATCH' || opts.method === 'DELETE')) return json({ id: url.split('/').pop(), ok: true });
  if (url.endsWith('/posts')) return json({ id: 'post_1', targets: [{ status: fake.postStatus, ...(fake.postStatus === 'failed' ? { error: 'quota' } : {}) }] }, 202);
  throw new Error(`unexpected fetch ${url}`);
};

export const cfg = (over = {}) => ({
  channel: { tz_offset: '+05:30', pillars: {} },
  run: { runner: 'actions', poll_minutes: 20 },
  brain: { order: [], manual: { inbox: 'inbox' } },
  approval: { enabled: true, on_timeout: 'publish' },
  notify: { telegram_token_env: 'T_TOKEN', telegram_chat_env: 'T_CHAT' },
  publish: { order: ['uplika', 'notify'], uplika: { token_env: 'T_UPLIKA', account_id: '' }, youtube_api: { audited: false } },
  ...over,
});

export function keys(on = true) {
  for (const [k, v] of Object.entries({ T_TOKEN: '123:abc', T_CHAT: '42', T_UPLIKA: 'sk_test' })) on ? (process.env[k] = v) : delete process.env[k];
}
export const now = () => Math.floor(Date.now() / 1000);
