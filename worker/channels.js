// Cross ✝️ 316: Telegram channel + Discord server publishers (both free, official, no review).
// Telegram: make a bot with @BotFather, add it as an admin of the band's channel ("Post messages"), then Cloudflare
//   secrets TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT (e.g. @bleedingdebts316). Caption up to 1024 characters.
// Discord: server channel → Edit → Integrations → Webhooks → New → Copy URL → Cloudflare secret DISCORD_WEBHOOK.
// Both post only Studio items the band queued or approved.
export const telegramConnected = (env) => !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT);
export const discordConnected = (env) => /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(env.DISCORD_WEBHOOK || '');

const tg = async (env, method, body) => {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(d.description || `Telegram answered ${r.status}`);
  return d.result;
};
export const telegramInfo = async (env) => {
  const me = await tg(env, 'getMe', {});
  const chat = await tg(env, 'getChat', { chat_id: env.TELEGRAM_CHAT });
  // Safety: "connected" must mean "can post". Verify the bot is an admin allowed to post messages.
  try {
    const m = await tg(env, 'getChatMember', { chat_id: env.TELEGRAM_CHAT, user_id: me.id });
    const canPost = m.status === 'creator' || (m.status === 'administrator' && (m.can_post_messages !== false));
    if (!canPost) throw new Error(`The bot @${me.username} is in “${chat.title || chat.username}” but is NOT an admin that can post. Open the channel → Administrators → add @${me.username} with "Post messages".`);
  } catch (e) { if (/NOT an admin/.test(e.message)) throw e; /* private groups may hide membership: allow */ }
  return { bot: me.username, channel: chat.title || chat.username };
};
export const publishTelegram = async (env, item) => {
  const text = String(item.captions?.telegram || item.text || '');
  const m = item.media;
  const r = m?.type === 'video' ? await tg(env, 'sendVideo', { chat_id: env.TELEGRAM_CHAT, video: m.url, caption: text.slice(0, 1024), supports_streaming: true })
    : m?.url ? await tg(env, 'sendPhoto', { chat_id: env.TELEGRAM_CHAT, photo: m.url, caption: text.slice(0, 1024) })
      : await tg(env, 'sendMessage', { chat_id: env.TELEGRAM_CHAT, text: text.slice(0, 4096) });
  return { id: String(r.message_id) };
};

export const discordInfo = async (env) => {
  const r = await fetch(env.DISCORD_WEBHOOK, { signal: AbortSignal.timeout(15000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.message || `Discord answered ${r.status}`);
  return { name: d.name, channel: d.channel_id };
};
export const publishDiscord = async (env, item) => {
  const text = String(item.captions?.discord || item.text || '').slice(0, 1900);
  const m = item.media;
  const body = { username: 'Bleeding Debts 316', allowed_mentions: { parse: [] }, content: m?.type === 'video' ? `${text}\n${m.url}` : text, ...(m?.url && m.type !== 'video' ? { embeds: [{ image: { url: m.url } }] } : {}) };
  const r = await fetch(`${env.DISCORD_WEBHOOK}?wait=true`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.message || `Discord answered ${r.status}`);
  return { id: d.id };
};
