// The site languages. Order = order in the language switcher.
export const locales = ['en', 'fr', 'ro', 'it', 'es', 'de', 'nl', 'pl', 'hu', 'ar', 'ru', 'bg', 'sr', 'el'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

interface LocaleInfo {
  /** Language name in its own language (shown in the switcher, no flags). */
  nativeName: string;
  dir: 'ltr' | 'rtl';
  /** Open Graph locale. */
  og: string;
  /** Locale passed to the Intl API for dates, numbers and prices. */
  intl: string;
  /** Font scripts this language needs (see src/components/Fonts.astro). */
  scripts: Array<'latin' | 'latin-ext' | 'cyrillic' | 'greek' | 'arabic'>;
}

export const localeInfo: Record<Locale, LocaleInfo> = {
  en: { nativeName: 'English', dir: 'ltr', og: 'en_GB', intl: 'en-GB', scripts: ['latin'] },
  fr: { nativeName: 'Français', dir: 'ltr', og: 'fr_FR', intl: 'fr-FR', scripts: ['latin', 'latin-ext'] },
  ro: { nativeName: 'Română', dir: 'ltr', og: 'ro_RO', intl: 'ro-RO', scripts: ['latin', 'latin-ext'] },
  it: { nativeName: 'Italiano', dir: 'ltr', og: 'it_IT', intl: 'it-IT', scripts: ['latin'] },
  es: { nativeName: 'Español', dir: 'ltr', og: 'es_ES', intl: 'es-ES', scripts: ['latin'] },
  de: { nativeName: 'Deutsch', dir: 'ltr', og: 'de_DE', intl: 'de-DE', scripts: ['latin', 'latin-ext'] },
  nl: { nativeName: 'Nederlands', dir: 'ltr', og: 'nl_NL', intl: 'nl-NL', scripts: ['latin', 'latin-ext'] },
  pl: { nativeName: 'Polski', dir: 'ltr', og: 'pl_PL', intl: 'pl-PL', scripts: ['latin', 'latin-ext'] },
  hu: { nativeName: 'Magyar', dir: 'ltr', og: 'hu_HU', intl: 'hu-HU', scripts: ['latin', 'latin-ext'] },
  ar: { nativeName: 'العربية', dir: 'rtl', og: 'ar_AR', intl: 'ar', scripts: ['arabic', 'latin'] },
  ru: { nativeName: 'Русский', dir: 'ltr', og: 'ru_RU', intl: 'ru-RU', scripts: ['cyrillic', 'latin'] },
  bg: { nativeName: 'Български', dir: 'ltr', og: 'bg_BG', intl: 'bg-BG', scripts: ['cyrillic', 'latin'] },
  sr: { nativeName: 'Српски', dir: 'ltr', og: 'sr_RS', intl: 'sr-RS', scripts: ['cyrillic', 'latin'] },
  el: { nativeName: 'Ελληνικά', dir: 'ltr', og: 'el_GR', intl: 'el-GR', scripts: ['greek', 'latin'] },
};

export const isLocale = (v: string | undefined): v is Locale => !!v && (locales as readonly string[]).includes(v);
