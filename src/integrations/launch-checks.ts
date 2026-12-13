import type { AstroIntegration } from 'astro';
import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { basename, join } from 'node:path';
import { site, unfilledPlaceholders } from '../config/site';

/** CLAUDE.md "Performance": the LCP image must be ≤ 120 KB. */
export const LCP_IMAGE_MAX_BYTES = 120 * 1024;

/**
 * Build-time launch checks. Each finding is a warning in a normal build.
 *
 * `pnpm launch-check` (LAUNCH_STRICT=1) turns every finding into a build failure: it is the
 * automated half of the full-site launch checklist (docs/LAUNCH-CHECKLIST.md). Run it with the
 * real LIS feed and Turnstile key in the environment before announcing the full site.
 *
 * 1. `placeholder()` values still in src/config/site.ts.
 *    ASSUMPTION: a Cloudflare production build (CF_PAGES_BRANCH=main) FAILS while any remain,
 *    so a fake phone number or address can never go live. Set ALLOW_PLACEHOLDERS=1 in the
 *    Pages environment to override deliberately.
 * 2. PLACEHOLDER-* images still shown on any page.
 * 3. src/content/*.md files still marked `draft: true`.
 * 4. Home page hero (the LCP image): every preloaded variant must be ≤ 120 KB.
 * 5. Strict only: the live catalogue is on and built from the real feed, and a real
 *    Turnstile site key is set.
 */
export default function launchChecks(): AstroIntegration {
  return {
    name: 'lifebridge:launch-checks',
    hooks: {
      // Astro puts .env only into import.meta.env; build code that reads process.env (the
      // Turnstile key, these checks) would miss it. For a local launch check, load .env up front
      // so the pages are rendered with the real values. Existing variables win.
      'astro:config:setup': () => {
        if (process.env.LAUNCH_STRICT !== '1') return;
        try {
          process.loadEnvFile('.env');
        } catch {
          // No .env: rely on the shell environment.
        }
      },
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        const strict = process.env.LAUNCH_STRICT === '1';
        const findings: string[] = [];

        // Placeholders actually referenced by a page (an unused original may still be copied into
        // _astro/, so look at the HTML). URLs look like /_astro/PLACEHOLDER-hero.<hash>_<variant>.webp.
        const pages = (await readdir(outDir, { recursive: true })).filter((f) =>
          f.endsWith('.html'),
        );
        const used = new Set<string>();
        for (const f of pages) {
          for (const m of (await readFile(join(outDir, f), 'utf8')).matchAll(
            /\/(PLACEHOLDER-[^./"\s]+)\./g,
          )) {
            used.add(m[1]!);
          }
        }
        const images = [...used].sort();
        if (images.length > 0) {
          findings.push(
            `Placeholder images still in use (add the real photo to src/assets/, see src/assets/images.ts): ${images.join(', ')}`,
          );
        }

        const contentDir = fileURLToPath(new URL('../content/', import.meta.url));
        const drafts: string[] = [];
        for (const f of (await readdir(contentDir).catch(() => [])).filter((n) =>
          n.endsWith('.md'),
        )) {
          if (/^draft:\s*true\s*$/m.test(await readFile(`${contentDir}${f}`, 'utf8')))
            drafts.push(f);
        }
        if (drafts.length > 0) {
          findings.push(
            `Content still marked draft (awaiting the centre's approval): ${drafts.join(', ')}`,
          );
        }

        const heavy = await heavyHeroVariants(outDir);
        if (heavy.length > 0) {
          findings.push(
            `Hero image too heavy for mobile (LCP image must be ≤ ${LCP_IMAGE_MAX_BYTES / 1024} KB; ` +
              `compress or crop the source): ${heavy.join(', ')}`,
          );
        }

        if (strict) {
          if (!site.liveCatalogue) {
            findings.push('Tests & prices are off: set liveCatalogue: true in src/config/site.ts.');
          }
          if (process.env.LIS_FEED_FIXTURE === '1' || !process.env.LIS_FEED_URL) {
            findings.push(
              'Build is not using the real LIS feed: set LIS_FEED_URL and LIS_FEED_TOKEN.',
            );
          }
          if (!process.env.TURNSTILE_SITE_KEY) {
            findings.push('TURNSTILE_SITE_KEY is not set: the forms would use the test key.');
          }
        }

        if (unfilledPlaceholders.length > 0) {
          const list = unfilledPlaceholders.join(', ');
          const isProduction =
            process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'main';
          if (isProduction && process.env.ALLOW_PLACEHOLDERS !== '1') {
            throw new Error(
              `Production build blocked: src/config/site.ts still has placeholder values: ${list}. ` +
                'Fill them in, or set ALLOW_PLACEHOLDERS=1 to publish anyway.',
            );
          }
          findings.push(`Placeholder values still in src/config/site.ts: ${list}`);
        }

        if (strict && findings.length > 0) {
          throw new Error(`Launch check failed (${findings.length}):\n- ${findings.join('\n- ')}`);
        }
        findings.forEach((f) => logger.warn(f));
        if (strict) logger.info('Launch check passed: nothing left on the automated list.');
      },
    },
  };
}

/** Files in the home page's preloaded hero srcset that exceed the LCP budget, as "name (KB)". */
async function heavyHeroVariants(outDir: string): Promise<string[]> {
  const home = await readFile(join(outDir, 'index.html'), 'utf8').catch(() => '');
  const srcset = home.match(/<link rel="preload" as="image"[^>]*imagesrcset="([^"]+)"/)?.[1];
  if (!srcset) return [];
  const heavy: string[] = [];
  for (const entry of srcset.split(',')) {
    const url = entry.trim().split(/\s+/)[0];
    if (!url?.startsWith('/')) continue;
    const size = (await stat(join(outDir, url)).catch(() => null))?.size ?? 0;
    if (size > LCP_IMAGE_MAX_BYTES) heavy.push(`${basename(url)} (${Math.round(size / 1024)} KB)`);
  }
  return heavy;
}
