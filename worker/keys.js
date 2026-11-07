// 🔑 Keys box (admin page): the band pastes a new social key once; the hive checks it, upgrades a Meta key to a
// PERMANENT Page key when the app ID/secret are available, and keeps it in KV "keys" (never shown again, never sent
// to visitors, not in backups). Keys saved here take priority over the Cloudflare secrets of the same name.
import { cleanToken } from './threads.js';

export const KEY_ENV = { meta: 'META_PAGE_TOKEN', threads: 'THREADS_TOKEN', bsky: 'BSKY_APP_PASSWORD', bskyHandle: 'BSKY_HANDLE', telegram: 'TELEGRAM_BOT_TOKEN', telegramChat: 'TELEGRAM_CHAT', discord: 'DISCORD_WEBHOOK' };

// Returns env with the saved keys filled in (bindings are kept as they are)
export const withKeys = async (env) => {
  const saved = env.WALL ? ((await env.WALL.get('keys', 'json').catch(() => null)) ?? {}) : {};
  const out = { ...env };
  for (const [k, name] of Object.entries(KEY_ENV)) if (saved[k]) out[name] = saved[k];
  return out;
};

// Checks a pasted key against the platform before saving it; returns a plain status (never the key)
export const saveKey = async (env, platform, value, extra = '') => {
  const v = String(value || '').trim();
  if (!v || v.length > 2000) throw new Error('Paste the key first');
  const saved = (await env.WALL.get('keys', 'json')) ?? {};
  const test = { ...(await withKeys(env)) };
  let status;
  if (platform === 'meta') {
    const { upgradeMeta } = await import('./meta.js');
    const m = await upgradeMeta(env, v);
    saved.meta = m.token;
    status = `✅ ${m.who} · expires: ${m.expires}${m.notes.length ? ` · ${m.notes.join(', ')}` : ''}`;
  } else if (platform === 'threads') {
    test.THREADS_TOKEN = cleanToken(v);
    const { threadsInfo } = await import('./threads.js');
    await env.WALL.delete('threads-token'); // start the renewal cycle from the new key
    const i = await threadsInfo({ ...test, WALL: { get: async () => null } });
    saved.threads = cleanToken(v); status = `✅ Threads @${i.username}`;
  } else if (platform === 'bsky') {
    test.BSKY_APP_PASSWORD = v; if (extra) test.BSKY_HANDLE = extra.replace(/^@/, '');
    const { bskyInfo } = await import('./bluesky.js');
    const i = await bskyInfo(test);
    saved.bsky = v; if (extra) saved.bskyHandle = test.BSKY_HANDLE; status = `✅ Bluesky @${i.handle}`;
  } else if (platform === 'telegram') {
    test.TELEGRAM_BOT_TOKEN = cleanToken(v); if (extra) test.TELEGRAM_CHAT = extra.trim();
    const { telegramInfo } = await import('./channels.js');
    const i = await telegramInfo(test);
    saved.telegram = test.TELEGRAM_BOT_TOKEN; if (extra) saved.telegramChat = test.TELEGRAM_CHAT; status = `✅ Telegram “${i.channel}” via @${i.bot}`;
  } else if (platform === 'discord') {
    test.DISCORD_WEBHOOK = v;
    const { discordConnected, discordInfo } = await import('./channels.js');
    if (!discordConnected(test)) throw new Error('That is not a Discord webhook link (https://discord.com/api/webhooks/…)');
    const i = await discordInfo(test);
    saved.discord = v; status = `✅ Discord webhook “${i.name}”`;
  } else throw new Error('Unknown platform');
  await env.WALL.put('keys', JSON.stringify(saved));
  return status;
};
