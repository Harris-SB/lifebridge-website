import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FeedError, loadCatalogue, parseCatalogue } from './lis-feed';

const fixture = JSON.parse(readFileSync('fixtures/catalogue.sample.json', 'utf8')) as Record<
  string,
  unknown
> & { services: Record<string, unknown>[] };
const clone = () => structuredClone(fixture);

const LIVE = {
  LIS_FEED_URL: 'https://lis.example/api/website/v1/catalogue',
  LIS_FEED_TOKEN: 's3cret-token',
};
const fast = { retryDelayMs: 0, timeoutMs: 50 };

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('parseCatalogue (schema)', () => {
  it('accepts the sample fixture', () => {
    const c = parseCatalogue(clone(), 'test');
    expect(c.services).toHaveLength(5);
    expect(c.packages).toHaveLength(1);
  });

  it('rejects a feed with no services key', () => {
    const f = clone();
    delete (f as Record<string, unknown>).services;
    expect(() => parseCatalogue(f, 'test')).toThrow(FeedError);
  });

  it('accepts empty lists', () => {
    expect(parseCatalogue({ ...clone(), services: [], packages: [] }, 'test').services).toEqual([]);
  });

  it.each([
    ['price as a string', { price: '6500' }],
    ['negative price', { price: -1 }],
    ['unknown department', { department: 'pharmacy' }],
    ['slug with spaces', { slug: 'full blood count' }],
    ['missing name', { name: '' }],
  ])('rejects %s', (_label, patch) => {
    const f = clone();
    Object.assign(f.services[0]!, patch);
    expect(() => parseCatalogue(f, 'test')).toThrow(FeedError);
  });

  it('rejects duplicate slugs and codes', () => {
    const f = clone();
    f.services[1]!.slug = f.services[0]!.slug;
    expect(() => parseCatalogue(f, 'test')).toThrow(/duplicate slug/);
    const g = clone();
    g.services[1]!.code = g.services[0]!.code;
    expect(() => parseCatalogue(g, 'test')).toThrow(/duplicate code/);
  });

  it('rejects a wrong version or currency', () => {
    expect(() => parseCatalogue({ ...clone(), version: 2 }, 'test')).toThrow(FeedError);
    expect(() => parseCatalogue({ ...clone(), currency: 'USD' }, 'test')).toThrow(FeedError);
  });

  it('drops fields that must never reach the site', () => {
    const f = clone();
    Object.assign(f.services[0]!, { cost_estimate: 1200, hmo_prices: { AXA: 5000 }, id: 7 });
    const s = parseCatalogue(f, 'test').services[0]!;
    expect(s).not.toHaveProperty('cost_estimate');
    expect(s).not.toHaveProperty('hmo_prices');
    expect(s).not.toHaveProperty('id');
  });
});

