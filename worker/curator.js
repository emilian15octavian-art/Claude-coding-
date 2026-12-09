// 🗞️ Curator (DIP, 9 Dec 2026): part of the Site team with the Improver, Sweeper and Janitor. Once a day it reads the
// blog posts and the main pages the way a visitor does and reports clutter on the Claude desk:
//   - AI-looking text: pause dashes, hidden watermark characters, stock AI phrases (worker/humaniser.js);
//   - duplicate blog titles, a blog with no post in 14 days, empty posts;
//   - pages that grew crowded: too many sections or buttons above the songs, pop-ups, very long paragraphs.
// It never edits or deletes anything: a person (the band or a Claude session) decides. Report in KV `curator`.
import { slopFindings } from './humaniser.js';
import { allPosts } from './wall.js';

export const CURATE_PAGES = [['Home', '/en/'], ['About', '/en/about/'], ['Blog', '/en/news/']];
const STALE_DAYS = 14;

const visibleText = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<template[\s\S]*?<\/template>/gi, ' ')
  .replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');

export const curatePosts = (posts, now = Date.now()) => {
  const out = [];
  const titles = new Map();
  for (const p of posts) {
    const title = String(p.title || '').trim();
    const label = title || String(p.text || '').slice(0, 40) || p.id;
    if (!title && !String(p.text || '').trim() && !p.image && !p.video && !p.embed) out.push(`blog post ${p.id} is empty`);
    const key = title.toLowerCase();
    if (key) { if (titles.has(key)) out.push(`two blog posts are called "${title}"`); else titles.set(key, p.id); }
    const slop = slopFindings(`${title}\n${p.text || ''}`);
    if (slop.length) out.push(`blog "${label.slice(0, 50)}": ${slop.slice(0, 3).join(', ')}`);
  }
  const newest = posts.map((p) => Date.parse(p.date)).filter(Number.isFinite).sort((a, b) => b - a)[0];
  if (!newest) out.push('the blog has no posts: the home page Updates panel stays empty');
  else if (now - newest > STALE_DAYS * 864e5) out.push(`no blog post for ${Math.floor((now - newest) / 864e5)} days: the Updates panel looks quiet`);
  return out;
};

export const curatePage = (name, html) => {
  const out = [];
  const text = visibleText(html);
  const slop = slopFindings(text);
  if (slop.length) out.push(`${name} page: ${slop.slice(0, 3).join(', ')}`);
  const long = text.split('\n').map((l) => l.trim()).filter((l) => l.split(/\s+/).length > 90);
  if (long.length) out.push(`${name} page: ${long.length} paragraph(s) over 90 words (split them, phones show a wall of text)`);
  const sections = (html.match(/<section\b/gi) ?? []).length;
  if (sections > 14) out.push(`${name} page: ${sections} sections (crowded; merge or move some lower)`);
  const pops = (html.match(/\bdata-[a-z]*pop\b/gi) ?? []).length;
  if (pops > 1) out.push(`${name} page: ${pops} pop-ups (keep at most one)`);
  return out;
};

export const curator = async (env, origin) => {
  const findings = curatePosts(await allPosts(env));
  if (env.ASSETS) {
    for (const [name, page] of CURATE_PAGES) {
      try {
        const r = await env.ASSETS.fetch(new Request(new URL(page, origin)));
        if (!r.ok) { r.body?.cancel?.(); findings.push(`${name} page answers ${r.status}`); continue; }
        findings.push(...curatePage(name, await r.text()));
      } catch (e) { findings.push(`${name} page could not be read (${String(e?.message || e).slice(0, 80)})`); }
    }
  }
  const prev = (await env.WALL.get('curator', 'json')) ?? {};
  const report = { date: new Date().toISOString(), findings: findings.slice(0, 20) };
  await env.WALL.put('curator', JSON.stringify({ ...report, log: [...(prev.log ?? []), { date: report.date, n: findings.length }].slice(-30) }));
  if (findings.length) {
    try {
      const { deskAdd } = await import('./desk.js');
      await deskAdd(env, `🗞️ Curator, site tidy-up: ${findings.slice(0, 6).join('; ')}. Fix what is right for the band (rewrite in their voice, never delete their posts without asking), run the checks, ship.`, 'curator', `curator-${report.date.slice(0, 10)}`);
    } catch (e) { console.warn('curator: desk unavailable', e?.message || e); }
  }
  return { ok: true, summary: findings.length ? `${findings.length} tidy-up point(s) on the Claude desk (“${findings[0].slice(0, 80)}”)` : 'Blog and main pages look tidy' };
};
