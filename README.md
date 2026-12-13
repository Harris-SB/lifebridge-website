# Life Bridge Diagnostic Centre: public website

Astro static site on Cloudflare Pages. **Read [CLAUDE.md](CLAUDE.md) first**: it holds every decision, the stack, pages and build phases.

- Feed contract with the LIS: [docs/LIS-WEBSITE-FEED.md](docs/LIS-WEBSITE-FEED.md)
- Brand kit: [docs/brand-kit/BRAND-GUIDE.md](docs/brand-kit/BRAND-GUIDE.md)
- Environment variable names: [.env.example](.env.example)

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
- Images: [src/assets/](src/assets/). Files named `PLACEHOLDER-*` must be replaced before the full launch; the build lists those still in use.

## Cloudflare Pages build settings

| Setting                | Value                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Framework preset       | Astro                                                                                        |
| Build command          | `pnpm build`                                                                                 |
| Build output directory | `dist`                                                                                       |
| Environment variables  | `NODE_VERSION` = `24.24.0`, `PNPM_VERSION` = `12.29.0` (match `.nvmrc` and `packageManager`) |
