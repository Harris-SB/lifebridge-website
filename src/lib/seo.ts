import { site } from '../config/site';
import { openingHoursSpecification } from './hours';

/** schema.org MedicalBusiness + DiagnosticLab for the base layout. */
export function organizationJsonLd(logoUrl: string, imageUrl: string) {
  const a = site.address;
  const hasGeo = site.geo.lat !== 0 || site.geo.lng !== 0;
  const sameAs = Object.values(site.social).filter(Boolean);

  return {
    '@context': 'https://schema.org',
    // ASSUMPTION: lab + imaging fits MedicalBusiness + DiagnosticLab better than MedicalClinic
    // (no consultations). Add 'MedicalClinic' if the centre starts seeing patients for care.
    '@type': ['MedicalBusiness', 'DiagnosticLab'],
    '@id': `${site.url}/#organization`,
    name: site.name,
    url: `${site.url}/`,
    logo: logoUrl,
    image: imageUrl,
    telephone: site.phone.e164,
    email: site.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: a.street,
      addressLocality: a.locality,
      addressRegion: a.region,
      ...(a.postalCode ? { postalCode: a.postalCode } : {}),
      addressCountry: a.country,
    },
    ...(hasGeo
      ? { geo: { '@type': 'GeoCoordinates', latitude: site.geo.lat, longitude: site.geo.lng } }
      : {}),
    hasMap: site.mapsUrl,
    openingHoursSpecification: openingHoursSpecification(),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/** Serialise JSON-LD safely for a <script> block (no "</script>" break-out). */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

const TITLE_MAX = 60;

/**
 * Picks the first title that fits in 60 characters with the " · Life Bridge Diagnostic Centre"
 * suffix; if none fits, shortens the last one with an ellipsis.
 */
export function fitTitle(candidates: string[], suffix: string): string {
  const room = TITLE_MAX - suffix.length - 1;
  const fit = candidates.find((c) => c.length <= room);
  if (fit) return fit;
  const last = candidates.at(-1) ?? '';
  return `${last.slice(0, room - 1).trimEnd()}…`;
}

/** schema.org BreadcrumbList from [label, path] pairs. */
export function breadcrumbJsonLd(items: { label: string; href: string }[], origin: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.label,
      item: new URL(item.href, origin).href,
    })),
  };
}
