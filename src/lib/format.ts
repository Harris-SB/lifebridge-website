import { t } from '../i18n';

const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});

/** 12500 → "₦12,500" */
export function formatNaira(amount: number): string {
  return naira.format(amount);
}

const lagosDateTime = new Intl.DateTimeFormat('en-NG', {
  timeZone: 'Africa/Lagos',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** ISO timestamp → "28 December 2026 at 9:15 am" (Africa/Lagos). */
export function formatLagosDateTime(iso: string): string {
  return lagosDateTime.format(new Date(iso));
}

/** 4 → "Usually ready in 4 hours"; 48 → "Usually ready in 2 days"; null → null. */
export function formatTurnaround(hours: number | null): string | null {
  if (hours === null || hours <= 0) return null;
  if (hours < 24) {
    return t(hours === 1 ? 'tests.turnaround.hour' : 'tests.turnaround.hours', { n: hours });
  }
  const days = Math.ceil(hours / 24);
  return t(days === 1 ? 'tests.turnaround.day' : 'tests.turnaround.days', { n: days });
}

/**
 * Short badge for the tests list, derived from the preparation text.
 * ASSUMPTION: the feed has no preparation "type", so "Fasting" is detected from the wording
 * (fast/fasting). Any other preparation shows "Preparation needed". If the centre wants more
 * badge types, the LIS should send a field for it.
 */
export function preparationBadge(preparation: string | null): string | null {
  if (!preparation) return null;
  return /\bfast(ing)?\b/i.test(preparation) ? t('tests.badge.fasting') : t('tests.badge.prep');
}

const longDate = new Intl.DateTimeFormat('en-NG', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** "2027-01-31" → "31 January 2027". Read as a calendar date (no time-zone shift). */
export function formatDate(ymd: string): string {
  return longDate.format(new Date(`${ymd}T00:00:00Z`));
}
