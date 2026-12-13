# CLAUDE.md: Life Bridge public website

Public marketing website for **Life Bridge Diagnostic Centre** (lab + imaging, one site, Nigeria). The lab system (LIS) is a **separate** Laravel app in a separate repo. This site never touches patient data.
Builder: Haris (owner) with Claude Code. Read this file before every change. Decisions below were made with Haris on 13 Dec 2026; do not change them without asking him.

## Placeholders to fill before Phase 1

| Placeholder | Meaning | Example |
|---|---|---|
| `{{DOMAIN}}` | the centre's domain | `lifebridgedx.com` |
| `{{LIS_HOST}}` | the LIS host, as set up in the LIS repo | `lis.{{DOMAIN}}` |
| `{{CITY}}` | town/city for local SEO copy | |

## Decisions (13 Dec 2026)

1. **Separate repo, separate deployment.** Repo `lifebridge-website` (private GitHub). The LIS is not imported, embedded or proxied.
2. **Job of the site:** patient-first home page (Book a test, Tests & prices, Check my results, Contact/WhatsApp) plus a dedicated **For doctors and partners** section.
3. **Who edits:** only Haris, by editing files in this repo and pushing. No CMS, no admin login, no database. **Exception:** tests, prices and packages come only from the LIS feed and are never typed into this repo.
4. **Stack:** Astro static site on **Cloudflare Pages**. Contact/partner forms are the only server code (Pages Functions).
5. **Prices:** self-pay price only, for every test the LIS marks `show_on_website`. Payer/HMO prices, discounts other than package savings, costs and internal codes never reach this site.
6. **Addresses:** website on `{{DOMAIN}}` (and `www.` redirecting to it). LIS on `{{LIS_HOST}}`, which serves the patient pages that already exist: `/book` (online booking), `/r/{token}` (results via receipt QR), `/verify/{code}` (report authenticity). The website only links to `/book`. DNS on Cloudflare.
7. **Launch pages:** Home, Tests & prices (+ one page per test), Health packages (+ one page per package), Imaging services, For doctors & partners, About, Contact & location, Check my results, FAQs, Privacy policy, Terms. Blog: later, not now.
8. **Forms:** Cloudflare Pages Function, Cloudflare Turnstile spam check, emailed to the centre via SendByte. Nothing is stored and nothing is sent to the LIS. Click-to-WhatsApp buttons next to every form.
9. **Look:** calm, clinical, photo-led. White and Mist backgrounds, Teal buttons, Navy headings; Navy "stats" bands on the Partners page. Real centre photos; until the shoot, stock placeholders whose filenames start with `PLACEHOLDER-`.
10. **Launch:** two steps. **Step 1:** one-page site live before opening day (22 Dec 2026). **Step 2:** full site about two weeks later, when centre content and photos arrive.
11. **Analytics/SEO:** Cloudflare Web Analytics (no cookies, so no cookie banner), local SEO basics, Google Business Profile. No Google Analytics, no Facebook pixel, no third-party trackers.
12. **Language:** English only, but every UI string lives in a translation file so a second language can be added later without touching templates.
13. **LIS feed:** private and build-time only. The build calls the LIS with a secret token; visitors' browsers never call the LIS. The LIS triggers a Cloudflare rebuild when tests or packages change, and once a day.

## Stack (versions checked 13 Dec 2026; use the latest stable at install time)

- Node 22 LTS or newer (Astro needs ≥ 22). pnpm.
- Astro 7.x, `output: 'static'`. TypeScript `strict`.
- Tailwind CSS 4 via `@tailwindcss/vite`. Brand colours as Tailwind theme tokens (see Design).
- `@astrojs/sitemap`. Astro's built-in `astro:assets` for images (AVIF/WebP, responsive sizes). Astro built-in i18n routing with `defaultLocale: 'en'`, `prefixDefaultLocale: false`.
- `zod` to validate the LIS feed at build time.
- No UI framework (no React/Vue). Interactivity (test search, mobile menu, package expiry check) is small vanilla TypeScript in `<script>` tags. Aim for under 30 KB of JS on any page.
- Forms: Cloudflare Pages Functions in `/functions` (TypeScript), no extra runtime.
- Before using any Astro or Cloudflare API, check the current docs; both change often. Cloudflare is moving new projects toward Workers static assets; Pages is still supported and has native deploy hooks, which this design relies on. Stay on Pages unless Haris agrees to move.

