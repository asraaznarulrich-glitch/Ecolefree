/**
 * École Free International — Règles métier et calculs financiers exacts en unités mineures.
 * Compatible toutes devises ISO 4217 (XAF, XOF, USD, EUR, GBP, CAD, CHF, NGN, GHS, KES, ZAR, etc.)
 * sans aucune erreur d'arrondi flottant.
 */
import { computeRatePercentMinor, formatMinorCurrency, sumMinor } from '../shared/i18n/currencies.ts';

export type PaymentMethod = string; // Méthode configurable par pays (ex. cash, card, bank_transfer, airtel_money, wave, mpesa...)
export type PaymentStatus = 'valid' | 'cancelled';
export type SubscriptionStatus = 'trial' | 'active' | 'readonly' | 'suspended';
export type StudentPaymentState = 'paid' | 'partial' | 'overdue' | 'unpaid';

export interface InstallmentRule {
  id: number;
  number: number;
  label?: string;
  amountXaf: number; // Alias d'unités mineures pour rétrocompatibilité
  dueDate: string;   // YYYY-MM-DD
}

export interface PaymentEntry {
  id: number;
  studentId: number;
  installmentId: number | null;
  amountXaf: number; // Alias d'unités mineures pour rétrocompatibilité
  paidAt: string;    // YYYY-MM-DD
  method: PaymentMethod;
  status: PaymentStatus;
}

export interface StudentFinancialInput {
  id: number;
  classId: number;
  annualFeeXaf: number; // Montant en unités mineures de la devise de l'établissement
  discountXaf: number;  // Remise en unités mineures
  status: 'active' | 'inactive';
  parentPhone: string;
  parentName: string;
  installments: InstallmentRule[];
  payments: PaymentEntry[];
}

export interface InstallmentStatus {
  id: number;
  number: number;
  label: string;
  amountDueXaf: number;
  allocatedXaf: number;
  remainingXaf: number;
  dueDate: string;
  isPaid: boolean;
  isOverdue: boolean;
}

export interface StudentFinancialSummary {
  studentId: number;
  grossFeeXaf: number;
  discountXaf: number;
  netFeeXaf: number;
  totalPaidXaf: number;
  remainingXaf: number;
  overpaidXaf: number;
  isOverdue: boolean;
  overdueAmountXaf: number;
  overdueInstallmentsCount: number;
  paymentState: StudentPaymentState;
  installmentStatuses: InstallmentStatus[];
}

export interface DashboardKPIs {
  totalExpectedXaf: number;
  totalCollectedXaf: number;
  totalRemainingXaf: number;
  collectionRatePercent: number;
  activeStudentsCount: number;
  paidStudentsCount: number;
  overdueStudentsCount: number;
  totalOverdueAmountXaf: number;
}

/**
 * Calcule le total net dû en unités mineures entières (jamais négatif).
 */
export function computeNetFee(annualFeeMinor: number, discountMinor: number): number {
  const gross = Math.max(0, Math.round(annualFeeMinor || 0));
  const discount = Math.max(0, Math.round(discountMinor || 0));
  return Math.max(0, gross - discount);
}

/**
 * Calcule la somme entière des paiements valides (les paiements annulés sont exclus).
 */
export function computeTotalValidPayments(payments: PaymentEntry[]): number {
  return sumMinor(
    payments.filter((p) => p.status === 'valid').map((p) => Math.max(0, Math.round(p.amountXaf || 0)))
  );
}

/**
 * Répartit les paiements valides sur l'échéancier de la classe (FIFO) en unités mineures entières.
 */
