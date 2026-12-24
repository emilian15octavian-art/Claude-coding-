/** Words of one feast-day bulletin, fetched by the home page on its day only: /news/feast/newyear-ro.json */
import type { APIRoute } from 'astro';
import { locales, type Locale } from '../../../i18n/locales';
import { t } from '../../../i18n/t';
import { feasts, feastsFor, type Words } from '../../../data/feasts';

export const getStaticPaths = () => (Object.keys(locales) as Locale[]).flatMap((lang) => feastsFor(lang).filter(([id]) => id !== 'christmas').map(([id]) => {
  const f = feasts[id], w = (k: keyof Words) => f.text?.[lang][k] ?? t(lang, `${f.key}.${k}`);
  return { params: { file: `${id}-${lang}` }, props: { kicker: w('kicker'), head: w('head'), text: w('text'), sign: w('sign') } };
}));
export const GET: APIRoute = ({ props }) => new Response(JSON.stringify(props), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
