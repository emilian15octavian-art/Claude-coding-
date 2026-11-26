// The daily verse, thought, voice and legend in the visitor's language. English originals live in ../daily.ts;
// translations in ./<lang>.json (thoughts, voices, legends) and ./verses.json (public-domain Bibles per language,
// versification matched to the English references). Missing language or field -> English, marked lang="en".
import type { Locale } from '../../i18n/locales';
import { verses as enVerses, thoughts as enThoughts, voices as enVoices, legends as enLegends } from '../daily';
import bible from './verses.json';

type Pair = [string, string];
interface Pack { thoughts: Pair[]; voices: Pair[]; legends: string[] }
const packs = import.meta.glob<Pack>('./[a-z][a-z].json', { eager: true, import: 'default' });
const bibles = (bible as unknown as { verses: Partial<Record<string, Pair[]>> }).verses;

export function daily(lang: Locale) {
  const pack = packs[`./${lang}.json`];
  const ok = <T>(xs: T[] | undefined, en: T[]) => (lang !== 'en' && xs && xs.length === en.length ? xs : null);
  const v = ok(bibles[lang], enVerses), th = ok(pack?.thoughts, enThoughts), vo = ok(pack?.voices, enVoices), lg = ok(pack?.legends, enLegends);
  return {
    verses: v ?? enVerses, versesLang: v ? lang : 'en',
    thoughts: th ?? enThoughts, thoughtsLang: th ? lang : 'en',
    voices: vo ?? enVoices, voicesLang: vo ? lang : 'en',
    legends: lg ?? enLegends, legendsLang: lg ? lang : 'en',
  };
}
