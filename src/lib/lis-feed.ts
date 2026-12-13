/**
 * LIS catalogue feed: fetched ONCE per build, server side only. Never import this from a
 * client <script>: LIS_FEED_TOKEN must never reach the browser (CI greps dist/ for it).
 *
 * Contract: docs/LIS-WEBSITE-FEED.md (the LIS repo owns the original).
 *
 * Where the data comes from:
 * - LIS_FEED_URL set            → fetch it (Bearer LIS_FEED_TOKEN, 20 s timeout, 2 retries).
 *                                 Any error THROWS, failing the build.
 * - not set, `astro dev`,
 *   LIS_FEED_FIXTURE=1, or a
 *   Cloudflare preview build    → fixtures/catalogue.sample.json, flagged as sample data.
 *                                 Never allowed in a Cloudflare production build.
 *   ASSUMPTION: previews (any branch but main) use sample data automatically, so testing on
 *   *.pages.dev needs no preview-only variables. They are noindex and show the SAMPLE DATA ribbon.
 * - not set otherwise           → throws if site.liveCatalogue is true; else returns null
 *                                 (Tests & prices pages are not built).
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { site } from '../config/site';

// ---------------------------------------------------------------------------
// Schema (zod). Unknown keys are stripped, so anything extra the LIS might send
// (it shouldn't) can never be rendered.
// ---------------------------------------------------------------------------

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be a URL slug (a-z, 0-9, -)');
const code = z.string().trim().min(1).max(40);
const money = z.number().nonnegative(); // zod 4 numbers are always finite
const optionalText = z
  .string()
  .trim()
  .nullable()
  .transform((v) => (v ? v : null));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date YYYY-MM-DD');

export const serviceSchema = z.object({
  code,
  slug,
  name: z.string().trim().min(1),
  department: z.enum(['lab', 'imaging']),
  section: z.string().trim().min(1),
  section_label: z.string().trim().min(1),
  price: money,
  description: optionalText,
  preparation: optionalText,
  specimen_type: optionalText,
  turnaround_hours: z.number().int().nonnegative().nullable(),
  sort: z.number().int(),
});

export const packageSchema = z.object({
  code,
  slug,
  name: z.string().trim().min(1),
  summary: optionalText,
  description: optionalText,
  preparation: optionalText,
  includes: z.array(z.object({ code, name: z.string().trim().min(1), slug: slug.nullish() })),
  normal_total: money,
  price: money,
  saving: money,
  starts_on: date.nullable(),
  ends_on: date.nullable(),
  featured: z.boolean(),
  sort: z.number().int(),
});

export const catalogueSchema = z
  .object({
    version: z.literal(1),
    generated_at: z.iso.datetime({ offset: true }),
    currency: z.literal('NGN'),
    services: z.array(serviceSchema),
    packages: z.array(packageSchema).default([]),
  })
  .superRefine((feed, ctx) => {
    // Duplicate slugs would silently overwrite pages; duplicate codes break booking links.
    for (const [list, label] of [
      [feed.services, 'services'],
      [feed.packages, 'packages'],
    ] as const) {
      for (const key of ['slug', 'code'] as const) {
        const seen = new Set<string>();
        for (const item of list) {
          if (seen.has(item[key])) {
            ctx.addIssue({
              code: 'custom',
              message: `duplicate ${key} "${item[key]}" in ${label}`,
            });
          }
          seen.add(item[key]);
        }
      }
    }

    // ASSUMPTION: a package whose numbers don't add up is a feed bug; publishing a wrong
    // "You save" is worse than keeping yesterday's site, so fail the build. ₦1 tolerance
    // for decimal rounding.
    feed.packages.forEach((p, i) => {
      const expected = Math.max(0, p.normal_total - p.price);
      if (Math.abs(p.saving - expected) > 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['packages', i, 'saving'],
          message: `saving ${p.saving} should be normal_total − price = ${expected} ("${p.code}")`,
        });
      }
      if (p.starts_on && p.ends_on && p.starts_on > p.ends_on) {
        ctx.addIssue({
          code: 'custom',
          path: ['packages', i, 'ends_on'],
          message: `ends_on is before starts_on ("${p.code}")`,
        });
      }
    });
  });

export type Catalogue = z.infer<typeof catalogueSchema>;
export type Service = Catalogue['services'][number];
export type Package = Catalogue['packages'][number];

export type LoadedCatalogue = Catalogue & {
  /** true when loaded from fixtures/ (shows the SAMPLE DATA ribbon). */
  sample: boolean;
};

