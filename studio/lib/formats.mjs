// Viral formats from the Drive folder "100 viral formats" (one .docx per format, with sections
// Video Link / Text hook / Caption / Music / Full Script / Notes). Parsed into plain objects the
// phone turns into templates (public/cut/templates.js formatToTemplate).
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { extractZip } from './assets.mjs';

const LABELS = [
  ['link', /^video\s*link/i], ['hook', /^text\s*hook|^hook/i], ['caption', /^caption/i],
  ['music', /^music|^sound|^audio/i], ['script', /^full\s*script|^script/i], ['notes', /^notes?/i],
];

/** document.xml -> paragraphs of plain text. */
export function docxParagraphs(xml) {
  return xml.split(/<\/w:p>/).map((p) => p.replace(/<w:tab\/>/g, ' ').replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim()).filter(Boolean);
}

/** Paragraphs -> { link, hook, caption, music, script: [lines], notes }. */
export function parseFormat(paragraphs) {
  const f = { script: [] }; let cur = null;
  for (const para of paragraphs) {
    const hit = LABELS.find(([, re]) => re.test(para));
    if (hit) {
      cur = hit[0]; const rest = para.replace(hit[1], '').replace(/^[\s:–-]+/, '').trim();
      if (rest) add(f, cur, rest);
      continue;
    }
    if (cur) add(f, cur, para);
  }
  return f;
}
function add(f, k, v) { if (k === 'script') f.script.push(...v.split('\n').map((s) => s.trim()).filter(Boolean)); else f[k] = f[k] ? `${f[k]}\n${v}` : v; }

async function* docxFiles(dir, depth = 0) {
  if (depth > 6) return;
  let entries; try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* docxFiles(p, depth + 1);
    else if (/\.docx$/i.test(e.name) && !e.name.startsWith('~$')) yield p;
  }
}

/** Scan asset dirs for a "viral format(s)" folder and parse every .docx in it. */
export async function scanFormats(dirs, cacheDir) {
  const out = [];
  for (const d of dirs) for await (const file of docxFiles(d)) {
    if (!/viral|format/i.test(file)) continue;
    try {
      const dest = await extractZip(file, cacheDir);
      const xml = await readFile(path.join(dest, 'word', 'document.xml'), 'utf8');
      const f = parseFormat(docxParagraphs(xml));
      const title = path.basename(file, path.extname(file));
      out.push({ id: createHash('sha1').update(file).digest('hex').slice(0, 8), title, category: path.basename(path.dirname(file)), ...f });
    } catch (e) { out.push({ id: createHash('sha1').update(file).digest('hex').slice(0, 8), title: path.basename(file), error: String(e.message).slice(0, 120) }); }
  }
  return out.filter((f) => !f.error && (f.hook || f.script.length));
}
