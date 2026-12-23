/**
 * École Free International — Migrations idempotentes sans perte de données.
 * Conserve toutes les tables, colonnes historiques et lignes existantes (notamment TD/XAF).
 */
import type { DatabaseSync } from 'node:sqlite';

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<{ name: string }>;
  return cols.some((c) => c.name === column);
}

function addColumnIfMissing(db: DatabaseSync, table: string, column: string, definition: string): void {
  if (!hasColumn(db, table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

function getTableSql(db: DatabaseSync, table: string): string {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { sql?: string } | undefined;
  return row?.sql || '';
}

function isMigrationApplied(db: DatabaseSync, version: string): boolean {
  const row = db.prepare('SELECT version FROM schema_migrations WHERE version = ?').get(version);
  return Boolean(row);
}

function markMigrationApplied(db: DatabaseSync, version: string, description: string): void {
  db.prepare('INSERT INTO schema_migrations (version, description) VALUES (?, ?)').run(version, description);
}

export function runMigrations(
  db: DatabaseSync,
  createPreMigrationBackup?: (tag: string) => void
): { applied: string[] } {
  const applied: string[] = [];

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const needsV2 = !isMigrationApplied(db, '2026_02_international_core');
  if (needsV2) {
    // Sauvegarde de sécurité avant migration si des données existent déjà
    try {
      const schoolCount = (db.prepare('SELECT COUNT(*) AS cnt FROM schools').get() as { cnt: number }).cnt;
      if (schoolCount > 0 && createPreMigrationBackup) {
        createPreMigrationBackup('pre_v2_intl');
      }
    } catch {
      // Table nouvellement créée
    }

    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      // 1. Extension de la table schools (multi-pays, multi-devises, i18n, type d'établissement)
      addColumnIfMissing(db, 'schools', 'country_code', "TEXT NOT NULL DEFAULT 'TD'");
      addColumnIfMissing(db, 'schools', 'region', "TEXT NOT NULL DEFAULT ''");
      addColumnIfMissing(db, 'schools', 'address', "TEXT NOT NULL DEFAULT ''");
      addColumnIfMissing(db, 'schools', 'dial_code', "TEXT NOT NULL DEFAULT '+235'");
      addColumnIfMissing(db, 'schools', 'currency_code', "TEXT NOT NULL DEFAULT 'XAF'");
      addColumnIfMissing(db, 'schools', 'currency_exponent', 'INTEGER NOT NULL DEFAULT 0');
      addColumnIfMissing(db, 'schools', 'timezone', "TEXT NOT NULL DEFAULT 'Africa/Ndjamena'");
      addColumnIfMissing(db, 'schools', 'date_format', "TEXT NOT NULL DEFAULT 'DD/MM/YYYY'");
      addColumnIfMissing(db, 'schools', 'number_format', "TEXT NOT NULL DEFAULT 'fr-FR'");
      addColumnIfMissing(db, 'schools', 'default_locale', "TEXT NOT NULL DEFAULT 'fr'");
      addColumnIfMissing(db, 'schools', 'institution_type', "TEXT NOT NULL DEFAULT 'middle_school'");
      addColumnIfMissing(db, 'schools', 'sector', "TEXT NOT NULL DEFAULT 'private'");
      addColumnIfMissing(db, 'schools', 'monthly_fee_minor', 'INTEGER NOT NULL DEFAULT 10000');

      db.exec('UPDATE schools SET monthly_fee_minor = monthly_fee_xaf WHERE monthly_fee_minor = 10000 AND monthly_fee_xaf != 10000;');

      // 2. Langue préférée par utilisateur
      addColumnIfMissing(db, 'users', 'preferred_locale', "TEXT NOT NULL DEFAULT 'fr'");

      // 3. Découpage scolaire flexible (annuel, semestre, trimestre, mensuel, personnalisé)
      addColumnIfMissing(db, 'academic_years', 'period_type', "TEXT NOT NULL DEFAULT 'annual'");

      // 4. Montants en unités mineures sur classes, tranches et élèves
      addColumnIfMissing(db, 'classes', 'annual_fee_minor', 'INTEGER');
      db.exec('UPDATE classes SET annual_fee_minor = annual_fee_xaf WHERE annual_fee_minor IS NULL;');

      addColumnIfMissing(db, 'installments', 'amount_minor', 'INTEGER');
      db.exec('UPDATE installments SET amount_minor = amount_xaf WHERE amount_minor IS NULL;');

      addColumnIfMissing(db, 'students', 'discount_minor', 'INTEGER');
      db.exec('UPDATE students SET discount_minor = discount_xaf WHERE discount_minor IS NULL;');
      addColumnIfMissing(db, 'students', 'preferred_locale', "TEXT NOT NULL DEFAULT ''");
      addColumnIfMissing(db, 'students', 'parent_email', "TEXT NOT NULL DEFAULT ''");
      addColumnIfMissing(db, 'students', 'is_anonymized', 'INTEGER NOT NULL DEFAULT 0');

      // 5. Reconstruction sécurisée de payments si l'ancien CHECK Chad-only est présent
      const paymentsSql = getTableSql(db, 'payments');
      if (/CHECK\s*\(\s*method\s+IN\s*\(/i.test(paymentsSql)) {
        db.exec(`
          CREATE TABLE payments_v2 (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
            student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
            installment_id INTEGER REFERENCES installments(id) ON DELETE SET NULL,
            receipt_number TEXT NOT NULL UNIQUE,
            amount_xaf INTEGER NOT NULL CHECK (amount_xaf > 0),
            amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
            currency_code TEXT NOT NULL DEFAULT 'XAF',
            fee_category TEXT NOT NULL DEFAULT 'tuition',
            paid_at TEXT NOT NULL,
            method TEXT NOT NULL,
            provider_key TEXT NOT NULL DEFAULT 'manual',
            reference TEXT NOT NULL DEFAULT '',
            note TEXT NOT NULL DEFAULT '',
            created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            created_by_name TEXT NOT NULL DEFAULT '',
            client_temp_id TEXT,
            status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'cancelled')),
            cancel_reason TEXT NOT NULL DEFAULT '',
            cancelled_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            cancelled_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
        `);
        db.exec(`
          INSERT INTO payments_v2 (
            id, school_id, student_id, installment_id, receipt_number,
            amount_xaf, amount_minor, currency_code, fee_category,
            paid_at, method, provider_key, reference, note,
            created_by_user_id, created_by_name, client_temp_id,
            status, cancel_reason, cancelled_by_user_id, cancelled_at, created_at
          )
          SELECT
            id, school_id, student_id, installment_id, receipt_number,
            amount_xaf, amount_xaf, 'XAF', 'tuition',
            paid_at, method, 'manual', reference, note,
            created_by_user_id, created_by_name, client_temp_id,
            status, cancel_reason, cancelled_by_user_id, cancelled_at, created_at
          FROM payments;
        `);
        db.exec('DROP TABLE payments;');
        db.exec('ALTER TABLE payments_v2 RENAME TO payments;');
        db.exec('CREATE INDEX IF NOT EXISTS idx_payments_school_student ON payments(school_id, student_id);');
        db.exec('CREATE INDEX IF NOT EXISTS idx_payments_school_date ON payments(school_id, paid_at);');
        db.exec(
          'CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_client_temp ON payments(school_id, client_temp_id) WHERE client_temp_id IS NOT NULL;'
        );
      } else {
        addColumnIfMissing(db, 'payments', 'amount_minor', 'INTEGER');
        db.exec('UPDATE payments SET amount_minor = amount_xaf WHERE amount_minor IS NULL;');
        addColumnIfMissing(db, 'payments', 'currency_code', "TEXT NOT NULL DEFAULT 'XAF'");
        addColumnIfMissing(db, 'payments', 'fee_category', "TEXT NOT NULL DEFAULT 'tuition'");
        addColumnIfMissing(db, 'payments', 'provider_key', "TEXT NOT NULL DEFAULT 'manual'");
      }

      // 6. Nouvelles tables internationales
      db.exec(`
        CREATE TABLE IF NOT EXISTS fee_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          category TEXT NOT NULL CHECK (category IN ('tuition', 'registration', 'ancillary')),
          amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
          currency_code TEXT NOT NULL DEFAULT 'XAF',
          due_date TEXT,
          is_mandatory INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_fee_items_school ON fee_items(school_id);

        CREATE TABLE IF NOT EXISTS payment_methods_config (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          method_key TEXT NOT NULL,
          provider_key TEXT NOT NULL DEFAULT 'manual',
          is_enabled INTEGER NOT NULL DEFAULT 1,
          instructions TEXT NOT NULL DEFAULT '',
          UNIQUE (school_id, method_key)
        );

        CREATE TABLE IF NOT EXISTS subscription_plans (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          code TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          country_code TEXT NOT NULL DEFAULT 'GLOBAL',
          currency_code TEXT NOT NULL,
          monthly_price_minor INTEGER NOT NULL CHECK (monthly_price_minor >= 0),
          annual_price_minor INTEGER NOT NULL CHECK (annual_price_minor >= 0),
          max_students INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS subscription_invoices (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          plan_code TEXT NOT NULL DEFAULT '',
          invoice_number TEXT NOT NULL UNIQUE,
          billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'annual')),
          amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
          currency_code TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('pending', 'paid', 'void')),
          period_start TEXT NOT NULL,
          period_end TEXT NOT NULL,
          payment_method TEXT NOT NULL DEFAULT 'manual',
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_sub_invoices_school ON subscription_invoices(school_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS communication_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
          channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'email', 'sms', 'internal')),
          locale TEXT NOT NULL DEFAULT 'fr',
          recipient TEXT NOT NULL,
          subject TEXT NOT NULL DEFAULT '',
          body_preview TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'initiated',
          created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_comm_logs_school ON communication_logs(school_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS notifications (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          body TEXT NOT NULL,
          locale TEXT NOT NULL DEFAULT 'fr',
          is_read INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_notifications_school ON notifications(school_id, is_read, created_at DESC);
      `);

      // 7. Initialisation des plans tarifaires régionaux (si table vide)
      const plansCount = (db.prepare('SELECT COUNT(*) AS cnt FROM subscription_plans').get() as { cnt: number }).cnt;
      if (plansCount === 0) {
        const insPlan = db.prepare(`
          INSERT INTO subscription_plans (code, name, country_code, currency_code, monthly_price_minor, annual_price_minor, max_students)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        insPlan.run('CEMAC_STANDARD', 'CEMAC Standard (XAF)', 'TD', 'XAF', 10000, 100000, 0);
        insPlan.run('UEMOA_STANDARD', 'UEMOA Standard (XOF)', 'SN', 'XOF', 10000, 100000, 0);
        insPlan.run('NG_STANDARD', 'Nigeria Standard (NGN)', 'NG', 'NGN', 1500000, 15000000, 0);
        insPlan.run('KE_STANDARD', 'East Africa Standard (KES)', 'KE', 'KES', 250000, 2500000, 0);
        insPlan.run('EU_STANDARD', 'Europe Standard (EUR)', 'FR', 'EUR', 2900, 29000, 0);
        insPlan.run('GLOBAL_USD', 'Global Standard (USD)', 'GLOBAL', 'USD', 2900, 29000, 0);
        insPlan.run('UK_STANDARD', 'UK Standard (GBP)', 'GB', 'GBP', 2500, 25000, 0);
        insPlan.run('BR_STANDARD', 'Brasil Standard (BRL)', 'BR', 'BRL', 9900, 99000, 0);
      }

      markMigrationApplied(
        db,
        '2026_02_international_core',
        'Evolution internationale multi-langues (FR/EN/ES/AR/PT), multi-pays, ISO 4217 minor units, E.164, frais annexes, plans multi-devises, conformite.'
      );
      applied.push('2026_02_international_core');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Migration 2026_03 : Fondation ERP Financier (8 modules sans duplication ni perte de données)
  if (!isMigrationApplied(db, '2026_03_financial_erp_foundation')) {
    try {
      const schoolCount = (db.prepare('SELECT COUNT(*) AS cnt FROM schools').get() as { cnt: number }).cnt;
      if (schoolCount > 0 && createPreMigrationBackup) {
        createPreMigrationBackup('pre_v3_fin_erp');
      }
    } catch {
      // Base neuve
    }

    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      // Séquences séquentielles isolées par établissement
      addColumnIfMissing(db, 'schools', 'invoice_sequence', 'INTEGER NOT NULL DEFAULT 0');
      addColumnIfMissing(db, 'schools', 'expense_sequence', 'INTEGER NOT NULL DEFAULT 0');
      addColumnIfMissing(db, 'schools', 'journal_sequence', 'INTEGER NOT NULL DEFAULT 0');

      // Lien optionnel paiement -> facture scolaire (rétrocompatible NULL)
      addColumnIfMissing(db, 'payments', 'invoice_id', 'INTEGER REFERENCES invoices(id) ON DELETE SET NULL');

      db.exec(`
        -- Module 1 : Facturation scolaire
        CREATE TABLE IF NOT EXISTS invoices (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
          academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
          invoice_number TEXT NOT NULL UNIQUE,
          currency_code TEXT NOT NULL,
          subtotal_minor INTEGER NOT NULL CHECK (subtotal_minor >= 0),
          discount_minor INTEGER NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
          total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
          paid_minor INTEGER NOT NULL DEFAULT 0 CHECK (paid_minor >= 0),
          status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'partial', 'paid', 'overdue', 'void')),
          issued_at TEXT NOT NULL,
          due_date TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_invoices_school_student ON invoices(school_id, student_id);
        CREATE INDEX IF NOT EXISTS idx_invoices_school_status ON invoices(school_id, status, due_date);

        CREATE TABLE IF NOT EXISTS invoice_lines (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
          fee_item_id INTEGER REFERENCES fee_items(id) ON DELETE SET NULL,
          category TEXT NOT NULL CHECK (category IN ('tuition', 'registration', 'ancillary', 'discount')),
          description TEXT NOT NULL,
          quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
          unit_amount_minor INTEGER NOT NULL CHECK (unit_amount_minor >= 0),
          total_minor INTEGER NOT NULL CHECK (total_minor >= 0)
        );
        CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice ON invoice_lines(invoice_id);

        -- Module 3 : Suivi structuré des impayés (promesses de paiement ; complète communication_logs)
        CREATE TABLE IF NOT EXISTS payment_promises (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
          promised_amount_minor INTEGER NOT NULL CHECK (promised_amount_minor > 0),
          currency_code TEXT NOT NULL,
          promised_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'kept', 'broken', 'cancelled')),
          note TEXT NOT NULL DEFAULT '',
          created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_promises_school_status ON payment_promises(school_id, status, promised_date);

        -- Module 4 : Fournisseurs et dépenses
        CREATE TABLE IF NOT EXISTS vendors (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'general',
          contact_name TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          tax_id TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_vendors_school ON vendors(school_id);

        CREATE TABLE IF NOT EXISTS expenses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
          vendor_id INTEGER REFERENCES vendors(id) ON DELETE SET NULL,
          expense_number TEXT NOT NULL UNIQUE,
          category TEXT NOT NULL DEFAULT 'operations',
          description TEXT NOT NULL,
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          currency_code TEXT NOT NULL,
          expense_date TEXT NOT NULL,
          payment_method TEXT NOT NULL DEFAULT 'cash',
          reference TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'paid', 'void')),
          cancel_reason TEXT NOT NULL DEFAULT '',
          created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          approved_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          paid_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_expenses_school_date ON expenses(school_id, expense_date DESC);

        -- Module 5 : Budgets prévisionnels et lignes
        CREATE TABLE IF NOT EXISTS budgets (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          currency_code TEXT NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'closed')),
          created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_budgets_school ON budgets(school_id);

        CREATE TABLE IF NOT EXISTS budget_lines (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          budget_id INTEGER NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
          line_type TEXT NOT NULL CHECK (line_type IN ('income', 'expense')),
          category TEXT NOT NULL,
          planned_amount_minor INTEGER NOT NULL CHECK (planned_amount_minor >= 0),
          UNIQUE (budget_id, line_type, category)
        );
        CREATE INDEX IF NOT EXISTS idx_budget_lines_budget ON budget_lines(budget_id);

        -- Module 6 : Comptabilité en partie double
        CREATE TABLE IF NOT EXISTS chart_of_accounts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          code TEXT NOT NULL,
          name TEXT NOT NULL,
          account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'income', 'expense')),
          is_system INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE (school_id, code)
        );
        CREATE INDEX IF NOT EXISTS idx_coa_school ON chart_of_accounts(school_id);

        CREATE TABLE IF NOT EXISTS journal_entries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
          entry_number TEXT NOT NULL UNIQUE,
          entry_date TEXT NOT NULL,
          description TEXT NOT NULL,
          source_type TEXT NOT NULL DEFAULT 'manual',
          source_id INTEGER,
          currency_code TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'void')),
          created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_journal_school_date ON journal_entries(school_id, entry_date DESC);

        CREATE TABLE IF NOT EXISTS journal_lines (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
          account_id INTEGER NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
          debit_minor INTEGER NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
          credit_minor INTEGER NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
          memo TEXT NOT NULL DEFAULT '',
          CHECK ((debit_minor > 0 AND credit_minor = 0) OR (credit_minor > 0 AND debit_minor = 0))
        );
        CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines(entry_id);

        -- Module 8 : Catalogue de bourses et remises réutilisables
        CREATE TABLE IF NOT EXISTS scholarships (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          code TEXT NOT NULL,
          name TEXT NOT NULL,
          discount_type TEXT NOT NULL CHECK (discount_type IN ('fixed', 'percent')),
          amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (amount_minor >= 0),
          percent_bps INTEGER NOT NULL DEFAULT 0 CHECK (percent_bps >= 0 AND percent_bps <= 10000),
          currency_code TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE (school_id, code)
        );
        CREATE INDEX IF NOT EXISTS idx_scholarships_school ON scholarships(school_id);

        CREATE TABLE IF NOT EXISTS student_scholarships (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          scholarship_id INTEGER NOT NULL REFERENCES scholarships(id) ON DELETE RESTRICT,
          academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
          computed_discount_minor INTEGER NOT NULL CHECK (computed_discount_minor >= 0),
          reason TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
          approved_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_student_scholarships_school ON student_scholarships(school_id, student_id);
      `);

      markMigrationApplied(
        db,
        '2026_03_financial_erp_foundation',
        'Fondation ERP financier (facturation, promesses impayes, fournisseurs/depenses, budgets, comptabilite partie double, bourses/remises).'
      );
      applied.push('2026_03_financial_erp_foundation');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  return { applied };
}
