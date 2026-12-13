import type { AstroIntegration } from 'astro';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { basename } from 'node:path';
import { unfilledPlaceholders } from '../config/site';

/**
 * Build-time launch checks.
 *
 * 1. Lists every `placeholder()` value still in src/config/site.ts.
 *    ASSUMPTION: a Cloudflare production build (CF_PAGES_BRANCH=main) FAILS while any remain,
 *    so a fake phone number or address can never go live. Set ALLOW_PLACEHOLDERS=1 in the
 *    Pages environment to override deliberately.
 * 2. Lists every PLACEHOLDER-* image that ended up in the build (warning only; the full-site
 *    launch checklist requires zero).
 * 3. Lists src/content/*.md files still marked `draft: true` (warning only).
 */
export default function launchChecks(): AstroIntegration {
  return {
    name: 'lifebridge:launch-checks',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);

        // Built files look like _astro/PLACEHOLDER-hero.<hash>_<variant>.webp: report the source name once.
        const images = [
          ...new Set(
            (await readdir(outDir, { recursive: true }))
              .map((f) => basename(f).match(/^(PLACEHOLDER-[^.]+)\./)?.[1])
              .filter((name): name is string => Boolean(name)),
          ),
        ].sort();
        if (images.length > 0) {
          logger.warn(
            `Placeholder images still in use (replace in src/assets/ before full launch): ${images.join(', ')}`,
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
          logger.warn(
            `Content still marked draft (awaiting the centre's approval): ${drafts.join(', ')}`,
          );
        }

        if (unfilledPlaceholders.length === 0) {
          logger.info('No placeholder values left in src/config/site.ts.');
          return;
        }

        const list = unfilledPlaceholders.join(', ');
        const isProduction = process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'main';
        if (isProduction && process.env.ALLOW_PLACEHOLDERS !== '1') {
          throw new Error(
            `Production build blocked: src/config/site.ts still has placeholder values: ${list}. ` +
              'Fill them in, or set ALLOW_PLACEHOLDERS=1 to publish anyway.',
          );
        }
        logger.warn(`Placeholder values still in src/config/site.ts: ${list}`);
      },
    },
  };
}
