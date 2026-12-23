/**
 * École Free International — Routeur API ERP Financier (/api/finance/*).
 * Isolation stricte par req.auth.schoolId et arithmétique entière en unités mineures ISO 4217.
 */
import express from 'express';
import { z } from 'zod';
import { computeRatePercentMinor, sumMinor } from '../shared/i18n/currencies.ts';
import { requireRole } from './auth.ts';
import { getDb, getTodayIso, runInTransaction, writeAuditLog } from './db.ts';
import { isValidPaymentMethod } from './paymentAdapters.ts';

interface FinanceDeps {
  requireSchoolAccess: express.RequestHandler[];
  ensureSchoolWritable: (schoolId: number, res: express.Response) => boolean;
  getSchoolContext: (schoolId: number) => {
    school: { id: number; name: string; currency_code: string };
    activeYear: { id: number; label: string } | null;
  } | null;
}

const DEFAULT_ACCOUNTS: Array<{ code: string; name: string; account_type: 'asset' | 'liability' | 'equity' | 'income' | 'expense' }> = [
  { code: '1010', name: 'Cash on Hand', account_type: 'asset' },
  { code: '1020', name: 'Bank & Mobile Money', account_type: 'asset' },
  { code: '1200', name: 'Student Receivables', account_type: 'asset' },
  { code: '2000', name: 'Accounts Payable', account_type: 'liability' },
  { code: '3000', name: 'Institution Equity', account_type: 'equity' },
  { code: '4000', name: 'Tuition Revenue', account_type: 'income' },
  { code: '4100', name: 'Registration & Ancillary Fees', account_type: 'income' },
  { code: '5000', name: 'Salaries & Staff', account_type: 'expense' },
  { code: '5100', name: 'Utilities & Rent', account_type: 'expense' },
  { code: '5200', name: 'Supplies & Operations', account_type: 'expense' },
];

function ensureDefaultChartOfAccounts(schoolId: number): void {
  const db = getDb();
  const cnt = (db.prepare('SELECT COUNT(*) AS cnt FROM chart_of_accounts WHERE school_id = ?').get(schoolId) as { cnt: number }).cnt;
  if (cnt > 0) return;

  const stmt = db.prepare(
    'INSERT OR IGNORE INTO chart_of_accounts (school_id, code, name, account_type, is_system) VALUES (?, ?, ?, ?, 1)'
  );
  for (const acc of DEFAULT_ACCOUNTS) {
    stmt.run(schoolId, acc.code, acc.name, acc.account_type);
  }
}

function nextSequenceNumber(
  db: ReturnType<typeof getDb>,
  schoolId: number,
  column: 'invoice_sequence' | 'expense_sequence' | 'journal_sequence',
  prefix: string,
  dateIso: string
): string {
  // Colonne contrôlée par union littérale stricte (jamais issue d'une entrée utilisateur).
  db.prepare(`UPDATE schools SET ${column} = ${column} + 1 WHERE id = ?`).run(schoolId);
  const row = db.prepare(`SELECT ${column} AS seq FROM schools WHERE id = ?`).get(schoolId) as { seq: number };
  const year = dateIso.slice(0, 4);
  return `${prefix}-${year}-${String(schoolId).padStart(3, '0')}-${String(row.seq).padStart(5, '0')}`;
}

