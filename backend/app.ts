/**
 * École Free International — API REST Express multi-tenant, multi-pays, multi-devises.
 * Toutes les routes métier vérifient le jeton Bearer et filtrent strictement par req.auth.schoolId.
 */
import express from 'express';
import { z } from 'zod';
import {
  COUNTRIES,
  DATE_FORMATS,
  getCountrySpec,
  INSTITUTION_TYPES,
  NUMBER_FORMATS,
  PERIOD_TYPES,
  type BillingPeriodType,
  type InstitutionSector,
  type InstitutionType,
  type LocaleCode,
} from '../shared/i18n/countries.ts';
import { CURRENCY_LIST, getCurrencySpec } from '../shared/i18n/currencies.ts';
import { getTranslations, normalizeLocale, SUPPORTED_LOCALES } from '../shared/i18n/index.ts';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionToken,
  extractBearerToken,
  hashPassword,
  normalizeIdentifier,
  recordLoginFailure,
  requireAuth,
  requireRole,
  revokeSessionToken,
  verifyPassword,
  verifySecretConstantTime,
  type UserRole,
} from './auth.ts';
import { createFinanceRouter } from './financeRouter.ts';
import {
  buildReminderMessage,
  computeDashboardKPIs,
  computeEffectiveSubscriptionStatus,
  computeStudentFinancials,
  formatReceiptNumber,
  formatWhatsAppE164,
  needsOverpaymentConfirmation,
  normalizeE164Phone,
  type InstallmentRule,
  type PaymentEntry,
  type PaymentMethod,
  type SubscriptionStatus,
} from './calculations.ts';
import {
  getDb,
  getTodayIso,
  listDatabaseBackups,
  runDatabaseBackup,
  runInTransaction,
  writeAuditLog,
} from './db.ts';
import {
  getAdaptersForCountry,
  getPaymentAdapters,
  isValidPaymentMethod,
  PAYMENT_METHOD_KEYS,
} from './paymentAdapters.ts';

interface SchoolRow {
  id: number;
  name: string;
  country_code: string;
  region: string;
  city: string;
  neighborhood: string;
  address: string;
  dial_code: string;
  phone: string;
  logo_url: string;
  currency_code: string;
  currency_exponent: number;
  timezone: string;
  date_format: string;
  number_format: string;
  default_locale: string;
  institution_type: InstitutionType;
  sector: InstitutionSector;
  subscription_status: SubscriptionStatus;
  subscription_end_date: string;
  monthly_fee_xaf: number;
  monthly_fee_minor: number;
  reminder_template: string;
  receipt_sequence: number;
  created_at: string;
}

interface UserRow {
  id: number;
  school_id: number | null;
  full_name: string;
  identifier: string;
  password_hash: string;
  role: UserRole;
  preferred_locale: string;
  is_active: number;
  created_at: string;
}

interface ClassRow {
  id: number;
  school_id: number;
  academic_year_id: number;
  name: string;
  level: string;
  annual_fee_xaf: number;
  annual_fee_minor: number | null;
}

interface InstallmentRow {
  id: number;
  school_id: number;
  class_id: number;
  number: number;
  label: string;
  amount_xaf: number;
  amount_minor: number | null;
  due_date: string;
}

interface StudentRow {
  id: number;
  school_id: number;
  class_id: number;
  matricule: string;
  last_name: string;
  first_name: string;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  preferred_locale: string;
  discount_xaf: number;
  discount_minor: number | null;
  discount_reason: string;
  status: 'active' | 'inactive';
  is_anonymized: number;
  last_reminded_at: string | null;
  created_at: string;
}

interface PaymentRow {
  id: number;
  school_id: number;
  student_id: number;
  installment_id: number | null;
  receipt_number: string;
  amount_xaf: number;
  amount_minor: number | null;
  currency_code: string;
  fee_category: string;
  paid_at: string;
  method: PaymentMethod;
  provider_key: string;
  reference: string;
  note: string;
  created_by_user_id: number | null;
  created_by_name: string;
  client_temp_id: string | null;
  status: 'valid' | 'cancelled';
  cancel_reason: string;
  cancelled_at: string | null;
  created_at: string;
}

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function sanitizeImageDataUrl(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length <= 450000) {
    return trimmed;
  }
  if (/^https:\/\/[^\s<>"]+$/.test(trimmed) && trimmed.length <= 500) {
    return trimmed;
  }
  return '';
}

function serializeSchool(s: SchoolRow) {
  return {
    id: s.id,
    name: s.name,
    countryCode: s.country_code || 'TD',
    region: s.region || '',
    city: s.city,
    neighborhood: s.neighborhood || '',
    address: s.address || '',
    dialCode: s.dial_code || '+235',
    phone: s.phone,
    logoUrl: s.logo_url || '',
    currencyCode: s.currency_code || 'XAF',
    currencyExponent: s.currency_exponent ?? getCurrencySpec(s.currency_code || 'XAF').exponent,
    timezone: s.timezone || 'Africa/Ndjamena',
    dateFormat: s.date_format || 'DD/MM/YYYY',
    numberFormat: s.number_format || 'fr-FR',
    defaultLocale: normalizeLocale(s.default_locale),
    institutionType: s.institution_type || 'middle_school',
    sector: s.sector || 'private',
    reminderTemplate: s.reminder_template,
  };
}

function getSchoolContext(schoolId: number) {
  const db = getDb();
  const school = db.prepare('SELECT * FROM schools WHERE id = ?').get(schoolId) as SchoolRow | undefined;
  if (!school) return null;

  const sub = computeEffectiveSubscriptionStatus(
    school.subscription_status,
    school.subscription_end_date,
    getTodayIso()
  );
  const activeYear = db
    .prepare(
      'SELECT id, label, period_type, start_date, end_date, is_active FROM academic_years WHERE school_id = ? AND is_active = 1 LIMIT 1'
    )
    .get(schoolId) as
    | { id: number; label: string; period_type: BillingPeriodType; start_date: string; end_date: string; is_active: number }
    | undefined;

  return {
    school,
    subscription: {
      status: sub.status,
      storedStatus: school.subscription_status,
      endDate: school.subscription_end_date,
      daysRemaining: sub.daysRemaining,
      graceDaysLeft: sub.graceDaysLeft,
      monthlyFeeXaf: school.monthly_fee_minor ?? school.monthly_fee_xaf,
      monthlyFeeMinor: school.monthly_fee_minor ?? school.monthly_fee_xaf,
      currencyCode: school.currency_code || 'XAF',
    },
    activeYear: activeYear
      ? {
          id: activeYear.id,
          label: activeYear.label,
          periodType: activeYear.period_type || 'annual',
          startDate: activeYear.start_date,
          endDate: activeYear.end_date,
          isActive: Boolean(activeYear.is_active),
        }
      : null,
  };
}

function ensureSchoolWritable(schoolId: number, res: express.Response): boolean {
  const ctx = getSchoolContext(schoolId);
  if (!ctx) {
    res.status(404).json({ error: 'Institution not found.' });
    return false;
  }
  if (ctx.subscription.status === 'suspended') {
    res.status(403).json({
      error: 'Account suspended after subscription expiration. Your data remains safe. Please renew.',
      code: 'SUBSCRIPTION_SUSPENDED',
    });
    return false;
  }
  if (ctx.subscription.status === 'readonly') {
    res.status(402).json({
      error: `Subscription expired: read-only access (${ctx.subscription.graceDaysLeft} day(s) remaining before suspension).`,
    });
    return false;
  }
  return true;
}

function loadSchoolStudentSnapshots(schoolId: number, activeYearId?: number | null) {
  const db = getDb();
  const todayIso = getTodayIso();
  const school = db.prepare('SELECT dial_code, currency_code, default_locale, number_format FROM schools WHERE id = ?').get(schoolId) as
    | { dial_code: string; currency_code: string; default_locale: string; number_format: string }
    | undefined;
  const dialCode = school?.dial_code || '+235';
  const currencyCode = school?.currency_code || 'XAF';

  const classes = (
    activeYearId
      ? db.prepare('SELECT * FROM classes WHERE school_id = ? AND academic_year_id = ? ORDER BY name ASC').all(schoolId, activeYearId)
      : db.prepare('SELECT * FROM classes WHERE school_id = ? ORDER BY name ASC').all(schoolId)
  ) as unknown as ClassRow[];

  const classMap = new Map<number, ClassRow>();
  classes.forEach((c) => classMap.set(c.id, c));

  const installments = db
    .prepare('SELECT * FROM installments WHERE school_id = ? ORDER BY class_id ASC, number ASC')
    .all(schoolId) as unknown as InstallmentRow[];

  const instByClass = new Map<number, InstallmentRule[]>();
  for (const inst of installments) {
    const arr = instByClass.get(inst.class_id) || [];
    arr.push({
      id: inst.id,
      number: inst.number,
      label: inst.label,
      amountXaf: inst.amount_minor ?? inst.amount_xaf,
      dueDate: inst.due_date,
    });
    instByClass.set(inst.class_id, arr);
  }

  const allStudents = db
    .prepare('SELECT * FROM students WHERE school_id = ? ORDER BY last_name ASC, first_name ASC')
    .all(schoolId) as unknown as StudentRow[];

  const students = allStudents.filter((s) => classMap.has(s.class_id));

  const allPayments = db
    .prepare('SELECT * FROM payments WHERE school_id = ? ORDER BY paid_at DESC, id DESC')
    .all(schoolId) as unknown as PaymentRow[];

  const paymentsByStudent = new Map<number, PaymentEntry[]>();
  for (const p of allPayments) {
    const arr = paymentsByStudent.get(p.student_id) || [];
    arr.push({
      id: p.id,
      studentId: p.student_id,
      installmentId: p.installment_id,
      amountXaf: p.amount_minor ?? p.amount_xaf,
      paidAt: p.paid_at,
      method: p.method,
      status: p.status,
    });
    paymentsByStudent.set(p.student_id, arr);
  }

  const siblingCountMap = new Map<string, number>();
  const siblingRemainingMap = new Map<string, number>();

  const enriched = students.map((s) => {
    const cls = classMap.get(s.class_id)!;
    const classInst = instByClass.get(cls.id) || [];
    const stuPay = paymentsByStudent.get(s.id) || [];
    const summary = computeStudentFinancials(
      {
        id: s.id,
        classId: cls.id,
        annualFeeXaf: cls.annual_fee_minor ?? cls.annual_fee_xaf,
        discountXaf: s.discount_minor ?? s.discount_xaf,
        status: s.status,
        parentPhone: s.parent_phone,
        parentName: s.parent_name,
        installments: classInst,
        payments: stuPay,
      },
      todayIso
    );

    const normalizedE164 = normalizeE164Phone(s.parent_phone, dialCode);
    if (s.status === 'active' && normalizedE164) {
      siblingCountMap.set(normalizedE164, (siblingCountMap.get(normalizedE164) || 0) + 1);
      siblingRemainingMap.set(
        normalizedE164,
        (siblingRemainingMap.get(normalizedE164) || 0) + summary.remainingXaf
      );
    }

    return { student: s, classRow: cls, normalizedE164, summary };
  });

  const rows = enriched.map(({ student: s, classRow: cls, normalizedE164, summary }) => ({
    id: s.id,
    classId: s.class_id,
    className: cls.name,
    classLevel: cls.level,
    matricule: s.matricule,
    lastName: s.last_name,
    firstName: s.first_name,
    fullName: `${s.last_name} ${s.first_name}`.trim(),
    parentName: s.parent_name,
    parentPhone: s.parent_phone,
    parentEmail: s.parent_email || '',
    preferredLocale: s.preferred_locale || '',
    normalizedParentPhone: normalizedE164,
    whatsappPhone: formatWhatsAppE164(s.parent_phone, dialCode),
    discountXaf: s.discount_minor ?? s.discount_xaf,
    discountReason: s.discount_reason,
    status: s.status,
    isAnonymized: Boolean(s.is_anonymized),
    lastRemindedAt: s.last_reminded_at,
    siblingCount: normalizedE164 ? siblingCountMap.get(normalizedE164) || 1 : 1,
    familyRemainingXaf: normalizedE164 ? siblingRemainingMap.get(normalizedE164) || summary.remainingXaf : summary.remainingXaf,
    currencyCode,
    financials: summary,
  }));

  return { classes, instByClass, allPayments, rows, currencyCode, dialCode };
}

