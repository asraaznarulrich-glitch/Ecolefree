/**
 * File d'attente hors ligne pour les paiements saisis sans connexion réseau.
 * Ne stocke aucun jeton d'authentification, uniquement les brouillons de paiements
 * en attente de synchronisation dès le retour du réseau.
 */
import type { OfflinePaymentDraft } from '../types.ts';

const STORAGE_KEY = 'ecole_free_offline_payments_v1';

function readAll(): OfflinePaymentDraft[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflinePaymentDraft[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: OfflinePaymentDraft[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Stockage plein ou bloqué
  }
}

export function getOfflinePayments(schoolId: number): OfflinePaymentDraft[] {
  return readAll().filter((p) => p.schoolId === schoolId);
}

export function enqueueOfflinePayment(draft: OfflinePaymentDraft): void {
  const current = readAll();
  if (!current.some((i) => i.clientTempId === draft.clientTempId)) {
    current.push(draft);
    writeAll(current);
  }
}

export function removeOfflinePayment(clientTempId: string): void {
  const current = readAll().filter((i) => i.clientTempId !== clientTempId);
  writeAll(current);
}

export function createClientTempId(): string {
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
