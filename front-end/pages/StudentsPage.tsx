import React, { useEffect, useState } from 'react';
import { ChevronRight, Download, Plus, Search, Upload } from 'lucide-react';
import { SUPPORTED_LOCALES } from '../../shared/i18n/index.ts';
import { apiRequest, ApiError } from '../lib/api.ts';
import { downloadImportTemplateXlsx, parseStudentsSpreadsheet } from '../lib/excelExport.ts';
import { formatMoney, paymentStateColor, paymentStateLabel } from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import type { SchoolClass, StudentRecord } from '../types.ts';
import {
  EmptyState,
  LoadingRows,
  NoticeBanner,
  SheetModal,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../components/UiPrimitives.tsx';

export function StudentsPage({
  onOpenStudent,
  onQuickPay,
}: {
  onOpenStudent: (id: number) => void;
  onQuickPay: (student: StudentRecord) => void;
}) {
  const { locale, t, currencyCode, numberFormat, dialCode } = useI18n();
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [classId, setClassId] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [preferredLocale, setPreferredLocale] = useState<string>('');
  const [matricule, setMatricule] = useState('');

  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState<{
    importedCount: number;
    errorCount: number;
    errors: Array<{ rowNumber: number; message: string }>;
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (classFilter) qs.set('classId', classFilter);
      if (statusFilter && statusFilter !== 'all') qs.set('status', statusFilter);

      const [stuRes, clsRes] = await Promise.all([
        apiRequest<{ students: StudentRecord[] }>(`/students?${qs.toString()}`),
        apiRequest<{ classes: SchoolClass[] }>('/classes'),
      ]);
      setStudents(stuRes.students);
      setClasses(clsRes.classes);
      if (!classId && clsRes.classes.length > 0) {
        setClassId(String(clsRes.classes[0].id));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(loadData, search ? 180 : 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, classFilter, statusFilter]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/students', {
        method: 'POST',
        body: JSON.stringify({
          classId: Number(classId),
          lastName,
          firstName,
          parentName,
          parentPhone,
          parentEmail,
          preferredLocale,
          matricule,
        }),
      });
      setAddOpen(false);
      setLastName('');
      setFirstName('');
      setParentName('');
      setParentPhone('');
      setParentEmail('');
      setPreferredLocale('');
      setMatricule('');
      setSuccess(`${t.students.addBtn} — OK`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportReport(null);
    setError('');
    try {
      const rows = await parseStudentsSpreadsheet(file);
      if (rows.length === 0) {
        setError('Empty file');
        return;
      }
      const res = await apiRequest<{
        importedCount: number;
        errorCount: number;
        errors: Array<{ rowNumber: number; message: string }>;
      }>('/students/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      setImportReport(res);
      if (res.importedCount > 0) {
        setSuccess(`${res.importedCount} imported`);
        await loadData();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Import failed');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">
            {t.students.title}
          </h1>
          <p className="text-sm text-[#4B615A] mt-1 tabular-nums">
            {students.length} · {t.students.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => {
              setImportReport(null);
              setImportOpen(true);
            }}
            className={secondaryBtnClass}
          >
            <Upload className="w-4 h-4" />
            {t.students.importBtn}
          </button>
          <button type="button" onClick={() => setAddOpen(true)} className={primaryBtnClass}>
            <Plus className="w-5 h-5" />
            {t.students.addBtn}
          </button>
        </div>
      </div>

      {success ? <NoticeBanner tone="success" message={success} onDismiss={() => setSuccess('')} /> : null}
      {error ? <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /> : null}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#4B615A] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.students.searchPlaceholder}
            className={`${inputClass} ps-10`}
          />
        </div>
        <div className="md:col-span-3">
          <select
            aria-label={t.students.classLabel}
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className={inputClass}
          >
            <option value="">{t.students.allClasses}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            aria-label={t.students.statusLabel}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={inputClass}
          >
            <option value="all">{t.students.allStatuses}</option>
            <option value="overdue">{t.paymentStates.overdue}</option>
            <option value="partial">{t.paymentStates.partial}</option>
            <option value="unpaid">{t.paymentStates.unpaid}</option>
            <option value="paid">{t.paymentStates.paid}</option>
            <option value="inactive">{t.common.inactive}</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingRows count={6} />
      ) : students.length === 0 ? (
        <EmptyState
          title={t.students.emptyTitle}
          description={t.students.emptyDesc}
          action={
            <button type="button" onClick={() => setAddOpen(true)} className={primaryBtnClass}>
              {t.students.addBtn}
            </button>
          }
        />
      ) : (
        <div className="rounded-2xl border border-[#E2E8E5] bg-white overflow-hidden">
          <div className="divide-y divide-[#E2E8E5] lg:hidden">
            {students.map((st) => (
              <div key={st.id} className="p-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenStudent(st.id)}
                  className="text-start min-w-0 flex-1"
                >
                  <p className="text-[15px] font-semibold text-[#0F1F1B] truncate">{st.fullName}</p>
                  <p className="text-xs text-[#4B615A] mt-0.5 tabular-nums truncate">
                    <span>{st.className}</span>
                    <span aria-hidden="true"> · </span>
                    <span className={paymentStateColor(st.financials.paymentState)}>
                      {st.status === 'inactive' ? t.common.inactive : paymentStateLabel(st.financials.paymentState, t)}
                    </span>
                    {st.siblingCount > 1 ? (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{t.students.siblings} ({st.siblingCount})</span>
                      </>
                    ) : null}
                  </p>
                  <p className="font-mono tabular-nums text-sm font-semibold text-[#0F1F1B] mt-1">
                    {t.students.remainingLabel}: {formatMoney(st.financials.remainingXaf, currencyCode, numberFormat)}
                  </p>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  {st.financials.remainingXaf > 0 && !st.isAnonymized ? (
                    <button
                      type="button"
                      onClick={() => onQuickPay(st)}
                      className="min-h-[40px] rounded-xl bg-[#E8F3EE] text-[#0D5C46] hover:bg-[#D5EADF] px-3 text-xs font-semibold cursor-pointer"
                    >
                      {t.students.collect}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onOpenStudent(st.id)}
                    aria-label={t.students.detail}
                    className="min-h-[40px] min-w-[36px] flex items-center justify-center text-[#4B615A]"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8E5] text-xs font-semibold text-[#4B615A] bg-[#FAFBFB]">
                  <th className="py-3 px-4">{t.students.studentName}</th>
                  <th className="py-3 px-4">{t.students.classLabel}</th>
                  <th className="py-3 px-4">{t.students.parentLabel}</th>
                  <th className="py-3 px-4">{t.students.statusLabel}</th>
                  <th className="py-3 px-4 text-end">{t.students.paidLabel}</th>
                  <th className="py-3 px-4 text-end">{t.students.remainingLabel}</th>
                  <th className="py-3 px-4 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E5] text-sm">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-[#F6F8F7]/80 transition-colors">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenStudent(st.id)}
                        className="text-start group cursor-pointer"
                      >
                        <p className="font-semibold text-[#0F1F1B] group-hover:text-[#0D5C46]">{st.fullName}</p>
                        <p className="font-mono text-xs text-[#4B615A]">{st.matricule}</p>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-[#1F342E]">{st.className}</td>
                    <td className="py-3 px-4">
                      <p className="text-[#0F1F1B]">{st.parentName}</p>
                      <p className="text-xs text-[#4B615A] tabular-nums">
                        {st.parentPhone || '—'}
                        {st.parentEmail ? ` · ${st.parentEmail}` : ''}
                        {st.siblingCount > 1 ? ` · ${t.students.siblings} (${st.siblingCount})` : ''}
                      </p>
                    </td>
                    <td className={`py-3 px-4 font-medium ${paymentStateColor(st.financials.paymentState)}`}>
                      {st.status === 'inactive' ? t.common.inactive : paymentStateLabel(st.financials.paymentState, t)}
                    </td>
                    <td className="py-3 px-4 text-end font-mono tabular-nums text-[#0D5C46]">
                      {formatMoney(st.financials.totalPaidXaf, currencyCode, numberFormat)}
                    </td>
                    <td className="py-3 px-4 text-end font-mono tabular-nums font-semibold text-[#0F1F1B]">
                      {formatMoney(st.financials.remainingXaf, currencyCode, numberFormat)}
                    </td>
                    <td className="py-3 px-4 text-end">
                      <div className="inline-flex items-center gap-2">
                        {st.financials.remainingXaf > 0 && !st.isAnonymized ? (
                          <button
                            type="button"
                            onClick={() => onQuickPay(st)}
                            className="min-h-[34px] rounded-lg bg-[#E8F3EE] hover:bg-[#D5EADF] px-3 text-xs font-semibold text-[#0D5C46] cursor-pointer"
                          >
                            {t.students.collect}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => onOpenStudent(st.id)}
                          className="min-h-[34px] rounded-lg border border-[#CFD9D4] hover:bg-white px-3 text-xs font-medium text-[#0F1F1B] cursor-pointer"
                        >
                          {t.students.detail}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <SheetModal open={addOpen} onClose={() => setAddOpen(false)} title={t.students.addBtn}>
        {classes.length === 0 ? (
          <p className="text-sm text-[#4B615A]">{t.classes.subtitle}</p>
        ) : (
          <form onSubmit={handleAddStudent} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="st-last" className={labelClass}>{t.students.studentName} (Last)</label>
                <input id="st-last" type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="st-first" className={labelClass}>{t.students.studentName} (First)</label>
                <input id="st-first" type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className={inputClass} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="st-class" className={labelClass}>{t.students.classLabel}</label>
                <select id="st-class" required value={classId} onChange={(e) => setClassId(e.target.value)} className={inputClass}>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="st-mat" className={labelClass}>{t.receipt.matricule} ({t.common.optional})</label>
                <input id="st-mat" type="text" value={matricule} onChange={(e) => setMatricule(e.target.value)} placeholder="Auto" className={inputClass} />
              </div>
            </div>
            <div>
              <label htmlFor="st-pname" className={labelClass}>{t.students.parentLabel}</label>
              <input id="st-pname" type="text" required value={parentName} onChange={(e) => setParentName(e.target.value)} className={inputClass} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="st-pphone" className={labelClass}>{t.receipt.phone} (E.164)</label>
                <input
                  id="st-pphone"
                  type="tel"
                  required
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder={`${dialCode} ...`}
                  dir="ltr"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="st-pemail" className={labelClass}>Email ({t.common.optional})</label>
                <input
                  id="st-pemail"
                  type="email"
                  value={parentEmail}
                  onChange={(e) => setParentEmail(e.target.value)}
                  placeholder="parent@email.com"
                  dir="ltr"
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label htmlFor="st-loc" className={labelClass}>{t.students.preferredLocale}</label>
              <select
                id="st-loc"
                value={preferredLocale}
                onChange={(e) => setPreferredLocale(e.target.value)}
                className={inputClass}
              >
                <option value="">{locale.toUpperCase()} (Default)</option>
                {SUPPORTED_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code}>{loc.nativeName}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button type="button" onClick={() => setAddOpen(false)} className={`${secondaryBtnClass} flex-1`}>
                {t.common.cancel}
              </button>
              <button type="submit" disabled={saving} className={`${primaryBtnClass} flex-1`}>
                {saving ? t.common.saving : t.common.save}
              </button>
            </div>
          </form>
        )}
      </SheetModal>

      <SheetModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={t.students.importBtn}
        subtitle="Columns: LastName, FirstName, Class, ParentName, ParentPhone, ParentEmail, Language, Matricule."
      >
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => downloadImportTemplateXlsx(classes.map((c) => c.name), dialCode)}
            className={`${secondaryBtnClass} w-full`}
          >
            <Download className="w-4 h-4" />
            {t.common.exportExcel} (.xlsx)
          </button>

          <label
            htmlFor="import-file"
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#CFD9D4] bg-[#F6F8F7] px-4 py-8 text-center cursor-pointer hover:border-[#0D5C46] transition-colors"
          >
            <Upload className="w-6 h-6 text-[#0D5C46]" />
            <span className="text-sm font-semibold text-[#0F1F1B]">
              {importing ? t.common.loading : '.xlsx / .csv (max 1 000)'}
            </span>
            <input
              id="import-file"
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={importing}
              onChange={handleImportFile}
              className="sr-only"
            />
          </label>

          {importReport ? (
            <div className="rounded-xl border border-[#E2E8E5] p-4 space-y-3 bg-white">
              <p className="text-sm font-semibold text-[#0F1F1B] tabular-nums">
                {importReport.importedCount} OK · {importReport.errorCount} error(s)
              </p>
              {importReport.errors.length > 0 ? (
                <div className="max-h-48 overflow-y-auto divide-y divide-[#E2E8E5] text-xs">
                  {importReport.errors.map((e, i) => (
                    <div key={i} className="py-1.5 text-[#991B1B]">
                      <span className="font-semibold">#{e.rowNumber}:</span> {e.message}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </SheetModal>
    </div>
  );
}