describe('loadCatalogue (build behaviour)', () => {
  it('fetches the live feed with the Bearer token', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(clone()));
    const c = await loadCatalogue({ env: LIVE, dev: false, fetchImpl, ...fast });
    expect(c?.sample).toBe(false);
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer s3cret-token');
  });

  it('retries twice on server errors, then fails the build', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}, 503));
    await expect(loadCatalogue({ env: LIVE, dev: false, fetchImpl, ...fast })).rejects.toThrow(
      /unreachable after 3 attempts/,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('recovers when a retry succeeds', async () => {
    let n = 0;
    const fetchImpl = vi.fn(async () =>
      n++ === 0 ? jsonResponse({}, 502) : jsonResponse(clone()),
    );
    const c = await loadCatalogue({ env: LIVE, dev: false, fetchImpl, ...fast });
    expect(c?.services).toHaveLength(5);
  });

  it('fails at once on 401, without leaking the token', async () => {
    const fetchImpl = vi.fn(async () => new Response('', { status: 401 }));
    const err = await loadCatalogue({ env: LIVE, dev: false, fetchImpl, ...fast }).catch((e) => e);
    expect(err).toBeInstanceOf(FeedError);
    expect(String(err)).toMatch(/HTTP 401/);
    expect(String(err)).not.toContain('s3cret-token');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('times out a hanging request', async () => {
    const fetchImpl = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    await expect(
      loadCatalogue({ env: LIVE, dev: false, fetchImpl: fetchImpl as typeof fetch, ...fast }),
    ).rejects.toThrow(FeedError);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('fails the build on an invalid live feed', async () => {
    const bad = clone();
    bad.services[0]!.price = null;
    const fetchImpl = vi.fn(async () => jsonResponse(bad));
    await expect(loadCatalogue({ env: LIVE, dev: false, fetchImpl, ...fast })).rejects.toThrow(
      /invalid/,
    );
  });

  it('fails on non-JSON from the LIS', async () => {
    const fetchImpl = vi.fn(async () => new Response('<html>maintenance</html>', { status: 200 }));
    await expect(loadCatalogue({ env: LIVE, dev: false, fetchImpl, ...fast })).rejects.toThrow(
      FeedError,
    );
  });

  it('requires a token and https', async () => {
    await expect(
      loadCatalogue({ env: { LIS_FEED_URL: LIVE.LIS_FEED_URL }, dev: false }),
    ).rejects.toThrow(/LIS_FEED_TOKEN/);
    await expect(
      loadCatalogue({ env: { ...LIVE, LIS_FEED_URL: 'http://lis.example/feed' }, dev: false }),
    ).rejects.toThrow(/https/);
  });

  it('uses the fixture in dev, flagged as sample', async () => {
    const c = await loadCatalogue({ env: {}, dev: true });
    expect(c?.sample).toBe(true);
  });

  it('uses the fixture with LIS_FEED_FIXTURE=1 (CI, previews)', async () => {
    const c = await loadCatalogue({ env: { LIS_FEED_FIXTURE: '1' }, dev: false });
    expect(c?.sample).toBe(true);
  });

  it('uses the fixture automatically on a Cloudflare preview with no feed URL', async () => {
    const env = { CF_PAGES: '1', CF_PAGES_BRANCH: 'staging' };
    const c = await loadCatalogue({ env, dev: false, liveCatalogue: true });
    expect(c?.sample).toBe(true);
  });

  it('prefers the real feed on a Cloudflare preview when LIS_FEED_URL is set', async () => {
    const env = { ...LIVE, CF_PAGES: '1', CF_PAGES_BRANCH: 'staging' };
    const fetchImpl = vi.fn(async () => jsonResponse(clone()));
    const c = await loadCatalogue({ env, dev: false, fetchImpl, ...fast });
    expect(c?.sample).toBe(false);
  });

  it('does not fall back to the fixture in a Cloudflare production build', async () => {
    const env = { CF_PAGES: '1', CF_PAGES_BRANCH: 'main' };
    await expect(loadCatalogue({ env, dev: false, liveCatalogue: true })).rejects.toThrow(
      /LIS_FEED_URL is not set/,
    );
    await expect(loadCatalogue({ env, dev: false, liveCatalogue: false })).resolves.toBeNull();
  });

  it('never publishes the fixture in a Cloudflare production build', async () => {
    const env = { LIS_FEED_FIXTURE: '1', CF_PAGES: '1', CF_PAGES_BRANCH: 'main' };
    await expect(loadCatalogue({ env, dev: false })).rejects.toThrow(/sample data/);
  });

  it('with no feed: fails once liveCatalogue is on, skips the pages while it is off', async () => {
    await expect(loadCatalogue({ env: {}, dev: false, liveCatalogue: true })).rejects.toThrow(
      /LIS_FEED_URL is not set/,
    );
    await expect(loadCatalogue({ env: {}, dev: false, liveCatalogue: false })).resolves.toBeNull();
  });
});
