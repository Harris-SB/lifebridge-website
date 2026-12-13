import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { hasEnded, lagosToday } from './packages';
import { FeedError, parseCatalogue } from './lis-feed';

describe('lagosToday', () => {
  it('uses Africa/Lagos (UTC+1), not UTC', () => {
    // 23:30 UTC on 31 Jan is already 00:30 on 1 Feb in Lagos.
    expect(lagosToday(new Date('2027-01-31T23:30:00Z'))).toBe('2027-02-01');
    expect(lagosToday(new Date('2027-01-31T22:59:00Z'))).toBe('2027-01-31');
  });
});

describe('hasEnded', () => {
  it('treats ends_on as the last valid day (inclusive)', () => {
    expect(hasEnded('2027-01-31', '2027-01-31')).toBe(false);
    expect(hasEnded('2027-01-31', '2027-02-01')).toBe(true);
    expect(hasEnded('2027-01-31', '2027-01-30')).toBe(false);
  });

  it('never ends an open-ended package', () => {
    expect(hasEnded(null, '2099-12-31')).toBe(false);
    expect(hasEnded(undefined, '2099-12-31')).toBe(false);
    expect(hasEnded('', '2099-12-31')).toBe(false);
  });
});

describe('package feed rules', () => {
  const fixture = () =>
    JSON.parse(readFileSync('fixtures/catalogue.sample.json', 'utf8')) as {
      packages: Record<string, unknown>[];
    };

  it('accepts a correct saving', () => {
    expect(parseCatalogue(fixture(), 'test').packages[0]!.saving).toBe(6500);
  });

  it('fails the build when saving does not equal normal_total − price', () => {
    const f = fixture();
    f.packages[0]!.saving = 9000;
    expect(() => parseCatalogue(f, 'test')).toThrow(/saving 9000 should be/);
  });

  it('allows ₦1 rounding and a zero saving when the package costs more', () => {
    const f = fixture();
    Object.assign(f.packages[0]!, { normal_total: 31500.4, price: 25000, saving: 6500 });
    expect(() => parseCatalogue(f, 'test')).not.toThrow();
    const g = fixture();
    Object.assign(g.packages[0]!, { normal_total: 20000, price: 25000, saving: 0 });
    expect(() => parseCatalogue(g, 'test')).not.toThrow();
  });

  it('rejects ends_on before starts_on, and bad dates', () => {
    const f = fixture();
    Object.assign(f.packages[0]!, { starts_on: '2027-02-01', ends_on: '2027-01-31' });
    expect(() => parseCatalogue(f, 'test')).toThrow(/ends_on is before starts_on/);
    const g = fixture();
    g.packages[0]!.ends_on = '31/01/2027';
    expect(() => parseCatalogue(g, 'test')).toThrow(FeedError);
  });

  it('allows an included test without a slug (not shown on the website)', () => {
    const f = fixture();
    (f.packages[0]!.includes as Record<string, unknown>[])[0] = {
      code: 'HIDDEN',
      name: 'Hidden test',
    };
    expect(parseCatalogue(f, 'test').packages[0]!.includes[0]!.slug).toBeUndefined();
  });
});
