# LIS task: public website feed and rebuild triggers

**Put this file in the LIS repo at `docs/LIS-WEBSITE-FEED.md`.** It is a self-contained task for the LIS. The public website (separate repo `lifebridge-website`, Astro on Cloudflare Pages) keeps a copy; **this LIS copy is the original**, so change the contract here first.
Decided with Haris on 13 Dec 2026. Schedule it **after LIS go-live (22 Dec)** unless Haris says otherwise; the Step 1 one-page website does not need it.

## What and why

The website shows tests, self-pay prices and packages that come only from the LIS catalogue, so they are never out of date. The website is a static site: it reads this feed **once per build**, with a secret token. Visitors' browsers never call the LIS. When the catalogue changes, the LIS tells Cloudflare to rebuild the site (about a minute).

Follow the LIS `CLAUDE.md` for everything not stated here (stack, naming, tests, `// ASSUMPTION:` rule).

## 1. Catalogue fields (migration on `services`)

| Column | Type | Default | Notes |
|---|---|---|---|
| `show_on_website` | bool | **true** | Haris: every active test is public unless switched off |
| `public_name` | string(120) null | null | Falls back to `name` when empty |
| `public_description` | string(400) null | null | Plain language, what the test is for |
| `preparation` | string(300) null | null | e.g. "Fast for 8–12 hours. Water is fine." |
| `website_slug` | string(140) unique null | generated | `Str::slug(public_name ?: name)`; set on create; **do not change automatically on rename** (keeps URLs stable); editable by super admin |

- Add a "Website" section to the catalogue form (Filament) with these fields, visible and editable to holders of `catalogue.manage`.
- Add the columns as optional to `lis:import-catalogue` and the xlsx template (`show_on_website` Y/N, `public_description`, `preparation`).

## 2. Packages

Haris is building Packages in the LIS now (on/off switch, start/end dates, prices, discounts, included tests). Whatever the final schema, the feed must be able to output the fields in section 3. If any is missing, add it:

- `show_on_website` bool (separate from the package's own on/off, default true), `website_slug` (as above), `summary` string(200), `public_description` text, `preparation` null, `featured` bool (shown on the website home page), `sort`.

A package is **public** when: package is on **and** `show_on_website` **and** today (Africa/Lagos) is within `starts_on`…`ends_on` (either may be null = open-ended) **and** every included test is active.

## 3. The endpoint

`GET https://{{LIS_HOST}}/api/website/v1/catalogue`

- Header `Authorization: Bearer <token>`. Token in `.env` as `WEBSITE_FEED_TOKEN` (≥ 40 random chars). Compare with `hash_equals`. Wrong or missing → `401` with empty body.
- Route group: `api` middleware only (no session, no CSRF, no cookies), `throttle:30,1`, HTTPS only. No CORS headers (browsers must not use it).
- Read-only. Response cached for 60 s (cache key bust on catalogue/package save).
- Log each call (time, IP, status) to a `website_feed` activity log channel; no alert needed.
- Returns **only** the fields below. Never: ids, `cost_estimate`, income accounts, payer/HMO prices, discount rules, internal notes, staff, anything about patients.

```json
{
  "version": 1,
  "generated_at": "2026-12-28T09:15:02+01:00",
  "currency": "NGN",
  "services": [
    {
      "code": "FBC",
      "slug": "full-blood-count",
      "name": "Full Blood Count (FBC)",
      "department": "lab",
      "section": "haematology",
      "section_label": "Haematology",
      "price": 6500,
      "description": "Checks red cells, white cells and platelets…",
      "preparation": null,
      "specimen_type": "Blood",
      "turnaround_hours": 4,
      "sort": 10
    }
  ],
  "packages": [
    {
      "code": "PKG-EXEC",
      "slug": "executive-health-check",
      "name": "Executive Health Check",
      "summary": "A full check-up for busy professionals.",
      "description": "…",
      "preparation": "Fast for 10 hours before your visit.",
      "includes": [ { "code": "FBC", "name": "Full Blood Count (FBC)", "slug": "full-blood-count" } ],
      "normal_total": 58000,
      "price": 45000,
      "saving": 13000,
      "starts_on": "2026-12-28",
      "ends_on": "2027-01-31",
      "featured": true,
      "sort": 1
    }
  ]
}
```

Field rules:
- `services`: active **and** `show_on_website`, ordered by department, section, sort, name. `name` = `public_name ?: name`. `price` = self-pay (`services.price`), as a number. `turnaround_hours` = `ceil(tat_minutes / 60)`. `section_label` = human label for the section.
- `packages`: only public packages (section 2). `normal_total` = sum of included tests' self-pay prices; `price` = what the desk charges a self-pay patient for the package; `saving` = `normal_total − price` (0 if negative). Dates `Y-m-d`, Africa/Lagos.
- `includes` may list tests that are not `show_on_website`; in that case omit their `slug`.
- Empty lists are valid (`[]`); the website treats a missing `services` key as an error.

## 4. Rebuild triggers

`.env`: `WEBSITE_DEPLOY_HOOK_URL=` (Cloudflare Pages deploy hook; secret) and `WEBSITE_REBUILD_ENABLED=true` (false on the test server unless testing).

- `App\Jobs\TriggerWebsiteRebuild`: `ShouldBeUnique` for 120 s and dispatched with a 60 s delay, so ten edits in a row cause one rebuild. `POST` to the hook URL, timeout 10 s, 3 tries with backoff. Log success/failure. Never runs in a web request.
- Dispatch it from model observers when a **service** changes any public field (`name`, `public_name`, `price`, `is_active`, `show_on_website`, `public_description`, `preparation`, `website_slug`, `section`, `tat_minutes`, `specimen_type`, `sort`) or is created/deleted, and when a **package** or its included tests change.
- Scheduler: `lis:website-rebuild` daily at **00:05 Africa/Lagos** (this is the nightly rebuild, and it also publishes/hides packages whose start or end date is today). If packages use date-times rather than dates, also run `lis:website-rebuild --if-package-window-changed` every 15 minutes.
- Super admin gets a "Rebuild website now" action on the catalogue list (permission `integrations.manage`).

## 5. Optional: booking pre-select

If cheap: `/book?service=FBC` or `/book?package=PKG-EXEC` pre-selects that item on the public booking page. Ignore unknown codes silently. The website links this way either way.

## 6. Tests (Pest)

- 401 without token / with wrong token; 200 with the right one.
- Response contains no forbidden keys (assert against an allow-list of keys at every level).
- Hidden, inactive tests and off/expired/future packages are excluded; package `saving` maths.
- Changing a service price dispatches exactly one `TriggerWebsiteRebuild` (Bus fake); changing `cost_estimate` dispatches none.
- Throttle returns 429 after 30 calls/min.

## 7. Done when

- On the LIS test server, `curl -H "Authorization: Bearer …" https://test-{{LIS_HOST}}/api/website/v1/catalogue` returns valid JSON matching section 3.
- On live: editing a test price in the LIS updates the website within about 2 minutes.
- Haris has copied the token into Cloudflare Pages as `LIS_FEED_TOKEN` and the hook URL into the LIS `.env`.
