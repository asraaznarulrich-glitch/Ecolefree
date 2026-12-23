import { formatDateByPattern } from '../../shared/i18n/countries.ts';
import { formatMinorCurrency } from '../../shared/i18n/currencies.ts';
import { getTranslations, type Translations } from '../../shared/i18n/index.ts';
import type { PaymentMethod, ReceiptPayload, StudentPaymentState, SubscriptionStatus } from '../types.ts';

export function formatMoney(
  amountMinor: number | null | undefined,
  currencyCode: string = 'XAF',
  numberFormat: string = 'fr-FR'
): string {
  return formatMinorCurrency(amountMinor, currencyCode, numberFormat);
}

/** Rétrocompatibilité pour les appels existants sans devise explicite */
export function formatXaf(amount: number | null | undefined): string {
  return formatMinorCurrency(amount, 'XAF', 'fr-FR');
}

export function formatDateFr(iso: string | null | undefined, pattern: string = 'DD/MM/YYYY'): string {
  return formatDateByPattern(iso, pattern);
}

export function formatDateTimeFr(iso: string | null | undefined, locale: string = 'fr-FR'): string {
  if (!iso) return '—';
  const normalized = iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function methodLabel(method: PaymentMethod, t?: Translations): string {
  const tr = t || getTranslations('fr');
  const map = tr.paymentMethods as Record<string, string>;
  return map[method] || method.replace(/_/g, ' ');
}

export function paymentStateLabel(state: StudentPaymentState, t?: Translations): string {
  const tr = t || getTranslations('fr');
  return tr.paymentStates[state] || state;
}

export function paymentStateColor(state: StudentPaymentState): string {
  switch (state) {
    case 'paid':
      return 'text-[#15803D]';
    case 'partial':
      return 'text-[#B45309]';
    case 'overdue':
      return 'text-[#B91C1C]';
    case 'unpaid':
      return 'text-[#4B615A]';
  }
}

export function subscriptionStatusLabel(status: SubscriptionStatus, t?: Translations): string {
  const tr = t || getTranslations('fr');
  return tr.subscriptionStatuses[status] || status;
}

export function subscriptionStatusColor(status: SubscriptionStatus): string {
  switch (status) {
    case 'trial':
      return 'text-[#0D5C46]';
    case 'active':
      return 'text-[#15803D]';
    case 'readonly':
      return 'text-[#B45309]';
    case 'suspended':
      return 'text-[#B91C1C]';
  }
}

/** Construit un lien WhatsApp international E.164 sécurisé. */
export function buildWhatsAppHref(rawPhone: string, message: string): string {
  const digits = (rawPhone || '').replace(/\D+/g, '');
  const encoded = encodeURIComponent(message);
  if (!digits) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${digits}?text=${encoded}`;
}

export function buildReceiptWhatsAppMessage(receipt: ReceiptPayload): string {
  const tr = getTranslations(receipt.locale || 'fr');
  const numLocale = receipt.numberFormat || 'fr-FR';
  const dateFmt = receipt.dateFormat || 'DD/MM/YYYY';
  return [
    `${tr.receipt.title} — ${receipt.schoolName}`,
    `${tr.receipt.number} ${receipt.receiptNumber}`,
    `${tr.receipt.date}: ${formatDateByPattern(receipt.paidAt, dateFmt)}`,
    `${tr.receipt.student}: ${receipt.studentName} (${receipt.className})`,
    `${tr.receipt.amountPaid}: ${formatMoney(receipt.amountXaf, receipt.currencyCode, numLocale)}`,
    `${tr.receipt.method}: ${methodLabel(receipt.method, tr)}`,
    `${tr.receipt.remainingAfter}: ${formatMoney(receipt.remainingAfterXaf, receipt.currencyCode, numLocale)}`,
    tr.receipt.thankYou,
  ].join('\n');
}
