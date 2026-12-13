import type { NavItem } from '../components/Header.astro';
import type { LoadedCatalogue, Package } from './lis-feed';
import { t } from '../i18n';

/**
 * Header nav (CLAUDE.md "Header"): Tests & prices, Packages, Imaging, For doctors, About,
 * Contact. Tests & prices and Packages appear only when there is a catalogue; Packages only
 * when at least one package is on offer.
 */
export function mainNav(catalogue: LoadedCatalogue | null): NavItem[] {
  return [
    ...(catalogue ? [{ href: '/tests', label: t('nav.tests') }] : []),
    ...(catalogue && catalogue.packages.length > 0
      ? [{ href: '/packages', label: t('nav.packages') }]
      : []),
    { href: '/imaging', label: t('nav.imaging') },
    { href: '/partners', label: t('nav.partners') },
    { href: '/about', label: t('nav.about') },
    { href: '/contact', label: t('nav.contact') },
  ];
}

/** Footer quick links: the nav plus Results and FAQs. */
export function footerNav(catalogue: LoadedCatalogue | null): NavItem[] {
  return [
    ...mainNav(catalogue),
    { href: '/results', label: t('nav.results') },
    { href: '/faqs', label: t('nav.faqs') },
  ];
}

/** Packages in display order: feed `sort`, then name. */
export function sortPackages(packages: Package[]): Package[] {
  return [...packages].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}
