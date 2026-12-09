import dayjs from 'dayjs';

/**
 * Shared Date Formatting Utilities (Mobile)
 */

export function formatDate(
  value?: string | Date | null,
  emptyText = '—'
): string {
  if (!value) return emptyText;
  const parsed = dayjs(value);
  if (!parsed.isValid()) return String(value);
  return parsed.format('MMM D, YYYY');
}

export function formatShortDate(
  value?: string | Date | null,
  emptyText = '—'
): string {
  if (!value) return emptyText;
  const parsed = dayjs(value);
  if (!parsed.isValid()) return String(value);
  return parsed.format('MMM D');
}

export function formatMonthYear(value: Date | string = new Date()): string {
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('MMMM YYYY') : '';
}

export function toDateInputString(value: Date | string = new Date()): string {
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD');
}