function postBalancedJournalEntry(params: {
  schoolId: number;
  academicYearId: number | null;
  entryDate: string;
  description: string;
  sourceType: string;
  sourceId: number | null;
  currencyCode: string;
  userId: number | null;
  lines: Array<{ accountCode: string; debitMinor: number; creditMinor: number; memo?: string }>;
}): string {
  const db = getDb();
  ensureDefaultChartOfAccounts(params.schoolId);

  const totalDebit = sumMinor(params.lines.map((l) => l.debitMinor));
  const totalCredit = sumMinor(params.lines.map((l) => l.creditMinor));
  if (totalDebit <= 0 || totalDebit !== totalCredit) {
    throw new Error('Unbalanced journal entry rejected.');
  }

  const entryNumber = nextSequenceNumber(db, params.schoolId, 'journal_sequence', 'JRN', params.entryDate);
  const entryRes = db
    .prepare(
      `INSERT INTO journal_entries (
         school_id, academic_year_id, entry_number, entry_date, description,
         source_type, source_id, currency_code, status, created_by_user_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?)`
    )
    .run(
      params.schoolId,
      params.academicYearId,
      entryNumber,
      params.entryDate,
      params.description,
      params.sourceType,
      params.sourceId,
      params.currencyCode,
      params.userId
    );
  const entryId = Number(entryRes.lastInsertRowid);

  const findAccount = db.prepare('SELECT id FROM chart_of_accounts WHERE school_id = ? AND code = ?');
  const insertLine = db.prepare(
    'INSERT INTO journal_lines (school_id, entry_id, account_id, debit_minor, credit_minor, memo) VALUES (?, ?, ?, ?, ?, ?)'
  );

  for (const line of params.lines) {
    const acc = findAccount.get(params.schoolId, line.accountCode) as { id: number } | undefined;
    if (!acc) {
      throw new Error(`Account ${line.accountCode} not found.`);
    }
    insertLine.run(params.schoolId, entryId, acc.id, line.debitMinor, line.creditMinor, line.memo || '');
  }

  return entryNumber;
}

