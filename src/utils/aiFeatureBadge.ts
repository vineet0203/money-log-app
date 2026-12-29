import dayjs from 'dayjs';

const BADGE_END_DATE = '2027-01-31';

/**
 * No-op kept for caller compatibility; badge visibility is date-based through Jan 31, 2027.
 */
export async function recordAiReceiptUsageDay(): Promise<void> {
  return;
}

/**
 * Shows the "NEW" badge until January 31, 2027.
 */
export async function shouldShowAiNewBadge(): Promise<boolean> {
  const today = dayjs().format('YYYY-MM-DD');
  return today <= BADGE_END_DATE;
}
