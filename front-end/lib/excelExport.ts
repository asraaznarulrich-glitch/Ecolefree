/**
 * Import/Export Excel (.xlsx) et CSV multilingue et multi-devises, chargé dynamiquement pour garder la page initiale légère.
 */
import { getCurrencySpec } from '../../shared/i18n/currencies.ts';
import { getTranslations } from '../../shared/i18n/index.ts';
import type { ReportsData } from '../types.ts';
import { methodLabel } from './format.ts';

export interface ParsedImportRow {
  rowNumber: number;
  lastName: string;
  firstName: string;
  className: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  preferredLocale: string;
  matricule: string;
}

function normalizeHeader(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function toMajor(minor: number, currencyCode: string): number {
  const { exponent } = getCurrencySpec(currencyCode);
  if (exponent === 0) return Math.round(minor || 0);
  return Math.round(minor || 0) / 10 ** exponent;
}

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 1000;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export async function parseStudentsSpreadsheet(file: File): Promise<ParsedImportRow[]> {
  if (file.size > MAX_IMPORT_BYTES) {
    throw new Error('File exceeds the 5 MB safety limit.');
  }
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: 'array', sheetRows: MAX_IMPORT_ROWS + 1 });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' }).slice(0, MAX_IMPORT_ROWS);

  return rawRows.map((row, idx) => {
    const mapped: Record<string, string> = Object.create(null);
    for (const [k, v] of Object.entries(row)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      const norm = normalizeHeader(k);
      if (!norm || FORBIDDEN_KEYS.has(norm)) continue;
      mapped[norm] = String(v ?? '').trim().slice(0, 200);
    }

    return {
      rowNumber: idx + 2,
      lastName: mapped.nom || mapped.lastname || mapped.nometprenom || mapped.apellido || '',
      firstName: mapped.prenom || mapped.firstname || mapped.nombre || '',
      className: mapped.classe || mapped.class || mapped.clase || mapped.turma || '',
      parentName:
        mapped.nomparent ||
        mapped.parent ||
        mapped.parentname ||
        mapped.tuteur ||
        mapped.nomduparent ||
        mapped.guardian ||
        '',
      parentPhone:
        mapped.telephoneparent ||
        mapped.telephone ||
        mapped.tel ||
        mapped.phone ||
        mapped.parentphone ||
        mapped.telephoneduparent ||
        mapped.telefono ||
        '',
      parentEmail: mapped.emailparent || mapped.parentemail || mapped.email || mapped.correo || '',
      preferredLocale: mapped.langue || mapped.language || mapped.locale || mapped.idioma || '',
      matricule: mapped.matricule || mapped.id || mapped.studentid || '',
    };
  });
}

export async function downloadImportTemplateXlsx(classNames: string[], dialCode = '+235'): Promise<void> {
  const XLSX = await import('xlsx');
  const sampleClass = classNames[0] || '6e A';
  const sampleRows = [
    {
      LastName: 'ABAKAR',
      FirstName: 'Amina',
      Class: sampleClass,
      ParentName: 'M. Abakar Saleh',
      ParentPhone: `${dialCode} 66112233`,
      ParentEmail: 'abakar@example.com',
      Language: 'fr',
      Matricule: '',
    },
    {
      LastName: 'NGARMADJ',
      FirstName: 'Paul',
      Class: sampleClass,
      ParentName: 'Mme Sylvie Ngarmadj',
      ParentPhone: `${dialCode} 99445566`,
      ParentEmail: '',
      Language: 'en',
      Matricule: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Students');
  XLSX.writeFile(wb, 'students-import-template-ecole-free.xlsx');
}

export async function downloadReportXlsx(report: ReportsData, locale: string = 'fr'): Promise<void> {
  const XLSX = await import('xlsx');
  const tr = getTranslations(locale);
  const currency = report.currencyCode || 'XAF';
  const wb = XLSX.utils.book_new();

  const classSheet = XLSX.utils.json_to_sheet(
    report.byClass.map((c) => ({
      [tr.students.classLabel]: c.className,
      Level: c.level,
      [tr.nav.students]: c.studentCount,
      [`${tr.dashboard.totalExpected} (${currency})`]: toMajor(c.expectedXaf, currency),
      [`${tr.dashboard.totalCollected} (${currency})`]: toMajor(c.collectedXaf, currency),
      [`${tr.reports.totalPeriod} (${currency})`]: toMajor(c.periodCollectedXaf, currency),
      [`${tr.dashboard.remaining} (${currency})`]: toMajor(c.remainingXaf, currency),
      '%': c.ratePercent,
    }))
  );
  XLSX.utils.book_append_sheet(wb, classSheet, 'Classes');

  const daySheet = XLSX.utils.json_to_sheet(
    report.byDay.map((d) => ({
      Date: d.date,
      [tr.reports.paymentsCount]: d.count,
      [`Total (${currency})`]: toMajor(d.totalXaf, currency),
    }))
  );
  XLSX.utils.book_append_sheet(wb, daySheet, 'Daily');

  const methodSheet = XLSX.utils.json_to_sheet(
    report.byMethod.map((m) => ({
      [tr.quickPay.methodLabel]: methodLabel(m.method, tr),
      [tr.reports.paymentsCount]: m.count,
      [`Total (${currency})`]: toMajor(m.totalXaf, currency),
    }))
  );
  XLSX.utils.book_append_sheet(wb, methodSheet, 'Methods');

  XLSX.writeFile(wb, `report-ecole-free-${currency}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