// ---------------------------------------------------------------------------
// Loader
// ---------------------------------------------------------------------------

export class FeedError extends Error {
  override name = 'LisFeedError';
}

export interface LoadOptions {
  env: Record<string, string | undefined>;
  /** true under `astro dev`. */
  dev: boolean;
  /** Overrides site.liveCatalogue (for tests). */
  liveCatalogue?: boolean;
  fetchImpl?: typeof fetch;
  fixturePath?: string;
  timeoutMs?: number;
  retries?: number;
  /** Base delay between retries; doubles each time. */
  retryDelayMs?: number;
}

// Resolved from the project root (builds run there); import.meta.url changes once bundled.
const FIXTURE = resolve(process.cwd(), 'fixtures/catalogue.sample.json');

function describe(error: z.ZodError): string {
  return error.issues
    .slice(0, 10)
    .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('\n');
}

export function parseCatalogue(json: unknown, source: string): Catalogue {
  const result = catalogueSchema.safeParse(json);
  if (!result.success) {
    throw new FeedError(`LIS feed from ${source} is invalid:\n${describe(result.error)}`);
  }
  return result.data;
}

async function fetchWithRetry(url: string, token: string, o: Required<LoadOptions>) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= o.retries; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, o.retryDelayMs * 2 ** (attempt - 1)));
    try {
      const res = await o.fetchImpl(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(o.timeoutMs),
      });
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        // Bad token or wrong URL: retrying won't help.
        throw new FeedError(
          `LIS feed returned HTTP ${res.status} (check LIS_FEED_URL / LIS_FEED_TOKEN)`,
        );
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as unknown;
    } catch (error) {
      if (error instanceof FeedError) throw error;
      lastError = error;
    }
  }
  const reason = lastError instanceof Error ? lastError.message : String(lastError);
  throw new FeedError(`LIS feed unreachable after ${o.retries + 1} attempts: ${reason}`);
}

export async function loadCatalogue(options: LoadOptions): Promise<LoadedCatalogue | null> {
  const o: Required<LoadOptions> = {
    liveCatalogue: site.liveCatalogue,
    fetchImpl: fetch,
    fixturePath: FIXTURE,
    timeoutMs: 20_000,
    retries: 2,
    retryDelayMs: 1_000,
    ...options,
  };
  const { env } = o;
  const cfProduction = env.CF_PAGES === '1' && env.CF_PAGES_BRANCH === 'main';
  const cfPreview = env.CF_PAGES === '1' && !cfProduction;

  const url = env.LIS_FEED_URL?.trim();
  if (url) {
    const token = env.LIS_FEED_TOKEN?.trim();
    if (!token) throw new FeedError('LIS_FEED_URL is set but LIS_FEED_TOKEN is empty.');
    const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url); // mock LIS for testing
    if (!url.startsWith('https://') && !local && !o.dev) {
      throw new FeedError('LIS_FEED_URL must use https:// (the token is sent with it).');
    }
    const json = await fetchWithRetry(url, token, o);
    return { ...parseCatalogue(json, 'LIS_FEED_URL'), sample: false };
  }

  if (o.dev || env.LIS_FEED_FIXTURE === '1' || cfPreview) {
    if (cfProduction) {
      throw new FeedError('Refusing to publish sample data: set LIS_FEED_URL for production.');
    }
    const json: unknown = JSON.parse(await readFile(o.fixturePath, 'utf8'));
    return { ...parseCatalogue(json, 'fixture'), sample: true };
  }

  if (o.liveCatalogue) {
    throw new FeedError(
      'LIS_FEED_URL is not set, but site.liveCatalogue is true. Set LIS_FEED_URL and ' +
        'LIS_FEED_TOKEN (or LIS_FEED_FIXTURE=1 for a non-production build).',
    );
  }
  return null;
}

let cached: Promise<LoadedCatalogue | null> | undefined;

/** The catalogue for this build (fetched once, shared by every page). */
export function getCatalogue(): Promise<LoadedCatalogue | null> {
  cached ??= loadCatalogue({
    env: { ...import.meta.env, ...process.env } as Record<string, string | undefined>,
    dev: import.meta.env.DEV,
  });
  return cached;
}
