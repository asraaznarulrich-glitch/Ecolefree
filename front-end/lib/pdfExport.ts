/**
 * Génération de reçus et rapports PDF multilingues et multi-devises (import dynamique jspdf).
 */
import { formatDateByPattern } from '../../shared/i18n/countries.ts';
import { getTranslations } from '../../shared/i18n/index.ts';
import type { ReceiptPayload, ReportsData } from '../types.ts';
import { formatMoney, methodLabel } from './format.ts';

export async function downloadReceiptPdf(receipt: ReceiptPayload): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const tr = getTranslations(receipt.locale || 'fr');
  const numLocale = receipt.numberFormat || 'fr-FR';
  const dateFmt = receipt.dateFormat || 'DD/MM/YYYY';
  const currency = receipt.currencyCode || 'XAF';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });

  doc.setFillColor(13, 92, 70);
  doc.rect(0, 0, 148, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(receipt.schoolName, 12, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const locationParts = [receipt.schoolNeighborhood, receipt.schoolCity].filter(Boolean).join(', ');
  doc.text(`${locationParts}${receipt.schoolPhone ? `  •  ${receipt.schoolPhone}` : ''}`, 12, 20);

  doc.setTextColor(15, 31, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(tr.receipt.title, 12, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(75, 97, 90);
  doc.text(`${tr.receipt.number} ${receipt.receiptNumber}`, 12, 49);
  doc.text(`${tr.receipt.date}: ${formatDateByPattern(receipt.paidAt, dateFmt)}`, 95, 49);

  doc.setDrawColor(226, 232, 229);
  doc.line(12, 54, 136, 54);

  let y = 64;
  const lineGap = 8;
  const row = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(75, 97, 90);
    doc.text(label, 12, y);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(15, 31, 27);
    doc.text(value, 62, y);
    y += lineGap;
  };

  row(`${tr.receipt.student}:`, receipt.studentName, true);
  row(`${tr.receipt.matricule}:`, receipt.matricule);
  row(`${tr.receipt.classLabel}:`, receipt.className);
  row(`${tr.receipt.parent}:`, receipt.parentName);
  row(`${tr.receipt.phone}:`, receipt.parentPhone);

  y += 4;
  doc.line(12, y - 4, 136, y - 4);

  doc.setFillColor(232, 243, 238);
  doc.roundedRect(12, y, 124, 18, 2, 2, 'F');
  doc.setTextColor(13, 92, 70);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(tr.receipt.amountPaid, 18, y + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(formatMoney(receipt.amountXaf, currency, numLocale), 18, y + 14);
  y += 28;

  doc.setFontSize(10);
  row(`${tr.receipt.method}:`, methodLabel(receipt.method, tr), true);
  if (receipt.reference) row(`${tr.receipt.reference}:`, receipt.reference);
  row(`${tr.receipt.remainingAfter}:`, formatMoney(receipt.remainingAfterXaf, currency, numLocale), true);
  if (receipt.note) row('Note:', receipt.note.slice(0, 40));
  row(`${tr.receipt.cashier}:`, receipt.cashierName);

  y += 10;
  doc.setDrawColor(226, 232, 229);
  doc.line(12, y, 136, y);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 97, 90);
  doc.text(tr.receipt.stampLine, 12, y);
  doc.text(tr.receipt.footer, 12, 198);

  doc.save(`recu-${receipt.receiptNumber}.pdf`);
}

export async function downloadReportPdf(
  report: ReportsData,
  locale: string = 'fr',
  numberFormat: string = 'fr-FR'
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const tr = getTranslations(locale);
  const currency = report.currencyCode || 'XAF';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(13, 92, 70);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`${tr.reports.title} — ${report.schoolName}`, 14, 15);

  doc.setTextColor(15, 31, 27);
  doc.setFontSize(11);
  doc.text(`${report.activeYearLabel || ''} · ${currency}`, 14, 34);
  doc.text(
    `${tr.reports.totalPeriod}: ${formatMoney(report.totalCollectedPeriodXaf, currency, numberFormat)} (${report.paymentCountPeriod})`,
    14,
    42
  );

  let y = 54;
  doc.setFont('helvetica', 'bold');
  doc.text(tr.reports.byMethod, 14, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  for (const m of report.byMethod) {
    doc.text(`${methodLabel(m.method, tr)}: ${formatMoney(m.totalXaf, currency, numberFormat)} (${m.count})`, 16, y);
    y += 6;
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(tr.reports.byClass, 14, y);
  y += 7;
  doc.setFontSize(9.5);
  doc.text(tr.students.classLabel, 14, y);
  doc.text(tr.students.studentName, 55, y);
  doc.text(tr.dashboard.totalExpected, 78, y);
  doc.text(tr.dashboard.totalCollected, 118, y);
  doc.text(tr.dashboard.remaining, 156, y);
  doc.text('%', 188, y);
  y += 4;
  doc.line(14, y, 196, y);
  y += 6;
  doc.setFont('helvetica', 'normal');

  for (const c of report.byClass) {
    if (y > 275) {
      doc.addPage();
      y = 20;
    }
    doc.text(c.className, 14, y);
    doc.text(String(c.studentCount), 58, y);
    doc.text(formatMoney(c.expectedXaf, currency, numberFormat), 78, y);
    doc.text(formatMoney(c.collectedXaf, currency, numberFormat), 118, y);
    doc.text(formatMoney(c.remainingXaf, currency, numberFormat), 156, y);
    doc.text(`${c.ratePercent}%`, 186, y);
    y += 6.5;
  }

  doc.save(`report-ecole-free-${new Date().toISOString().slice(0, 10)}.pdf`);
}