export function computeStudentFinancials(
  input: StudentFinancialInput,
  todayIso: string
): StudentFinancialSummary {
  const grossFeeXaf = Math.max(0, Math.round(input.annualFeeXaf || 0));
  const discountXaf = Math.min(grossFeeXaf, Math.max(0, Math.round(input.discountXaf || 0)));
  const netFeeXaf = computeNetFee(grossFeeXaf, discountXaf);
  const totalPaidXaf = computeTotalValidPayments(input.payments);
  const remainingXaf = Math.max(0, netFeeXaf - totalPaidXaf);
  const overpaidXaf = Math.max(0, totalPaidXaf - netFeeXaf);

  const sortedInstallments = [...input.installments].sort((a, b) => a.number - b.number);

  const adjustedAmounts = sortedInstallments.map((inst) => Math.max(0, Math.round(inst.amountXaf || 0)));
  const scheduledTotal = sumMinor(adjustedAmounts);
  const unscheduledPortion = Math.max(0, grossFeeXaf - scheduledTotal);
  let remainingDiscount = Math.max(0, discountXaf - unscheduledPortion);
  for (let i = adjustedAmounts.length - 1; i >= 0 && remainingDiscount > 0; i--) {
    const deduct = Math.min(adjustedAmounts[i], remainingDiscount);
    adjustedAmounts[i] -= deduct;
    remainingDiscount -= deduct;
  }

  let pool = totalPaidXaf;
  let overdueAmountXaf = 0;
  let overdueInstallmentsCount = 0;

  const installmentStatuses: InstallmentStatus[] = sortedInstallments.map((inst, idx) => {
    const dueAmount = adjustedAmounts[idx];
    const allocatedXaf = Math.min(dueAmount, pool);
    pool -= allocatedXaf;
    const instRemaining = Math.max(0, dueAmount - allocatedXaf);
    const isPaid = instRemaining === 0;
    const isOverdue = !isPaid && inst.dueDate < todayIso;

    if (isOverdue) {
      overdueAmountXaf = sumMinor([overdueAmountXaf, instRemaining]);
      overdueInstallmentsCount += 1;
    }

    return {
      id: inst.id,
      number: inst.number,
      label: inst.label?.trim() || `Tranche ${inst.number}`,
      amountDueXaf: dueAmount,
      allocatedXaf,
      remainingXaf: instRemaining,
      dueDate: inst.dueDate,
      isPaid,
      isOverdue,
    };
  });

  const isOverdue = input.status === 'active' && overdueInstallmentsCount > 0;

  let paymentState: StudentPaymentState;
  if (remainingXaf === 0 && netFeeXaf >= 0) {
    paymentState = 'paid';
  } else if (isOverdue) {
    paymentState = 'overdue';
  } else if (totalPaidXaf > 0) {
    paymentState = 'partial';
  } else {
    paymentState = 'unpaid';
  }

  return {
    studentId: input.id,
    grossFeeXaf,
    discountXaf,
    netFeeXaf,
    totalPaidXaf,
    remainingXaf,
    overpaidXaf,
    isOverdue,
    overdueAmountXaf,
    overdueInstallmentsCount,
    paymentState,
    installmentStatuses,
  };
}

export function computeDashboardKPIs(summaries: StudentFinancialSummary[]): DashboardKPIs {
  const totalExpectedXaf = sumMinor(summaries.map((r) => r.netFeeXaf));
  const totalCollectedXaf = sumMinor(summaries.map((r) => r.totalPaidXaf));
  const totalRemainingXaf = sumMinor(summaries.map((r) => r.remainingXaf));
  const collectionRatePercent = computeRatePercentMinor(totalCollectedXaf, totalExpectedXaf);
  const activeStudentsCount = summaries.length;
  const paidStudentsCount = summaries.filter((r) => r.remainingXaf === 0).length;
  const overdueStudentsCount = summaries.filter((r) => r.isOverdue).length;
  const totalOverdueAmountXaf = sumMinor(summaries.map((r) => r.overdueAmountXaf));

  return {
    totalExpectedXaf,
    totalCollectedXaf,
    totalRemainingXaf,
    collectionRatePercent,
    activeStudentsCount,
    paidStudentsCount,
    overdueStudentsCount,
    totalOverdueAmountXaf,
  };
}

/**
 * Normalise un numéro de téléphone au format international E.164 (sans espace).
 * Ex. "+33 6 12 34 56 78" -> "+33612345678", "66 22 33 44" avec dialCode "+235" -> "+23566223344".
 */
