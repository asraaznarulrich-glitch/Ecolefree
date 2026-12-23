/**
 * Tests automatisés École Free International
 * Couvre : unités mineures ISO 4217, E.164, multi-langues, abonnements et calculs de tableau de bord.
 * Exécution : npm test
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatMinorCurrency,
  minorToMajorInput,
  parseMajorToMinor,
  sumMinor,
} from '../shared/i18n/currencies.ts';
import { getTranslations } from '../shared/i18n/index.ts';
import { getAdaptersForCountry } from './paymentAdapters.ts';
import {
  buildReminderMessage,
  computeDashboardKPIs,
  computeEffectiveSubscriptionStatus,
  computeNetFee,
  computeStudentFinancials,
  formatReceiptNumber,
  formatWhatsAppE164,
  formatWhatsAppPhone,
  needsOverpaymentConfirmation,
  normalizeChadPhone,
  normalizeE164Phone,
} from './calculations.ts';

describe('Règles financières École Free (XAF historique + International ISO 4217)', () => {
  const baseInstallments = [
    { id: 1, number: 1, label: 'Tranche 1', amountXaf: 60000, dueDate: '2026-10-15' },
    { id: 2, number: 2, label: 'Tranche 2', amountXaf: 50000, dueDate: '2026-12-15' },
    { id: 3, number: 3, label: 'Tranche 3', amountXaf: 40000, dueDate: '2027-02-15' },
  ];

  it('calcule correctement le net à payer avec une bourse ou remise', () => {
    assert.equal(computeNetFee(150000, 25000), 125000);
    assert.equal(computeNetFee(100000, 150000), 0);
    assert.equal(computeNetFee(150000, 0), 150000);
  });

  it('détecte un élève en retard dès qu’une tranche échue n’est pas soldée', () => {
    const summary = computeStudentFinancials(
      {
        id: 1,
        classId: 10,
        annualFeeXaf: 150000,
        discountXaf: 0,
        status: 'active',
        parentPhone: '+23566223344',
        parentName: 'M. Moussa',
        installments: baseInstallments,
        payments: [
          { id: 1, studentId: 1, installmentId: 1, amountXaf: 60000, paidAt: '2026-10-10', method: 'cash', status: 'valid' },
          { id: 2, studentId: 1, installmentId: 2, amountXaf: 20000, paidAt: '2026-12-01', method: 'airtel_money', status: 'valid' },
        ],
      },
      '2026-12-23'
    );

    assert.equal(summary.totalPaidXaf, 80000);
    assert.equal(summary.remainingXaf, 70000);
    assert.equal(summary.isOverdue, true);
    assert.equal(summary.overdueInstallmentsCount, 1);
    assert.equal(summary.overdueAmountXaf, 30000);
    assert.equal(summary.paymentState, 'overdue');
  });

  it('exclut les paiements annulés du total encaissé', () => {
    const summary = computeStudentFinancials(
      {
        id: 2,
        classId: 10,
        annualFeeXaf: 150000,
        discountXaf: 0,
        status: 'active',
        parentPhone: '+23599112233',
        parentName: 'Mme Fatimé',
        installments: baseInstallments,
        payments: [
          { id: 1, studentId: 2, installmentId: 1, amountXaf: 60000, paidAt: '2026-10-05', method: 'moov_money', status: 'valid' },
          { id: 2, studentId: 2, installmentId: 2, amountXaf: 50000, paidAt: '2026-12-05', method: 'cash', status: 'cancelled' },
        ],
      },
      '2026-12-23'
    );
    assert.equal(summary.totalPaidXaf, 60000);
    assert.equal(summary.remainingXaf, 90000);
  });

  it('garantit une précision exacte en unités mineures (USD, EUR, GBP) sans erreur flottante', () => {
    // Classique bug JS : 0.1 + 0.2 = 0.30000000000000004
    const a = parseMajorToMinor('0.10', 'USD');
    const b = parseMajorToMinor('0.20', 'USD');
    assert.equal(a, 10);
    assert.equal(b, 20);
    assert.equal(sumMinor([a, b]), 30);
    assert.equal(minorToMajorInput(sumMinor([a, b]), 'USD'), '0.30');

    const eur = parseMajorToMinor('1250,50', 'EUR');
    assert.equal(eur, 125050);
    assert.equal(minorToMajorInput(eur, 'EUR'), '1250.50');

    const xaf = parseMajorToMinor('75000', 'XAF');
    assert.equal(xaf, 75000);
    assert.equal(minorToMajorInput(xaf, 'XAF'), '75000');

    const usdFormatted = formatMinorCurrency(125050, 'USD', 'en-US');
    assert.ok(usdFormatted.includes('1,250.50'));
  });

  it('calcule des totaux exacts en USD avec centimes sur le tableau de bord', () => {
    const s1 = computeStudentFinancials(
      {
        id: 1,
        classId: 1,
        annualFeeXaf: 100050, // $1,000.50
        discountXaf: 0,
        status: 'active',
        parentPhone: '+15551234567',
        parentName: 'Alice',
        installments: [{ id: 1, number: 1, amountXaf: 50025, dueDate: '2026-10-01' }],
        payments: [{ id: 1, studentId: 1, installmentId: 1, amountXaf: 100050, paidAt: '2026-09-20', method: 'card', status: 'valid' }],
      },
      '2026-12-23'
    );
    const s2 = computeStudentFinancials(
      {
        id: 2,
        classId: 1,
        annualFeeXaf: 100050,
        discountXaf: 20050, // net = $800.00
        status: 'active',
        parentPhone: '+15557654321',
        parentName: 'Bob',
        installments: [{ id: 2, number: 1, amountXaf: 50025, dueDate: '2026-10-01' }],
        payments: [{ id: 2, studentId: 2, installmentId: 2, amountXaf: 30000, paidAt: '2026-09-25', method: 'bank_transfer', status: 'valid' }],
      },
      '2026-12-23'
    );

    const kpis = computeDashboardKPIs([s1, s2]);
    assert.equal(kpis.totalExpectedXaf, 180050);
    assert.equal(kpis.totalCollectedXaf, 130050);
    assert.equal(kpis.totalRemainingXaf, 50000);
    assert.equal(kpis.paidStudentsCount, 1);
    assert.equal(kpis.overdueStudentsCount, 1);
  });

  it('normalise les numéros internationaux au format E.164', () => {
    assert.equal(normalizeE164Phone('66 22 33 44', '+235'), '+23566223344');
    assert.equal(normalizeE164Phone('06 12 34 56 78', '+33'), '+33612345678');
    assert.equal(normalizeE164Phone('+1 (555) 123-4567', '+1'), '+15551234567');
    assert.equal(normalizeE164Phone('002348012345678', '+234'), '+2348012345678');
    assert.equal(formatWhatsAppE164('06 12 34 56 78', '+33'), '33612345678');
    assert.equal(normalizeChadPhone('+235 66 22 33 44'), '66223344');
    assert.equal(formatWhatsAppPhone('66 22 33 44'), '23566223344');
    assert.equal(formatReceiptNumber(7, 42, '2026-12-23'), 'EF-2026-007-00042');
  });

  it('génère des relances multilingues (FR, EN, ES, AR, PT) et respecte les adaptateurs régionaux', () => {
    for (const loc of ['fr', 'en', 'es', 'ar', 'pt'] as const) {
      const tr = getTranslations(loc);
      const msg = buildReminderMessage(tr.reminders.defaultTemplate, {
        parent: 'Parent',
        eleve: 'Student',
        classe: 'Grade 6',
        ecole: 'Academy',
        reste: 25000,
        tranches: 'Term 1',
        currencyCode: loc === 'en' ? 'USD' : loc === 'es' ? 'EUR' : 'XAF',
        numberLocale: loc === 'en' ? 'en-US' : 'fr-FR',
      });
      assert.ok(msg.includes('Parent'));
      assert.ok(msg.includes('Student'));
    }

    const frAdapters = getAdaptersForCountry('FR');
    assert.ok(frAdapters.some((a) => a.key === 'stripe'));
    assert.ok(!frAdapters.some((a) => a.key === 'mpesa_daraja'));
    const keAdapters = getAdaptersForCountry('KE');
    assert.ok(keAdapters.some((a) => a.key === 'mpesa_daraja'));
  });

  it('gère le dépassement et le cycle d’abonnement', () => {
    assert.equal(needsOverpaymentConfirmation(50000, 60000, false), true);
    assert.equal(needsOverpaymentConfirmation(50000, 60000, true), false);
    assert.equal(computeEffectiveSubscriptionStatus('trial', '2026-12-30', '2026-12-23').status, 'trial');
    assert.equal(computeEffectiveSubscriptionStatus('active', '2026-12-20', '2026-12-23').status, 'readonly');
    assert.equal(computeEffectiveSubscriptionStatus('active', '2026-12-10', '2026-12-23').status, 'suspended');
  });
});