function generateMatricule(db: ReturnType<typeof getDb>, schoolId: number, yearLabel: string): string {
  const yearPart = yearLabel.slice(0, 4) || new Date().getFullYear().toString();
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM students WHERE school_id = ?').get(schoolId) as { cnt: number };
  let seq = (countRow?.cnt || 0) + 1;
  while (seq < 100000) {
    const candidate = `${yearPart}-${String(seq).padStart(4, '0')}`;
    const existing = db.prepare('SELECT id FROM students WHERE school_id = ? AND matricule = ?').get(schoolId, candidate);
    if (!existing) return candidate;
    seq += 1;
  }
  return `${yearPart}-${Date.now().toString().slice(-5)}`;
}

function createPresetClasses(
  db: ReturnType<typeof getDb>,
  schoolId: number,
  yearId: number,
  currencyCode: string,
  institutionType: InstitutionType
): void {
  const spec = getCurrencySpec(currencyCode);
  const factor = 10 ** spec.exponent;
  // Montants de départ réalistes selon la devise (entièrement modifiables par la direction)
  const baseUnit =
    currencyCode === 'XAF' || currencyCode === 'XOF'
      ? 100000
      : currencyCode === 'NGN'
        ? 150000 * factor
        : currencyCode === 'KES'
          ? 25000 * factor
          : 1200 * factor;

  const isHigherEd = institutionType === 'university' || institutionType === 'institute' || institutionType === 'training_center';
  const presets = isHigherEd
    ? [
        { name: 'Year 1 / L1', level: 'Licence', fee: baseUnit },
        { name: 'Year 2 / L2', level: 'Licence', fee: Math.round(baseUnit * 1.1) },
        { name: 'Program A', level: 'Certificate', fee: Math.round(baseUnit * 0.8) },
        { name: 'Program B', level: 'Diploma', fee: Math.round(baseUnit * 1.2) },
      ]
    : [
        { name: 'CP1 / Grade 1', level: 'Primary', fee: Math.round(baseUnit * 0.75) },
        { name: 'CM2 / Grade 5', level: 'Primary', fee: Math.round(baseUnit * 0.9) },
        { name: '6e A / Grade 6', level: 'Middle', fee: baseUnit },
        { name: '3e A / Grade 9', level: 'Middle', fee: Math.round(baseUnit * 1.25) },
      ];

  const yearStart = Number.parseInt(getTodayIso().slice(0, 4), 10);
  const due1 = `${yearStart}-10-15`;
  const due2 = `${yearStart}-12-15`;
  const due3 = `${yearStart + 1}-02-15`;

  const insertClass = db.prepare(
    'INSERT INTO classes (school_id, academic_year_id, name, level, annual_fee_xaf, annual_fee_minor) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const insertInst = db.prepare(
    'INSERT INTO installments (school_id, class_id, number, label, amount_xaf, amount_minor, due_date) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );

  for (const p of presets) {
    const res = insertClass.run(schoolId, yearId, p.name, p.level, p.fee, p.fee);
    const classId = Number(res.lastInsertRowid);
    const t1 = Math.round(p.fee * 0.4);
    const t2 = Math.round(p.fee * 0.35);
    const t3 = p.fee - t1 - t2;
    insertInst.run(schoolId, classId, 1, 'Tranche 1', t1, t1, due1);
    insertInst.run(schoolId, classId, 2, 'Tranche 2', t2, t2, due2);
    insertInst.run(schoolId, classId, 3, 'Tranche 3', t3, t3, due3);
  }
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  getDb();

  // En-têtes de sécurité
  router.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Vérification CSRF d'origine sur les mutations
  router.use((req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
      if (origin && host) {
        try {
          if (new URL(origin).host !== host) {
            res.status(403).json({ error: 'Request origin not allowed.' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Invalid request origin.' });
          return;
        }
      }
    }
    next();
  });

  // Santé API & catalogue international public
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'ecole-free-international-api', date: getTodayIso() });
  });

  router.get('/meta/catalog', (_req, res) => {
    res.json({
      locales: SUPPORTED_LOCALES,
      countries: COUNTRIES,
      currencies: CURRENCY_LIST,
      institutionTypes: INSTITUTION_TYPES,
      periodTypes: PERIOD_TYPES,
      dateFormats: DATE_FORMATS,
      numberFormats: NUMBER_FORMATS,
      paymentMethods: PAYMENT_METHOD_KEYS,
      adapters: getPaymentAdapters(),
    });
  });

  // ---------------------------------------------------------------------------
  // AUTHENTIFICATION & INSCRIPTION MULTI-PAYS
  // ---------------------------------------------------------------------------
  router.get('/auth/admin-status', (_req, res) => {
    const db = getDb();
    const envConfigured = Boolean(process.env.SUPERADMIN_PASSWORD && process.env.SUPERADMIN_PASSWORD.length >= 6);
    const existing = db.prepare("SELECT id FROM users WHERE role = 'superadmin' LIMIT 1").get();
    res.json({
      envConfigured,
      hasAdmin: envConfigured || Boolean(existing),
      needsSetup: !envConfigured && !existing,
    });
  });

  router.post('/auth/admin-setup', (req, res) => {
    if (process.env.SUPERADMIN_PASSWORD && process.env.SUPERADMIN_PASSWORD.length >= 6) {
      res.status(403).json({ error: 'Admin account is already configured via server environment.' });
      return;
    }

    const schema = z.object({
      fullName: z.string().trim().min(2).max(100),
      identifier: z.string().trim().min(3).max(120),
      password: z.string().min(8).max(128),
      preferredLocale: z.enum(['fr', 'en', 'es', 'ar', 'pt']).optional().default('fr'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
      return;
    }

    const normalized = normalizeIdentifier(parsed.data.identifier);
    const db = getDb();
    let userId = 0;
    try {
      userId = runInTransaction(() => {
        if (db.prepare("SELECT id FROM users WHERE role = 'superadmin' LIMIT 1").get()) {
          throw new Error('ADMIN_EXISTS');
        }
        if (db.prepare('SELECT id FROM users WHERE identifier = ?').get(normalized)) {
          throw new Error('ID_EXISTS');
        }
        const info = db
          .prepare('INSERT INTO users (school_id, full_name, identifier, password_hash, role, preferred_locale) VALUES (NULL, ?, ?, ?, ?, ?)')
          .run(parsed.data.fullName, normalized, hashPassword(parsed.data.password), 'superadmin', parsed.data.preferredLocale);
        return Number(info.lastInsertRowid);
      });
    } catch (err) {
      const msg = (err as Error).message;
      res.status(409).json({
        error: msg === 'ID_EXISTS' ? 'Identifier already in use.' : 'Administrator already initialized.',
      });
      return;
    }
    writeAuditLog({
      schoolId: null,
      userId,
      userName: parsed.data.fullName,
      action: 'SUPERADMIN_INITIALIZED',
      entityType: 'user',
      entityId: userId,
      details: 'Platform administrator initialized.',
    });

    const token = createSessionToken({
      userId,
      schoolId: null,
      role: 'superadmin',
      fullName: parsed.data.fullName,
      identifier: normalized,
    });

    res.status(201).json({
      token,
      user: {
        id: userId,
        schoolId: null,
        fullName: parsed.data.fullName,
        identifier: normalized,
        role: 'superadmin',
        preferredLocale: parsed.data.preferredLocale,
      },
      school: null,
      subscription: null,
      activeYear: null,
    });
  });

  router.post('/auth/register-school', (req, res) => {
    const schema = z.object({
      schoolName: z.string().trim().min(2).max(140),
      countryCode: z.string().trim().length(2).optional().default('TD'),
      region: z.string().trim().max(100).optional().default(''),
      city: z.string().trim().min(1).max(80),
      neighborhood: z.string().trim().max(100).optional().default(''),
      address: z.string().trim().max(200).optional().default(''),
      dialCode: z.string().trim().max(10).optional(),
      currencyCode: z.string().trim().length(3).optional(),
      timezone: z.string().trim().max(64).optional(),
      dateFormat: z.string().trim().max(16).optional(),
      numberFormat: z.string().trim().max(16).optional(),
      defaultLocale: z.enum(['fr', 'en', 'es', 'ar', 'pt']).optional(),
      institutionType: z
        .enum(['preschool', 'primary', 'middle_school', 'high_school', 'university', 'institute', 'training_center'])
        .optional()
        .default('middle_school'),
      sector: z.enum(['private', 'public']).optional().default('private'),
      periodType: z.enum(['annual', 'semester', 'trimester', 'monthly', 'custom']).optional().default('annual'),
      schoolPhone: z.string().trim().min(6).max(32),
      logoUrl: z.string().optional().default(''),
      directorName: z.string().trim().min(2).max(120),
      identifier: z.string().trim().min(4).max(120),
      password: z.string().min(6).max(128),
      includePresetClasses: z.boolean().optional().default(true),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Incomplete information.' });
      return;
    }

    const db = getDb();
    const normalizedId = normalizeIdentifier(parsed.data.identifier);
    if (db.prepare('SELECT id FROM users WHERE identifier = ?').get(normalizedId)) {
      res.status(409).json({ error: 'An account already exists with this email or phone.' });
      return;
    }

    const country = getCountrySpec(parsed.data.countryCode);
    const currencyCode = (parsed.data.currencyCode || country.defaultCurrency).toUpperCase();
    const currencySpec = getCurrencySpec(currencyCode);
    const dialCode = parsed.data.dialCode || country.dialCode;
    const defaultLocale: LocaleCode = normalizeLocale(parsed.data.defaultLocale || country.defaultLocale);
    const timezone = parsed.data.timezone || country.defaultTimezone;
    const dateFormat = parsed.data.dateFormat || country.defaultDateFormat;
    const numberFormat = parsed.data.numberFormat || country.defaultNumberFormat;
    const defaultTemplate = getTranslations(defaultLocale).reminders.defaultTemplate;

    // Tarif mensuel adapté au marché/devise
    const matchingPlan = db
      .prepare(
        `SELECT monthly_price_minor FROM subscription_plans
         WHERE is_active = 1 AND (currency_code = ? OR country_code = ?)
         ORDER BY CASE WHEN country_code = ? THEN 0 ELSE 1 END LIMIT 1`
      )
      .get(currencyCode, country.code, country.code) as { monthly_price_minor: number } | undefined;
    const monthlyFeeMinor = matchingPlan?.monthly_price_minor ?? (currencySpec.exponent === 0 ? 10000 : 2900);

    const todayIso = getTodayIso();
    const trialEnd = addDaysIso(todayIso, 30);
    const currentYear = Number.parseInt(todayIso.slice(0, 4), 10);
    const currentMonth = Number.parseInt(todayIso.slice(5, 7), 10);
    const academicStartYear = currentMonth >= 8 ? currentYear : currentYear - 1;
    const yearLabel = `${academicStartYear}-${academicStartYear + 1}`;
    const safeLogo = sanitizeImageDataUrl(parsed.data.logoUrl);

    const created = runInTransaction(() => {
      const schoolRes = db
        .prepare(
          `INSERT INTO schools (
             name, country_code, region, city, neighborhood, address, dial_code, phone, logo_url,
             currency_code, currency_exponent, timezone, date_format, number_format, default_locale,
             institution_type, sector, subscription_status, subscription_end_date,
             monthly_fee_xaf, monthly_fee_minor, reminder_template
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'trial', ?, ?, ?, ?)`
        )
        .run(
          parsed.data.schoolName,
          country.code,
          parsed.data.region,
          parsed.data.city,
          parsed.data.neighborhood,
          parsed.data.address,
          dialCode,
          parsed.data.schoolPhone,
          safeLogo,
          currencySpec.code,
          currencySpec.exponent,
          timezone,
          dateFormat,
          numberFormat,
          defaultLocale,
          parsed.data.institutionType,
          parsed.data.sector,
          trialEnd,
          monthlyFeeMinor,
          monthlyFeeMinor,
          defaultTemplate
        );
      const schoolId = Number(schoolRes.lastInsertRowid);

      const userRes = db
        .prepare(
          'INSERT INTO users (school_id, full_name, identifier, password_hash, role, preferred_locale) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(schoolId, parsed.data.directorName, normalizedId, hashPassword(parsed.data.password), 'director', defaultLocale);
      const userId = Number(userRes.lastInsertRowid);

      const yearRes = db
        .prepare(
          'INSERT INTO academic_years (school_id, label, period_type, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?, 1)'
        )
        .run(schoolId, yearLabel, parsed.data.periodType, `${academicStartYear}-09-15`, `${academicStartYear + 1}-06-30`);
      const yearId = Number(yearRes.lastInsertRowid);

      // Configuration initiale des moyens de paiement suggérés pour le pays
      const insMethod = db.prepare(
        'INSERT OR IGNORE INTO payment_methods_config (school_id, method_key, provider_key, is_enabled) VALUES (?, ?, ?, 1)'
      );
      for (const mk of country.suggestedMethods) {
        insMethod.run(schoolId, mk, 'manual');
      }

      if (parsed.data.includePresetClasses) {
        createPresetClasses(db, schoolId, yearId, currencySpec.code, parsed.data.institutionType);
      }

      writeAuditLog({
        schoolId,
        userId,
        userName: parsed.data.directorName,
        action: 'SCHOOL_CREATED',
        entityType: 'school',
        entityId: schoolId,
        details: `Institution « ${parsed.data.schoolName} » (${country.code}, ${currencySpec.code}, ${defaultLocale}) created with 30-day trial.`,
      });

      return { schoolId, userId };
    });

    const ctx = getSchoolContext(created.schoolId)!;
    const token = createSessionToken({
      userId: created.userId,
      schoolId: created.schoolId,
      role: 'director',
      fullName: parsed.data.directorName,
      identifier: normalizedId,
    });

    res.status(201).json({
      token,
      user: {
        id: created.userId,
        schoolId: created.schoolId,
        fullName: parsed.data.directorName,
        identifier: normalizedId,
        role: 'director',
        preferredLocale: defaultLocale,
      },
      school: serializeSchool(ctx.school),
      subscription: ctx.subscription,
      activeYear: ctx.activeYear,
    });
  });

  router.post('/auth/login', (req, res) => {
    const schema = z.object({
      identifier: z.string().trim().min(3).max(120),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide identifier and password.' });
      return;
    }

    const normalizedId = normalizeIdentifier(parsed.data.identifier);
    const rateKey = `${req.ip || 'ip'}:${normalizedId}`;
    const limit = checkLoginRateLimit(rateKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many failed attempts. Retry in ${Math.ceil(limit.retryAfterSec / 60)} min.`,
      });
      return;
    }

    const db = getDb();
    const envAdminPwd = process.env.SUPERADMIN_PASSWORD;
    const envAdminEmail = (process.env.SUPERADMIN_EMAIL || 'admin@ecolefree.td').trim().toLowerCase();
    if (
      envAdminPwd &&
      envAdminPwd.length >= 6 &&
      normalizedId === envAdminEmail &&
      verifySecretConstantTime(parsed.data.password, envAdminPwd)
    ) {
      clearLoginFailures(rateKey);
      const token = createSessionToken({
        userId: -1,
        schoolId: null,
        role: 'superadmin',
        fullName: 'Administrateur École Free',
        identifier: envAdminEmail,
      });
      res.json({
        token,
        user: { id: -1, schoolId: null, fullName: 'Administrateur École Free', identifier: envAdminEmail, role: 'superadmin', preferredLocale: 'fr' },
        school: null,
        subscription: null,
        activeYear: null,
      });
      return;
    }

    const user = db.prepare('SELECT * FROM users WHERE identifier = ?').get(normalizedId) as UserRow | undefined;
    if (!user || !user.is_active || !verifyPassword(parsed.data.password, user.password_hash)) {
      recordLoginFailure(rateKey);
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    clearLoginFailures(rateKey);

    let schoolData = null;
    let subscription = null;
    let activeYear = null;
    if (user.school_id) {
      const ctx = getSchoolContext(user.school_id);
      if (ctx) {
        schoolData = serializeSchool(ctx.school);
        subscription = ctx.subscription;
        activeYear = ctx.activeYear;
      }
    }

    const token = createSessionToken({
      userId: user.id,
      schoolId: user.school_id,
      role: user.role,
      fullName: user.full_name,
      identifier: user.identifier,
    });

    res.json({
      token,
      user: {
        id: user.id,
        schoolId: user.school_id,
        fullName: user.full_name,
        identifier: user.identifier,
        role: user.role,
        preferredLocale: normalizeLocale(user.preferred_locale),
      },
      school: schoolData,
      subscription,
      activeYear,
    });
  });

  router.post('/auth/logout', (req, res) => {
    revokeSessionToken(extractBearerToken(req));
    res.json({ ok: true });
  });

  router.put('/auth/locale', requireAuth, (req, res) => {
    const schema = z.object({ locale: z.enum(['fr', 'en', 'es', 'ar', 'pt']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Unsupported language.' });
      return;
    }
    if (req.auth!.userId > 0) {
      getDb().prepare('UPDATE users SET preferred_locale = ? WHERE id = ?').run(parsed.data.locale, req.auth!.userId);
    }
    res.json({ ok: true, preferredLocale: parsed.data.locale });
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    const auth = req.auth!;
    const db = getDb();
    const userRow = auth.userId > 0 ? (db.prepare('SELECT preferred_locale FROM users WHERE id = ?').get(auth.userId) as { preferred_locale: string } | undefined) : undefined;
    const preferredLocale = normalizeLocale(userRow?.preferred_locale);

    if (auth.role === 'superadmin') {
      res.json({
        user: { id: auth.userId, schoolId: null, fullName: auth.fullName, identifier: auth.identifier, role: auth.role, preferredLocale },
        school: null,
        subscription: null,
        activeYear: null,
      });
      return;
    }
    if (!auth.schoolId) {
      res.status(403).json({ error: 'No institution linked.' });
      return;
    }
    const ctx = getSchoolContext(auth.schoolId);
    if (!ctx) {
      res.status(404).json({ error: 'Institution not found.' });
      return;
    }

    res.json({
      user: { id: auth.userId, schoolId: auth.schoolId, fullName: auth.fullName, identifier: auth.identifier, role: auth.role, preferredLocale },
      school: serializeSchool(ctx.school),
      subscription: ctx.subscription,
      activeYear: ctx.activeYear,
    });
  });

  // ---------------------------------------------------------------------------
  // GARDE : ÉTABLISSEMENT ISOLÉ & NON SUSPENDU
  // ---------------------------------------------------------------------------
  const requireSchoolAccess = [
    requireAuth,
    requireRole('director', 'secretary'),
    (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (!req.auth?.schoolId) {
        res.status(403).json({ error: 'Invalid institution scope.' });
        return;
      }
      const ctx = getSchoolContext(req.auth.schoolId);
      if (!ctx) {
        res.status(404).json({ error: 'Institution not found.' });
        return;
      }
      if (ctx.subscription.status === 'suspended' && !req.path.startsWith('/subscription')) {
        res.status(403).json({ error: 'Account suspended.', code: 'SUBSCRIPTION_SUSPENDED' });
        return;
      }
      next();
    },
  ];

  // ---------------------------------------------------------------------------
  // TABLEAU DE BORD
  // ---------------------------------------------------------------------------
  router.get('/dashboard', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const ctx = getSchoolContext(schoolId)!;
    const { classes, allPayments, rows, currencyCode } = loadSchoolStudentSnapshots(schoolId, ctx.activeYear?.id);
    const activeRows = rows.filter((r) => r.status === 'active');
    const kpis = computeDashboardKPIs(activeRows.map((r) => r.financials));

    const studentMap = new Map(rows.map((r) => [r.id, r]));
    const recentPayments = allPayments
      .filter((p) => p.status === 'valid' && studentMap.has(p.student_id))
      .slice(0, 8)
      .map((p) => {
        const st = studentMap.get(p.student_id)!;
        return {
          id: p.id,
          receiptNumber: p.receipt_number,
          studentId: p.student_id,
          studentName: st.fullName,
          className: st.className,
          amountXaf: p.amount_minor ?? p.amount_xaf,
          currencyCode: p.currency_code || currencyCode,
          paidAt: p.paid_at,
          method: p.method,
          createdByName: p.created_by_name,
        };
      });

    const methodTotals: Record<string, number> = {};
    for (const p of allPayments) {
      if (p.status === 'valid' && studentMap.has(p.student_id)) {
        methodTotals[p.method] = (methodTotals[p.method] || 0) + (p.amount_minor ?? p.amount_xaf);
      }
    }

    res.json({
      kpis,
      currencyCode,
      classesCount: classes.length,
      recentPayments,
      methodTotals,
      subscription: ctx.subscription,
      activeYear: ctx.activeYear,
      schoolName: ctx.school.name,
    });
  });

  // ---------------------------------------------------------------------------
  // CLASSES, TRANCHES & FRAIS ANNEXES / INSCRIPTION
  // ---------------------------------------------------------------------------
  router.get('/classes', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const ctx = getSchoolContext(schoolId)!;
    const { classes, instByClass, rows } = loadSchoolStudentSnapshots(schoolId, ctx.activeYear?.id);

    const data = classes.map((c) => {
      const classStudents = rows.filter((r) => r.classId === c.id && r.status === 'active');
      return {
        id: c.id,
        name: c.name,
        level: c.level,
        annualFeeXaf: c.annual_fee_minor ?? c.annual_fee_xaf,
        academicYearId: c.academic_year_id,
        studentCount: classStudents.length,
        totalExpectedXaf: classStudents.reduce((s, r) => s + r.financials.netFeeXaf, 0),
        totalCollectedXaf: classStudents.reduce((s, r) => s + r.financials.totalPaidXaf, 0),
        installments: instByClass.get(c.id) || [],
      };
    });

    res.json({ classes: data });
  });

  router.post('/classes', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const schema = z.object({
      name: z.string().trim().min(1).max(60),
      level: z.string().trim().min(1).max(60),
      annualFeeXaf: z.number().int().min(0).max(500000000),
      installments: z
        .array(
          z.object({
            number: z.number().int().min(1).max(24),
            label: z.string().trim().max(80).optional().default(''),
            amountXaf: z.number().int().min(0).max(500000000),
            dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          })
        )
        .optional()
        .default([]),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid class data.' });
      return;
    }

    const ctx = getSchoolContext(schoolId)!;
    if (!ctx.activeYear) {
      res.status(400).json({ error: 'No active academic period.' });
      return;
    }

    const db = getDb();
    const classId = runInTransaction(() => {
      const info = db
        .prepare('INSERT INTO classes (school_id, academic_year_id, name, level, annual_fee_xaf, annual_fee_minor) VALUES (?, ?, ?, ?, ?, ?)')
        .run(schoolId, ctx.activeYear!.id, parsed.data.name, parsed.data.level, parsed.data.annualFeeXaf, parsed.data.annualFeeXaf);
      const id = Number(info.lastInsertRowid);

      const instStmt = db.prepare(
        'INSERT INTO installments (school_id, class_id, number, label, amount_xaf, amount_minor, due_date) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      for (const inst of parsed.data.installments) {
        instStmt.run(schoolId, id, inst.number, inst.label || `Tranche ${inst.number}`, inst.amountXaf, inst.amountXaf, inst.dueDate);
      }

      writeAuditLog({
        schoolId,
        userId: req.auth!.userId,
        userName: req.auth!.fullName,
        action: 'CLASS_CREATED',
        entityType: 'class',
        entityId: id,
        details: `Class « ${parsed.data.name} » created.`,
      });
      return id;
    });

    res.status(201).json({ id: classId });
  });

  router.put('/classes/:id', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const classId = Number.parseInt(req.params.id, 10);
    const schema = z.object({
      name: z.string().trim().min(1).max(60),
      level: z.string().trim().min(1).max(60),
      annualFeeXaf: z.number().int().min(0).max(500000000),
      installments: z
        .array(
          z.object({
            number: z.number().int().min(1).max(24),
            label: z.string().trim().max(80).optional().default(''),
            amountXaf: z.number().int().min(0).max(500000000),
            dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          })
        )
        .optional()
        .default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(classId)) {
      res.status(400).json({ error: 'Invalid class update.' });
      return;
    }

    const db = getDb();
    if (!db.prepare('SELECT id FROM classes WHERE id = ? AND school_id = ?').get(classId, schoolId)) {
      res.status(404).json({ error: 'Class not found.' });
      return;
    }

    runInTransaction(() => {
      db.prepare('UPDATE classes SET name = ?, level = ?, annual_fee_xaf = ?, annual_fee_minor = ? WHERE id = ? AND school_id = ?').run(
        parsed.data.name,
        parsed.data.level,
        parsed.data.annualFeeXaf,
        parsed.data.annualFeeXaf,
        classId,
        schoolId
      );
      db.prepare('DELETE FROM installments WHERE class_id = ? AND school_id = ?').run(classId, schoolId);
      const instStmt = db.prepare(
        'INSERT INTO installments (school_id, class_id, number, label, amount_xaf, amount_minor, due_date) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      for (const inst of parsed.data.installments) {
        instStmt.run(schoolId, classId, inst.number, inst.label || `Tranche ${inst.number}`, inst.amountXaf, inst.amountXaf, inst.dueDate);
      }
      writeAuditLog({
        schoolId,
        userId: req.auth!.userId,
        userName: req.auth!.fullName,
        action: 'CLASS_UPDATED',
        entityType: 'class',
        entityId: classId,
        details: `Class « ${parsed.data.name} » updated.`,
      });
    });

    res.json({ ok: true });
  });

  router.delete('/classes/:id', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const classId = Number.parseInt(req.params.id, 10);
    const db = getDb();
    const cls = db.prepare('SELECT id, name FROM classes WHERE id = ? AND school_id = ?').get(classId, schoolId) as { id: number; name: string } | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Class not found.' });
      return;
    }
    const cnt = (db.prepare('SELECT COUNT(*) AS cnt FROM students WHERE class_id = ? AND school_id = ?').get(classId, schoolId) as { cnt: number }).cnt;
    if (cnt > 0) {
      res.status(409).json({ error: `Cannot delete class « ${cls.name} »: ${cnt} student(s) enrolled.` });
      return;
    }
    db.prepare('DELETE FROM classes WHERE id = ? AND school_id = ?').run(classId, schoolId);
    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'CLASS_DELETED', entityType: 'class', entityId: classId, details: `Class « ${cls.name} » deleted.` });
    res.json({ ok: true });
  });

  // Frais d'inscription et frais annexes
  router.get('/fees', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const db = getDb();
    const items = db
      .prepare('SELECT id, class_id, name, category, amount_minor, currency_code, due_date, is_mandatory FROM fee_items WHERE school_id = ? ORDER BY id DESC')
      .all(schoolId) as unknown as Array<{
      id: number;
      class_id: number | null;
      name: string;
      category: string;
      amount_minor: number;
      currency_code: string;
      due_date: string | null;
      is_mandatory: number;
    }>;
    res.json({
      fees: items.map((f) => ({
        id: f.id,
        classId: f.class_id,
        name: f.name,
        category: f.category,
        amountMinor: f.amount_minor,
        currencyCode: f.currency_code,
        dueDate: f.due_date,
        isMandatory: Boolean(f.is_mandatory),
      })),
    });
  });

  router.post('/fees', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const schema = z.object({
      classId: z.number().int().positive().nullable().optional().default(null),
      name: z.string().trim().min(2).max(120),
      category: z.enum(['tuition', 'registration', 'ancillary']),
      amountMinor: z.number().int().min(0).max(500000000),
      dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
      isMandatory: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid fee item.' });
      return;
    }
    const ctx = getSchoolContext(schoolId)!;
    const db = getDb();
    const info = db
      .prepare('INSERT INTO fee_items (school_id, class_id, name, category, amount_minor, currency_code, due_date, is_mandatory) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(schoolId, parsed.data.classId, parsed.data.name, parsed.data.category, parsed.data.amountMinor, ctx.school.currency_code, parsed.data.dueDate, parsed.data.isMandatory ? 1 : 0);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.delete('/fees/:id', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    getDb().prepare('DELETE FROM fee_items WHERE id = ? AND school_id = ?').run(Number.parseInt(req.params.id, 10), schoolId);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // ÉLÈVES, IMPORT EXCEL/CSV & ANONYMISATION RGPD
  // ---------------------------------------------------------------------------
  router.get('/students', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const ctx = getSchoolContext(schoolId)!;
    const { rows } = loadSchoolStudentSnapshots(schoolId, ctx.activeYear?.id);
    const search = String(req.query.search || '').trim().toLowerCase();
    const classIdFilter = req.query.classId ? Number.parseInt(String(req.query.classId), 10) : null;
    const statusFilter = String(req.query.status || '').trim();

    const filtered = rows.filter((r) => {
      if (classIdFilter && r.classId !== classIdFilter) return false;
      if (statusFilter === 'inactive') {
        if (r.status !== 'inactive') return false;
      } else if (statusFilter && statusFilter !== 'all') {
        if (r.status !== 'active' || r.financials.paymentState !== statusFilter) return false;
      }
      if (search) {
        const hay = `${r.lastName} ${r.firstName} ${r.matricule} ${r.parentName} ${r.parentPhone} ${r.parentEmail} ${r.className}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({ students: filtered, totalCount: rows.length });
  });

  router.get('/students/:id', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const studentId = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(studentId)) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }

    const ctx = getSchoolContext(schoolId)!;
    const { rows, allPayments } = loadSchoolStudentSnapshots(schoolId, null);
    const student = rows.find((r) => r.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    const payments = allPayments
      .filter((p) => p.student_id === studentId)
      .map((p) => ({
        id: p.id,
        receiptNumber: p.receipt_number,
        installmentId: p.installment_id,
        amountXaf: p.amount_minor ?? p.amount_xaf,
        currencyCode: p.currency_code || ctx.school.currency_code,
        feeCategory: p.fee_category || 'tuition',
        paidAt: p.paid_at,
        method: p.method,
        providerKey: p.provider_key || 'manual',
        reference: p.reference,
        note: p.note,
        createdByName: p.created_by_name,
        status: p.status,
        cancelReason: p.cancel_reason,
        cancelledAt: p.cancelled_at,
        createdAt: p.created_at,
      }));

    const siblings = student.normalizedParentPhone
      ? rows
          .filter((r) => r.id !== student.id && r.normalizedParentPhone === student.normalizedParentPhone)
          .map((s) => ({
            id: s.id,
            fullName: s.fullName,
            className: s.className,
            remainingXaf: s.financials.remainingXaf,
            isOverdue: s.financials.isOverdue,
          }))
      : [];

    res.json({ student, payments, siblings, school: serializeSchool(ctx.school) });
  });

  router.post('/students', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const schema = z.object({
      classId: z.number().int().positive(),
      matricule: z.string().trim().max(40).optional().default(''),
      lastName: z.string().trim().min(1).max(80),
      firstName: z.string().trim().min(1).max(80),
      parentName: z.string().trim().min(1).max(120),
      parentPhone: z.string().trim().min(6).max(32),
      parentEmail: z.string().trim().email().or(z.literal('')).optional().default(''),
      preferredLocale: z.enum(['', 'fr', 'en', 'es', 'ar', 'pt']).optional().default(''),
      discountXaf: z.number().int().min(0).max(500000000).optional().default(0),
      discountReason: z.string().trim().max(200).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student data.' });
      return;
    }

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    const cls = db.prepare('SELECT id, name FROM classes WHERE id = ? AND school_id = ?').get(parsed.data.classId, schoolId) as { id: number; name: string } | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Class not found.' });
      return;
    }

    const matricule = parsed.data.matricule || generateMatricule(db, schoolId, ctx.activeYear?.label || '2026');
    if (db.prepare('SELECT id FROM students WHERE school_id = ? AND matricule = ?').get(schoolId, matricule)) {
      res.status(409).json({ error: `Duplicate student ID: ${matricule}.` });
      return;
    }

    const normalizedPhone = normalizeE164Phone(parsed.data.parentPhone, ctx.school.dial_code) || parsed.data.parentPhone;
    const info = db
      .prepare(
        `INSERT INTO students (
           school_id, class_id, matricule, last_name, first_name, parent_name, parent_phone,
           parent_email, preferred_locale, discount_xaf, discount_minor, discount_reason
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        schoolId,
        parsed.data.classId,
        matricule,
        parsed.data.lastName,
        parsed.data.firstName,
        parsed.data.parentName,
        normalizedPhone,
        parsed.data.parentEmail,
        parsed.data.preferredLocale,
        parsed.data.discountXaf,
        parsed.data.discountXaf,
        parsed.data.discountReason
      );

    const id = Number(info.lastInsertRowid);
    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'STUDENT_CREATED', entityType: 'student', entityId: id, details: `Student « ${parsed.data.lastName} ${parsed.data.firstName} » enrolled in ${cls.name}.` });
    res.status(201).json({ id, matricule });
  });

  router.put('/students/:id', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const studentId = Number.parseInt(req.params.id, 10);

    const schema = z.object({
      classId: z.number().int().positive(),
      lastName: z.string().trim().min(1).max(80),
      firstName: z.string().trim().min(1).max(80),
      parentName: z.string().trim().min(1).max(120),
      parentPhone: z.string().trim().min(6).max(32),
      parentEmail: z.string().trim().email().or(z.literal('')).optional().default(''),
      preferredLocale: z.enum(['', 'fr', 'en', 'es', 'ar', 'pt']).optional().default(''),
      discountXaf: z.number().int().min(0).max(500000000).optional().default(0),
      discountReason: z.string().trim().max(200).optional().default(''),
      status: z.enum(['active', 'inactive']).optional().default('active'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(studentId)) {
      res.status(400).json({ error: parsed.error?.issues[0]?.message || 'Invalid input.' });
      return;
    }

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    const existing = db.prepare('SELECT id, discount_minor, discount_xaf FROM students WHERE id = ? AND school_id = ?').get(studentId, schoolId) as { id: number; discount_minor: number | null; discount_xaf: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    if (!db.prepare('SELECT id FROM classes WHERE id = ? AND school_id = ?').get(parsed.data.classId, schoolId)) {
      res.status(404).json({ error: 'Class not found.' });
      return;
    }
    if (parsed.data.discountXaf > 0 && !parsed.data.discountReason.trim()) {
      res.status(400).json({ error: 'Discount reason is required.' });
      return;
    }

    const normalizedPhone = normalizeE164Phone(parsed.data.parentPhone, ctx.school.dial_code) || parsed.data.parentPhone;
    db.prepare(
      `UPDATE students
       SET class_id = ?, last_name = ?, first_name = ?, parent_name = ?, parent_phone = ?,
           parent_email = ?, preferred_locale = ?, discount_xaf = ?, discount_minor = ?,
           discount_reason = ?, status = ?, updated_at = datetime('now')
       WHERE id = ? AND school_id = ?`
    ).run(
      parsed.data.classId,
      parsed.data.lastName,
      parsed.data.firstName,
      parsed.data.parentName,
      normalizedPhone,
      parsed.data.parentEmail,
      parsed.data.preferredLocale,
      parsed.data.discountXaf,
      parsed.data.discountXaf,
      parsed.data.discountReason,
      parsed.data.status,
      studentId,
      schoolId
    );

    const prevDisc = existing.discount_minor ?? existing.discount_xaf;
    const action = prevDisc !== parsed.data.discountXaf ? 'DISCOUNT_UPDATED' : 'STUDENT_UPDATED';
    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action, entityType: 'student', entityId: studentId, details: `Student #${studentId} updated (${action}).` });
    res.json({ ok: true });
  });

  // Anonymisation RGPD : retire l'identité personnelle tout en gardant l'intégrité comptable
  router.post('/students/:id/anonymize', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const studentId = Number.parseInt(req.params.id, 10);
    const db = getDb();
    const stu = db.prepare('SELECT id, matricule FROM students WHERE id = ? AND school_id = ?').get(studentId, schoolId) as { id: number; matricule: string } | undefined;
    if (!stu) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    db.prepare(
      `UPDATE students
       SET last_name = 'ANONYMIZED', first_name = ?, parent_name = 'REDACTED',
           parent_phone = '', parent_email = '', status = 'inactive',
           is_anonymized = 1, updated_at = datetime('now')
       WHERE id = ? AND school_id = ?`
    ).run(stu.matricule, studentId, schoolId);
    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'STUDENT_ANONYMIZED', entityType: 'student', entityId: studentId, details: `Personal data anonymized for record ${stu.matricule}.` });
    res.json({ ok: true });
  });

  // Import Excel/CSV en masse (avec normalisation E.164 automatique)
  router.post('/students/import', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const schema = z.object({
      rows: z
        .array(
          z.object({
            rowNumber: z.number().int().positive().optional(),
            lastName: z.string().optional().default(''),
            firstName: z.string().optional().default(''),
            className: z.string().optional().default(''),
            parentName: z.string().optional().default(''),
            parentPhone: z.string().optional().default(''),
            parentEmail: z.string().optional().default(''),
            preferredLocale: z.string().optional().default(''),
            matricule: z.string().optional().default(''),
          })
        )
        .min(1)
        .max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid import file.' });
      return;
    }

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    const classes = (
      ctx.activeYear
        ? db.prepare('SELECT id, name FROM classes WHERE school_id = ? AND academic_year_id = ?').all(schoolId, ctx.activeYear.id)
        : db.prepare('SELECT id, name FROM classes WHERE school_id = ?').all(schoolId)
    ) as unknown as Array<{ id: number; name: string }>;
    const classByName = new Map(classes.map((c) => [c.name.trim().toLowerCase(), c.id]));

    const existingMatricules = new Set(
      (db.prepare('SELECT matricule FROM students WHERE school_id = ?').all(schoolId) as unknown as Array<{ matricule: string }>).map((m) => m.matricule.toLowerCase())
    );

    const errors: Array<{ rowNumber: number; message: string }> = [];
    let importedCount = 0;

    const insertStmt = db.prepare(
      `INSERT INTO students (school_id, class_id, matricule, last_name, first_name, parent_name, parent_phone, parent_email, preferred_locale)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    runInTransaction(() => {
      parsed.data.rows.forEach((raw, idx) => {
        const lineNo = raw.rowNumber ?? idx + 2;
        const lastName = raw.lastName.trim();
        const firstName = raw.firstName.trim();
        const className = raw.className.trim();
        const parentName = raw.parentName.trim();
        const e164 = normalizeE164Phone(raw.parentPhone, ctx.school.dial_code);

        if (!lastName || !firstName) {
          errors.push({ rowNumber: lineNo, message: 'Missing student name.' });
          return;
        }
        const classId = classByName.get(className.toLowerCase());
        if (!classId) {
          errors.push({ rowNumber: lineNo, message: `Class « ${className || 'empty'} » not found.` });
          return;
        }
        if (!parentName) {
          errors.push({ rowNumber: lineNo, message: 'Missing parent name.' });
          return;
        }
        if (e164.replace(/\D/g, '').length < 8) {
          errors.push({ rowNumber: lineNo, message: `Invalid phone number (« ${raw.parentPhone} »).` });
          return;
        }
        let matricule = raw.matricule.trim();
        if (matricule && existingMatricules.has(matricule.toLowerCase())) {
          errors.push({ rowNumber: lineNo, message: `Duplicate student ID (« ${matricule} »).` });
          return;
        }
        if (!matricule) {
          matricule = generateMatricule(db, schoolId, ctx.activeYear?.label || '2026');
          while (existingMatricules.has(matricule.toLowerCase())) {
            matricule = `${matricule}-${Math.floor(Math.random() * 90 + 10)}`;
          }
        }
        const loc = raw.preferredLocale ? normalizeLocale(raw.preferredLocale) : '';
        insertStmt.run(schoolId, classId, matricule, lastName, firstName, parentName, e164, raw.parentEmail.trim(), loc);
        existingMatricules.add(matricule.toLowerCase());
        importedCount += 1;
      });
      writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'STUDENTS_IMPORTED', entityType: 'student', entityId: null, details: `Import: ${importedCount} added, ${errors.length} error(s).` });
    });

    res.json({ importedCount, errorCount: errors.length, errors });
  });

  // ---------------------------------------------------------------------------
  // PAIEMENTS (MÉTHODES CONFIGURABLES PAR PAYS, UNITÉS MINEURES, IDEMPOTENCE)
  // ---------------------------------------------------------------------------
  router.get('/payments', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const { allPayments, rows, currencyCode } = loadSchoolStudentSnapshots(schoolId, null);
    const studentMap = new Map(rows.map((r) => [r.id, r]));
    res.json({
      payments: allPayments.map((p) => {
        const st = studentMap.get(p.student_id);
        return {
          id: p.id,
          receiptNumber: p.receipt_number,
          studentId: p.student_id,
          studentName: st?.fullName || 'Student',
          className: st?.className || '',
          amountXaf: p.amount_minor ?? p.amount_xaf,
          currencyCode: p.currency_code || currencyCode,
          feeCategory: p.fee_category || 'tuition',
          paidAt: p.paid_at,
          method: p.method,
          providerKey: p.provider_key || 'manual',
          reference: p.reference,
          note: p.note,
          createdByName: p.created_by_name,
          status: p.status,
          cancelReason: p.cancel_reason,
          cancelledAt: p.cancelled_at,
          createdAt: p.created_at,
        };
      }),
    });
  });

  router.post('/payments', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const schema = z.object({
      studentId: z.number().int().positive(),
      installmentId: z.number().int().positive().nullable().optional().default(null),
      amountXaf: z.number().int().positive().max(500000000),
      paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      method: z.string().trim().min(2).max(40),
      feeCategory: z.enum(['tuition', 'registration', 'ancillary']).optional().default('tuition'),
      reference: z.string().trim().max(80).optional().default(''),
      note: z.string().trim().max(240).optional().default(''),
      confirmOverpayment: z.boolean().optional().default(false),
      clientTempId: z.string().trim().max(80).optional().nullable().default(null),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payment.' });
      return;
    }
    if (!isValidPaymentMethod(parsed.data.method)) {
      res.status(400).json({ error: 'Unsupported payment method.' });
      return;
    }

    const db = getDb();
    if (parsed.data.clientTempId) {
      const existingPay = db
        .prepare('SELECT id, receipt_number FROM payments WHERE school_id = ? AND client_temp_id = ?')
        .get(schoolId, parsed.data.clientTempId) as { id: number; receipt_number: string } | undefined;
      if (existingPay) {
        res.json({ duplicate: true, id: existingPay.id, receiptNumber: existingPay.receipt_number });
        return;
      }
    }

    const ctx = getSchoolContext(schoolId)!;
    const { rows } = loadSchoolStudentSnapshots(schoolId, null);
    const student = rows.find((r) => r.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    if (parsed.data.installmentId) {
      const installment = db
        .prepare('SELECT id FROM installments WHERE id = ? AND school_id = ? AND class_id = ?')
        .get(parsed.data.installmentId, schoolId, student.classId);
      if (!installment) {
        res.status(400).json({ error: 'Selected installment does not belong to this student class.' });
        return;
      }
    }

    if (
      parsed.data.feeCategory === 'tuition' &&
      needsOverpaymentConfirmation(student.financials.remainingXaf, parsed.data.amountXaf, parsed.data.confirmOverpayment)
    ) {
      res.status(409).json({
        error: 'Payment exceeds remaining balance. Explicit confirmation required.',
        requiresConfirmation: true,
        remainingXaf: student.financials.remainingXaf,
        amountXaf: parsed.data.amountXaf,
      });
      return;
    }

    const paidAt = parsed.data.paidAt || getTodayIso();
    const currencyCode = ctx.school.currency_code || 'XAF';

    const created = runInTransaction(() => {
      db.prepare('UPDATE schools SET receipt_sequence = receipt_sequence + 1 WHERE id = ?').run(schoolId);
      const seqRow = db.prepare('SELECT receipt_sequence FROM schools WHERE id = ?').get(schoolId) as { receipt_sequence: number };
      const receiptNumber = formatReceiptNumber(schoolId, seqRow.receipt_sequence, paidAt);

      const payRes = db
        .prepare(
          `INSERT INTO payments (
             school_id, student_id, installment_id, receipt_number,
             amount_xaf, amount_minor, currency_code, fee_category,
             paid_at, method, provider_key, reference, note,
             created_by_user_id, created_by_name, client_temp_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?)`
        )
        .run(
          schoolId,
          parsed.data.studentId,
          parsed.data.installmentId,
          receiptNumber,
          parsed.data.amountXaf,
          parsed.data.amountXaf,
          currencyCode,
          parsed.data.feeCategory,
          paidAt,
          parsed.data.method,
          parsed.data.reference,
          parsed.data.note,
          req.auth!.userId > 0 ? req.auth!.userId : null,
          req.auth!.fullName,
          parsed.data.clientTempId
        );

      const paymentId = Number(payRes.lastInsertRowid);
      writeAuditLog({
        schoolId,
        userId: req.auth!.userId,
        userName: req.auth!.fullName,
        action: 'PAYMENT_CREATED',
        entityType: 'payment',
        entityId: paymentId,
        details: `Payment ${parsed.data.amountXaf} (${currencyCode}) for ${student.fullName} (receipt ${receiptNumber}).`,
      });
      return { paymentId, receiptNumber };
    });

    const remainingAfter = parsed.data.feeCategory === 'tuition' ? Math.max(0, student.financials.remainingXaf - parsed.data.amountXaf) : student.financials.remainingXaf;
    res.status(201).json({
      id: created.paymentId,
      receipt: {
        receiptNumber: created.receiptNumber,
        schoolName: ctx.school.name,
        schoolCity: ctx.school.city,
        schoolNeighborhood: ctx.school.neighborhood || ctx.school.region,
        schoolPhone: ctx.school.phone,
        currencyCode,
        numberFormat: ctx.school.number_format,
        dateFormat: ctx.school.date_format,
        locale: normalizeLocale(student.preferredLocale || ctx.school.default_locale),
        studentName: student.fullName,
        matricule: student.matricule,
        className: student.className,
        parentName: student.parentName,
        parentPhone: student.parentPhone,
        whatsappPhone: student.whatsappPhone,
        amountXaf: parsed.data.amountXaf,
        paidAt,
        method: parsed.data.method,
        reference: parsed.data.reference,
        note: parsed.data.note,
        remainingAfterXaf: remainingAfter,
        cashierName: req.auth!.fullName,
      },
    });
  });

  router.post('/payments/:id/cancel', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const paymentId = Number.parseInt(req.params.id, 10);
    const schema = z.object({ reason: z.string().trim().min(3).max(240) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(paymentId)) {
      res.status(400).json({ error: 'Reason required (min 3 characters).' });
      return;
    }

    const db = getDb();
    const payment = db.prepare('SELECT id, receipt_number, status FROM payments WHERE id = ? AND school_id = ?').get(paymentId, schoolId) as { id: number; receipt_number: string; status: string } | undefined;
    if (!payment) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }
    if (payment.status === 'cancelled') {
      res.status(409).json({ error: 'Payment already voided.' });
      return;
    }

    db.prepare(
      `UPDATE payments SET status = 'cancelled', cancel_reason = ?, cancelled_by_user_id = ?, cancelled_at = datetime('now') WHERE id = ? AND school_id = ?`
    ).run(parsed.data.reason, req.auth!.userId > 0 ? req.auth!.userId : null, paymentId, schoolId);
    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'PAYMENT_CANCELLED', entityType: 'payment', entityId: paymentId, details: `Receipt ${payment.receipt_number} voided. Reason: ${parsed.data.reason}` });
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // RELANCES & COMMUNICATIONS MULTILANGUES (WHATSAPP, E-MAIL, SMS, INTERNE)
  // ---------------------------------------------------------------------------
  router.get('/reminders', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const ctx = getSchoolContext(schoolId)!;
    const { rows, currencyCode } = loadSchoolStudentSnapshots(schoolId, ctx.activeYear?.id);

    const overdueStudents = rows
      .filter((r) => r.status === 'active' && r.financials.isOverdue)
      .map((r) => {
        const targetLocale = normalizeLocale(r.preferredLocale || ctx.school.default_locale);
        const tpl = r.preferredLocale
          ? getTranslations(targetLocale).reminders.defaultTemplate
          : ctx.school.reminder_template;
        const overdueLabels = r.financials.installmentStatuses
          .filter((i) => i.isOverdue)
          .map((i) => i.label)
          .join(', ');
        const message = buildReminderMessage(tpl, {
          parent: r.parentName,
          eleve: r.fullName,
          classe: r.className,
          ecole: ctx.school.name,
          reste: r.financials.overdueAmountXaf,
          tranches: overdueLabels || 'overdue installments',
          currencyCode,
          numberLocale: ctx.school.number_format,
        });

        return {
          studentId: r.id,
          fullName: r.fullName,
          className: r.className,
          matricule: r.matricule,
          parentName: r.parentName,
          parentPhone: r.parentPhone,
          parentEmail: r.parentEmail,
          preferredLocale: targetLocale,
          whatsappPhone: r.whatsappPhone,
          overdueAmountXaf: r.financials.overdueAmountXaf,
          remainingXaf: r.financials.remainingXaf,
          familyRemainingXaf: r.familyRemainingXaf,
          siblingCount: r.siblingCount,
          overdueInstallments: overdueLabels,
          lastRemindedAt: r.lastRemindedAt,
          whatsappMessage: message,
        };
      })
      .sort((a, b) => b.overdueAmountXaf - a.overdueAmountXaf);

    res.json({ reminders: overdueStudents, reminderTemplate: ctx.school.reminder_template, currencyCode });
  });

  router.post('/reminders/:studentId/mark', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const studentId = Number.parseInt(req.params.studentId, 10);
    const channelRaw = String(req.body?.channel || 'whatsapp');
    const channel = ['whatsapp', 'email', 'sms', 'internal'].includes(channelRaw) ? channelRaw : 'whatsapp';

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    const stu = db.prepare('SELECT id, last_name, first_name, parent_phone, parent_email, preferred_locale FROM students WHERE id = ? AND school_id = ?').get(studentId, schoolId) as
      | { id: number; last_name: string; first_name: string; parent_phone: string; parent_email: string; preferred_locale: string }
      | undefined;
    if (!stu) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const todayIso = getTodayIso();
    db.prepare('UPDATE students SET last_reminded_at = ? WHERE id = ? AND school_id = ?').run(todayIso, studentId, schoolId);
    db.prepare(
      'INSERT INTO communication_logs (school_id, student_id, channel, locale, recipient, body_preview, status, created_by_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      schoolId,
      studentId,
      channel,
      normalizeLocale(stu.preferred_locale || ctx.school.default_locale),
      channel === 'email' ? stu.parent_email || stu.parent_phone : stu.parent_phone,
      `Reminder sent for ${stu.last_name} ${stu.first_name}`,
      'initiated',
      req.auth!.userId > 0 ? req.auth!.userId : null
    );
    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'REMINDER_SENT', entityType: 'student', entityId: studentId, details: `${channel} reminder logged on ${todayIso}.` });
    res.json({ ok: true, lastRemindedAt: todayIso });
  });

  // Notifications internes
  router.get('/notifications', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const rows = getDb()
      .prepare('SELECT id, title, body, locale, is_read, created_at FROM notifications WHERE school_id = ? ORDER BY id DESC LIMIT 30')
      .all(schoolId) as unknown as Array<{ id: number; title: string; body: string; locale: string; is_read: number; created_at: string }>;
    res.json({
      notifications: rows.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        locale: n.locale,
        isRead: Boolean(n.is_read),
        createdAt: n.created_at,
      })),
    });
  });

  router.post('/notifications/:id/read', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    getDb().prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND school_id = ?').run(Number.parseInt(req.params.id, 10), schoolId);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // RAPPORTS
  // ---------------------------------------------------------------------------
  router.get('/reports', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const ctx = getSchoolContext(schoolId)!;
    const { classes, allPayments, rows, currencyCode } = loadSchoolStudentSnapshots(schoolId, ctx.activeYear?.id);
    const from = String(req.query.from || '').slice(0, 10);
    const to = String(req.query.to || '').slice(0, 10);

    const studentMap = new Map(rows.map((r) => [r.id, r]));
    const validPayments = allPayments.filter((p) => {
      if (p.status !== 'valid') return false;
      if (!studentMap.has(p.student_id)) return false;
      if (from && p.paid_at < from) return false;
      if (to && p.paid_at > to) return false;
      return true;
    });

    const byDayMap = new Map<string, { date: string; count: number; totalXaf: number }>();
    for (const p of validPayments) {
      const entry = byDayMap.get(p.paid_at) || { date: p.paid_at, count: 0, totalXaf: 0 };
      entry.count += 1;
      entry.totalXaf += p.amount_minor ?? p.amount_xaf;
      byDayMap.set(p.paid_at, entry);
    }

    const byClass = classes.map((c) => {
      const classStudents = rows.filter((r) => r.classId === c.id && r.status === 'active');
      const expected = classStudents.reduce((s, r) => s + r.financials.netFeeXaf, 0);
      const collected = classStudents.reduce((s, r) => s + r.financials.totalPaidXaf, 0);
      const periodCollected = validPayments
        .filter((p) => studentMap.get(p.student_id)?.classId === c.id)
        .reduce((s, p) => s + (p.amount_minor ?? p.amount_xaf), 0);
      return {
        classId: c.id,
        className: c.name,
        level: c.level,
        studentCount: classStudents.length,
        expectedXaf: expected,
        collectedXaf: collected,
        periodCollectedXaf: periodCollected,
        remainingXaf: Math.max(0, expected - collected),
        ratePercent: expected > 0 ? Math.round((Math.min(collected, expected) / expected) * 1000) / 10 : 0,
      };
    });

    const methodMap = new Map<string, { method: string; count: number; totalXaf: number }>();
    for (const p of validPayments) {
      const cur = methodMap.get(p.method) || { method: p.method, count: 0, totalXaf: 0 };
      cur.count += 1;
      cur.totalXaf += p.amount_minor ?? p.amount_xaf;
      methodMap.set(p.method, cur);
    }

    res.json({
      currencyCode,
      totalCollectedPeriodXaf: validPayments.reduce((s, p) => s + (p.amount_minor ?? p.amount_xaf), 0),
      paymentCountPeriod: validPayments.length,
      byDay: Array.from(byDayMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
      byClass,
      byMethod: Array.from(methodMap.values()).sort((a, b) => b.totalXaf - a.totalXaf),
      schoolName: ctx.school.name,
      activeYearLabel: ctx.activeYear?.label || '',
    });
  });

  // ---------------------------------------------------------------------------
  // PARAMÈTRES INTERNATIONAUX, MOYENS DE PAIEMENT & CONFORMITÉ
  // ---------------------------------------------------------------------------
  router.get('/settings/payment-methods', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const ctx = getSchoolContext(schoolId)!;
    const db = getDb();
    const configured = db
      .prepare('SELECT method_key, provider_key, is_enabled, instructions FROM payment_methods_config WHERE school_id = ?')
      .all(schoolId) as unknown as Array<{ method_key: string; provider_key: string; is_enabled: number; instructions: string }>;

    const enabledMap = new Map(configured.map((c) => [c.method_key, c]));
    const country = getCountrySpec(ctx.school.country_code);
    const methods = PAYMENT_METHOD_KEYS.map((key) => {
      const row = enabledMap.get(key);
      return {
        methodKey: key,
        providerKey: row?.provider_key || 'manual',
        isEnabled: row ? Boolean(row.is_enabled) : country.suggestedMethods.includes(key),
        instructions: row?.instructions || '',
      };
    });

    res.json({
      methods,
      adapters: getAdaptersForCountry(ctx.school.country_code),
    });
  });

  router.put('/settings/payment-methods', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const schema = z.object({
      methods: z.array(
        z.object({
          methodKey: z.string(),
          isEnabled: z.boolean(),
          instructions: z.string().trim().max(200).optional().default(''),
        })
      ),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment configuration.' });
      return;
    }

    const db = getDb();
    runInTransaction(() => {
      const upsert = db.prepare(`
        INSERT INTO payment_methods_config (school_id, method_key, provider_key, is_enabled, instructions)
        VALUES (?, ?, 'manual', ?, ?)
        ON CONFLICT(school_id, method_key) DO UPDATE SET is_enabled = excluded.is_enabled, instructions = excluded.instructions
      `);
      for (const m of parsed.data.methods) {
        if (isValidPaymentMethod(m.methodKey)) {
          upsert.run(schoolId, m.methodKey, m.isEnabled ? 1 : 0, m.instructions);
        }
      }
      writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'PAYMENT_METHODS_UPDATED', entityType: 'school', entityId: schoolId, details: 'Payment methods updated.' });
    });

    res.json({ ok: true });
  });

  router.get('/settings', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    const users = db.prepare('SELECT id, full_name, identifier, role, preferred_locale, is_active, created_at FROM users WHERE school_id = ? ORDER BY created_at ASC').all(schoolId) as unknown as Array<{
      id: number; full_name: string; identifier: string; role: UserRole; preferred_locale: string; is_active: number; created_at: string;
    }>;
    const years = db.prepare('SELECT id, label, period_type, start_date, end_date, is_active FROM academic_years WHERE school_id = ? ORDER BY start_date DESC').all(schoolId) as unknown as Array<{
      id: number; label: string; period_type: BillingPeriodType; start_date: string; end_date: string; is_active: number;
    }>;
    const logs = db.prepare('SELECT id, user_name, action, entity_type, details, created_at FROM audit_logs WHERE school_id = ? ORDER BY id DESC LIMIT 40').all(schoolId) as unknown as Array<{
      id: number; user_name: string; action: string; entity_type: string; details: string; created_at: string;
    }>;

    res.json({
      school: serializeSchool(ctx.school),
      users: users.map((u) => ({
        id: u.id, fullName: u.full_name, identifier: u.identifier, role: u.role, preferredLocale: normalizeLocale(u.preferred_locale), isActive: Boolean(u.is_active), createdAt: u.created_at,
      })),
      academicYears: years.map((y) => ({
        id: y.id, label: y.label, periodType: y.period_type || 'annual', startDate: y.start_date, endDate: y.end_date, isActive: Boolean(y.is_active),
      })),
      auditLogs: logs.map((l) => ({
        id: l.id, userName: l.user_name, action: l.action, entityType: l.entity_type, details: l.details, createdAt: l.created_at,
      })),
    });
  });

  router.put('/settings/school', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const schema = z.object({
      name: z.string().trim().min(2).max(140),
      countryCode: z.string().trim().length(2).optional(),
      region: z.string().trim().max(100).optional().default(''),
      city: z.string().trim().min(1).max(80),
      neighborhood: z.string().trim().max(100).optional().default(''),
      address: z.string().trim().max(200).optional().default(''),
      dialCode: z.string().trim().max(10).optional(),
      phone: z.string().trim().min(6).max(32),
      logoUrl: z.string().optional().default(''),
      currencyCode: z.string().trim().length(3).optional(),
      timezone: z.string().trim().max(64).optional(),
      dateFormat: z.string().trim().max(16).optional(),
      numberFormat: z.string().trim().max(16).optional(),
      defaultLocale: z.enum(['fr', 'en', 'es', 'ar', 'pt']).optional(),
      institutionType: z.enum(['preschool', 'primary', 'middle_school', 'high_school', 'university', 'institute', 'training_center']).optional(),
      sector: z.enum(['private', 'public']).optional(),
      reminderTemplate: z.string().trim().min(10).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings.' });
      return;
    }

    const db = getDb();
    const cur = db.prepare('SELECT * FROM schools WHERE id = ?').get(schoolId) as unknown as SchoolRow;
    const requestedCurrencyCode = (parsed.data.currencyCode || cur.currency_code).toUpperCase();
    if (requestedCurrencyCode !== (cur.currency_code || 'XAF').toUpperCase()) {
      const hasPayments = (db.prepare('SELECT COUNT(*) AS cnt FROM payments WHERE school_id = ?').get(schoolId) as { cnt: number }).cnt;
      const hasClasses = (db.prepare('SELECT COUNT(*) AS cnt FROM classes WHERE school_id = ?').get(schoolId) as { cnt: number }).cnt;
      const hasInvoices = (db.prepare('SELECT COUNT(*) AS cnt FROM invoices WHERE school_id = ?').get(schoolId) as { cnt: number }).cnt;
      if (hasPayments > 0 || hasClasses > 0 || hasInvoices > 0) {
        res.status(409).json({
          error: 'Currency cannot be changed after classes, invoices, or payments have been created.',
          code: 'CURRENCY_LOCKED',
        });
        return;
      }
    }
    const nextCurrency = getCurrencySpec(requestedCurrencyCode);
    const safeLogo = sanitizeImageDataUrl(parsed.data.logoUrl);

    db.prepare(
      `UPDATE schools
       SET name = ?, country_code = ?, region = ?, city = ?, neighborhood = ?, address = ?,
           dial_code = ?, phone = ?, logo_url = ?, currency_code = ?, currency_exponent = ?,
           timezone = ?, date_format = ?, number_format = ?, default_locale = ?,
           institution_type = ?, sector = ?, reminder_template = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      parsed.data.name,
      (parsed.data.countryCode || cur.country_code).toUpperCase(),
      parsed.data.region,
      parsed.data.city,
      parsed.data.neighborhood,
      parsed.data.address,
      parsed.data.dialCode || cur.dial_code,
      parsed.data.phone,
      safeLogo,
      nextCurrency.code,
      nextCurrency.exponent,
      parsed.data.timezone || cur.timezone,
      parsed.data.dateFormat || cur.date_format,
      parsed.data.numberFormat || cur.number_format,
      parsed.data.defaultLocale || cur.default_locale,
      parsed.data.institutionType || cur.institution_type,
      parsed.data.sector || cur.sector,
      parsed.data.reminderTemplate,
      schoolId
    );

    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'SCHOOL_UPDATED', entityType: 'school', entityId: schoolId, details: 'Institution international settings updated.' });
    res.json({ ok: true });
  });

  router.post('/settings/users', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100),
      identifier: z.string().trim().min(4).max(120),
      password: z.string().min(6).max(128),
      role: z.enum(['director', 'secretary']),
      preferredLocale: z.enum(['fr', 'en', 'es', 'ar', 'pt']).optional().default('fr'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user.' });
      return;
    }
    const normalizedId = normalizeIdentifier(parsed.data.identifier);
    const db = getDb();
    if (db.prepare('SELECT id FROM users WHERE identifier = ?').get(normalizedId)) {
      res.status(409).json({ error: 'Identifier already in use.' });
      return;
    }
    const info = db
      .prepare('INSERT INTO users (school_id, full_name, identifier, password_hash, role, preferred_locale) VALUES (?, ?, ?, ?, ?, ?)')
      .run(schoolId, parsed.data.fullName, normalizedId, hashPassword(parsed.data.password), parsed.data.role, parsed.data.preferredLocale);
    const newId = Number(info.lastInsertRowid);
    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'USER_CREATED', entityType: 'user', entityId: newId, details: `Staff account created (${parsed.data.role}).` });
    res.status(201).json({ id: newId });
  });

  router.patch('/settings/users/:id/toggle', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const targetId = Number.parseInt(req.params.id, 10);
    if (targetId === req.auth!.userId) {
      res.status(400).json({ error: 'Cannot disable your own account.' });
      return;
    }
    const db = getDb();
    const target = db.prepare('SELECT id, is_active FROM users WHERE id = ? AND school_id = ?').get(targetId, schoolId) as { id: number; is_active: number } | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const next = target.is_active ? 0 : 1;
    db.prepare('UPDATE users SET is_active = ? WHERE id = ? AND school_id = ?').run(next, targetId, schoolId);
    res.json({ ok: true, isActive: Boolean(next) });
  });

  router.post('/settings/academic-years', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const schema = z.object({
      label: z.string().trim().min(3).max(40),
      periodType: z.enum(['annual', 'semester', 'trimester', 'monthly', 'custom']).optional().default('annual'),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      activate: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid academic period.' });
      return;
    }
    const db = getDb();
    const newId = runInTransaction(() => {
      if (parsed.data.activate) {
        db.prepare('UPDATE academic_years SET is_active = 0 WHERE school_id = ?').run(schoolId);
      }
      const info = db
        .prepare('INSERT INTO academic_years (school_id, label, period_type, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?, ?)')
        .run(schoolId, parsed.data.label, parsed.data.periodType, parsed.data.startDate, parsed.data.endDate, parsed.data.activate ? 1 : 0);
      return Number(info.lastInsertRowid);
    });
    res.status(201).json({ id: newId });
  });

  router.post('/settings/academic-years/:id/activate', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const yearId = Number.parseInt(req.params.id, 10);
    const db = getDb();
    if (!db.prepare('SELECT id FROM academic_years WHERE id = ? AND school_id = ?').get(yearId, schoolId)) {
      res.status(404).json({ error: 'Period not found.' });
      return;
    }
    runInTransaction(() => {
      db.prepare('UPDATE academic_years SET is_active = 0 WHERE school_id = ?').run(schoolId);
      db.prepare('UPDATE academic_years SET is_active = 1 WHERE id = ? AND school_id = ?').run(yearId, schoolId);
    });
    res.json({ ok: true });
  });

  // Export complet de conformité / portabilité (RGPD, isolé par école)
  router.get('/compliance/export', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    const exportData = {
      exportedAt: new Date().toISOString(),
      institution: serializeSchool(ctx.school),
      academicYears: db.prepare('SELECT id, label, period_type, start_date, end_date, is_active FROM academic_years WHERE school_id = ?').all(schoolId),
      classes: db.prepare('SELECT id, academic_year_id, name, level, annual_fee_minor FROM classes WHERE school_id = ?').all(schoolId),
      installments: db.prepare('SELECT id, class_id, number, label, amount_minor, due_date FROM installments WHERE school_id = ?').all(schoolId),
      feeItems: db.prepare('SELECT id, class_id, name, category, amount_minor, currency_code, due_date FROM fee_items WHERE school_id = ?').all(schoolId),
      students: db.prepare('SELECT id, class_id, matricule, last_name, first_name, parent_name, parent_phone, parent_email, preferred_locale, discount_minor, discount_reason, status, is_anonymized FROM students WHERE school_id = ?').all(schoolId),
      payments: db.prepare('SELECT id, student_id, receipt_number, amount_minor, currency_code, fee_category, paid_at, method, reference, status, cancel_reason, created_at FROM payments WHERE school_id = ?').all(schoolId),
      auditLogs: db.prepare('SELECT id, user_name, action, entity_type, details, created_at FROM audit_logs WHERE school_id = ? ORDER BY id DESC LIMIT 500').all(schoolId),
    };
    writeAuditLog({ schoolId, userId: req.auth!.userId, userName: req.auth!.fullName, action: 'COMPLIANCE_EXPORT', entityType: 'school', entityId: schoolId, details: 'Full institution data export generated.' });
    res.json(exportData);
  });

  // ---------------------------------------------------------------------------
  // ABONNEMENT MULTI-DEVISES, PLANS & FACTURES
  // ---------------------------------------------------------------------------
  router.get('/subscription', requireAuth, requireRole('director', 'secretary'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const ctx = getSchoolContext(schoolId);
    if (!ctx) {
      res.status(404).json({ error: 'Institution not found.' });
      return;
    }
    const db = getDb();
    const plans = db
      .prepare('SELECT id, code, name, country_code, currency_code, monthly_price_minor, annual_price_minor, max_students FROM subscription_plans WHERE is_active = 1 ORDER BY id ASC')
      .all( ) as unknown as Array<{
      id: number; code: string; name: string; country_code: string; currency_code: string; monthly_price_minor: number; annual_price_minor: number; max_students: number;
    }>;
    const invoices = db
      .prepare('SELECT id, invoice_number, plan_code, billing_cycle, amount_minor, currency_code, status, period_start, period_end, payment_method, created_at FROM subscription_invoices WHERE school_id = ? ORDER BY id DESC')
      .all(schoolId) as unknown as Array<{
      id: number; invoice_number: string; plan_code: string; billing_cycle: string; amount_minor: number; currency_code: string; status: string; period_start: string; period_end: string; payment_method: string; created_at: string;
    }>;

    res.json({
      schoolName: ctx.school.name,
      subscription: ctx.subscription,
      plans: plans.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        countryCode: p.country_code,
        currencyCode: p.currency_code,
        monthlyPriceMinor: p.monthly_price_minor,
        annualPriceMinor: p.annual_price_minor,
        maxStudents: p.max_students,
      })),
      invoices: invoices.map((i) => ({
        id: i.id,
        invoiceNumber: i.invoice_number,
        planCode: i.plan_code,
        billingCycle: i.billing_cycle,
        amountMinor: i.amount_minor,
        currencyCode: i.currency_code,
        status: i.status,
        periodStart: i.period_start,
        periodEnd: i.period_end,
        paymentMethod: i.payment_method,
        createdAt: i.created_at,
      })),
      adapters: getAdaptersForCountry(ctx.school.country_code),
    });
  });

  // ---------------------------------------------------------------------------
  // ADMINISTRATION PLATEFORME (NE VOIT JAMAIS LES DONNÉES ÉLÈVES)
  // ---------------------------------------------------------------------------
  router.get('/admin/schools', requireAuth, requireRole('superadmin'), (_req, res) => {
    const db = getDb();
    const todayIso = getTodayIso();
    const schools = db.prepare('SELECT id, name, country_code, city, neighborhood, phone, currency_code, institution_type, sector, subscription_status, subscription_end_date, monthly_fee_minor, monthly_fee_xaf, created_at FROM schools ORDER BY created_at DESC').all() as unknown as SchoolRow[];
    const plans = db.prepare('SELECT id, code, name, country_code, currency_code, monthly_price_minor, annual_price_minor, max_students, is_active FROM subscription_plans ORDER BY id ASC').all() as unknown as Array<{
      id: number; code: string; name: string; country_code: string; currency_code: string; monthly_price_minor: number; annual_price_minor: number; max_students: number; is_active: number;
    }>;

    res.json({
      schools: schools.map((s) => {
        const sub = computeEffectiveSubscriptionStatus(s.subscription_status, s.subscription_end_date, todayIso);
        const usersCount = (db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE school_id = ?').get(s.id) as { cnt: number }).cnt;
        const classesCount = (db.prepare('SELECT COUNT(*) AS cnt FROM classes WHERE school_id = ?').get(s.id) as { cnt: number }).cnt;
        const studentsCount = (db.prepare("SELECT COUNT(*) AS cnt FROM students WHERE school_id = ? AND status = 'active'").get(s.id) as { cnt: number }).cnt;
        return {
          id: s.id,
          name: s.name,
          countryCode: s.country_code || 'TD',
          city: s.city,
          neighborhood: s.neighborhood,
          phone: s.phone,
          currencyCode: s.currency_code || 'XAF',
          institutionType: s.institution_type || 'middle_school',
          sector: s.sector || 'private',
          subscriptionStatus: sub.status,
          subscriptionEndDate: s.subscription_end_date,
          daysRemaining: sub.daysRemaining,
          monthlyFeeMinor: s.monthly_fee_minor ?? s.monthly_fee_xaf,
          usersCount,
          classesCount,
          studentsCount,
        };
      }),
      plans: plans.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        countryCode: p.country_code,
        currencyCode: p.currency_code,
        monthlyPriceMinor: p.monthly_price_minor,
        annualPriceMinor: p.annual_price_minor,
        maxStudents: p.max_students,
        isActive: Boolean(p.is_active),
      })),
      backups: listDatabaseBackups(),
    });
  });

  router.post('/admin/plans', requireAuth, requireRole('superadmin'), (req, res) => {
    const schema = z.object({
      code: z.string().trim().min(3).max(40),
      name: z.string().trim().min(3).max(80),
      countryCode: z.string().trim().min(2).max(10).default('GLOBAL'),
      currencyCode: z.string().trim().length(3),
      monthlyPriceMinor: z.number().int().min(0),
      annualPriceMinor: z.number().int().min(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan.' });
      return;
    }
    const db = getDb();
    db.prepare(
      'INSERT INTO subscription_plans (code, name, country_code, currency_code, monthly_price_minor, annual_price_minor) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      parsed.data.code.toUpperCase(),
      parsed.data.name,
      parsed.data.countryCode.toUpperCase(),
      parsed.data.currencyCode.toUpperCase(),
      parsed.data.monthlyPriceMinor,
      parsed.data.annualPriceMinor
    );
    res.status(201).json({ ok: true });
  });

  router.post('/admin/schools/:id/subscription', requireAuth, requireRole('superadmin'), (req, res) => {
    const schoolId = Number.parseInt(req.params.id, 10);
    const schema = z.object({
      action: z.enum(['renew_month', 'renew_year', 'suspend', 'reactivate']),
      note: z.string().trim().max(200).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid action.' });
      return;
    }
    const db = getDb();
    const school = db
      .prepare('SELECT id, name, currency_code, monthly_fee_minor, monthly_fee_xaf, subscription_end_date FROM schools WHERE id = ?')
      .get(schoolId) as { id: number; name: string; currency_code: string; monthly_fee_minor: number | null; monthly_fee_xaf: number; subscription_end_date: string } | undefined;
    if (!school) {
      res.status(404).json({ error: 'Institution not found.' });
      return;
    }

    const todayIso = getTodayIso();
    const baseDate = school.subscription_end_date > todayIso ? school.subscription_end_date : todayIso;
    const fee = school.monthly_fee_minor ?? school.monthly_fee_xaf;

    if (parsed.data.action === 'renew_month' || parsed.data.action === 'renew_year') {
      const days = parsed.data.action === 'renew_year' ? 365 : 30;
      const cycle = parsed.data.action === 'renew_year' ? 'annual' : 'monthly';
      const nextEnd = addDaysIso(baseDate, days);
      const amount = parsed.data.action === 'renew_year' ? fee * 10 : fee;
      const invNum = `INV-${todayIso.slice(0, 4)}-${String(schoolId).padStart(3, '0')}-${Date.now().toString().slice(-5)}`;

      runInTransaction(() => {
        db.prepare("UPDATE schools SET subscription_status = 'active', subscription_end_date = ?, updated_at = datetime('now') WHERE id = ?").run(nextEnd, schoolId);
        db.prepare(
          'INSERT INTO subscription_invoices (school_id, plan_code, invoice_number, billing_cycle, amount_minor, currency_code, status, period_start, period_end, payment_method, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(schoolId, 'MANUAL', invNum, cycle, amount, school.currency_code || 'XAF', 'paid', baseDate, nextEnd, 'manual', parsed.data.note);
        writeAuditLog({ schoolId, userId: req.auth!.userId > 0 ? req.auth!.userId : null, userName: req.auth!.fullName, action: 'SUBSCRIPTION_RENEWED', entityType: 'school', entityId: schoolId, details: `Renewed (${cycle}) until ${nextEnd}. Invoice ${invNum}.` });
      });
    } else if (parsed.data.action === 'suspend') {
      db.prepare("UPDATE schools SET subscription_status = 'suspended', updated_at = datetime('now') WHERE id = ?").run(schoolId);
      writeAuditLog({ schoolId, userId: req.auth!.userId > 0 ? req.auth!.userId : null, userName: req.auth!.fullName, action: 'SCHOOL_SUSPENDED', entityType: 'school', entityId: schoolId, details: 'Institution suspended.' });
    } else {
      const nextEnd = school.subscription_end_date > todayIso ? school.subscription_end_date : addDaysIso(todayIso, 30);
      db.prepare("UPDATE schools SET subscription_status = 'active', subscription_end_date = ?, updated_at = datetime('now') WHERE id = ?").run(nextEnd, schoolId);
      writeAuditLog({ schoolId, userId: req.auth!.userId > 0 ? req.auth!.userId : null, userName: req.auth!.fullName, action: 'SCHOOL_REACTIVATED', entityType: 'school', entityId: schoolId, details: `Reactivated until ${nextEnd}.` });
    }

    res.json({ ok: true });
  });

  router.post('/admin/backup', requireAuth, requireRole('superadmin'), (_req, res) => {
    try {
      res.json({ ok: true, backup: runDatabaseBackup('manual') });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message || 'Backup failed.' });
    }
  });

  // Module ERP Financier complet (facturation, dépenses, fournisseurs, budgets, comptabilité, bourses, promesses)
  router.use(
    '/finance',
    createFinanceRouter({
      requireSchoolAccess,
      ensureSchoolWritable,
      getSchoolContext,
    })
  );

  return router;
}
