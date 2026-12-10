/**
 * Builds a nicely formatted receipt message for sharing (WhatsApp / email / SMS).
 *
 * WhatsApp renders *bold* and _italic_; for plain channels (email) pass
 * format: 'plain' and the markers are dropped.
 */

export const RECEIPT_BRAND_URL = 'moneylog.com';

export interface ReceiptShareItem {
  name: string;
  qty: number;
  unitPrice?: number;
  total: number;
}

export interface ReceiptShareInput {
  storeName?: string;
  orderNumber?: string;
  date?: string | Date;
  customerName?: string;
  paymentMode?: string;
  items: ReceiptShareItem[];
  currencySymbol?: string;
  subtotal?: number;
  discount?: number;
  tax?: number;
  total: number;
  /** e.g. "Total Paid" (default) or "Total Payable" */
  totalLabel?: string;
  /** Public receipt / PDF link */
  link?: string;
  thankYouNote?: string;
  format?: 'whatsapp' | 'plain';
}

function formatDateTime(value?: string | Date): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  try {
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return d.toDateString();
  }
}

export function buildReceiptShareMessage(input: ReceiptShareInput): string {
  const wa = (input.format || 'whatsapp') === 'whatsapp';
  const b = (s: string) => (wa ? `*${s}*` : s);
  const i = (s: string) => (wa ? `_${s}_` : s);

  const sym = input.currencySymbol || '$';
  const money = (n: number) => `${sym}${Number(n || 0).toFixed(2)}`;
  const storeName = input.storeName || 'moneylog POS';
  const date = formatDateTime(input.date);

  const customer = input.customerName?.trim();
  const isWalkIn = !customer || /^walk-?in/i.test(customer);
  const meta = [input.orderNumber, date].filter(Boolean).join('  |  ');

  const lines: string[] = [b(storeName)];
  if (meta) lines.push(meta);
  lines.push('', isWalkIn ? 'Thank you for your purchase!' : `Hi ${customer}, thank you for your purchase!`);

  lines.push('', b('Items'));
  input.items.forEach((it) => {
    lines.push(`${Number(it.qty || 0)} x ${it.name} - ${money(it.total)}`);
  });

  lines.push('');
  if (input.subtotal !== undefined) lines.push(`Subtotal: ${money(input.subtotal)}`);
  if (input.discount && input.discount > 0) lines.push(`Discount: -${money(input.discount)}`);
  if (input.tax && input.tax > 0) lines.push(`Tax: ${money(input.tax)}`);
  lines.push(b(`${input.totalLabel || 'Total Paid'}: ${money(input.total)}`));
  if (input.paymentMode) lines.push(`Payment: ${input.paymentMode}`);

  if (input.link) {
    lines.push('', 'View or download your receipt:', input.link);
  }

  if (input.thankYouNote?.trim()) lines.push('', input.thankYouNote.trim());
  lines.push('', i(`Powered by ${RECEIPT_BRAND_URL}`));

  return lines.join('\n');
}
