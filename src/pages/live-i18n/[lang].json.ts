import type { APIRoute } from 'astro';
import { locales } from '../../i18n/locales';
import source from '../../content/live-i18n/_source.json';

/** /live-i18n/<lang>.json: { "original text": "text in this language" }. Used by src/scripts/live-i18n.ts. */
const files = import.meta.glob<Record<string, string>>('../../content/live-i18n/*.json', { eager: true, import: 'default' });
export const getStaticPaths = () => locales.map((lang) => ({ params: { lang } }));
export const GET: APIRoute = ({ params }) => {
  const own = files[`../../content/live-i18n/${params.lang}.json`] ?? {};
  const out = Object.fromEntries(Object.entries(source).filter(([k]) => own[k] && own[k] !== source[k as keyof typeof source]).map(([k, v]) => [v, own[k]]));
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
