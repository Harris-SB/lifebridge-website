import { site } from '../config/site';
import { t } from '../i18n';

/**
 * Outbound call-to-action targets. Pages never link to these directly: they link to
 * `/go/{target}` (see `goHref`), which counts the click in Cloudflare Web Analytics and
 * then forwards here. See src/pages/go/[target].astro.
 */
export const goTargets = {
  book: {
    url: `${site.lisUrl}/book`,
    /** Query params passed through from /go/book?…, e.g. ?service=FBC (see feed doc). */
    forward: ['service', 'package'],
  },
  whatsapp: {
    url: whatsappUrl(t('whatsapp.prefill')),
    /** /go/whatsapp?text=… overrides the pre-filled message (e.g. on a test page). */
    forward: ['text'],
  },
  call: { url: `tel:${site.phone.e164}`, forward: [] },
  maps: { url: site.mapsUrl, forward: [] },
} as const satisfies Record<string, { url: string; forward: readonly string[] }>;

export type GoTarget = keyof typeof goTargets;

export function whatsappUrl(text: string): string {
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
}

/** Internal counted link, e.g. goHref('book', { service: 'FBC' }) → /go/book?service=FBC */
export function goHref(target: GoTarget, params?: Record<string, string>): string {
  const qs = params ? new URLSearchParams(params).toString() : '';
  return `/go/${target}${qs ? `?${qs}` : ''}`;
}

export const mailtoHref = `mailto:${site.email}`;
