/**
 * Package date rules, shared by the build and the browser safety-net script
 * (src/components/packages/PackageExpiry.astro). Keep this file dependency-free: it is
 * bundled into client JS.
 */

/** Today's date in Lagos as YYYY-MM-DD. */
export function lagosToday(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * A package has ended when its last day (`ends_on`, inclusive, Lagos time) is before today.
 * `null` = open-ended. YYYY-MM-DD strings compare correctly as text.
 */
export function hasEnded(endsOn: string | null | undefined, today: string): boolean {
  return Boolean(endsOn) && (endsOn as string) < today;
}