export function createFinanceRouter(deps: FinanceDeps): express.Router {
  const router = express.Router();
  const { requireSchoolAccess, ensureSchoolWritable, getSchoolContext } = deps;

  // ---------------------------------------------------------------------------
  // SYNTHÈSE FINANCIÈRE (Recettes vs Dépenses vs Résultat net vs Impayés)
  // ---------------------------------------------------------------------------
  router.get('/overview', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const ctx = getSchoolContext(schoolId)!;
    const db = getDb();
    ensureDefaultChartOfAccounts(schoolId);

    const incomeRow = db
      .prepare("SELECT COALESCE(SUM(COALESCE(amount_minor, amount_xaf)), 0) AS total FROM payments WHERE school_id = ? AND status = 'valid'")
      .get(schoolId) as { total: number };
    const expensesPaidRow = db
      .prepare("SELECT COALESCE(SUM(amount_minor), 0) AS total, COUNT(*) AS cnt FROM expenses WHERE school_id = ? AND status = 'paid'")
      .get(schoolId) as { total: number; cnt: number };
    const expensesPendingRow = db
      .prepare("SELECT COALESCE(SUM(amount_minor), 0) AS total, COUNT(*) AS cnt FROM expenses WHERE school_id = ? AND status IN ('draft','approved')")
      .get(schoolId) as { total: number; cnt: number };
    const invoicesRow = db
      .prepare(
        "SELECT COALESCE(SUM(total_minor), 0) AS billed, COALESCE(SUM(paid_minor), 0) AS collected, COUNT(*) AS cnt FROM invoices WHERE school_id = ? AND status != 'void'"
      )
      .get(schoolId) as { billed: number; collected: number; cnt: number };
    const promisesRow = db
      .prepare("SELECT COALESCE(SUM(promised_amount_minor), 0) AS total, COUNT(*) AS cnt FROM payment_promises WHERE school_id = ? AND status = 'pending'")
      .get(schoolId) as { total: number; cnt: number };
    const scholarshipsCount = (
      db.prepare('SELECT COUNT(*) AS cnt FROM scholarships WHERE school_id = ? AND is_active = 1').get(schoolId) as { cnt: number }
    ).cnt;
    const budgetsCount = (
      db.prepare("SELECT COUNT(*) AS cnt FROM budgets WHERE school_id = ? AND status = 'active'").get(schoolId) as { cnt: number }
    ).cnt;

    const totalRevenueMinor = Number(incomeRow.total || 0);
    const totalExpensesPaidMinor = Number(expensesPaidRow.total || 0);
    const netResultMinor = totalRevenueMinor - totalExpensesPaidMinor;
    const invoicedOutstandingMinor = Math.max(0, Number(invoicesRow.billed || 0) - Number(invoicesRow.collected || 0));

    res.json({
      currencyCode: ctx.school.currency_code,
      totalRevenueMinor,
      totalExpensesPaidMinor,
      totalExpensesPendingMinor: Number(expensesPendingRow.total || 0),
      pendingExpensesCount: Number(expensesPendingRow.cnt || 0),
      netResultMinor,
      invoicedTotalMinor: Number(invoicesRow.billed || 0),
      invoicedCollectedMinor: Number(invoicesRow.collected || 0),
      invoicedOutstandingMinor,
      invoicesCount: Number(invoicesRow.cnt || 0),
      pendingPromisesCount: Number(promisesRow.cnt || 0),
      pendingPromisesMinor: Number(promisesRow.total || 0),
      scholarshipsCount,
      budgetsCount,
    });
  });

  // ---------------------------------------------------------------------------
  // MODULE 1 — FACTURATION SCOLAIRE
  // ---------------------------------------------------------------------------
  router.get('/invoices', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT i.*, s.last_name, s.first_name, s.matricule
         FROM invoices i
         JOIN students s ON s.id = i.student_id AND s.school_id = i.school_id
         WHERE i.school_id = ?
         ORDER BY i.id DESC
         LIMIT 200`
      )
      .all(schoolId) as unknown as Array<Record<string, unknown>>;

    res.json({
      invoices: rows.map((r) => ({
        id: r.id,
        invoiceNumber: r.invoice_number,
        studentId: r.student_id,
        studentName: `${r.last_name} ${r.first_name}`.trim(),
        matricule: r.matricule,
        currencyCode: r.currency_code,
        subtotalMinor: r.subtotal_minor,
        discountMinor: r.discount_minor,
        totalMinor: r.total_minor,
        paidMinor: r.paid_minor,
        status: r.status,
        issuedAt: r.issued_at,
        dueDate: r.due_date,
        note: r.note,
      })),
    });
  });

  router.post('/invoices', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const schema = z.object({
      studentId: z.number().int().positive(),
      dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      note: z.string().trim().max(240).optional().default(''),
      discountMinor: z.number().int().min(0).max(500000000).optional().default(0),
      lines: z
        .array(
          z.object({
            feeItemId: z.number().int().positive().nullable().optional().default(null),
            category: z.enum(['tuition', 'registration', 'ancillary']),
            description: z.string().trim().min(2).max(160),
            quantity: z.number().int().min(1).max(100).optional().default(1),
            unitAmountMinor: z.number().int().min(0).max(500000000),
          })
        )
        .min(1)
        .max(30),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid invoice.' });
      return;
    }

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    const student = db.prepare('SELECT id, last_name, first_name FROM students WHERE id = ? AND school_id = ?').get(parsed.data.studentId, schoolId) as
      | { id: number; last_name: string; first_name: string }
      | undefined;
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    for (const line of parsed.data.lines) {
      if (line.feeItemId) {
        const fee = db.prepare('SELECT id FROM fee_items WHERE id = ? AND school_id = ?').get(line.feeItemId, schoolId);
        if (!fee) {
          res.status(404).json({ error: 'Referenced fee item not found.' });
          return;
        }
      }
    }

    const subtotalMinor = sumMinor(parsed.data.lines.map((l) => l.quantity * l.unitAmountMinor));
    const discountMinor = Math.min(subtotalMinor, parsed.data.discountMinor);
    const totalMinor = Math.max(0, subtotalMinor - discountMinor);
    const issuedAt = getTodayIso();

    const result = runInTransaction(() => {
      const invoiceNumber = nextSequenceNumber(db, schoolId, 'invoice_sequence', 'INV', issuedAt);
      const info = db
        .prepare(
          `INSERT INTO invoices (
             school_id, student_id, academic_year_id, invoice_number, currency_code,
             subtotal_minor, discount_minor, total_minor, paid_minor, status,
             issued_at, due_date, note, created_by_user_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'issued', ?, ?, ?, ?)`
        )
        .run(
          schoolId,
          parsed.data.studentId,
          ctx.activeYear?.id ?? null,
          invoiceNumber,
          ctx.school.currency_code,
          subtotalMinor,
          discountMinor,
          totalMinor,
          issuedAt,
          parsed.data.dueDate,
          parsed.data.note,
          req.auth!.userId > 0 ? req.auth!.userId : null
        );
      const invoiceId = Number(info.lastInsertRowid);

      const lineStmt = db.prepare(
        `INSERT INTO invoice_lines (school_id, invoice_id, fee_item_id, category, description, quantity, unit_amount_minor, total_minor)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const l of parsed.data.lines) {
        lineStmt.run(schoolId, invoiceId, l.feeItemId, l.category, l.description, l.quantity, l.unitAmountMinor, l.quantity * l.unitAmountMinor);
      }

      if (totalMinor > 0) {
        postBalancedJournalEntry({
          schoolId,
          academicYearId: ctx.activeYear?.id ?? null,
          entryDate: issuedAt,
          description: `Invoice ${invoiceNumber} — ${student.last_name} ${student.first_name}`,
          sourceType: 'invoice',
          sourceId: invoiceId,
          currencyCode: ctx.school.currency_code,
          userId: req.auth!.userId > 0 ? req.auth!.userId : null,
          lines: [
            { accountCode: '1200', debitMinor: totalMinor, creditMinor: 0, memo: invoiceNumber },
            { accountCode: '4000', debitMinor: 0, creditMinor: totalMinor, memo: invoiceNumber },
          ],
        });
      }

      writeAuditLog({
        schoolId,
        userId: req.auth!.userId,
        userName: req.auth!.fullName,
        action: 'INVOICE_CREATED',
        entityType: 'invoice',
        entityId: invoiceId,
        details: `Invoice ${invoiceNumber} issued (${totalMinor} ${ctx.school.currency_code}).`,
      });
      return { id: invoiceId, invoiceNumber, totalMinor };
    });

    res.status(201).json(result);
  });

  // ---------------------------------------------------------------------------
  // MODULE 3 — PROMESSES DE PAIEMENT (SUIVI DES IMPAYÉS)
  // ---------------------------------------------------------------------------
  router.get('/promises', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const rows = getDb()
      .prepare(
        `SELECT p.*, s.last_name, s.first_name
         FROM payment_promises p
         JOIN students s ON s.id = p.student_id AND s.school_id = p.school_id
         WHERE p.school_id = ?
         ORDER BY p.promised_date ASC, p.id DESC
         LIMIT 200`
      )
      .all(schoolId) as unknown as Array<Record<string, unknown>>;

    res.json({
      promises: rows.map((r) => ({
        id: r.id,
        studentId: r.student_id,
        studentName: `${r.last_name} ${r.first_name}`.trim(),
        invoiceId: r.invoice_id,
        promisedAmountMinor: r.promised_amount_minor,
        currencyCode: r.currency_code,
        promisedDate: r.promised_date,
        status: r.status,
        note: r.note,
      })),
    });
  });

  router.post('/promises', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const schema = z.object({
      studentId: z.number().int().positive(),
      invoiceId: z.number().int().positive().nullable().optional().default(null),
      promisedAmountMinor: z.number().int().positive().max(500000000),
      promisedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      note: z.string().trim().max(240).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid promise.' });
      return;
    }

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    if (!db.prepare('SELECT id FROM students WHERE id = ? AND school_id = ?').get(parsed.data.studentId, schoolId)) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    if (parsed.data.invoiceId && !db.prepare('SELECT id FROM invoices WHERE id = ? AND school_id = ?').get(parsed.data.invoiceId, schoolId)) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO payment_promises (school_id, student_id, invoice_id, promised_amount_minor, currency_code, promised_date, note, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        schoolId,
        parsed.data.studentId,
        parsed.data.invoiceId,
        parsed.data.promisedAmountMinor,
        ctx.school.currency_code,
        parsed.data.promisedDate,
        parsed.data.note,
        req.auth!.userId > 0 ? req.auth!.userId : null
      );
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  // ---------------------------------------------------------------------------
  // MODULE 4 — FOURNISSEURS & DÉPENSES (AVEC ÉCRITURE COMPTABLE AUTOMATIQUE)
  // ---------------------------------------------------------------------------
  router.get('/vendors', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const rows = getDb()
      .prepare('SELECT * FROM vendors WHERE school_id = ? ORDER BY name ASC')
      .all(schoolId) as unknown as Array<Record<string, unknown>>;
    res.json({
      vendors: rows.map((v) => ({
        id: v.id,
        name: v.name,
        category: v.category,
        contactName: v.contact_name,
        phone: v.phone,
        email: v.email,
        taxId: v.tax_id,
        isActive: Boolean(v.is_active),
      })),
    });
  });

  router.post('/vendors', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      category: z.string().trim().max(60).optional().default('general'),
      contactName: z.string().trim().max(100).optional().default(''),
      phone: z.string().trim().max(32).optional().default(''),
      email: z.string().trim().email().or(z.literal('')).optional().default(''),
      taxId: z.string().trim().max(60).optional().default(''),
      address: z.string().trim().max(200).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid vendor.' });
      return;
    }

    const info = getDb()
      .prepare(
        'INSERT INTO vendors (school_id, name, category, contact_name, phone, email, tax_id, address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        schoolId,
        parsed.data.name,
        parsed.data.category,
        parsed.data.contactName,
        parsed.data.phone,
        parsed.data.email,
        parsed.data.taxId,
        parsed.data.address
      );
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.get('/expenses', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const rows = getDb()
      .prepare(
        `SELECT e.*, v.name AS vendor_name
         FROM expenses e
         LEFT JOIN vendors v ON v.id = e.vendor_id AND v.school_id = e.school_id
         WHERE e.school_id = ?
         ORDER BY e.expense_date DESC, e.id DESC
         LIMIT 200`
      )
      .all(schoolId) as unknown as Array<Record<string, unknown>>;

    res.json({
      expenses: rows.map((e) => ({
        id: e.id,
        expenseNumber: e.expense_number,
        vendorId: e.vendor_id,
        vendorName: e.vendor_name || '',
        category: e.category,
        description: e.description,
        amountMinor: e.amount_minor,
        currencyCode: e.currency_code,
        expenseDate: e.expense_date,
        paymentMethod: e.payment_method,
        reference: e.reference,
        status: e.status,
      })),
    });
  });

  router.post('/expenses', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;

    const schema = z.object({
      vendorId: z.number().int().positive().nullable().optional().default(null),
      category: z.enum(['salaries', 'utilities', 'rent', 'supplies', 'maintenance', 'operations']).optional().default('operations'),
      description: z.string().trim().min(2).max(200),
      amountMinor: z.number().int().positive().max(500000000),
      expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      paymentMethod: z.string().trim().min(2).max(40).optional().default('cash'),
      reference: z.string().trim().max(80).optional().default(''),
      markAsPaid: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !isValidPaymentMethod(parsed.data.paymentMethod)) {
      res.status(400).json({ error: parsed.success ? 'Unsupported payment method.' : parsed.error.issues[0]?.message || 'Invalid expense.' });
      return;
    }

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    if (parsed.data.vendorId && !db.prepare('SELECT id FROM vendors WHERE id = ? AND school_id = ?').get(parsed.data.vendorId, schoolId)) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }

    const expenseDate = parsed.data.expenseDate || getTodayIso();
    const status = parsed.data.markAsPaid ? 'paid' : 'approved';

    const created = runInTransaction(() => {
      const expenseNumber = nextSequenceNumber(db, schoolId, 'expense_sequence', 'EXP', expenseDate);
      const info = db
        .prepare(
          `INSERT INTO expenses (
             school_id, academic_year_id, vendor_id, expense_number, category, description,
             amount_minor, currency_code, expense_date, payment_method, reference, status,
             created_by_user_id, approved_by_user_id, paid_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          schoolId,
          ctx.activeYear?.id ?? null,
          parsed.data.vendorId,
          expenseNumber,
          parsed.data.category,
          parsed.data.description,
          parsed.data.amountMinor,
          ctx.school.currency_code,
          expenseDate,
          parsed.data.paymentMethod,
          parsed.data.reference,
          status,
          req.auth!.userId > 0 ? req.auth!.userId : null,
          req.auth!.userId > 0 ? req.auth!.userId : null,
          parsed.data.markAsPaid ? new Date().toISOString() : null
        );
      const expenseId = Number(info.lastInsertRowid);

      if (parsed.data.markAsPaid) {
        const expAcc =
          parsed.data.category === 'salaries'
            ? '5000'
            : parsed.data.category === 'utilities' || parsed.data.category === 'rent'
              ? '5100'
              : '5200';
        const cashAcc = parsed.data.paymentMethod === 'cash' ? '1010' : '1020';
        postBalancedJournalEntry({
          schoolId,
          academicYearId: ctx.activeYear?.id ?? null,
          entryDate: expenseDate,
          description: `Expense ${expenseNumber} — ${parsed.data.description}`,
          sourceType: 'expense',
          sourceId: expenseId,
          currencyCode: ctx.school.currency_code,
          userId: req.auth!.userId > 0 ? req.auth!.userId : null,
          lines: [
            { accountCode: expAcc, debitMinor: parsed.data.amountMinor, creditMinor: 0, memo: expenseNumber },
            { accountCode: cashAcc, debitMinor: 0, creditMinor: parsed.data.amountMinor, memo: expenseNumber },
          ],
        });
      }

      writeAuditLog({
        schoolId,
        userId: req.auth!.userId,
        userName: req.auth!.fullName,
        action: 'EXPENSE_CREATED',
        entityType: 'expense',
        entityId: expenseId,
        details: `Expense ${expenseNumber} (${parsed.data.amountMinor} ${ctx.school.currency_code}, ${status}).`,
      });
      return { id: expenseId, expenseNumber, status };
    });

    res.status(201).json(created);
  });

  // ---------------------------------------------------------------------------
  // MODULE 5 — BUDGETS (PRÉVISIONNEL VS RÉEL)
  // ---------------------------------------------------------------------------
  router.get('/budgets', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const db = getDb();
    const budgets = db
      .prepare('SELECT * FROM budgets WHERE school_id = ? ORDER BY id DESC')
      .all(schoolId) as unknown as Array<Record<string, unknown>>;

    const result = budgets.map((b) => {
      const lines = db
        .prepare('SELECT id, line_type, category, planned_amount_minor FROM budget_lines WHERE school_id = ? AND budget_id = ?')
        .all(schoolId, Number(b.id)) as unknown as Array<{ id: number; line_type: string; category: string; planned_amount_minor: number }>;

      const actualIncome = Number(
        (
          db
            .prepare(
              "SELECT COALESCE(SUM(COALESCE(amount_minor, amount_xaf)), 0) AS total FROM payments WHERE school_id = ? AND status = 'valid' AND paid_at BETWEEN ? AND ?"
            )
            .get(schoolId, String(b.start_date), String(b.end_date)) as { total: number }
        ).total || 0
      );
      const actualExpense = Number(
        (
          db
            .prepare(
              "SELECT COALESCE(SUM(amount_minor), 0) AS total FROM expenses WHERE school_id = ? AND status = 'paid' AND expense_date BETWEEN ? AND ?"
            )
            .get(schoolId, String(b.start_date), String(b.end_date)) as { total: number }
        ).total || 0
      );
      const plannedIncome = sumMinor(lines.filter((l) => l.line_type === 'income').map((l) => l.planned_amount_minor));
      const plannedExpense = sumMinor(lines.filter((l) => l.line_type === 'expense').map((l) => l.planned_amount_minor));

      return {
        id: b.id,
        name: b.name,
        currencyCode: b.currency_code,
        startDate: b.start_date,
        endDate: b.end_date,
        status: b.status,
        plannedIncomeMinor: plannedIncome,
        actualIncomeMinor: actualIncome,
        incomeExecutionPercent: computeRatePercentMinor(actualIncome, plannedIncome),
        plannedExpenseMinor: plannedExpense,
        actualExpenseMinor: actualExpense,
        expenseExecutionPercent: computeRatePercentMinor(actualExpense, plannedExpense),
        lines: lines.map((l) => ({
          id: l.id,
          lineType: l.line_type,
          category: l.category,
          plannedAmountMinor: l.planned_amount_minor,
        })),
      };
    });

    res.json({ budgets: result });
  });

  router.post('/budgets', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      lines: z
        .array(
          z.object({
            lineType: z.enum(['income', 'expense']),
            category: z.string().trim().min(2).max(60),
            plannedAmountMinor: z.number().int().min(0).max(5000000000),
          })
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid budget.' });
      return;
    }

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    const id = runInTransaction(() => {
      const info = db
        .prepare(
          `INSERT INTO budgets (school_id, academic_year_id, name, currency_code, start_date, end_date, status, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`
        )
        .run(
          schoolId,
          ctx.activeYear?.id ?? null,
          parsed.data.name,
          ctx.school.currency_code,
          parsed.data.startDate,
          parsed.data.endDate,
          req.auth!.userId > 0 ? req.auth!.userId : null
        );
      const budgetId = Number(info.lastInsertRowid);
      const lineStmt = db.prepare(
        'INSERT INTO budget_lines (school_id, budget_id, line_type, category, planned_amount_minor) VALUES (?, ?, ?, ?, ?)'
      );
      for (const l of parsed.data.lines) {
        lineStmt.run(schoolId, budgetId, l.lineType, l.category, l.plannedAmountMinor);
      }
      return budgetId;
    });

    res.status(201).json({ id });
  });

  // ---------------------------------------------------------------------------
  // MODULE 6 — COMPTABILITÉ (PLAN COMPTABLE & JOURNAL EN PARTIE DOUBLE)
  // ---------------------------------------------------------------------------
  router.get('/accounts', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    ensureDefaultChartOfAccounts(schoolId);
    const rows = getDb()
      .prepare('SELECT id, code, name, account_type, is_system, is_active FROM chart_of_accounts WHERE school_id = ? ORDER BY code ASC')
      .all(schoolId) as unknown as Array<Record<string, unknown>>;
    res.json({
      accounts: rows.map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
        accountType: a.account_type,
        isSystem: Boolean(a.is_system),
        isActive: Boolean(a.is_active),
      })),
    });
  });

  router.get('/journal', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const db = getDb();
    const entries = db
      .prepare('SELECT * FROM journal_entries WHERE school_id = ? ORDER BY entry_date DESC, id DESC LIMIT 100')
      .all(schoolId) as unknown as Array<Record<string, unknown>>;

    const result = entries.map((e) => {
      const lines = db
        .prepare(
          `SELECT jl.debit_minor, jl.credit_minor, jl.memo, coa.code, coa.name
           FROM journal_lines jl
           JOIN chart_of_accounts coa ON coa.id = jl.account_id AND coa.school_id = jl.school_id
           WHERE jl.school_id = ? AND jl.entry_id = ?`
        )
        .all(schoolId, Number(e.id)) as unknown as Array<Record<string, unknown>>;

      return {
        id: e.id,
        entryNumber: e.entry_number,
        entryDate: e.entry_date,
        description: e.description,
        sourceType: e.source_type,
        currencyCode: e.currency_code,
        status: e.status,
        lines: lines.map((l) => ({
          accountCode: l.code,
          accountName: l.name,
          debitMinor: l.debit_minor,
          creditMinor: l.credit_minor,
          memo: l.memo,
        })),
      };
    });

    res.json({ entries: result });
  });

  // ---------------------------------------------------------------------------
  // MODULE 8 — CATALOGUE DES BOURSES ET REMISES
  // ---------------------------------------------------------------------------
  router.get('/scholarships', ...requireSchoolAccess, (req, res) => {
    const schoolId = req.auth!.schoolId!;
    const rows = getDb()
      .prepare('SELECT * FROM scholarships WHERE school_id = ? ORDER BY id DESC')
      .all(schoolId) as unknown as Array<Record<string, unknown>>;
    res.json({
      scholarships: rows.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        discountType: s.discount_type,
        amountMinor: s.amount_minor,
        percentBps: s.percent_bps,
        currencyCode: s.currency_code,
        description: s.description,
        isActive: Boolean(s.is_active),
      })),
    });
  });

  router.post('/scholarships', ...requireSchoolAccess, requireRole('director'), (req, res) => {
    const schoolId = req.auth!.schoolId!;
    if (!ensureSchoolWritable(schoolId, res)) return;
    const schema = z.object({
      code: z.string().trim().min(2).max(32),
      name: z.string().trim().min(2).max(120),
      discountType: z.enum(['fixed', 'percent']),
      amountMinor: z.number().int().min(0).max(500000000).optional().default(0),
      percentBps: z.number().int().min(0).max(10000).optional().default(0),
      description: z.string().trim().max(240).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid scholarship.' });
      return;
    }

    const db = getDb();
    const ctx = getSchoolContext(schoolId)!;
    try {
      const info = db
        .prepare(
          `INSERT INTO scholarships (school_id, code, name, discount_type, amount_minor, percent_bps, currency_code, description)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          schoolId,
          parsed.data.code.toUpperCase(),
          parsed.data.name,
          parsed.data.discountType,
          parsed.data.discountType === 'fixed' ? parsed.data.amountMinor : 0,
          parsed.data.discountType === 'percent' ? parsed.data.percentBps : 0,
          ctx.school.currency_code,
          parsed.data.description
        );
      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: 'Scholarship code already exists for this institution.' });
    }
  });

  return router;
}
