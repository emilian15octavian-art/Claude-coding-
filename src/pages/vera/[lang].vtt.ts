/** Captions for Vera's hello, one file per language, cut from the same `vera.script` the page shows. The build stops if a translation no longer fits the cues. */
import type { APIRoute } from 'astro';
import { locales, type Locale } from '../../i18n/locales';
import { t } from '../../i18n/t';

// Seconds, measured on public/vera/vera-hello.mp4. A new video needs new times.
const times: [number, number][] = [[0, 3], [4.1, 6.3], [6.3, 10.8], [11.4, 12.25], [12.35, 14.7], [16.8, 18], [18.35, 19.6], [20, 21.5], [21.65, 22.7], [22.9, 24.3], [24.35, 25.8], [25.85, 30.4], [30.7, 32.05], [32.1, 34.4]];
const at = (s: number) => `00:00:${s.toFixed(3).padStart(6, '0')}`;
const sentences = (s: string) => s.trim().split(/(?<=[.?؟!;])(?<!Mr\.|D\.I\.P\.)\s+/);

const cues = (lang: Locale): string[] => {
  const [, before = '', after = ''] = t(lang, 'vera.script').match(/^(.*)Killer Maze\..*straight\.”(.*)$/s) ?? [];
  const [yes = '', built = '', real = '', enough = ''] = sentences(before), [watch = '', ask = ''] = sentences(after);
  return [
    yes, ...built.split(/(?<=Vexx\S*)\s+/), real, enough,
    ...['Killer Maze.', 'InsurREXion.', 'Gray Gatz Be.', 'cornucopium.', '“Rising up, standing straight.”'].map((s) => `<lang en>${s}</lang>`),
    ...(watch.match(/^(.*[,،])\s*(.*)$/s) ?? []).slice(1), ...(ask.match(/^(.*?[:,،])\s+(.*)$/s) ?? []).slice(1),
  ];
};
export const getStaticPaths = () => locales.map((lang) => ({ params: { lang } }));
export const GET: APIRoute = ({ params }) => {
  const text = cues(params.lang as Locale);
  if (text.length !== times.length || text.some((s) => !s)) throw new Error(`Vera's captions (${params.lang}) have ${text.length} lines, the video needs ${times.length}: check vera.script`);
  return new Response(`WEBVTT\n\n${times.map(([a, b], i) => `${at(a)} --> ${at(b)}\n${text[i]}`).join('\n\n')}\n`, { headers: { 'Content-Type': 'text/vtt; charset=utf-8' } });
};
