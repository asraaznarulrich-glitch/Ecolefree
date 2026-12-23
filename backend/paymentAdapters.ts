/**
 * École Free International — Architecture modulaire des moyens de paiement & connecteurs.
 * IMPORTANT : Aucun prestataire en ligne (Stripe, PayPal, Flutterwave, Paystack, M-Pesa)
 * n'est prétendu actif tant que des clés réelles et un test de bout en bout ne sont pas configurés.
 */

export type PaymentMethodKey =
  | 'cash'
  | 'bank_transfer'
  | 'card'
  | 'wallet'
  | 'airtel_money'
  | 'moov_money'
  | 'orange_money'
  | 'mtn_momo'
  | 'wave'
  | 'mpesa'
  | 'other_local';

export type PaymentProviderKey =
  | 'manual'
  | 'stripe'
  | 'paypal'
  | 'flutterwave'
  | 'paystack'
  | 'mpesa_daraja';

export interface PaymentAdapterDescriptor {
  key: PaymentProviderKey;
  label: string;
  mode: 'manual' | 'online_gateway';
  supportedRegions: string[]; // 'GLOBAL' ou codes ISO pays
  supportedMethods: PaymentMethodKey[];
  envVarsRequired: string[];
  connected: boolean;
}

export const PAYMENT_METHOD_KEYS: PaymentMethodKey[] = [
  'cash',
  'bank_transfer',
  'card',
  'wallet',
  'airtel_money',
  'moov_money',
  'orange_money',
  'mtn_momo',
  'wave',
  'mpesa',
  'other_local',
];

export function isValidPaymentMethod(method: string): method is PaymentMethodKey {
  return PAYMENT_METHOD_KEYS.includes(method as PaymentMethodKey);
}

/**
 * Retourne l'état réel de connexion de chaque adaptateur à partir des variables serveur.
 * Par défaut en MVP/sans clés, seul 'manual' (saisie directe en caisse) est opérationnel.
 */
export function getPaymentAdapters(): PaymentAdapterDescriptor[] {
  return [
    {
      key: 'manual',
      label: 'Enregistrement direct par l’établissement',
      mode: 'manual',
      supportedRegions: ['GLOBAL'],
      supportedMethods: PAYMENT_METHOD_KEYS,
      envVarsRequired: [],
      connected: true,
    },
    {
      key: 'stripe',
      label: 'Stripe (cartes internationales)',
      mode: 'online_gateway',
      supportedRegions: ['US', 'CA', 'GB', 'FR', 'ES', 'PT', 'CH', 'BR', 'MX'],
      supportedMethods: ['card', 'wallet'],
      envVarsRequired: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
      connected: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
    },
    {
      key: 'paypal',
      label: 'PayPal',
      mode: 'online_gateway',
      supportedRegions: ['GLOBAL'],
      supportedMethods: ['wallet', 'card'],
      envVarsRequired: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
      connected: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET),
    },
    {
      key: 'flutterwave',
      label: 'Flutterwave (Mobile Money & cartes Afrique)',
      mode: 'online_gateway',
      supportedRegions: ['TD', 'CM', 'SN', 'CI', 'NG', 'GH', 'KE', 'ZA'],
      supportedMethods: ['card', 'airtel_money', 'moov_money', 'orange_money', 'mtn_momo', 'mpesa'],
      envVarsRequired: ['FLUTTERWAVE_SECRET_KEY'],
      connected: Boolean(process.env.FLUTTERWAVE_SECRET_KEY),
    },
    {
      key: 'paystack',
      label: 'Paystack (NG / GH / ZA / KE)',
      mode: 'online_gateway',
      supportedRegions: ['NG', 'GH', 'ZA', 'KE'],
      supportedMethods: ['card', 'bank_transfer', 'mtn_momo'],
      envVarsRequired: ['PAYSTACK_SECRET_KEY'],
      connected: Boolean(process.env.PAYSTACK_SECRET_KEY),
    },
    {
      key: 'mpesa_daraja',
      label: 'M-Pesa Daraja (Kenya)',
      mode: 'online_gateway',
      supportedRegions: ['KE'],
      supportedMethods: ['mpesa'],
      envVarsRequired: ['MPESA_CONSUMER_KEY', 'MPESA_CONSUMER_SECRET'],
      connected: Boolean(process.env.MPESA_CONSUMER_KEY && process.env.MPESA_CONSUMER_SECRET),
    },
  ];
}

export function getAdaptersForCountry(countryCode: string): PaymentAdapterDescriptor[] {
  const upper = (countryCode || 'TD').toUpperCase();
  return getPaymentAdapters().filter(
    (a) => a.supportedRegions.includes('GLOBAL') || a.supportedRegions.includes(upper)
  );
}
