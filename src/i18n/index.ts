import en from './en.json';

/**
 * Every UI string lives in a translation file. To add a language: add `xx.json` with the same
 * keys, register it below, and add the locale to `i18n.locales` in astro.config.ts.
 */
const dictionaries = { en } as const;

export type Locale = keyof typeof dictionaries;
export const defaultLocale: Locale = 'en';

type Dict = typeof en;

/** All dotted paths that end in a string, e.g. "home.hero.title". */
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TranslationKey = Leaves<Dict>;

type Params = Record<string, string | number>;

function lookup(dict: unknown, key: string): string | undefined {
  let node: unknown = dict;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/** Translate `key`, replacing `{name}` with `params.name`. Throws on a missing key at build. */
export function t(key: TranslationKey, params?: Params, locale: Locale = defaultLocale): string {
  const template = lookup(dictionaries[locale], key) ?? lookup(dictionaries[defaultLocale], key);
  if (template === undefined) throw new Error(`Missing translation: ${key}`);
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