## Repo layout

```
src/
  config/site.ts          # name, phones, WhatsApp number, emails, address, geo, opening hours, LIS URLs, social links
  i18n/en.json            # every UI string; t('key') helper in src/i18n/index.ts
  content/                # Markdown/JSON Haris edits: about.md, faqs.json, team.json, imaging.md, partners.md, privacy.md, terms.md
  lib/lis-feed.ts         # build-time fetch + zod schema + fixture fallback (dev only)
  components/             # Header, Footer, Button, WhatsAppButton, StatsBand, TestCard, PackageCard, Section, Form, etc.
  layouts/BaseLayout.astro# <head>, SEO tags, JSON-LD, header/footer
  pages/                  # routes (below)
  assets/                 # images; placeholders named PLACEHOLDER-*.jpg
public/                   # favicons, webmanifest, fonts, logo SVGs, _headers, _redirects, robots.txt
functions/api/contact.ts  # form handler (contact + partner forms)
fixtures/catalogue.sample.json   # sample feed for local dev, matches the LIS contract
docs/brand-kit/           # the brand kit, for reference
docs/LIS-WEBSITE-FEED.md  # copy of the feed contract (the LIS repo owns the original)
```

## Commands

```bash
pnpm install
pnpm dev                 # local dev; uses fixtures/catalogue.sample.json if LIS_FEED_URL is unset
pnpm build               # production build; FAILS if the feed is unreachable or invalid
pnpm preview
pnpm check               # astro check (types)
pnpm lint                # eslint + prettier
npx wrangler pages dev dist   # run the built site with Pages Functions locally
```

## Environment variables (Cloudflare Pages → Settings → Variables; secrets encrypted)

| Name | Where used | Notes |
|---|---|---|
| `LIS_FEED_URL` | build | `https://{{LIS_HOST}}/api/website/v1/catalogue` |
| `LIS_FEED_TOKEN` | build (secret) | same value as `WEBSITE_FEED_TOKEN` in the LIS `.env` |
| `TURNSTILE_SITE_KEY` | build (public) | rendered into forms |
| `TURNSTILE_SECRET_KEY` | function (secret) | |
| `SENDBYTE_API_KEY` | function (secret) | a separate key from the LIS's, email scope only if SendByte allows |
| `FORM_TO_EMAIL` | function | centre inbox for enquiries |
| `FORM_FROM_EMAIL` | function | e.g. `website@{{DOMAIN}}` (domain already verified in SendByte for the LIS) |

Never commit secrets. `.env` is git-ignored; `.env.example` lists the names only.

## The LIS feed (read `docs/LIS-WEBSITE-FEED.md` for the full contract)

- `src/lib/lis-feed.ts` fetches `LIS_FEED_URL` once per build with `Authorization: Bearer ${LIS_FEED_TOKEN}`, timeout 20 s, 2 retries.
- Validate with zod. On any error in a production build (`CF_PAGES=1` or `NODE_ENV=production`), **throw and fail the build**. Cloudflare then keeps the last good deployment live, which is better than publishing an empty or wrong price list.
- In local dev with no `LIS_FEED_URL`, load `fixtures/catalogue.sample.json` and show a small "SAMPLE DATA" ribbon.
- Prices are integers or decimals in NGN. Format with `Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })` → `₦12,500`.
- Every price block shows "Prices updated {generated_at, Africa/Lagos}" and "Self-pay price. HMO and corporate clients: prices per your agreement."
- Packages: render only those the feed returns (the LIS already filters by switch and dates). Also add a tiny client script that hides any package card whose `ends_on` is before today in Africa/Lagos, as a safety net if a rebuild was missed.
- Slugs come from the feed (`slug`). If a slug disappears, its page is simply not built (404). Keep `public/_redirects` for any renamed test Haris tells you about.

