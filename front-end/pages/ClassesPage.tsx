import React, { useEffect, useState } from 'react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { minorToMajorInput, parseMajorToMinor } from '../../shared/i18n/currencies.ts';
import { apiRequest, ApiError } from '../lib/api.ts';
import { formatDateFr, formatMoney } from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import type { FeeCategory, FeeItem, InstallmentItem, SchoolClass, UserRole } from '../types.ts';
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

function buildDefaultInstallments(annualFeeMinor: number): InstallmentItem[] {
  const year = new Date().getFullYear();
  const t1 = Math.round(annualFeeMinor * 0.4);
  const t2 = Math.round(annualFeeMinor * 0.35);
  const t3 = Math.max(0, annualFeeMinor - t1 - t2);
  return [
    { number: 1, label: '1', amountXaf: t1, dueDate: `${year}-10-15` },
    { number: 2, label: '2', amountXaf: t2, dueDate: `${year}-12-15` },
    { number: 3, label: '3', amountXaf: t3, dueDate: `${year + 1}-02-15` },
  ];
}

export function ClassesPage({ role, onClassesChanged }: { role: UserRole; onClassesChanged?: () => void }) {
  const { t, currencyCode, numberFormat, dateFormat } = useI18n();
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [fees, setFees] = useState<FeeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolClass | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [level, setLevel] = useState('Primary');
  const [annualFeeInput, setAnnualFeeInput] = useState('');
  const [installments, setInstallments] = useState<InstallmentItem[]>([]);

  // Frais annexes / inscription
  const [feeModalOpen, setFeeModalOpen] = useState(false);
  const [feeName, setFeeName] = useState('');
  const [feeCat, setFeeCat] = useState<FeeCategory>('registration');
  const [feeAmount, setFeeAmount] = useState('');

  const isDirector = role === 'director';

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [clsRes, feeRes] = await Promise.all([
        apiRequest<{ classes: SchoolClass[] }>('/classes'),
        apiRequest<{ fees: FeeItem[] }>('/fees'),
      ]);
      setClasses(clsRes.classes);
      setFees(feeRes.fees);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setLevel('Primary');
    setAnnualFeeInput('');
    setInstallments(buildDefaultInstallments(0));
    setModalOpen(true);
  };

  const openEdit = (cls: SchoolClass) => {
    setEditing(cls);
    setName(cls.name);
    setLevel(cls.level);
    setAnnualFeeInput(minorToMajorInput(cls.annualFeeXaf, currencyCode));
    setInstallments(cls.installments.length > 0 ? cls.installments.map((i) => ({ ...i })) : buildDefaultInstallments(cls.annualFeeXaf));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const feeMinor = parseMajorToMinor(annualFeeInput, currencyCode);
      const payload = {
        name: name.trim(),
        level: level.trim(),
        annualFeeXaf: feeMinor,
        installments: installments.map((i, idx) => ({
          number: idx + 1,
          label: i.label.trim() || `#${idx + 1}`,
          amountXaf: Math.max(0, Math.round(i.amountXaf || 0)),
          dueDate: i.dueDate,
        })),
      };
      if (editing) {
        await apiRequest(`/classes/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiRequest('/classes', { method: 'POST', body: JSON.stringify(payload) });
      }
      setModalOpen(false);
      setSuccess(t.common.save);
      await load();
      onClassesChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (cls: SchoolClass) => {
    try {
      await apiRequest(`/classes/${cls.id}`, { method: 'DELETE' });
      await load();
      onClassesChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    }
  };

  const handleAddFee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/fees', {
        method: 'POST',
        body: JSON.stringify({
          name: feeName,
          category: feeCat,
          amountMinor: parseMajorToMinor(feeAmount, currencyCode),
        }),
      });
      setFeeModalOpen(false);
      setFeeName('');
      setFeeAmount('');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFee = async (id: number) => {
    try {
      await apiRequest(`/fees/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">{t.classes.title}</h1>
          <p className="text-sm text-[#4B615A] mt-1">{t.classes.subtitle}</p>
        </div>
        {isDirector ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setFeeModalOpen(true)} className={secondaryBtnClass}>
              <Plus className="w-4 h-4" />
              {t.classes.addFeeItem}
            </button>
            <button type="button" onClick={openCreate} className={primaryBtnClass}>
              <Plus className="w-5 h-5" />
              {t.classes.newClass}
            </button>
          </div>
        ) : null}
      </div>

      {success ? <NoticeBanner tone="success" message={success} onDismiss={() => setSuccess('')} /> : null}
      {error ? <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /> : null}

      {loading ? (
        <LoadingRows count={4} />
      ) : classes.length === 0 ? (
        <EmptyState
          title={t.classes.newClass}
          description={t.classes.subtitle}
          action={
            isDirector ? (
              <button type="button" onClick={openCreate} className={primaryBtnClass}>
                {t.classes.newClass}
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {classes.map((cls) => (
            <div key={cls.id} className="rounded-2xl border border-[#E2E8E5] bg-white p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0F1F1B]">{cls.name}</h2>
                    <p className="text-sm text-[#4B615A] mt-0.5 tabular-nums">
                      {cls.level} · {cls.studentCount} {t.dashboard.activeStudents}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="font-mono tabular-nums text-base font-semibold text-[#0D5C46]">
                      {formatMoney(cls.annualFeeXaf, currencyCode, numberFormat)}
                    </p>
                    <p className="text-xs text-[#4B615A]">{t.classes.perYear}</p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[#E2E8E5] space-y-2">
                  {cls.installments.map((inst) => (
                    <div key={inst.number} className="flex items-center justify-between text-sm gap-2">
                      <span className="text-[#1F342E]">
                        {inst.label} <span className="text-xs text-[#4B615A]">({formatDateFr(inst.dueDate, dateFormat)})</span>
                      </span>
                      <span className="font-mono tabular-nums">{formatMoney(inst.amountXaf, currencyCode, numberFormat)}</span>
                    </div>
                  ))}
                </div>
              </div>
              {isDirector ? (
                <div className="pt-3 border-t border-[#E2E8E5] flex justify-end gap-2">
                  <button type="button" onClick={() => openEdit(cls)} className={`${secondaryBtnClass} min-h-[38px] py-1 px-3 text-sm`}>
                    <Edit3 className="w-4 h-4" />
                    {t.common.edit}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteClass(cls)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] rounded-xl border border-[#FECACA] px-3 text-sm font-medium text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    {t.common.delete}
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* Frais d'inscription et frais annexes */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-5 space-y-3">
        <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.classes.extraFeesTitle}</h2>
        {fees.length === 0 ? (
          <p className="text-sm text-[#4B615A]">—</p>
        ) : (
          <div className="divide-y divide-[#E2E8E5]">
            {fees.map((f) => (
              <div key={f.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#0F1F1B]">{f.name}</p>
                  <p className="text-xs text-[#4B615A]">{t.feeCategories[f.category]}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono tabular-nums text-sm font-semibold">
                    {formatMoney(f.amountMinor, f.currencyCode || currencyCode, numberFormat)}
                  </span>
                  {isDirector ? (
                    <button type="button" onClick={() => handleDeleteFee(f.id)} aria-label={t.common.delete} className="text-[#B91C1C] p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <SheetModal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? editing.name : t.classes.newClass}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>{t.students.classLabel}</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Level</label>
              <input type="text" required value={level} onChange={(e) => setLevel(e.target.value)} className={inputClass} />
            </div>
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <label className="text-sm font-medium">{t.dashboard.totalExpected} ({currencyCode})</label>
              <button
                type="button"
                onClick={() => setInstallments(buildDefaultInstallments(parseMajorToMinor(annualFeeInput, currencyCode)))}
                className="text-xs text-[#0D5C46] font-medium hover:underline"
              >
                × 3
              </button>
            </div>
            <input type="text" inputMode="decimal" required value={annualFeeInput} onChange={(e) => setAnnualFeeInput(e.target.value)} className={`${inputClass} font-mono tabular-nums`} />
          </div>
          <div className="space-y-2.5">
            <div className="flex justify-between">
              <span className="text-sm font-semibold">{t.classes.installments}</span>
              <button
                type="button"
                onClick={() =>
                  setInstallments((prev) => [
                    ...prev,
                    { number: prev.length + 1, label: `#${prev.length + 1}`, amountXaf: 0, dueDate: new Date().toISOString().slice(0, 10) },
                  ])
                }
                className="text-xs font-medium text-[#0D5C46]"
              >
                + {t.classes.addInstallment}
              </button>
            </div>
            {installments.map((inst, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={inst.label}
                  onChange={(e) => setInstallments((p) => p.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it)))}
                  className={`${inputClass} col-span-4 min-h-[40px] text-sm px-2`}
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={minorToMajorInput(inst.amountXaf, currencyCode)}
                  onChange={(e) =>
                    setInstallments((p) =>
                      p.map((it, i) => (i === idx ? { ...it, amountXaf: parseMajorToMinor(e.target.value, currencyCode) } : it))
                    )
                  }
                  className={`${inputClass} col-span-4 min-h-[40px] text-sm px-2 font-mono tabular-nums`}
                />
                <input
                  type="date"
                  value={inst.dueDate}
                  onChange={(e) => setInstallments((p) => p.map((it, i) => (i === idx ? { ...it, dueDate: e.target.value } : it)))}
                  className={`${inputClass} col-span-4 min-h-[40px] text-xs px-1.5`}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className={`${secondaryBtnClass} flex-1`}>{t.common.cancel}</button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} flex-1`}>{t.common.save}</button>
          </div>
        </form>
      </SheetModal>

      <SheetModal open={feeModalOpen} onClose={() => setFeeModalOpen(false)} title={t.classes.addFeeItem}>
        <form onSubmit={handleAddFee} className="space-y-4">
          <div>
            <label className={labelClass}>Label</label>
            <input type="text" required value={feeName} onChange={(e) => setFeeName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t.quickPay.categoryLabel}</label>
            <select value={feeCat} onChange={(e) => setFeeCat(e.target.value as FeeCategory)} className={inputClass}>
              <option value="registration">{t.feeCategories.registration}</option>
              <option value="ancillary">{t.feeCategories.ancillary}</option>
              <option value="tuition">{t.feeCategories.tuition}</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>{t.quickPay.amountLabel} ({currencyCode})</label>
            <input type="text" inputMode="decimal" required value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} className={`${inputClass} font-mono tabular-nums`} />
          </div>
          <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full`}>{t.common.save}</button>
        </form>
      </SheetModal>
    </div>
  );
}
