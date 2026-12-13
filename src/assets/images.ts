/**
 * Site photos, by role. To swap in a real photo, add it to src/assets/ named after its role
 * (hero.jpg, map.png, share.jpg; .jpg/.jpeg/.png/.webp) and delete the PLACEHOLDER- file.
 * No code change is needed: the real file wins whenever it exists.
 *
 * Sizes (see docs/LAUNCH-CHECKLIST.md): hero ≥ 1600×1200 landscape; map 1200×800 static map
 * export; share 1200×630 with logo and brand colours.
 */
import type { ImageMetadata } from 'astro';

// Lazy on purpose: only the chosen file is imported, so unused placeholders never reach the build.
const files = import.meta.glob<{ default: ImageMetadata }>('./*.{jpg,jpeg,png,webp}');

export type PhotoRole = 'hero' | 'map' | 'share';

async function pick(role: PhotoRole): Promise<ImageMetadata> {
  const real = Object.keys(files).find((p) =>
    new RegExp(`^\\./${role}\\.(jpe?g|png|webp)$`).test(p),
  );
  const chosen = real ?? Object.keys(files).find((p) => p.startsWith(`./PLACEHOLDER-${role}.`));
  if (!chosen) throw new Error(`src/assets/: no image for "${role}" (add ${role}.jpg)`);
  return (await files[chosen]!()).default;
}

export const heroImage = await pick('hero');
export const mapImage = await pick('map');
export const shareImage = await pick('share');