## Pages

| Route | Content | Source |
|---|---|---|
| `/` | Hero (photo, headline, Book a test / See tests & prices / Check my results), why choose us (4 points), featured packages (from feed, `featured: true`), how a visit works (Book or walk in → Pay → Sample/scan → Results by WhatsApp/email), departments strip (lab sections + imaging), partners teaser, location strip with hours, WhatsApp CTA | `content/`, feed |
| `/tests` | All public tests grouped by department then section; instant search box (name, code, section; no network calls); each row: name, section, price, preparation badge (e.g. "Fasting"), typical turnaround, link | feed |
| `/tests/[slug]` | One test: what it is (`public_description`), preparation, sample type, typical turnaround, price, Book this test, WhatsApp us, related tests in the same section | feed |
| `/packages` | Active packages: name, summary, includes list, normal total struck through, package price, "You save ₦X", valid until | feed |
| `/packages/[slug]` | One package in full, with Book this package | feed |
| `/imaging` | Imaging services, what to expect, preparation, links to imaging tests | `content/imaging.md` + feed (`department: imaging`) |
| `/partners` | For doctors and partners: how to refer (request form, WhatsApp, walk-in), results sent automatically to referrers by WhatsApp/email as each test is released, turnaround, quality, HMOs accepted (list in `content/partners.md`), corporate/pre-employment accounts, Navy stats band, partner enquiry form | `content/partners.md` |
| `/about` | Story, mission, team (photo, name, role, qualification), equipment, quality and licences | `content/about.md`, `team.json` |
| `/contact` | Address, map image linking to Google Maps, hours, phone (tap to call), WhatsApp, email, contact form | `site.ts` |
| `/results` | Check my results: "Scan the QR code on your receipt", "Or open the link in your WhatsApp/email message", "Lost both? Call or WhatsApp us". **No lookup form**; the website never asks for or shows results | `content/` |
| `/faqs` | Accordion, FAQPage JSON-LD | `faqs.json` |
| `/privacy`, `/terms` | NDPA 2023-aware privacy policy and site terms (drafts for Haris/centre to approve; mark `DRAFT` until approved) | `content/` |
| `/404` | Friendly 404 with search link to `/tests` | |

**Booking links.** Every "Book" button goes to `https://{{LIS_HOST}}/book`. On test and package pages add `?service={code}` or `?package={code}`; the LIS may use it to pre-select (optional LIS change, see feed doc). Route all outbound CTA clicks through `/go/*` (below) so they are counted.

**Header:** primary logo (left), nav: Tests & prices, Packages, Imaging, For doctors, About, Contact; right: WhatsApp icon + **Book a test** button. Mobile: logo, Book button, menu. Sticky, white.
**Footer (Navy):** reverse logo, address, hours, phone, WhatsApp, email, quick links, Privacy, Terms, "Results are only shared via your receipt QR code or our secure link."
**Floating WhatsApp button** bottom-right on mobile, pre-filled message `Hello Life Bridge, I'd like to ask about…`.

## Step 1: one-page site (before 22 Dec 2026)

A single `/` page, same components the full site will use: header (logo, Book a test, WhatsApp), hero, "What we do" (lab tests and imaging, 6 icons), how a visit works, "Check my results" box (same text as `/results`), location (map image, address, hours, phone, WhatsApp, email), footer with Privacy (short NDPA notice). No feed, no forms yet. SEO tags, JSON-LD, favicons, analytics on. Deploy to `{{DOMAIN}}`.

## Design rules

