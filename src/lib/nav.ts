import type { NavItem } from '../components/Header.astro';
import { t } from '../i18n';

/**
 * Header and footer links. Until Phase 4 the home page is still the one-pager, so most links
 * are home-page anchors ('/#…' works from any page and just scrolls when already on '/').
 */
export function mainNav(hasCatalogue: boolean): NavItem[] {
  return [
    ...(hasCatalogue ? [{ href: '/tests', label: t('nav.tests') }] : []),
    { href: '/#what-we-do', label: t('nav.whatWeDo') },
    { href: '/#how-it-works', label: t('nav.howItWorks') },
    { href: '/#results', label: t('nav.results') },
    { href: '/#find-us', label: t('nav.findUs') },
  ];
}
