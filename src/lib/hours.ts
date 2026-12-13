import { site } from '../config/site';
import { t } from '../i18n';

type Span = { opens: string; closes: string } | null;

/** "07:00" → "7am", "19:30" → "7:30pm" */
export function formatTime(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour12}${suffix}` : `${hour12}:${String(m).padStart(2, '0')}${suffix}`;
}

function formatSpan(span: Span): string {
  return span
    ? t('hours.range', { opens: formatTime(span.opens), closes: formatTime(span.closes) })
    : t('hours.closed');
}

/** Rows for display, e.g. [{ label: 'Monday to Friday', value: '7am to 7pm' }, …] */
export function hoursRows(): { label: string; value: string }[] {
  const h = site.hours;
  return [
    { label: t('hours.weekdays'), value: formatSpan(h.weekdays) },
    { label: t('hours.saturday'), value: formatSpan(h.saturday) },
    { label: t('hours.sunday'), value: formatSpan(h.sunday) },
  ];
}

/** schema.org openingHoursSpecification. Closed days are simply omitted. */
export function openingHoursSpecification() {
  const h = site.hours;
  const groups: [string[], Span][] = [
    [['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], h.weekdays],
    [['Saturday'], h.saturday],
    [['Sunday'], h.sunday],
  ];
  return groups
    .filter((g): g is [string[], NonNullable<Span>] => g[1] !== null)
    .map(([days, span]) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: days.map((d) => `https://schema.org/${d}`),
      opens: span.opens,
      closes: span.closes,
    }));
}
