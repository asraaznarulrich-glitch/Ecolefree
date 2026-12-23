/**
 * École Free International — Authentification sécurisée, hachage scrypt et contrôle d'accès par rôle.
 * Jetons signés HMAC-SHA256 transmis via Authorization: Bearer (jamais stockés dans localStorage).
 */
import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export type UserRole = 'director' | 'secretary' | 'superadmin';

export interface AuthSession {
  userId: number;
  schoolId: number | null;
  role: UserRole;
  fullName: string;
  identifier: string;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthSession;
    }
  }
}

// Clé de signature : lue depuis l'environnement avec repli aléatoire en mémoire (jamais en dur).
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 heures

// Limitation anti brute-force en mémoire (par IP + identifiant).
const loginAttempts = new Map<string, { count: number; lockedUntil: number; firstAt: number }>();
const MAX_LOGIN_ATTEMPTS = 6;
const WINDOW_MS = 10 * 60 * 1000; // 10 min
const LOCK_MS = 15 * 60 * 1000;   // 15 min

// Révocation en mémoire indexée par date d'expiration (ne purge jamais les jetons encore valides).
const revokedTokens = new Map<string, number>();

function pruneRevokedTokens(now: number): void {
  for (const [tok, exp] of revokedTokens.entries()) {
    if (exp <= now) {
      revokedTokens.delete(tok);
    }
  }
}

/**
 * Hache un mot de passe avec un sel aléatoire et scrypt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Vérifie un mot de passe en temps constant pour éviter les attaques temporelles.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/**
 * Compare deux secrets en temps constant via condensats SHA-256 (ne divulgue jamais la longueur).
 */
export function verifySecretConstantTime(candidate: string, expected: string): boolean {
  const hashA = crypto.createHash('sha256').update(candidate || '', 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(expected || '', 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Normalise un identifiant de connexion international (e-mail en minuscules ou téléphone nettoyé).
 * Si un indicatif par défaut est fourni, le retire uniquement pour préserver la compatibilité
 * avec les comptes locaux créés sans préfixe E.164.
 */
export function normalizeIdentifier(raw: string, defaultDialCode?: string): string {
  const trimmed = (raw || '').trim();
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D+/g, '');
  if (!digits) return trimmed.toLowerCase();

  if (digits.startsWith('00')) {
    return `+${digits.slice(2)}`;
  }
  if (hasPlus) {
    return `+${digits}`;
  }
  if (defaultDialCode) {
    const cleanDial = defaultDialCode.replace(/\D+/g, '');
    if (cleanDial && digits.startsWith(cleanDial) && digits.length >= cleanDial.length + 7) {
      return `+${digits}`;
    }
  }
  // Rétrocompatibilité avec les anciens identifiants tchadiens enregistrés sans '+'
  if (digits.startsWith('235') && digits.length >= 11) return digits.slice(3);
  return digits;
}

/**
 * Signe un jeton de session stateless HMAC-SHA256.
 */
export function createSessionToken(payload: Omit<AuthSession, 'exp'>): string {
  const session: AuthSession = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): AuthSession | null {
  if (!token) return null;
  const now = Date.now();
  const revokedExp = revokedTokens.get(token);
  if (revokedExp !== undefined) {
    if (revokedExp > now) return null;
    revokedTokens.delete(token);
  }

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthSession;
    if (!parsed.exp || parsed.exp < now) return null;
    if (!parsed.userId || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  if (!token) return;
  const now = Date.now();
  pruneRevokedTokens(now);

  let exp = now + TOKEN_TTL_MS;
  const parts = token.split('.');
  if (parts.length === 2) {
    try {
      const parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as { exp?: number };
      if (typeof parsed.exp === 'number' && parsed.exp > now) {
        exp = parsed.exp;
      }
    } catch {
      // Garde l'expiration par défaut
    }
  }
  revokedTokens.set(token, exp);
}

export function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

/**
 * Middleware Express : impose une authentification valide.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Session expirée ou non authentifiée. Veuillez vous reconnecter.' });
    return;
  }
  req.auth = session;
  next();
}

/**
 * Middleware Express : restreint une route à certains rôles.
 */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({ error: 'Accès refusé pour votre rôle.' });
      return;
    }
    next();
  };
}

/**
 * Vérification anti brute-force avant chaque tentative de connexion.
 */
export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return { allowed: true, retryAfterSec: 0 };

  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000),
    };
  }
  if (now - entry.firstAt > WINDOW_MS) {
    loginAttempts.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAt > WINDOW_MS) {
    loginAttempts.set(key, { count: 1, lockedUntil: 0, firstAt: now });
    return;
  }
  const nextCount = entry.count + 1;
  entry.count = nextCount;
  if (nextCount >= MAX_LOGIN_ATTEMPTS) {
    entry.lockedUntil = now + LOCK_MS;
  }
  loginAttempts.set(key, entry);
}

export function clearLoginFailures(key: string): void {
  loginAttempts.delete(key);
}
