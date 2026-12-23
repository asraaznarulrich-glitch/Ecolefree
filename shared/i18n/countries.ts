/**
 * École Free International — Catalogue multi-pays, formats régionaux et méthodes locales.
 */

export type LocaleCode = 'fr' | 'en' | 'es' | 'ar' | 'pt';

export type InstitutionType =
  | 'preschool'
  | 'primary'
  | 'middle_school'
  | 'high_school'
  | 'university'
  | 'institute'
  | 'training_center';

export type InstitutionSector = 'private' | 'public';

export type BillingPeriodType = 'annual' | 'semester' | 'trimester' | 'monthly' | 'custom';

export interface CountrySpec {
  code: string; // ISO 3166-1 alpha-2
  name: Record<LocaleCode, string>;
  dialCode: string;
  defaultCurrency: string; // ISO 4217
  defaultLocale: LocaleCode;
  defaultTimezone: string;
  defaultDateFormat: string;
  defaultNumberFormat: string;
  suggestedMethods: string[];
}

export const COUNTRIES: CountrySpec[] = [
  {
    code: 'TD',
    name: { fr: 'Tchad', en: 'Chad', es: 'Chad', ar: 'تشاد', pt: 'Chade' },
    dialCode: '+235',
    defaultCurrency: 'XAF',
    defaultLocale: 'fr',
    defaultTimezone: 'Africa/Ndjamena',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'fr-FR',
    suggestedMethods: ['cash', 'airtel_money', 'moov_money', 'bank_transfer'],
  },
  {
    code: 'CM',
    name: { fr: 'Cameroun', en: 'Cameroon', es: 'Camerún', ar: 'الكاميرون', pt: 'Camarões' },
    dialCode: '+237',
    defaultCurrency: 'XAF',
    defaultLocale: 'fr',
    defaultTimezone: 'Africa/Douala',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'fr-FR',
    suggestedMethods: ['cash', 'mtn_momo', 'orange_money', 'bank_transfer'],
  },
  {
    code: 'SN',
    name: { fr: 'Sénégal', en: 'Senegal', es: 'Senegal', ar: 'السنغال', pt: 'Senegal' },
    dialCode: '+221',
    defaultCurrency: 'XOF',
    defaultLocale: 'fr',
    defaultTimezone: 'Africa/Dakar',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'fr-FR',
    suggestedMethods: ['cash', 'wave', 'orange_money', 'bank_transfer'],
  },
  {
    code: 'CI',
    name: { fr: 'Côte d’Ivoire', en: 'Ivory Coast', es: 'Costa de Marfil', ar: 'ساحل العاج', pt: 'Costa do Marfim' },
    dialCode: '+225',
    defaultCurrency: 'XOF',
    defaultLocale: 'fr',
    defaultTimezone: 'Africa/Abidjan',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'fr-FR',
    suggestedMethods: ['cash', 'wave', 'orange_money', 'mtn_momo', 'bank_transfer'],
  },
  {
    code: 'NG',
    name: { fr: 'Nigeria', en: 'Nigeria', es: 'Nigeria', ar: 'نيجيريا', pt: 'Nigéria' },
    dialCode: '+234',
    defaultCurrency: 'NGN',
    defaultLocale: 'en',
    defaultTimezone: 'Africa/Lagos',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'en-NG',
    suggestedMethods: ['cash', 'bank_transfer', 'card', 'wallet'],
  },
  {
    code: 'GH',
    name: { fr: 'Ghana', en: 'Ghana', es: 'Ghana', ar: 'غانا', pt: 'Gana' },
    dialCode: '+233',
    defaultCurrency: 'GHS',
    defaultLocale: 'en',
    defaultTimezone: 'Africa/Accra',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'en-GH',
    suggestedMethods: ['cash', 'mtn_momo', 'bank_transfer', 'card'],
  },
  {
    code: 'KE',
    name: { fr: 'Kenya', en: 'Kenya', es: 'Kenia', ar: 'كينيا', pt: 'Quênia' },
    dialCode: '+254',
    defaultCurrency: 'KES',
    defaultLocale: 'en',
    defaultTimezone: 'Africa/Nairobi',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'en-KE',
    suggestedMethods: ['cash', 'mpesa', 'bank_transfer', 'card'],
  },
  {
    code: 'ZA',
    name: { fr: 'Afrique du Sud', en: 'South Africa', es: 'Sudáfrica', ar: 'جنوب أفريقيا', pt: 'África do Sul' },
    dialCode: '+27',
    defaultCurrency: 'ZAR',
    defaultLocale: 'en',
    defaultTimezone: 'Africa/Johannesburg',
    defaultDateFormat: 'YYYY-MM-DD',
    defaultNumberFormat: 'en-ZA',
    suggestedMethods: ['cash', 'bank_transfer', 'card', 'wallet'],
  },
  {
    code: 'MA',
    name: { fr: 'Maroc', en: 'Morocco', es: 'Marruecos', ar: 'المغرب', pt: 'Marrocos' },
    dialCode: '+212',
    defaultCurrency: 'MAD',
    defaultLocale: 'ar',
    defaultTimezone: 'Africa/Casablanca',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'fr-MA',
    suggestedMethods: ['cash', 'bank_transfer', 'card', 'wallet'],
  },
  {
    code: 'EG',
    name: { fr: 'Égypte', en: 'Egypt', es: 'Egipto', ar: 'مصر', pt: 'Egito' },
    dialCode: '+20',
    defaultCurrency: 'EGP',
    defaultLocale: 'ar',
    defaultTimezone: 'Africa/Cairo',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'ar-EG',
    suggestedMethods: ['cash', 'bank_transfer', 'wallet', 'card'],
  },
  {
    code: 'FR',
    name: { fr: 'France', en: 'France', es: 'Francia', ar: 'فرنسا', pt: 'França' },
    dialCode: '+33',
    defaultCurrency: 'EUR',
    defaultLocale: 'fr',
    defaultTimezone: 'Europe/Paris',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'fr-FR',
    suggestedMethods: ['bank_transfer', 'card', 'cash', 'wallet'],
  },
  {
    code: 'ES',
    name: { fr: 'Espagne', en: 'Spain', es: 'España', ar: 'إسبانيا', pt: 'Espanha' },
    dialCode: '+34',
    defaultCurrency: 'EUR',
    defaultLocale: 'es',
    defaultTimezone: 'Europe/Madrid',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'es-ES',
    suggestedMethods: ['bank_transfer', 'card', 'cash', 'wallet'],
  },
  {
    code: 'PT',
    name: { fr: 'Portugal', en: 'Portugal', es: 'Portugal', ar: 'البرتغال', pt: 'Portugal' },
    dialCode: '+351',
    defaultCurrency: 'EUR',
    defaultLocale: 'pt',
    defaultTimezone: 'Europe/Lisbon',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'pt-PT',
    suggestedMethods: ['bank_transfer', 'card', 'cash', 'wallet'],
  },
  {
    code: 'GB',
    name: { fr: 'Royaume-Uni', en: 'United Kingdom', es: 'Reino Unido', ar: 'المملكة المتحدة', pt: 'Reino Unido' },
    dialCode: '+44',
    defaultCurrency: 'GBP',
    defaultLocale: 'en',
    defaultTimezone: 'Europe/London',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'en-GB',
    suggestedMethods: ['bank_transfer', 'card', 'cash', 'wallet'],
  },
  {
    code: 'US',
    name: { fr: 'États-Unis', en: 'United States', es: 'Estados Unidos', ar: 'الولايات المتحدة', pt: 'Estados Unidos' },
    dialCode: '+1',
    defaultCurrency: 'USD',
    defaultLocale: 'en',
    defaultTimezone: 'America/New_York',
    defaultDateFormat: 'MM/DD/YYYY',
    defaultNumberFormat: 'en-US',
    suggestedMethods: ['card', 'bank_transfer', 'wallet', 'cash'],
  },
  {
    code: 'CA',
    name: { fr: 'Canada', en: 'Canada', es: 'Canadá', ar: 'كندا', pt: 'Canadá' },
    dialCode: '+1',
    defaultCurrency: 'CAD',
    defaultLocale: 'fr',
    defaultTimezone: 'America/Toronto',
    defaultDateFormat: 'YYYY-MM-DD',
    defaultNumberFormat: 'fr-CA',
    suggestedMethods: ['bank_transfer', 'card', 'cash', 'wallet'],
  },
  {
    code: 'CH',
    name: { fr: 'Suisse', en: 'Switzerland', es: 'Suiza', ar: 'سويسرا', pt: 'Suíça' },
    dialCode: '+41',
    defaultCurrency: 'CHF',
    defaultLocale: 'fr',
    defaultTimezone: 'Europe/Zurich',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'fr-CH',
    suggestedMethods: ['bank_transfer', 'card', 'cash', 'wallet'],
  },
  {
    code: 'BR',
    name: { fr: 'Brésil', en: 'Brazil', es: 'Brasil', ar: 'البرازيل', pt: 'Brasil' },
    dialCode: '+55',
    defaultCurrency: 'BRL',
    defaultLocale: 'pt',
    defaultTimezone: 'America/Sao_Paulo',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'pt-BR',
    suggestedMethods: ['bank_transfer', 'card', 'wallet', 'cash'],
  },
  {
    code: 'MX',
    name: { fr: 'Mexique', en: 'Mexico', es: 'México', ar: 'المكسيك', pt: 'México' },
    dialCode: '+52',
    defaultCurrency: 'MXN',
    defaultLocale: 'es',
    defaultTimezone: 'America/Mexico_City',
    defaultDateFormat: 'DD/MM/YYYY',
    defaultNumberFormat: 'es-MX',
    suggestedMethods: ['bank_transfer', 'card', 'cash', 'wallet'],
  },
];

export function getCountrySpec(code: string | null | undefined): CountrySpec {
  const upper = (code || 'TD').trim().toUpperCase();
  return COUNTRIES.find((c) => c.code === upper) || COUNTRIES[0];
}

export const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
export const NUMBER_FORMATS = ['fr-FR', 'en-US', 'en-GB', 'es-ES', 'pt-BR', 'ar-EG'] as const;

export const INSTITUTION_TYPES: InstitutionType[] = [
  'preschool',
  'primary',
  'middle_school',
  'high_school',
  'university',
  'institute',
  'training_center',
];

export const PERIOD_TYPES: BillingPeriodType[] = [
  'annual',
  'semester',
  'trimester',
  'monthly',
  'custom',
];

export function formatDateByPattern(iso: string | null | undefined, pattern: string = 'DD/MM/YYYY'): string {
  if (!iso) return '—';
  const clean = iso.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  if (pattern === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  if (pattern === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
  return `${d}/${m}/${y}`;
}
