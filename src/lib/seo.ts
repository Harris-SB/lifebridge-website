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
