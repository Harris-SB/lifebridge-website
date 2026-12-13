# Life Bridge Diagnostic Centre: public website

Astro static site on Cloudflare Pages. **Read [CLAUDE.md](CLAUDE.md) first**: it holds every decision, the stack, pages and build phases.

- Feed contract with the LIS: [docs/LIS-WEBSITE-FEED.md](docs/LIS-WEBSITE-FEED.md)
- Brand kit: [docs/brand-kit/BRAND-GUIDE.md](docs/brand-kit/BRAND-GUIDE.md)
- Environment variable names: [.env.example](.env.example)
- Full-site launch: [docs/LAUNCH-CHECKLIST.md](docs/LAUNCH-CHECKLIST.md) and `pnpm launch-check`

## Local setup

```bash
nvm use            # Node version from .nvmrc (Astro 7 needs ≥ 22.23.4)
corepack enable    # pnpm version from package.json "packageManager"
pnpm install
pnpm dev           # http://localhost:4321
```

`pnpm build && pnpm preview` serves the production build. Note: `wrangler pages dev` needs macOS 13.5+; on older Macs, test headers and Functions on a Cloudflare preview deployment instead.

## Editing content

- Phone, WhatsApp, email, address, hours, map link, LIS URL: [src/config/site.ts](src/config/site.ts). Values wrapped in `placeholder(…)` are not real yet; the build lists them, and a production build fails while any remain.
- All visible text: [src/i18n/en.json](src/i18n/en.json).
- Images: [src/assets/](src/assets/). To swap a photo, add `hero.jpg`, `map.png` or `share.jpg` and delete the matching `PLACEHOLDER-` file; no code change ([src/assets/images.ts](src/assets/images.ts)). The build lists placeholders still shown and warns if the hero is too heavy for mobile.
- Page text: [src/content/](src/content/): `about.md`, `imaging.md`, `partners.md`, `privacy.md`, `terms.md`, `faqs.json`, `team.json`. Team photos go in `src/assets/team/` with the file name given in `team.json`.
- **Drafts.** A Markdown file with `draft: true` shows a "DRAFT: awaiting approval" label on previews and in dev. Privacy and Terms show it everywhere, production included, until the centre approves them. The build lists every draft. When the centre approves a page, set `draft: false` (and update `updated:` on Privacy/Terms).
- Lists that are empty (team, equipment, licences, HMOs) hide their section. Fill them only with what the centre has confirmed and allowed us to publish.

## Tests & prices (LIS feed)

Tests and prices come only from the LIS feed ([src/lib/lis-feed.ts](src/lib/lis-feed.ts)), read once per build.

| Situation                                                                         | What the build does                                                                                                       |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`, `LIS_FEED_FIXTURE=1`, or a Cloudflare preview (any branch but `main`) | Uses `fixtures/catalogue.sample.json` and shows a SAMPLE DATA ribbon. Refused on the production branch.                   |
| `LIS_FEED_URL` + `LIS_FEED_TOKEN` set                                             | Fetches the feed. Any error (unreachable, 401, invalid data) **fails the build**, so Cloudflare keeps the last good site. |
| Neither, `liveCatalogue: false` in `site.ts`                                      | Leaves out `/tests` (the one-page site keeps deploying).                                                                  |
| Neither, `liveCatalogue: true`                                                    | Fails the build.                                                                                                          |

`pnpm test` runs the feed tests.

## Cloudflare Pages build settings

| Setting                | Value                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Framework preset       | Astro                                                                                        |
| Build command          | `pnpm build`                                                                                 |
| Build output directory | `dist`                                                                                       |
| Environment variables  | `NODE_VERSION` = `24.24.0`, `PNPM_VERSION` = `12.29.0` (match `.nvmrc` and `packageManager`) |

## Forms (contact and partner)

Both forms post to the Pages Function [functions/api/contact.ts](functions/api/contact.ts); the logic is in [src/lib/forms/](src/lib/forms/) and covered by `pnpm test`. The function checks the origin, size and honeypot, verifies Turnstile, validates the fields and sends one email through SendByte. Nothing is stored.

Set these in Cloudflare Pages → Settings → Variables (Production **and** Preview):

| Name                   | Type        | Value                                                                              |
| ---------------------- | ----------- | ---------------------------------------------------------------------------------- |
| `TURNSTILE_SITE_KEY`   | build, text | Turnstile site key (hostnames: the domain + `*.pages.dev` if previews should work) |
| `TURNSTILE_SECRET_KEY` | secret      | Turnstile secret key                                                               |
| `SENDBYTE_API_KEY`     | secret      | a website-only SendByte key with **send_only** scope                               |
| `FORM_TO_EMAIL`        | text        | the centre inbox that receives enquiries                                           |
| `FORM_FROM_EMAIL`      | text        | a sender on the domain already verified in SendByte, e.g. `website@` the domain    |

- A production build **fails** without `TURNSTILE_SITE_KEY`. Other builds fall back to Cloudflare's test key, which always passes; pair it with the test secret `1x0000000000000000000000000000000AA` on previews.
- If any function variable is missing, the form shows a generic "couldn't be sent" message and the WhatsApp button beside it still works.
- To check it end to end after setting the keys: send one message from each form on a preview URL and confirm it arrives in `FORM_TO_EMAIL`.
