/**
 * "Musicians who meant it" (About page): real quotes only, each traced to a source on 23 Dec 2026.
 * Quotes and names per language live in ./musicians.json, in this order. Add a quote only with a source you have read.
 * Ellington: quoted by the Boston Symphony Orchestra. Mahalia Jackson: Harper's, August 1956 (Contemporary Black Biography).
 * Cash: interview heard on VOA's "What It Takes". Beethoven: dedication on the autograph. Clara Schumann: diary, June 1853.
 */
import type { Locale } from '../i18n/locales';
import texts from './musicians.json';

export interface Source { work: string; year?: number; kind?: 'told' | 'diary' }
export const sources: Source[] = [
  { work: 'Missa solemnis', year: 1823 },
  { kind: 'told', work: 'James Beattie', year: 1780 },
  { kind: 'diary', work: '', year: 1853 },
  { work: 'Joys and Sorrows', year: 1970 },
  { work: 'Music Is My Mistress', year: 1973 },
  { work: "Harper's Magazine", year: 1956 },
  { work: 'A Love Supreme', year: 1964 },
  { work: 'Black Journal, PBS' },
  { work: 'What It Takes, Voice of America' },
  { work: 'The Sunday Times', year: 2001 },
];

export const musicians = (lang: Locale) => sources.map((source, i) => ({ name: texts[lang].n[i]!, quote: texts[lang].q[i]!, source }));
