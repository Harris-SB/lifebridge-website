/**
 * Site-wide facts: the one place to edit name, contacts, address, hours and links.
 *
 * Any value still wrapped in `placeholder()` is NOT real yet. The build prints a list of them,
 * and a production build (Cloudflare `main` branch) fails while any remain, so a fake phone
 * number can never go live. Replace `placeholder('…')` with the plain value once the centre
 * confirms it.
 *
 * NAP rule: name, address and phone here must match the Google Business Profile exactly.
 */

const PLACEHOLDER = Symbol('placeholder');
type Placeholder<T> = { readonly [PLACEHOLDER]: true; readonly value: T };

/** Marks a value as "not confirmed yet". */
function placeholder<T>(value: T): Placeholder<T> {
  return { [PLACEHOLDER]: true, value };
}

function isPlaceholder(v: unknown): v is Placeholder<unknown> {
  return typeof v === 'object' && v !== null && PLACEHOLDER in v;
}

/** Raw config. Edit this object. */
const raw = {
  name: 'Life Bridge Diagnostic Centre',
  shortName: 'Life Bridge',

  /** Who built the site: small footer credit (Haris, 29 Dec 2026). */
  developer: { name: 'Digitek Solutions', url: 'https://www.digiteksolutions.xyz' },

  /** Canonical origin, no trailing slash. Fill from {{DOMAIN}}. `.example` can never resolve. */
  url: placeholder('https://lifebridge.example'),

  /** LIS host serving /book, /r/{token}, /verify/{code}. Fill from {{LIS_HOST}}. */
  lisUrl: placeholder('https://lis.lifebridge.example'),

  /** Town/city for local SEO copy. Fill from {{CITY}}. */
  city: placeholder('[City]'),

  phone: {
    /** As shown to people. */
    display: placeholder('+234 000 000 0000'),
    /** E.164 for tel: links and JSON-LD. */
    e164: placeholder('+2340000000000'),
  },

  /** WhatsApp Business number, digits only with country code (wa.me format). */
  whatsapp: placeholder('2340000000000'),

  email: placeholder('hello@lifebridge.example'),

  address: {
    street: placeholder('[Street address]'),
    locality: placeholder('[City]'),
    region: placeholder('[State]'),
    postalCode: placeholder(''),
    country: 'NG',
  },

  /** Map pin. Used for JSON-LD geo and the Google Maps link. */
  geo: placeholder({ lat: 0, lng: 0 }),

  /** Google Maps share link for the pin (Google Business Profile → Share). */
  mapsUrl: placeholder('https://maps.google.com/?q=Life+Bridge+Diagnostic+Centre'),

  /**
   * Opening hours, Africa/Lagos time, 24 h "HH:MM". `null` = closed.
   * Shown on the page and used for JSON-LD openingHoursSpecification.
   */
  hours: placeholder({
    weekdays: { opens: '07:00', closes: '19:00' },
    saturday: { opens: '08:00', closes: '16:00' },
    sunday: null as { opens: string; closes: string } | null,
    publicHolidays: 'Public holidays: please call ahead.',
  }),

  /**
   * Switch to `true` once the LIS feed is live and LIS_FEED_URL / LIS_FEED_TOKEN are set in
   * Cloudflare Pages. From then on a production build FAILS if the feed is missing, unreachable
   * or invalid (Cloudflare keeps the last good deployment live).
   * While `false`, a production build with no LIS_FEED_URL simply leaves out the Tests & prices
   * pages, so the one-page site keeps deploying.
   * ASSUMPTION: added in Phase 2 because the LIS feed goes live after the website's Step 1.
   */
  liveCatalogue: false,

  /**
   * Legal identity, shown in the footer when filled. Leave '' until confirmed from the
   * certificates; empty values are simply hidden (not placeholders, so they never block a build).
   * registeredName: the company or business name exactly as on the CAC certificate.
   * rcNumber: CAC registration number (RC… for a company, BN… for a business name).
   * facilityRegistration: State Ministry of Health / HEFAMAA-type private facility registration.
   * ASSUMPTION: optional, so the opening-day site is not held back; listed in LAUNCH-CHECKLIST.md.
   */
  legal: {
    registeredName: '',
    rcNumber: '',
    facilityRegistration: '',
  },

  /** Profiles for JSON-LD sameAs and footer links. Leave empty until they exist. */
  social: {
    googleBusinessProfile: '',
    facebook: '',
    instagram: '',
    x: '',
    linkedin: '',
  },
} as const;

// ---------------------------------------------------------------------------
// Resolved config (placeholders unwrapped) and the list of unfilled fields.
// ---------------------------------------------------------------------------

type Unwrap<T> =
  T extends Placeholder<infer U>
    ? Unwrap<U>
    : T extends readonly unknown[]
      ? T
      : T extends object
        ? { -readonly [K in keyof T]: Unwrap<T[K]> }
        : T;

const unfilled: string[] = [];

function unwrap<T>(value: T, path: string): Unwrap<T> {
  if (isPlaceholder(value)) {
    unfilled.push(path);
    return unwrap(value.value, path) as Unwrap<T>;
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, unwrap(v, path ? `${path}.${k}` : k)]),
    ) as Unwrap<T>;
  }
  return value as Unwrap<T>;
}

const resolved = unwrap(raw, '');

/**
 * Test deployments before the domain exists: while `url` is still a placeholder, a Cloudflare
 * Pages build uses its own address (CF_PAGES_URL, e.g. https://<hash>.<project>.pages.dev) for
 * canonical links, the sitemap and share images, so link previews work on the test site.
 * `url` stays listed as unfilled, so launch checks still flag it.
 * ASSUMPTION: pages.dev copies are noindex (public/_headers), so these canonicals never reach Google.
 */
const pagesUrl = typeof process !== 'undefined' ? process.env.CF_PAGES_URL : undefined;
if (unfilled.includes('url') && pagesUrl && /^https:\/\/[\w.-]+\.pages\.dev\/?$/.test(pagesUrl)) {
  resolved.url = pagesUrl.replace(/\/$/, '');
}

export const site = resolved;

/** Dotted paths of every value still marked `placeholder()`. */
export const unfilledPlaceholders: readonly string[] = unfilled;

export type Hours = typeof site.hours;
