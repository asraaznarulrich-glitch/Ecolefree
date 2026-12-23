/**
 * École Free International — Devises ISO 4217 et arithmétique entière en unités mineures.
 * Aucun calcul financier n'utilise de nombres flottants imprécis.
 */

export interface CurrencySpec {
  code: string;
  name: string;
  symbol: string;
  exponent: number; // 0 pour XAF/XOF, 2 pour USD/EUR/GBP/etc.
}

export const CURRENCIES: Record<string, CurrencySpec> = {
  XAF: { code: 'XAF', name: 'Franc CFA (BEAC)', symbol: 'FCFA', exponent: 0 },
  XOF: { code: 'XOF', name: 'Franc CFA (BCEAO)', symbol: 'FCFA', exponent: 0 },
  USD: { code: 'USD', name: 'US Dollar', symbol: '$', exponent: 2 },
  EUR: { code: 'EUR', name: 'Euro', symbol: '€', exponent: 2 },
  GBP: { code: 'GBP', name: 'British Pound', symbol: '£', exponent: 2 },
  CAD: { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', exponent: 2 },
  CHF: { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', exponent: 2 },
  NGN: { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', exponent: 2 },
  GHS: { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', exponent: 2 },
  KES: { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', exponent: 2 },
  ZAR: { code: 'ZAR', name: 'South African Rand', symbol: 'R', exponent: 2 },
  MAD: { code: 'MAD', name: 'Moroccan Dirham', symbol: 'DH', exponent: 2 },
  EGP: { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', exponent: 2 },
  BRL: { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', exponent: 2 },
  MXN: { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', exponent: 2 },
};

export const CURRENCY_LIST: CurrencySpec[] = Object.values(CURRENCIES);

export function getCurrencySpec(code: string | null | undefined): CurrencySpec {
  const upper = (code || 'XAF').trim().toUpperCase();
  return CURRENCIES[upper] || { code: upper, name: upper, symbol: upper, exponent: 2 };
}

/**
 * Convertit une saisie humaine (ex. "1250.50" ou "1250,50" en USD) en entier d'unités mineures (125050).
 * Utilise un découpage textuel strict afin d'éviter toute erreur de virgule flottante.
 */
export function parseMajorToMinor(raw: string | number, currencyCode: string): number {
  const { exponent } = getCurrencySpec(currencyCode);
  const str = String(raw ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!str) return 0;
  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const match = unsigned.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) return 0;

  const intPart = match[1];
  const fracPart = match[2] || '';
  if (exponent === 0) {
    const val = Number.parseInt(intPart, 10);
    return negative ? -val : val;
  }

  const paddedFrac = (fracPart + '0'.repeat(exponent)).slice(0, exponent);
  const combined = BigInt(intPart) * BigInt(10 ** exponent) + BigInt(paddedFrac || '0');
  const asNum = Number(combined);
  return negative ? -asNum : asNum;
}

/**
 * Convertit un entier en unités mineures vers la chaîne éditable (ex. 125050 USD -> "1250.50").
 */
export function minorToMajorInput(minor: number, currencyCode: string): string {
  const { exponent } = getCurrencySpec(currencyCode);
  const safe = Math.round(minor || 0);
  if (exponent === 0) return String(safe);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const factor = 10 ** exponent;
  const whole = Math.floor(abs / factor);
  const frac = String(abs % factor).padStart(exponent, '0');
  return `${sign}${whole}.${frac}`;
}

/**
 * Formate un montant stocké en unités mineures selon la devise ISO 4217 et la locale.
 */
export function formatMinorCurrency(
  amountMinor: number | null | undefined,
  currencyCode: string = 'XAF',
  numberLocale: string = 'fr-FR'
): string {
  const spec = getCurrencySpec(currencyCode);
  const safe = Math.round(amountMinor || 0);
  const factor = 10 ** spec.exponent;
  const majorValue = safe / factor;

  try {
    return new Intl.NumberFormat(numberLocale || 'fr-FR', {
      style: 'currency',
      currency: spec.code,
      minimumFractionDigits: spec.exponent,
      maximumFractionDigits: spec.exponent,
    }).format(majorValue);
  } catch {
    const formatted = majorValue.toFixed(spec.exponent);
    return `${formatted} ${spec.code}`;
  }
}

/**
 * Addition entière sécurisée (évite toute dérive).
 */
export function sumMinor(values: number[]): number {
  let acc = 0n;
  for (const v of values) {
    acc += BigInt(Math.round(v || 0));
  }
  return Number(acc);
}

/**
 * Pourcentage de recouvrement arrondi à 0.1%, calculé en entiers.
 */
export function computeRatePercentMinor(collectedMinor: number, expectedMinor: number): number {
  if (expectedMinor <= 0) return 0;
  const capped = Math.min(Math.max(0, Math.round(collectedMinor)), Math.round(expectedMinor));
  const tenths = (BigInt(capped) * 1000n) / BigInt(Math.round(expectedMinor));
  return Number(tenths) / 10;
}
