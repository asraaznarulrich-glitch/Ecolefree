import React, { useEffect, useState } from 'react';
import { ArrowLeft, Ban, Banknote, Download, Edit3, Mail, MessageCircle, ShieldOff } from 'lucide-react';
import { minorToMajorInput, parseMajorToMinor } from '../../shared/i18n/currencies.ts';
import type { LocaleCode } from '../../shared/i18n/countries.ts';
import { normalizeLocale, SUPPORTED_LOCALES } from '../../shared/i18n/index.ts';
import { apiRequest, ApiError } from '../lib/api.ts';
import {
  buildReceiptWhatsAppMessage,
  buildWhatsAppHref,
  formatDateFr,
  formatMoney,
  methodLabel,
  paymentStateColor,
  paymentStateLabel,
} from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import { downloadReceiptPdf } from '../lib/pdfExport.ts';
import type { PaymentRecord, ReceiptPayload, SchoolClass, SchoolProfile, StudentRecord, UserRole } from '../types.ts';
import {
  LoadingRows,
  NoticeBanner,
  SheetModal,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../components/UiPrimitives.tsx';

interface StudentDetailResponse {
  student: StudentRecord;
  payments: PaymentRecord[];
  siblings: Array<{ id: number; fullName: string; className: string; remainingXaf: number; isOverdue: boolean }>;
  school: SchoolProfile;
}

export function StudentDetailPage({
  studentId,
  cashierName,
  userRole,
  onBack,
  onQuickPay,
  onOpenStudent,
}: {
  studentId: number;
  cashierName: string;
  userRole: UserRole;
  onBack: () => void;
  onQuickPay: (student: StudentRecord) => void;
  onOpenStudent: (id: number) => void;
}) {
  const { locale, t, currencyCode, numberFormat, dateFormat, dialCode } = useI18n();
  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    classId: '',
    lastName: '',
    firstName: '',
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    preferredLocale: '',
    discountMajor: '0',
    discountReason: '',
    status: 'active' as 'active' | 'inactive',
  });
  const [saving, setSaving] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<PaymentRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [anonymizeOpen, setAnonymizeOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [detailRes, clsRes] = await Promise.all([
        apiRequest<StudentDetailResponse>(`/students/${studentId}`),
        apiRequest<{ classes: SchoolClass[] }>('/classes'),
      ]);
      setData(detailRes);
      setClasses(clsRes.classes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const openEdit = () => {
    if (!data) return;
    const s = data.student;
    setEditForm({
      classId: String(s.classId),
      lastName: s.lastName,
      firstName: s.firstName,
      parentName: s.parentName,
      parentPhone: s.parentPhone,
      parentEmail: s.parentEmail || '',
      preferredLocale: s.preferredLocale || '',
      discountMajor: minorToMajorInput(s.discountXaf, currencyCode),
      discountReason: s.discountReason,
      status: s.status,
    });
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const discountMinor = parseMajorToMinor(editForm.discountMajor, currencyCode);
    try {
      await apiRequest(`/students/${studentId}`, {
        method: 'PUT',
        body: JSON.stringify({
          classId: Number(editForm.classId),
          lastName: editForm.lastName,
          firstName: editForm.firstName,
          parentName: editForm.parentName,
          parentPhone: editForm.parentPhone,
          parentEmail: editForm.parentEmail,
          preferredLocale: editForm.preferredLocale,
          discountXaf: discountMinor,
          discountReason: editForm.discountReason,
          status: editForm.status,
        }),
      });
      setEditOpen(false);
      setSuccess(`${t.common.save} — OK`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest(`/payments/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      setCancelTarget(null);
      setCancelReason('');
      setSuccess(`${t.students.cancelPayment} — OK`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cancel failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAnonymize = async () => {
    setSaving(true);
    setError('');
    try {
      await apiRequest(`/students/${studentId}/anonymize`, { method: 'POST' });
      setAnonymizeOpen(false);
      setSuccess(`${t.common.anonymize} — OK`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Anonymize failed');
    } finally {
      setSaving(false);
    }
  };

  const toReceiptPayload = (p: PaymentRecord): ReceiptPayload => {
    const s = data!.student;
    const sch = data!.school;
    const targetLocale: LocaleCode = s.preferredLocale ? normalizeLocale(s.preferredLocale) : locale;
    return {
      receiptNumber: p.receiptNumber,
      schoolName: sch.name,
      schoolCity: sch.city,
      schoolNeighborhood: sch.neighborhood,
      schoolPhone: sch.phone,
      currencyCode: p.currencyCode || currencyCode,
      numberFormat: sch.numberFormat || numberFormat,
      dateFormat: sch.dateFormat || dateFormat,
      locale: targetLocale,
      studentName: s.fullName,
      matricule: s.matricule,
      className: s.className,
      parentName: s.parentName,
      parentPhone: s.parentPhone,
      whatsappPhone: s.whatsappPhone,
      amountXaf: p.amountXaf,
      paidAt: p.paidAt,
      method: p.method,
      reference: p.reference,
      note: p.note,
      remainingAfterXaf: s.financials.remainingXaf,
      cashierName: p.createdByName || cashierName,
    };
  };

  if (loading && !data) return <LoadingRows count={4} />;
  if (error && !data) return <NoticeBanner tone="error" message={error} />;
  if (!data) return null;

  const { student, payments, siblings } = data;
  const fin = student.financials;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B615A] hover:text-[#0F1F1B] min-h-[40px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          {t.common.back}
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {userRole === 'director' && !student.isAnonymized ? (
            <button
              type="button"
              onClick={() => setAnonymizeOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-[#FECACA] bg-white hover:bg-[#FEF2F2] px-3.5 text-sm font-medium text-[#B91C1C] cursor-pointer"
            >
              <ShieldOff className="w-4 h-4" />
              {t.common.anonymize}
            </button>
          ) : null}
          {!student.isAnonymized ? (
            <button type="button" onClick={openEdit} className={`${secondaryBtnClass} min-h-[40px] text-sm`}>
              <Edit3 className="w-4 h-4" />
              {t.common.edit}
            </button>
          ) : null}
        </div>
      </div>

      {success ? <NoticeBanner tone="success" message={success} onDismiss={() => setSuccess('')} /> : null}
      {error ? <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /> : null}

      <div className="rounded-2xl border border-[#E2E8E5] bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[#0F1F1B]">{student.fullName}</h1>
          <p className="text-sm text-[#4B615A] mt-1 tabular-nums">
            <span>{student.className}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono">{student.matricule}</span>
            <span aria-hidden="true"> · </span>
            <span className={paymentStateColor(fin.paymentState)}>
              {student.status === 'inactive' ? t.common.inactive : paymentStateLabel(fin.paymentState, t)}
            </span>
          </p>
          <p className="text-sm text-[#1F342E] mt-3">
            {t.students.parentLabel}: <span className="font-medium">{student.parentName}</span> ·{' '}
            <span className="tabular-nums" dir="ltr">{student.parentPhone || '—'}</span>
            {student.parentEmail ? (
              <>
                {' · '}
                <a href={`mailto:${student.parentEmail}`} className="inline-flex items-center gap-1 text-[#0D5C46] hover:underline" dir="ltr">
                  <Mail className="w-3.5 h-3.5" />
                  {student.parentEmail}
                </a>
              </>
            ) : null}
          </p>
          {student.preferredLocale ? (
            <p className="text-xs text-[#4B615A] mt-1">
              {t.students.preferredLocale}: {student.preferredLocale.toUpperCase()}
            </p>
          ) : null}
          {student.discountXaf > 0 ? (
            <p className="text-xs text-[#0D5C46] mt-1.5">
              {t.students.discountLabel}: {formatMoney(student.discountXaf, currencyCode, numberFormat)} ({student.discountReason || '—'})
            </p>
          ) : null}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 lg:text-end shrink-0">
          <div>
            <p className="text-xs text-[#4B615A]">{t.students.remainingLabel}</p>
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#0F1F1B]">
              {formatMoney(fin.remainingXaf, currencyCode, numberFormat)}
            </p>
            <p className="text-xs text-[#4B615A] tabular-nums mt-0.5">
              {t.students.paidLabel}: {formatMoney(fin.totalPaidXaf, currencyCode, numberFormat)} / {formatMoney(fin.netFeeXaf, currencyCode, numberFormat)}
            </p>
          </div>
          {!student.isAnonymized ? (
            <button type="button" onClick={() => onQuickPay(student)} className={primaryBtnClass}>
              <Banknote className="w-5 h-5" />
              {t.students.collect}
            </button>
          ) : null}
        </div>
      </div>

      {siblings.length > 0 ? (
        <div className="rounded-2xl border border-[#E2E8E5] bg-white p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-base font-semibold text-[#0F1F1B]">{t.students.siblings}</h2>
            <p className="text-sm font-mono tabular-nums font-semibold text-[#0D5C46]">
              {t.students.familyRemaining}: {formatMoney(student.familyRemainingXaf, currencyCode, numberFormat)}
            </p>
          </div>
          <div className="divide-y divide-[#E2E8E5]">
            {siblings.map((sib) => (
              <button
                key={sib.id}
                type="button"
                onClick={() => onOpenStudent(sib.id)}
                className="w-full py-2.5 flex items-center justify-between text-start hover:text-[#0D5C46] cursor-pointer"
              >
                <span className="text-sm font-medium">{sib.fullName} · {sib.className}</span>
                <span className={`font-mono tabular-nums text-sm ${sib.isOverdue ? 'text-[#B91C1C]' : 'text-[#0F1F1B]'}`}>
                  {formatMoney(sib.remainingXaf, currencyCode, numberFormat)}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5">
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B] mb-3">{t.students.installmentsTitle}</h2>
          <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
            {fin.installmentStatuses.length === 0 ? (
              <p className="p-5 text-sm text-[#4B615A]">—</p>
            ) : (
              fin.installmentStatuses.map((inst) => (
                <div key={inst.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F1F1B]">{inst.label}</p>
                    <p className="text-xs text-[#4B615A] mt-0.5 tabular-nums">
                      {formatDateFr(inst.dueDate, dateFormat)} ·{' '}
                      <span className={inst.isPaid ? 'text-[#15803D]' : inst.isOverdue ? 'text-[#B91C1C]' : 'text-[#B45309]'}>
                        {inst.isPaid ? t.paymentStates.paid : inst.isOverdue ? t.paymentStates.overdue : t.paymentStates.partial}
                      </span>
                    </p>
                  </div>
                  <div className="text-end font-mono tabular-nums">
                    <p className="text-sm font-semibold text-[#0F1F1B]">{formatMoney(inst.remainingXaf, currencyCode, numberFormat)}</p>
                    <p className="text-[11px] text-[#4B615A]">/ {formatMoney(inst.amountDueXaf, currencyCode, numberFormat)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-7">
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B] mb-3">{t.students.historyTitle}</h2>
          <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
            {payments.length === 0 ? (
              <p className="p-5 text-sm text-[#4B615A]">—</p>
            ) : (
              payments.map((p) => {
                const receipt = toReceiptPayload(p);
                const waHref = buildWhatsAppHref(student.whatsappPhone, buildReceiptWhatsAppMessage(receipt));
                const pCurrency = p.currencyCode || currencyCode;
                return (
                  <div key={p.id} className={`p-4 space-y-2.5 ${p.status === 'cancelled' ? 'bg-[#FEF2F2]/45' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono tabular-nums text-[15px] font-semibold text-[#0F1F1B]">
                          {p.status === 'cancelled' ? (
                            <s className="text-[#4B615A]">{formatMoney(p.amountXaf, pCurrency, numberFormat)}</s>
                          ) : (
                            formatMoney(p.amountXaf, pCurrency, numberFormat)
                          )}
                        </p>
                        <p className="text-xs text-[#4B615A] mt-0.5 tabular-nums">
                          <span>{p.receiptNumber}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatDateFr(p.paidAt, dateFormat)}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{methodLabel(p.method, t)}</span>
                        </p>
                        {p.status === 'cancelled' ? (
                          <p className="text-xs text-[#B91C1C] mt-1">{p.cancelReason}</p>
                        ) : (
                          <p className="text-xs text-[#4B615A] mt-0.5">
                            {p.createdByName || '—'}
                            {p.reference ? ` · Ref. ${p.reference}` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {p.status === 'valid' ? (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => downloadReceiptPdf(receipt)}
                          className="inline-flex items-center gap-1.5 min-h-[36px] rounded-lg border border-[#CFD9D4] bg-white hover:bg-[#F6F8F7] px-3 text-xs font-medium text-[#0F1F1B] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {t.students.receiptPdf}
                        </button>
                        {!student.isAnonymized ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 min-h-[36px] rounded-lg bg-[#15803D] hover:bg-[#166534] px-3 text-xs font-semibold text-white"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {t.students.sendWhatsApp}
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(p);
                            setCancelReason('');
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[36px] rounded-lg px-2.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer ms-auto"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          {t.students.cancelPayment}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <SheetModal open={editOpen} onClose={() => setEditOpen(false)} title={t.common.edit}>
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>{t.students.studentName} (Last)</label>
              <input type="text" required value={editForm.lastName} onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.students.studentName} (First)</label>
              <input type="text" required value={editForm.firstName} onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })} className={inputClass} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>{t.students.classLabel}</label>
              <select value={editForm.classId} onChange={(e) => setEditForm({ ...editForm, classId: e.target.value })} className={inputClass}>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>{t.students.statusLabel}</label>
              <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value as 'active' | 'inactive' })} className={inputClass}>
                <option value="active">{t.common.active}</option>
                <option value="inactive">{t.common.inactive}</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>{t.students.parentLabel}</label>
              <input type="text" required value={editForm.parentName} onChange={(e) => setEditForm({ ...editForm, parentName: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.receipt.phone} (E.164)</label>
              <input type="tel" required value={editForm.parentPhone} onChange={(e) => setEditForm({ ...editForm, parentPhone: e.target.value })} placeholder={`${dialCode} ...`} dir="ltr" className={inputClass} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Email</label>
              <input type="email" value={editForm.parentEmail} onChange={(e) => setEditForm({ ...editForm, parentEmail: e.target.value })} dir="ltr" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.students.preferredLocale}</label>
              <select value={editForm.preferredLocale} onChange={(e) => setEditForm({ ...editForm, preferredLocale: e.target.value })} className={inputClass}>
                <option value="">Default ({locale.toUpperCase()})</option>
                {SUPPORTED_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code}>{loc.nativeName}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="pt-2 border-t border-[#E2E8E5] space-y-3">
            <div>
              <label className={labelClass}>{t.students.discountLabel} ({currencyCode})</label>
              <input
                type="text"
                inputMode="decimal"
                value={editForm.discountMajor}
                onChange={(e) => setEditForm({ ...editForm, discountMajor: e.target.value })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>{t.students.discountReason}</label>
              <input
                type="text"
                value={editForm.discountReason}
                onChange={(e) => setEditForm({ ...editForm, discountReason: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex gap-2.5 pt-2">
            <button type="button" onClick={() => setEditOpen(false)} className={`${secondaryBtnClass} flex-1`}>{t.common.cancel}</button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} flex-1`}>{t.common.save}</button>
          </div>
        </form>
      </SheetModal>

      <SheetModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={t.students.cancelPayment}
      >
        <form onSubmit={handleCancelPayment} className="space-y-4">
          <p className="text-sm text-[#4B615A]">
            <span className="font-mono font-semibold text-[#0F1F1B]">{cancelTarget?.receiptNumber}</span> —{' '}
            {formatMoney(cancelTarget?.amountXaf || 0, cancelTarget?.currencyCode || currencyCode, numberFormat)}
          </p>
          <div>
            <label htmlFor="cancel-reason" className={labelClass}>{t.students.cancelReasonPrompt}</label>
            <textarea
              id="cancel-reason"
              required
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => setCancelTarget(null)} className={`${secondaryBtnClass} flex-1`}>{t.common.back}</button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[46px] rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold cursor-pointer"
            >
              {saving ? t.common.saving : t.common.confirm}
            </button>
          </div>
        </form>
      </SheetModal>

      <SheetModal
        open={anonymizeOpen}
        onClose={() => setAnonymizeOpen(false)}
        title={t.common.anonymize}
      >
        <div className="space-y-4">
          <p className="text-sm text-[#4B615A] leading-relaxed">{t.students.anonymizeConfirm}</p>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => setAnonymizeOpen(false)} className={`${secondaryBtnClass} flex-1`}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleAnonymize}
              className="flex-1 min-h-[46px] rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold cursor-pointer"
            >
              {saving ? t.common.saving : t.common.anonymize}
            </button>
          </div>
        </div>
      </SheetModal>
    </div>
  );
}
