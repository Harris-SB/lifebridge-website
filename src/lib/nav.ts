import type { NavItem } from '../components/Header.astro';
import type { LoadedCatalogue, Package } from './lis-feed';
import { t } from '../i18n';

/**
 * Header and footer links. Until Phase 4 the home page is still the one-pager, so most links
 * are home-page anchors ('/#…' works from any page and just scrolls when already on '/').
 * Tests & prices and Packages appear only when there is a catalogue; Packages only when at
 * least one package is on offer.
 */
export function mainNav(catalogue: LoadedCatalogue | null): NavItem[] {
  return [
    ...(catalogue ? [{ href: '/tests', label: t('nav.tests') }] : []),
    ...(catalogue && catalogue.packages.length > 0
      ? [{ href: '/packages', label: t('nav.packages') }]
      : []),
    { href: '/#what-we-do', label: t('nav.whatWeDo') },
    { href: '/#how-it-works', label: t('nav.howItWorks') },
    { href: '/#results', label: t('nav.results') },
    { href: '/#find-us', label: t('nav.findUs') },
  ];
}

/** Packages in display order: feed `sort`, then name. */
export function sortPackages(packages: Package[]): Package[] {
  return [...packages].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}
