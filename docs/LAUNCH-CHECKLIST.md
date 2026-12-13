# Full-site launch checklist (Phase 5)

Work top to bottom. Each step says where the change goes. `pnpm launch-check` (step 6) checks everything that can be checked automatically. It must pass before the full site is announced.

## 1. Content from the centre

| Item | Where it goes |
| --- | --- |
| Exact public name and spelling | `src/config/site.ts` → `name` (must match Google Business Profile exactly) |
| Address, Google Maps pin, map share link | `site.ts` → `address`, `geo`, `mapsUrl` |
| Phone, WhatsApp Business number, public email | `site.ts` → `phone`, `whatsapp`, `email` |
| Opening hours (weekdays, Saturday, Sunday, public holidays) | `site.ts` → `hours` |
| Domain, LIS host, city | `site.ts` → `url`, `lisUrl`, `city` |
| Social links, Google Business Profile link | `site.ts` → `social` (empty ones are hidden) |
| Story and mission (150–300 words) | `src/content/about.md` |
| Equipment list | `about.md` → `equipment` |
| Licences and accreditations (MLSCN, RRBN…), with permission to show | `about.md` → `licences` |
| Team: name, role, qualification, photo, **written consent** for each person | `src/content/team.json`, photos in `src/assets/team/` |
| Imaging services, preparation, what to expect | `src/content/imaging.md` |
| HMOs and corporate partners accepted, with permission to list | `src/content/partners.md` → `hmos` |
| Turnaround claims they are comfortable publishing | check `partners.md` and the Partners stats band ("% of tests usually ready within 24 hours", worked out from the feed) |
| 8–12 FAQs | `src/content/faqs.json` |
| Approval of Privacy policy and Terms | `src/content/privacy.md`, `terms.md` |

When a value in `site.ts` is real, remove its `placeholder( … )` wrapper and keep the plain value.

When the centre approves a page, set `draft: false` in its Markdown file. On Privacy and Terms, also set `updated:` to the approval date.

Lists left empty hide their section. Never fill one with guesses.

## 2. Photos

The shoot covers the exterior, reception, lab, imaging rooms and staff at work. **No identifiable patients.** Natural light, real people and rooms.

| File in `src/assets/` | What | Size |
| --- | --- | --- |
| `hero.jpg` | home page photo (landscape) | at least 1600 × 1200 |
| `map.png` (or `.jpg`) | static map export of the pin (no iframe) | 1200 × 800 |
| `share.jpg` | social share card: photo + logo + brand colours | exactly 1200 × 630 |
| `team/<name>.jpg` | team portraits, same crop for everyone | at least 800 × 800, square |

Add the real file under the role name, then delete the matching `PLACEHOLDER-` file. No code change is needed (see `src/assets/images.ts`).

Export JPEGs at quality 80 or lower. The build warns if any mobile size of the hero image is over 120 KB.

## 3. Tests & prices (LIS feed)

1. The LIS side of `docs/LIS-WEBSITE-FEED.md` is live on the LIS production server.
2. In Cloudflare Pages → Settings → Variables (Production **and** Preview), set `LIS_FEED_URL` and `LIS_FEED_TOKEN` (secret).
3. Set `liveCatalogue: true` in `site.ts`. From then on, a production build fails if the feed is unreachable or wrong, and Cloudflare keeps the last good site.
4. **Deploy hook:**
   1. In Pages → Settings → Builds → Deploy hooks, create a hook named `lis-catalogue` on branch `main`.
   2. Give its URL to the LIS as `WEBSITE_DEPLOY_HOOK_URL`. Treat it as a secret.
   3. The LIS calls it when tests or packages change, and once a day.

## 4. Cloudflare settings

- [ ] Form variables are set: `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SENDBYTE_API_KEY` (send-only scope), `FORM_TO_EMAIL`, `FORM_FROM_EMAIL`. See the README.
- [ ] Turnstile widget hostnames include the domain (and `*.pages.dev` if forms should work on previews).
- [ ] Web Analytics is on for the Pages project.
- [ ] The custom domain is active, and `www.` redirects to the bare domain (301).
- [ ] **Rate limit on the form endpoint**, as a second guard behind Turnstile:
  1. Security → WAF → Rate limiting rules.
  2. Match: URI path equals `/api/contact`, method POST.
  3. Limit: the strictest the plan allows. The Free plan offers one rule with a 10-second window, e.g. 2 requests per 10 seconds per IP, then block. Paid plans allow longer windows, e.g. 5 requests per 10 minutes.
- [ ] Once every `site.ts` placeholder is filled, **delete `ALLOW_PLACEHOLDERS`** if it was set.

## 5. Approvals

- [ ] The centre has proofread every page: home, tests, packages, imaging, partners, about, contact, results, FAQs.
- [ ] Privacy policy and Terms approved (`draft: false`, `updated:` set).
- [ ] Every person in a photo has given written consent.

## 6. Automated check

With the real values in `.env` (`LIS_FEED_URL`, `LIS_FEED_TOKEN`, `TURNSTILE_SITE_KEY`):

```bash
pnpm launch-check
```

It fails, listing what is left, if any of these is true:
- a `placeholder()` value remains
- a page still shows a `PLACEHOLDER-` image
- a page is still a draft
- the hero image is too heavy
- the catalogue is off or not built from the real feed
- the Turnstile key is missing

## 7. End-to-end tests on the live site

- [ ] **Price change:** change a price in the LIS. Within about 2 minutes the rebuild finishes and `/tests` shows the new price, with an updated "Prices updated" time.
- [ ] **Package switch:** switch a package off in the LIS, and check it disappears after the rebuild.
- [ ] **Forms:** send one message from each form (contact, partner). Both arrive in `FORM_TO_EMAIL`, and replying goes to the sender.
- [ ] **On a real phone:**
  - "Book a test" opens the LIS booking page.
  - WhatsApp opens with the pre-filled message.
  - Call dials the right number.
  - The map opens the right pin.
- [ ] **Speed:** check the home page and one test page in PageSpeed Insights (mobile). Both score ≥ 95.
- [ ] **Security review:** run `/security-review` in Claude Code on the final launch branch.

## 8. After launch

- [ ] **Google Business Profile:**
  - name, address and phone exactly as on the site
  - website link set to the domain
  - profile link added to `site.ts` → `social.googleBusinessProfile`
- [ ] **Google Search Console:**
  1. Verify the domain (DNS TXT record in Cloudflare).
  2. Submit `https://<domain>/sitemap-index.xml`.
- [ ] After a week, check Search Console for crawl errors and Web Analytics for traffic and `/go/*` clicks.