export function normalizeE164Phone(raw: string, defaultDialCode: string = '+235'): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D+/g, '');
  if (!digits) return '';

  if (digits.startsWith('00')) {
    return `+${digits.slice(2)}`;
  }
  if (hasPlus) {
    return `+${digits}`;
  }

  const cleanDial = (defaultDialCode || '+235').replace(/\D+/g, '') || '235';
  if (digits.startsWith(cleanDial) && digits.length >= cleanDial.length + 7) {
    return `+${digits}`;
  }
  // Enlève le '0' national initial courant en Europe/Afrique (ex. 06... FR -> +336...)
  const local = cleanDial !== '235' && cleanDial !== '225' && digits.startsWith('0') ? digits.slice(1) : digits;
  return `+${cleanDial}${local}`;
}

/**
 * Retourne les chiffres internationaux E.164 sans '+' pour les liens WhatsApp wa.me.
 */
export function formatWhatsAppE164(raw: string, defaultDialCode: string = '+235'): string {
  const e164 = normalizeE164Phone(raw, defaultDialCode);
  return e164.replace(/^\+/, '');
}

/**
 * Rétrocompatibilité avec les tests et appels existants centrés Tchad (+235).
 */
export function normalizeChadPhone(raw: string): string {
  const digits = (raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00235')) return digits.slice(5);
  if (digits.startsWith('235') && digits.length >= 11) return digits.slice(3);
  return digits;
}

export function formatWhatsAppPhone(raw: string, defaultDialCode: string = '+235'): string {
  return formatWhatsAppE164(raw, defaultDialCode);
}

/**
 * Génère un numéro de reçu unique international : EF-AAAA-ECOLE-00001
 */
export function formatReceiptNumber(schoolId: number, sequence: number, dateIso: string): string {
  const year = (dateIso || new Date().toISOString()).slice(0, 4);
  const schoolCode = String(schoolId).padStart(3, '0');
  const seqCode = String(sequence).padStart(5, '0');
  return `EF-${year}-${schoolCode}-${seqCode}`;
}

export function computeEffectiveSubscriptionStatus(
  storedStatus: SubscriptionStatus,
  endDateIso: string,
  todayIso: string
): { status: SubscriptionStatus; daysRemaining: number; graceDaysLeft: number } {
  const today = new Date(`${todayIso.slice(0, 10)}T00:00:00Z`).getTime();
  const end = new Date(`${endDateIso.slice(0, 10)}T00:00:00Z`).getTime();
  const diffDays = Math.floor((end - today) / (1000 * 60 * 60 * 24));

  if (storedStatus === 'suspended') {
    return { status: 'suspended', daysRemaining: Math.min(0, diffDays), graceDaysLeft: 0 };
  }
  if (diffDays >= 0) {
    return {
      status: storedStatus === 'trial' ? 'trial' : 'active',
      daysRemaining: diffDays,
      graceDaysLeft: 7,
    };
  }
  const overdueDays = Math.abs(diffDays);
  if (overdueDays <= 7) {
    return {
      status: 'readonly',
      daysRemaining: diffDays,
      graceDaysLeft: 7 - overdueDays,
    };
  }
  return {
    status: 'suspended',
    daysRemaining: diffDays,
    graceDaysLeft: 0,
  };
}

export function needsOverpaymentConfirmation(
  remainingMinor: number,
  paymentAmountMinor: number,
  confirmed: boolean
): boolean {
  if (confirmed) return false;
  return paymentAmountMinor > remainingMinor;
}

/**
 * Remplit les variables du modèle de relance multilingue (WhatsApp / e-mail / SMS).
 * Si currencyCode est fourni, formate automatiquement selon ISO 4217 et la locale.
 */
export function buildReminderMessage(
  template: string,
  params: {
    parent: string;
    eleve: string;
    classe: string;
    ecole: string;
    reste: number;
    tranches: string;
    currencyCode?: string;
    numberLocale?: string;
  }
): string {
  const formattedAmount = params.currencyCode
    ? formatMinorCurrency(params.reste, params.currencyCode, params.numberLocale || 'fr-FR')
    : Math.round(params.reste).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  return template
    .replace(/\{\{parent\}\}/g, params.parent)
    .replace(/\{\{eleve\}\}/g, params.eleve)
    .replace(/\{\{classe\}\}/g, params.classe)
    .replace(/\{\{ecole\}\}/g, params.ecole)
    .replace(/\{\{reste\}\}/g, formattedAmount)
    .replace(/\{\{tranches\}\}/g, params.tranches);
}
