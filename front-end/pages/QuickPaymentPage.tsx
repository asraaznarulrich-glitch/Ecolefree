import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, MessageCircle, Search, WifiOff } from 'lucide-react';
import { minorToMajorInput, parseMajorToMinor } from '../../shared/i18n/currencies.ts';
import { apiRequest, ApiError, NetworkOfflineError } from '../lib/api.ts';
import { createClientTempId, enqueueOfflinePayment } from '../lib/offlineQueue.ts';
import {
  buildReceiptWhatsAppMessage,
  buildWhatsAppHref,
  formatMoney,
  methodLabel,
} from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import { downloadReceiptPdf } from '../lib/pdfExport.ts';
import type { FeeCategory, PaymentMethod, ReceiptPayload, StudentRecord } from '../types.ts';
import {
  NoticeBanner,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../components/UiPrimitives.tsx';

export function QuickPaymentPage({
  schoolId,
  initialStudent,
  onDone,
  onQueuedOffline,
}: {
  schoolId: number;
  initialStudent: StudentRecord | null;
  onDone: () => void;
  onQueuedOffline: () => void;
}) {
  const { t, currencyCode, numberFormat } = useI18n();
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [enabledMethods, setEnabledMethods] = useState<string[]>(['cash', 'bank_transfer', 'card', 'wallet']);
  const [selected, setSelected] = useState<StudentRecord | null>(initialStudent);
  const [amountInput, setAmountInput] = useState('');
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [feeCategory, setFeeCategory] = useState<FeeCategory>('tuition');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [overpayConfirm, setOverpayConfirm] = useState<{ remainingXaf: number; amountXaf: number } | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);

  useEffect(() => {
    apiRequest<{ methods: Array<{ methodKey: string; isEnabled: boolean }> }>('/settings/payment-methods')
      .then((res) => {
        const list = res.methods.filter((m) => m.isEnabled).map((m) => m.methodKey);
        if (list.length > 0) {
          setEnabledMethods(list);
          setMethod(list[0]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialStudent) {
      setSelected(initialStudent);
      const nextInst = initialStudent.financials.installmentStatuses.find((i) => !i.isPaid);
      const suggested = nextInst ? nextInst.remainingXaf : initialStudent.financials.remainingXaf;
      if (suggested > 0) setAmountInput(minorToMajorInput(suggested, currencyCode));
    }
  }, [initialStudent, currencyCode]);

  useEffect(() => {
    if (selected) return;
    let active = true;
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    apiRequest<{ students: StudentRecord[] }>(`/students${qs}`)
      .then((res) => {
        if (active) setStudents(res.students.filter((s) => s.status === 'active').slice(0, 12));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [search, selected]);

  const chooseStudent = (st: StudentRecord) => {
    setSelected(st);
    setOverpayConfirm(null);
    setError('');
    const nextInst = st.financials.installmentStatuses.find((i) => !i.isPaid);
    const suggested = nextInst ? nextInst.remainingXaf : st.financials.remainingXaf;
    setAmountInput(suggested > 0 ? minorToMajorInput(suggested, currencyCode) : '');
  };

  const submitPayment = async (confirmOverpayment: boolean) => {
    if (!selected) return;
    const amountMinor = parseMajorToMinor(amountInput, currencyCode);
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      setError('Invalid amount.');
      return;
    }

    setSubmitting(true);
    setError('');
    const clientTempId = createClientTempId();

    try {
      const res = await apiRequest<{ id: number; receipt: ReceiptPayload }>('/payments', {
        method: 'POST',
        body: JSON.stringify({
          studentId: selected.id,
          amountXaf: amountMinor,
          paidAt,
          method,
          feeCategory,
          reference: reference.trim(),
          note: note.trim(),
          confirmOverpayment,
          clientTempId,
        }),
      });
      setOverpayConfirm(null);
      setReceipt(res.receipt);
      setSavedOffline(false);
    } catch (err) {
      if (err instanceof NetworkOfflineError) {
        enqueueOfflinePayment({
          clientTempId,
          schoolId,
          studentId: selected.id,
          studentName: selected.fullName,
          className: selected.className,
          amountXaf: amountMinor,
          paidAt,
          method,
          feeCategory,
          reference: reference.trim(),
          note: note.trim(),
          confirmOverpayment,
          queuedAt: new Date().toISOString(),
        });
        setSavedOffline(true);
        onQueuedOffline();
      } else if (err instanceof ApiError && err.status === 409 && err.data.requiresConfirmation) {
        setOverpayConfirm({ remainingXaf: Number(err.data.remainingXaf || 0), amountXaf: amountMinor });
      } else {
        setError(err instanceof ApiError ? err.message : 'Error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetForNext = () => {
    setSelected(null);
    setReceipt(null);
    setSavedOffline(false);
    setOverpayConfirm(null);
    setSearch('');
    setAmountInput('');
    setReference('');
    setNote('');
    setError('');
  };

  if (receipt) {
    const waHref = buildWhatsAppHref(receipt.whatsappPhone, buildReceiptWhatsAppMessage(receipt));
    return (
      <div className="max-w-lg mx-auto space-y-5">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-6 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#ECFDF3] flex items-center justify-center text-[#15803D]">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F1B]">{t.quickPay.successTitle}</h1>
          <p className="font-mono tabular-nums text-3xl font-bold text-[#0D5C46]">
            {formatMoney(receipt.amountXaf, receipt.currencyCode, numberFormat)}
          </p>
          <p className="text-sm text-[#4B615A] tabular-nums">
            {receipt.studentName} · {receipt.className} · {receipt.receiptNumber}
          </p>
          <p className="text-sm text-[#1F342E] tabular-nums pt-2 border-t border-[#E2E8E5]">
            {t.receipt.remainingAfter}: <span className="font-mono font-semibold">{formatMoney(receipt.remainingAfterXaf, receipt.currencyCode, numberFormat)}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button type="button" onClick={() => downloadReceiptPdf(receipt)} className={`${secondaryBtnClass} w-full`}>
            <Download className="w-5 h-5" />
            {t.students.receiptPdf}
          </button>
          <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#15803D] hover:bg-[#166534] px-5 text-[15px] font-semibold text-white w-full">
            <MessageCircle className="w-5 h-5" />
            {t.students.sendWhatsApp}
          </a>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={resetForNext} className={primaryBtnClass}>{t.quickPay.newPayment}</button>
          <button type="button" onClick={onDone} className={secondaryBtnClass}>{t.nav.dashboard}</button>
        </div>
      </div>
    );
  }

  if (savedOffline) {
    return (
      <div className="max-w-lg mx-auto space-y-5">
        <div className="rounded-2xl border border-[#FDE68A] bg-white p-6 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#FFFBEB] flex items-center justify-center text-[#B45309]">
            <WifiOff className="w-7 h-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F1B]">{t.quickPay.queuedTitle}</h1>
          <p className="text-sm text-[#4B615A] leading-relaxed">{t.quickPay.queuedDesc}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={resetForNext} className={primaryBtnClass}>{t.quickPay.newPayment}</button>
          <button type="button" onClick={onDone} className={secondaryBtnClass}>{t.nav.homeShort}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">{t.quickPay.title}</h1>
        <p className="text-sm text-[#4B615A] mt-1">{t.quickPay.subtitle}</p>
      </div>

      {error ? <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /> : null}

      {!selected ? (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-5 h-5 text-[#4B615A] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.quickPay.searchPlaceholder}
              className={`${inputClass} ps-11 min-h-[52px] text-base`}
            />
          </div>
          <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
            {students.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => chooseStudent(st)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-[#F6F8F7] cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-[#0F1F1B] truncate">{st.fullName}</p>
                  <p className="text-xs text-[#4B615A] mt-0.5 truncate">{st.className} · {st.parentName}</p>
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-[#0F1F1B] shrink-0">
                  {formatMoney(st.financials.remainingXaf, currencyCode, numberFormat)}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPayment(false);
          }}
          className="rounded-2xl border border-[#E2E8E5] bg-white p-5 space-y-5"
        >
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E2E8E5]">
            <div className="min-w-0">
              <p className="font-display text-lg font-bold text-[#0F1F1B] truncate">{selected.fullName}</p>
              <p className="text-sm text-[#4B615A] tabular-nums">
                {selected.className} · {t.students.remainingLabel}:{' '}
                <span className="font-mono font-semibold text-[#0F1F1B]">
                  {formatMoney(selected.financials.remainingXaf, currencyCode, numberFormat)}
                </span>
              </p>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="text-sm font-medium text-[#0D5C46] hover:underline shrink-0">
              {t.quickPay.changeStudent}
            </button>
          </div>

          <div>
            <label htmlFor="qp-amount" className={labelClass}>{t.quickPay.amountLabel} ({currencyCode})</label>
            <input
              id="qp-amount"
              type="text"
              inputMode="decimal"
              required
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setOverpayConfirm(null);
              }}
              className={`${inputClass} min-h-[54px] font-mono tabular-nums text-2xl font-bold`}
            />
            {selected.financials.remainingXaf > 0 ? (
              <div className="flex flex-wrap gap-2 mt-2.5">
                <button
                  type="button"
                  onClick={() => setAmountInput(minorToMajorInput(selected.financials.remainingXaf, currencyCode))}
                  className="min-h-[34px] rounded-lg bg-[#E8F3EE] px-3 text-xs font-semibold text-[#0D5C46] cursor-pointer"
                >
                  {t.quickPay.payAll} ({formatMoney(selected.financials.remainingXaf, currencyCode, numberFormat)})
                </button>
              </div>
            ) : null}
          </div>

          <div>
            <label className={labelClass}>{t.quickPay.categoryLabel}</label>
            <select value={feeCategory} onChange={(e) => setFeeCategory(e.target.value as FeeCategory)} className={inputClass}>
              <option value="tuition">{t.feeCategories.tuition}</option>
              <option value="registration">{t.feeCategories.registration}</option>
              <option value="ancillary">{t.feeCategories.ancillary}</option>
            </select>
          </div>

          <div>
            <span className={labelClass}>{t.quickPay.methodLabel}</span>
            <div className="grid grid-cols-2 gap-2.5">
              {enabledMethods.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`min-h-[46px] rounded-xl border text-sm font-semibold px-2 cursor-pointer ${
                    method === m ? 'border-[#0D5C46] bg-[#0D5C46] text-white' : 'border-[#CFD9D4] bg-white text-[#1F342E]'
                  }`}
                >
                  {methodLabel(m, t)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="qp-date" className={labelClass}>{t.quickPay.dateLabel}</label>
              <input id="qp-date" type="date" required value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="qp-ref" className={labelClass}>{t.quickPay.referenceLabel} ({t.common.optional})</label>
              <input id="qp-ref" type="text" value={reference} onChange={(e) => setReference(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div>
            <label htmlFor="qp-note" className={labelClass}>{t.quickPay.noteLabel} ({t.common.optional})</label>
            <input id="qp-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
          </div>

          {overpayConfirm ? (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 space-y-3">
              <p className="text-sm text-[#92400E]">{t.quickPay.overpayWarning}</p>
              <div className="flex gap-2.5">
                <button type="button" onClick={() => setOverpayConfirm(null)} className={`${secondaryBtnClass} flex-1 min-h-[42px]`}>
                  {t.quickPay.correct}
                </button>
                <button type="button" disabled={submitting} onClick={() => submitPayment(true)} className={`${primaryBtnClass} flex-1 min-h-[42px]`}>
                  {t.quickPay.confirmOverpay}
                </button>
              </div>
            </div>
          ) : (
            <button type="submit" disabled={submitting} className={`${primaryBtnClass} w-full min-h-[52px] text-base`}>
              {submitting ? t.common.saving : t.quickPay.submit}
            </button>
          )}
        </form>
      )}
    </div>
  );
}
