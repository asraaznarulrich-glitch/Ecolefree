/**
 * École Free International — Base de données SQLite (node:sqlite), migrations et sauvegardes automatiques.
 * Toutes les requêtes utilisent des requêtes préparées paramétrées (protection SQLi).
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from './migrations.ts';

const DEFAULT_DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.resolve(process.cwd(), 'backend/data/ecole_free.sqlite');

const DEFAULT_BACKUP_DIR = process.env.BACKUP_DIR
  ? path.resolve(process.cwd(), process.env.BACKUP_DIR)
  : path.resolve(process.cwd(), 'backend/backups');

let dbInstance: DatabaseSync | null = null;
let backupTimer: NodeJS.Timeout | null = null;

export function getDbPath(): string {
  return DEFAULT_DB_PATH;
}

export function getBackupDir(): string {
  return DEFAULT_BACKUP_DIR;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(DEFAULT_DB_PATH);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(DEFAULT_BACKUP_DIR, { recursive: true });

  const db = new DatabaseSync(DEFAULT_DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  const schemaPath = path.resolve(process.cwd(), 'backend/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  dbInstance = db;

  // Exécute les migrations internationales non destructives
  runMigrations(db, (tag) => {
    try {
      runDatabaseBackup(tag);
    } catch {
      // Ne bloque pas le démarrage si la sauvegarde préalable échoue sur un disque en lecture seule
    }
  });

  startDailyBackupScheduler();
  return db;
}

/**
 * Exécute une sauvegarde cohérente de la base dans le dossier de sauvegardes.
 * Conserve les 30 dernières sauvegardes pour éviter de saturer le disque.
 */
export function runDatabaseBackup(reason: string = 'auto'): { filename: string; path: string; sizeBytes: number } {
  const db = dbInstance || getDb();
  fs.mkdirSync(DEFAULT_BACKUP_DIR, { recursive: true });

  const dateStamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeReason = reason.replace(/[^a-z0-9_-]/gi, '').slice(0, 20) || 'auto';
  const filename = `ecole_free_${dateStamp}_${safeReason}.sqlite`;
  const targetPath = path.resolve(DEFAULT_BACKUP_DIR, filename);

  if (!targetPath.startsWith(DEFAULT_BACKUP_DIR + path.sep)) {
    throw new Error('Chemin de sauvegarde invalide.');
  }

  const escaped = targetPath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}';`);

  const files = fs
    .readdirSync(DEFAULT_BACKUP_DIR)
    .filter((f) => f.endsWith('.sqlite'))
    .sort()
    .reverse();

  for (const oldFile of files.slice(30)) {
    const oldPath = path.resolve(DEFAULT_BACKUP_DIR, oldFile);
    if (oldPath.startsWith(DEFAULT_BACKUP_DIR + path.sep)) {
      fs.rmSync(oldPath, { force: true });
    }
  }

  const stats = fs.statSync(targetPath);
  return { filename, path: targetPath, sizeBytes: stats.size };
}

export function listDatabaseBackups(): Array<{ filename: string; sizeBytes: number; createdAt: string }> {
  if (!fs.existsSync(DEFAULT_BACKUP_DIR)) return [];
  return fs
    .readdirSync(DEFAULT_BACKUP_DIR)
    .filter((f) => f.endsWith('.sqlite'))
    .flatMap((filename) => {
      const full = path.resolve(DEFAULT_BACKUP_DIR, filename);
      if (!full.startsWith(DEFAULT_BACKUP_DIR + path.sep)) return [];
      const st = fs.statSync(full);
      return [
        {
          filename,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
        },
      ];
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function startDailyBackupScheduler(): void {
  if (backupTimer) return;
  const dayMs = 24 * 60 * 60 * 1000;
  backupTimer = setInterval(() => {
    try {
      runDatabaseBackup('daily');
    } catch {
      // Ignore les erreurs transitoires
    }
  }, dayMs);
  backupTimer.unref();
}

export function writeAuditLog(params: {
  schoolId: number | null;
  userId: number | null;
  userName: string;
  action: string;
  entityType: string;
  entityId?: number | null;
  details: string;
}): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO audit_logs (school_id, user_id, user_name, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    params.schoolId,
    params.userId,
    params.userName,
    params.action,
    params.entityType,
    params.entityId ?? null,
    params.details
  );
}

export function runInTransaction<T>(fn: () => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
