/**
 * Content Haris edits in src/content/ (Markdown + JSON), validated at build time so a typo
 * fails the build with a clear message instead of publishing a broken page.
 */
import { z } from 'zod';
import faqsJson from '../content/faqs.json';
import teamJson from '../content/team.json';
import { site } from '../config/site';

const pageMeta = z.object({
  draft: z.boolean().default(false),
  title: z.string().min(1),
  lead: z.string().optional(),
});

export const aboutMeta = pageMeta.extend({
  mission: z.string().optional(),
  equipment: z.array(z.string().min(1)).default([]),
  licences: z
    .array(z.object({ name: z.string().min(1), detail: z.string().optional() }))
    .default([]),
});
export const partnersMeta = pageMeta.extend({ hmos: z.array(z.string().min(1)).default([]) });
export const legalMeta = pageMeta.extend({
  // YAML dates may arrive as a Date or an ISO string; keep the calendar date YYYY-MM-DD.
  updated: z
    .union([z.string(), z.date()])
    .transform((d) => (typeof d === 'string' ? d : d.toISOString()).slice(0, 10))
    .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date YYYY-MM-DD')),
});

export function parseMeta<T extends z.ZodType>(
  schema: T,
  data: unknown,
  file: string,
): z.output<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new Error(
      `src/content/${file}: ${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
    );
  }
  return r.data;
}

export const faqs = parseMeta(
  z.array(z.object({ q: z.string().min(1), a: z.string().min(1) })),
  faqsJson,
  'faqs.json',
);

export const team = parseMeta(
  z.array(
    z.object({
      name: z.string().min(1),
      role: z.string().min(1),
      qualification: z.string().optional(),
      /** File name in src/assets/team/, e.g. "ada.jpg". Needs written consent to publish. */
      photo: z.string().optional(),
    }),
  ),
  teamJson,
  'team.json',
);

/**
 * Prepares rendered Markdown: fills {{email}} / {{phone}} from site.ts and removes HTML comments
 * (the DRAFT notes for Haris) so they don't reach the public page source.
 */
/** One-line postal address for legal pages, e.g. "12 Main Road, Ikeja, Lagos". Empty parts are skipped. */
export function postalAddress(): string {
  const a = site.address;
  return [a.street, a.locality, a.region, a.postalCode].filter((v) => v.trim() !== '').join(', ');
}

export function fillContacts(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replaceAll('{{email}}', site.email)
    .replaceAll('{{phone}}', site.phone.display)
    .replaceAll('{{address}}', postalAddress());
}