- Brand kit: `docs/brand-kit/BRAND-GUIDE.md`. Use only its files; never redraw or re-type the logo. Website header uses the **primary** logo; on Navy/Teal use **reverse**; favicons from `icons/`.
- Colours (Tailwind theme names → hex): `teal` #0F5E73 (buttons, links), `navy` #12314A (headings, body text, footer), `aqua` #35A69E (icons, graphics, check marks; **never small text on white**), `slate` #4E5A61 (secondary text), `grey` #6B777D (captions), `mist` #EEF4F4 (alternate section backgrounds), `aqua-light` #8DD0D2 (accents on Navy). Full shade scales in `tokens/colors.json`.
- **Red #E04F4F is not used on the website** except for form error text. Red means "abnormal" in the brand.
- Font: Manrope, self-hosted from `public/fonts/` (no Google Fonts request). 800 for hero/big headings, 600 headings and buttons, 400/500 body. `tabular-nums` on price columns.
- Generous white space, max content width ~1200 px, 8 px spacing grid, rounded-xl cards with a soft shadow, one primary button style (Teal fill, white text) and one secondary (Teal outline).
- Photos: real people and rooms, natural light, no cheesy stock "scientist holding test tube to the light". Placeholders named `PLACEHOLDER-*.jpg`; a build warning lists any still in use; the full-site launch checklist requires zero.
- Icons: one outline icon set (e.g. Lucide, inlined as SVG), Teal or Aqua.
- Accessibility: WCAG 2.2 AA. Visible focus rings, alt text on every image, labels on every form field, tap targets ≥ 44 px, works at 320 px wide, `prefers-reduced-motion` respected.
- Performance (Nigerian mobile data): Lighthouse mobile ≥ 95 on every template; home page ≤ 500 KB transferred on first load; LCP image preloaded and ≤ 120 KB; no layout shift from fonts (`font-display: swap` + size-adjusted fallback).

## Forms (`functions/api/contact.ts`)

- Two forms post here with a `form` field: `contact` (name, phone, email optional, message) and `partner` (name, organisation, role, type: doctor/clinic/HMO/company, phone, email, message).
- Steps: accept POST only, same-origin check, body ≤ 10 KB, honeypot field empty, verify Turnstile token server-side (`https://challenges.cloudflare.com/turnstile/v0/siteverify`), validate fields, send one email to `FORM_TO_EMAIL` through the SendByte email API (check SendByte's current docs; the LIS's SendByte driver is a reference), reply JSON `{ ok: true }`. On error return a generic message; never echo input back as HTML.
- Under each form: "Please don't send test results or medical details here. For results, use the QR code on your receipt." plus a link to `/privacy`.
- Nothing is stored. The email is the only copy.
- Each form has a WhatsApp button beside it.

## SEO and analytics

