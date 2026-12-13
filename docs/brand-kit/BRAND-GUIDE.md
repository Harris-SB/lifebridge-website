# Life Bridge Diagnostic Centre: brand kit v1.0

Redrawn 9 Dec 2026 from the original logo sheet. Same design (arch + red drop, navy/teal), rebuilt as clean vectors with the lettering converted to outlines, so the files look identical on every machine with no font installed. Overview: `brand-sheet.png`.

## What changed from the original
- Arches are true concentric semicircles with matching round ends; the drop sits level with the arch ends and is centred exactly.
- "Life" top lines up with the arch top, and the wordmark block is centred on the mark.
- Lettering set in **Manrope** (the original looked like Manrope), Life ExtraBold, Bridge SemiBold, kerned properly.
- A heavier mark is used for small favicons, and a simplified one (no inner arch) for the 16 px tab icon so it doesn't blur.
- Colours sampled from the sheet and tidied to the hex values below.

## Files
| Folder | What |
|---|---|
| `logo/` | SVG masters: `primary`, `primary-tagline`, `stacked`, `mark`, each in colour, `-reverse` (dark backgrounds), `-mono-navy`, `-mono-white`. `logo/png/` has transparent PNG renders. |
| `icons/` | `favicon.ico` (16/32/48), `favicon.svg` (switches to light arches in dark browser tabs), `favicon-16.png`, `favicon-32.png`, `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, `site.webmanifest`, `app-icon` (white tile) and `app-icon-teal` (SVG + 1024 PNG), `social-avatar` (1080, for WhatsApp Business / Facebook / Google profile). |
| `fonts/` | `Manrope-Variable.ttf`, `manrope.css` (self-hosting), `OFL.txt` (free licence, OK for commercial use). |
| `tokens/` | `brand.css` (CSS variables for PDFs and emails), `colors.json` (full shade scales). |
| `filament/` | `BrandColors.php`, `panel-provider-snippet.php`, `theme.css`. |

## Which logo where
- **Primary** (horizontal): Filament panel header, result report and invoice headers, letterhead, website header.
- **Primary + tagline**: signage, flyers, the front of printed reports.
- **Stacked**: login page, square spaces, ID cards, stamps.
- **Mark only**: favicon, app icon, watermark on reports, tight spaces. Never re-type the name next to it; use the primary file.
- **Reverse**: on navy (#12314A) or teal (#0F5E73) backgrounds. **Mono navy / white**: one-colour printing, rubber stamps, fax/photocopy, embroidery.

**Clear space:** keep empty space around the logo at least the height of the drop on every side.
**Minimum size:** primary 120 px wide on screen (30 mm in print); stacked 80 px (20 mm); below that use the mark.
**Don't:** stretch, recolour parts, add shadows/outlines, put the colour logo on busy photos or mid-tone backgrounds, rotate, or move the drop.

## Colour
| Name | Hex | Use | On white |
|---|---|---|---|
| Lifebridge Teal | `#0F5E73` | Primary: buttons, links, "Bridge" | 7.3:1 AAA |
| Bridge Navy | `#12314A` | Body text, headings, report title bars, "Life" | 13.4:1 AAA |
| Arch Aqua | `#35A69E` | Graphics, success / normal-range badges | 3.0:1 graphics only, not small text |
| Drop Red | `#E04F4F` | The drop; abnormal / critical flags only | 3.9:1 bold or large text only |
| Slate | `#4E5A61` | Secondary text, "DIAGNOSTIC CENTRE" | 7.1:1 |
| Grey | `#6B777D` | Captions, footers, tagline | 4.6:1 AA |
| Mist | `#EEF4F4` | Page tint, table stripes | – |
| Aqua Light | `#8DD0D2` | Accent on navy (reverse logo) | 7.7:1 on navy |

Keep red rare: in a lab system red must mean "look at this result", so don't use it for decoration or ordinary buttons.

### Shade scales (used by Filament)
| Shade | primary | navy | aqua | danger |
|---|---|---|---|---|
| 50 | `#F0F8FB` | `#F2F7FC` | `#EEFAF8` | `#FFF4F3` |
| 100 | `#E0F0F6` | `#E4EEF8` | `#DBF3F0` | `#FFE6E4` |
| 200 | `#C4E2ED` | `#CCDFF0` | `#BCE7E2` | `#FECFCB` |
| 300 | `#9ECDDD` | `#ABC8E2` | `#8ED3CD` | `#FFAAA4` |
| 400 | `#72AFC4` | `#85A9C9` | `#59B7AF` | `#FA7671` |
| 500 | `#40869C` | `#6289AC` | `#35A69E` | `#E04F4F` |
| 600 | `#0F5E73` | `#446B8C` | `#0B8B84` | `#C43338` |
| 700 | `#044C5F` | `#2A4D6B` | `#086F69` | `#A41924` |
| 800 | `#003B4A` | `#12314A` | `#02544F` | `#830315` |
| 900 | `#012B36` | `#082338` | `#033A37` | `#5E010C` |
| 950 | `#011B23` | `#031625` | `#002220` | `#3C0005` |

Anchors: primary 600, navy 800, aqua 500, danger 500 are the exact brand hexes. Full OKLCH values are in `filament/BrandColors.php` and `tokens/colors.json`.

## Type
- **Manrope** for everything: UI, reports, signage. Weights: ExtraBold 800 for big headings, SemiBold 600 for headings/labels, Medium 500 / Regular 400 for body.
- Turn on **tabular figures** (`font-variant-numeric: tabular-nums`) wherever numbers stack in columns: results, reference ranges, invoices. The theme.css does this for Filament tables.
- Small caps-style labels (like DIAGNOSTIC CENTRE): uppercase, SemiBold, letter-spacing 0.2–0.26em.
- Fallback stack: `'Manrope', 'Inter', 'Segoe UI', Arial, sans-serif`. For PDF generation (dompdf/Browsershot), register the bundled TTF so reports don't fall back.

## In the Laravel 13 + Filament 5 repo
Copy like this (paths relative to the repo root):

| From kit | To repo |
|---|---|
| `icons/favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, `site.webmanifest` | `public/` (site root, so browsers find them automatically) |
| `logo/*.svg`, `logo/png/` | `public/brand/logo/` |
| `fonts/Manrope-Variable.ttf`, `fonts/manrope.css` | `public/brand/fonts/` (also `resources/fonts/` for PDF rendering) |
| `tokens/brand.css` | `resources/css/brand.css` (import in report/email layouts) |
| `filament/BrandColors.php` | `app/Support/BrandColors.php` |
| `filament/theme.css` block | append to `resources/css/filament/staff/theme.css` and `owners/theme.css` after `php artisan make:filament-theme staff` / `owners` |
| `filament/panel-provider-snippet.php` | merge into `StaffPanelProvider` / `OwnersPanelProvider` and `AppServiceProvider::boot()` |
| whole kit | `docs/brand-kit/` for reference |

Panel setup in short: `->colors(BrandColors::filament())` (primary teal, success aqua, danger red, info navy, warning amber, gray slate), `->brandLogo(asset('brand/logo/lifebridge-primary.svg'))`, `->darkModeBrandLogo(asset('brand/logo/lifebridge-primary-reverse.svg'))`, `->brandLogoHeight('2.25rem')`, `->favicon(asset('favicon.svg'))`, and Manrope self-hosted through `LocalFontProvider`. Use the stacked logo on the login page via a render hook if wanted. `site.webmanifest` starts at `/staff`; change it if the panel path differs.
