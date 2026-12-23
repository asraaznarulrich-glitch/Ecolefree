/**
 * École Free — Script de jeu de données pilote (à lancer manuellement pour tester).
 * Usage : PILOT_DIRECTOR_PASSWORD=votre_mot_de_passe tsx backend/seed.ts
 */
import 'dotenv/config';
import { hashPassword } from './auth.ts';
import { getDb, runInTransaction } from './db.ts';

const pilotPassword = process.env.PILOT_DIRECTOR_PASSWORD;
if (!pilotPassword || pilotPassword.length < 6) {
  console.error('Définissez PILOT_DIRECTOR_PASSWORD (6 caractères min.) pour exécuter le script pilote.');
  process.exit(1);
}

const db = getDb();
const existing = db.prepare("SELECT id FROM users WHERE identifier = 'directeur@etoile-ndj.td'").get();
if (existing) {
  console.log('L’école pilote existe déjà dans la base.');
  process.exit(0);
}

runInTransaction(() => {
  const schoolRes = db
    .prepare(
      `INSERT INTO schools (name, city, neighborhood, phone, subscription_status, subscription_end_date, monthly_fee_xaf)
       VALUES (?, ?, ?, ?, 'trial', date('now', '+30 days'), 10000)`
    )
    .run('Complexe Scolaire Étoile du Chari', "N'Djaména", 'Moursal', '66 20 30 40');
  const schoolId = Number(schoolRes.lastInsertRowid);

  const userRes = db
    .prepare(
      `INSERT INTO users (school_id, full_name, identifier, password_hash, role)
       VALUES (?, ?, ?, ?, 'director')`
    )
    .run(schoolId, 'M. Mahamat Idriss', 'directeur@etoile-ndj.td', hashPassword(pilotPassword));
  const userId = Number(userRes.lastInsertRowid);

  const yearRes = db
    .prepare(
      `INSERT INTO academic_years (school_id, label, start_date, end_date, is_active)
       VALUES (?, '2026-2027', '2026-09-15', '2027-06-30', 1)`
    )
    .run(schoolId);
  const yearId = Number(yearRes.lastInsertRowid);

  const c1 = Number(
    db
      .prepare('INSERT INTO classes (school_id, academic_year_id, name, level, annual_fee_xaf) VALUES (?, ?, ?, ?, ?)')
      .run(schoolId, yearId, '6e A', 'Collège', 120000).lastInsertRowid
  );
  const c2 = Number(
    db
      .prepare('INSERT INTO classes (school_id, academic_year_id, name, level, annual_fee_xaf) VALUES (?, ?, ?, ?, ?)')
      .run(schoolId, yearId, '3e A', 'Collège', 150000).lastInsertRowid
  );

  const insertInst = db.prepare(
    'INSERT INTO installments (school_id, class_id, number, label, amount_xaf, due_date) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertInst.run(schoolId, c1, 1, 'Tranche 1', 50000, '2026-10-15');
  insertInst.run(schoolId, c1, 2, 'Tranche 2', 40000, '2026-12-15');
  insertInst.run(schoolId, c1, 3, 'Tranche 3', 30000, '2027-02-15');

  insertInst.run(schoolId, c2, 1, 'Tranche 1', 60000, '2026-10-15');
  insertInst.run(schoolId, c2, 2, 'Tranche 2', 50000, '2026-12-15');
  insertInst.run(schoolId, c2, 3, 'Tranche 3', 40000, '2027-02-15');

  const insertStudent = db.prepare(
    `INSERT INTO students (school_id, class_id, matricule, last_name, first_name, parent_name, parent_phone, discount_xaf, discount_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const s1 = Number(insertStudent.run(schoolId, c1, '2026-0001', 'ABAKAR', 'Amina', 'M. Abakar Saleh', '66 11 22 33', 0, '').lastInsertRowid);
  const s2 = Number(insertStudent.run(schoolId, c1, '2026-0002', 'ABAKAR', 'Youssouf', 'M. Abakar Saleh', '66 11 22 33', 10000, 'Fratrie (2e enfant)').lastInsertRowid);
  const s3 = Number(insertStudent.run(schoolId, c2, '2026-0003', 'NGARMADJ', 'Grace', 'Mme Sylvie Ngarmadj', '99 44 55 66', 0, '').lastInsertRowid);

  db.prepare(
    `INSERT INTO payments (school_id, student_id, receipt_number, amount_xaf, paid_at, method, created_by_user_id, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(schoolId, s1, `EF-2026-${String(schoolId).padStart(3, '0')}-00001`, 90000, '2026-10-12', 'cash', userId, 'M. Mahamat Idriss');

  db.prepare(
    `INSERT INTO payments (school_id, student_id, receipt_number, amount_xaf, paid_at, method, created_by_user_id, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(schoolId, s2, `EF-2026-${String(schoolId).padStart(3, '0')}-00002`, 50000, '2026-10-14', 'airtel_money', userId, 'M. Mahamat Idriss');

  db.prepare(
    `INSERT INTO payments (school_id, student_id, receipt_number, amount_xaf, paid_at, method, created_by_user_id, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(schoolId, s3, `EF-2026-${String(schoolId).padStart(3, '0')}-00003`, 60000, '2026-10-10', 'moov_money', userId, 'M. Mahamat Idriss');

  db.prepare('UPDATE schools SET receipt_sequence = 3 WHERE id = ?').run(schoolId);
  console.log('École pilote créée avec succès : directeur@etoile-ndj.td');
});