- Per page: unique `<title>` (≤ 60 chars, ends "· Life Bridge Diagnostic Centre"), meta description, canonical URL, Open Graph + Twitter tags with a 1200×630 share image (brand colours + logo + photo).
- JSON-LD in the base layout: `MedicalBusiness` (with `@type` also `DiagnosticLab` / `MedicalClinic` as appropriate) with name, logo, address, geo, telephone, openingHoursSpecification, url, sameAs (Google Business Profile, social). Test pages: `MedicalTest` with name and description; price as `offers` (NGN). FAQ page: `FAQPage`.
- `@astrojs/sitemap`, `robots.txt` allowing all, `site.webmanifest` with `start_url: "/"` (the kit's copy says `/staff`; change it here).
- Cloudflare Web Analytics: turn on in the Pages project (automatic beacon, no cookies).
- CTA counting: Cloudflare Web Analytics has no click events, so outbound CTAs link to tiny internal pages `/go/book`, `/go/whatsapp`, `/go/call`, `/go/maps` that load (counted as a page view) and then `location.replace()` to the real target after the beacon has had ~300 ms. Use `noindex` on them.
- Google Business Profile: Haris sets it up; the site links to it and uses the exact same name, address and phone (NAP) everywhere.

## Security (`public/_headers`)

- `Content-Security-Policy`: `default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://cloudflareinsights.com; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'`. Adjust only if a feature needs it, and say so in the PR.
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- Maps: static map image (exported once, stored in `src/assets/`) that links to Google Maps. No embedded iframe.
- No secrets in client code. `LIS_FEED_TOKEN` is used only in build code under `src/lib/`; grep the `dist/` output for it in CI and fail if found.
- Dependabot (or Renovate) on; `pnpm audit` in CI.

## CI and deploys

- Cloudflare Pages Git integration: push to `main` → production; other branches → preview URLs (`*.pages.dev`, `noindex`).
- GitHub Action on PRs: `pnpm check`, `pnpm lint`, `pnpm build` against the fixture, token-leak grep, Lighthouse CI on `/`, `/tests`, one test page.
- **Deploy hook:** create one in Pages (Settings → Builds → Deploy hooks), name it `lis-catalogue`, and give its URL to the LIS as `WEBSITE_DEPLOY_HOOK_URL`. Treat that URL as a secret.

## Build order (each phase = one PR; Haris reviews preview URL before merge)

**Phase 0: accounts (Haris, ~1 hour).** Domain on Cloudflare DNS; private repo `lifebridge-website`; Cloudflare Pages project linked to it; Turnstile site + keys; SendByte key for the website; fill the placeholders table.

**Phase 1: skeleton + brand + one-page site (target: live by Sat 19 Dec 2026, before LIS go-live week gets busy).** Astro + Tailwind + i18n helper + base layout, header/footer, brand tokens, fonts, favicons, `_headers`, SEO/JSON-LD, analytics, `/go/*` pages, the Step 1 one-pager. Connect `{{DOMAIN}}` and `www` redirect.
*Prompt:* "Read CLAUDE.md. Do Phase 1: scaffold the Astro site and ship the Step 1 one-page site exactly as described. Use only brand-kit files. Use clearly-named placeholders for any content in `src/config/site.ts` I haven't filled in yet, and list them in the PR."

**Phase 2: LIS feed + Tests & prices (after the LIS side of `docs/LIS-WEBSITE-FEED.md` is live on the LIS test server).** `lis-feed.ts`, zod schema, fixture, `/tests`, `/tests/[slug]`, search, price formatting, build-fails-on-bad-feed test.
*Prompt:* "Read CLAUDE.md and docs/LIS-WEBSITE-FEED.md. Do Phase 2. Build against the fixture first, then against the LIS test server using LIS_FEED_URL/LIS_FEED_TOKEN from my .env."

**Phase 3: Packages.** `/packages`, `/packages/[slug]`, featured packages on home, client-side expiry safety net.

**Phase 4: remaining pages + forms.** Imaging, Partners (stats band, partner form), About, Contact (form), Results, FAQs, Privacy, Terms, 404; Pages Function with Turnstile + SendByte.

**Phase 5: polish + launch (target: full site live about Fri 8 Jan 2027, subject to content).** Real photos swapped in (zero `PLACEHOLDER-`), copy proofread by the centre, Lighthouse ≥ 95, accessibility pass, `/security-review`, test the rebuild hook end to end (change a price in the LIS → site updates within ~2 minutes), Google Business Profile linked, sitemap submitted in Google Search Console.

## Content to collect from the centre (for Phases 4–5)

Exact public name and spelling; address and Google Maps pin; phone(s); WhatsApp Business number; public email; opening hours (weekdays, Saturday, Sunday, public holidays); short story/mission (150–300 words); team names, roles, qualifications and photos (with written consent to publish); equipment list; licences/accreditations (MLSCN, RRBN, etc.) and permission to show them; HMOs and corporate partners accepted (and permission to list logos); turnaround claims they're comfortable publishing; 8–12 FAQs; photo shoot of exterior, reception, lab, imaging rooms, staff at work (no identifiable patients); approval of privacy policy and terms; social media links.

## Rules for Claude Code

- Do not add a CMS, database, login, cookies, or any third-party script not listed here without asking Haris.
- Do not hard-code any test, price or package. If the feed lacks a field you need, stop and say which LIS change is required.
- Never call `{{LIS_HOST}}` from browser code except plain links to `/book`.
- Never collect or display patient results, or ask for patient identifiers.
- If this file is silent, pick the simplest option that fits it, mark `// ASSUMPTION:` in code, and list it in the PR description.
