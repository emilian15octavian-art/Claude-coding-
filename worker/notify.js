// Phone notifications for the band through ntfy.sh (free, no account): install the ntfy app and
// subscribe to the topic in wrangler.jsonc → vars.NTFY_TOPIC. Messages never contain fans' names or
// comment text (privacy): they only say that something happened and link to the admin page.
const ADMIN = 'https://claude-coding.bleedingdebts316.workers.dev/admin/';

export const notify = async (env, title, message, { priority = 3, tags = 'monkey' } = {}) => {
  if (!env.NTFY_TOPIC) return;
  try {
    await fetch(`https://ntfy.sh/${env.NTFY_TOPIC}`, {
      method: 'POST', body: message,
      headers: { Title: title.replace(/[^\x20-\x7E]/g, ''), Priority: String(priority), Tags: tags, Click: ADMIN },
      signal: AbortSignal.timeout(8000),
    });
  } catch { /* notifications are best effort */ }
};

// Small weekly counters in KV (comments accepted / blocked by Mr. D.O.M.).
export const bump = async (env, field) => {
  if (!env.WALL) return;
  const s = (await env.WALL.get('stats', 'json')) ?? { comments: 0, blocked: 0 };
  s[field] = (s[field] ?? 0) + 1;
  await env.WALL.put('stats', JSON.stringify(s));
};
