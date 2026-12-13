/** Build-time environment helpers (never imported by client scripts). */

/** A Cloudflare Pages build of the production branch. */
export const isProductionBuild =
  process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'main';

/**
 * Cloudflare's documented Turnstile test site key: always passes, shows a visible widget.
 * Pairs with the test secret 1x0000000000000000000000000000000AA. Never used in production.
 */
const TURNSTILE_TEST_SITE_KEY = '1x00000000000000000000AA';

/** Public Turnstile site key rendered into forms. Production builds fail without a real one. */
export function turnstileSiteKey(): string {
  const key = process.env.TURNSTILE_SITE_KEY?.trim();
  if (key) return key;
  if (isProductionBuild) {
    throw new Error('TURNSTILE_SITE_KEY is not set: the contact and partner forms would not work.');
  }
  return TURNSTILE_TEST_SITE_KEY;
}
