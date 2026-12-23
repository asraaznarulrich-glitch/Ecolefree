import React, { useEffect, useState } from 'react';
import { Database, Plus, RefreshCw } from 'lucide-react';
import { CURRENCY_LIST, parseMajorToMinor } from '../../shared/i18n/currencies.ts';
import { apiRequest, ApiError } from '../lib/api.ts';
import {
  formatDateFr,
  formatDateTimeFr,
  formatMoney,
  subscriptionStatusColor,
  subscriptionStatusLabel,
} from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import type { SubscriptionPlan, SubscriptionStatus } from '../types.ts';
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

interface AdminSchoolRow {
  id: number;
  name: string;
  countryCode: string;
  city: string;
  neighborhood: string;
  phone: string;
  currencyCode: string;
  institutionType: string;
  sector: string;
  subscriptionStatus: SubscriptionStatus;
  subscriptionEndDate: string;
  daysRemaining: number;
  monthlyFeeMinor: number;
  usersCount: number;
  classesCount: number;
  studentsCount: number;
}

interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export function AdminPage() {
  const { locale, t, numberFormat, dateFormat } = useI18n();
  const [schools, setSchools] = useState<AdminSchoolRow[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [planOpen, setPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({
    code: '',
    name: '',
    countryCode: 'GLOBAL',
    currencyCode: 'USD',
    monthlyMajor: '15',
    annualMajor: '150',
  });
  const [savingPlan, setSavingPlan] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ schools: AdminSchoolRow[]; plans: SubscriptionPlan[]; backups: BackupEntry[] }>('/admin/schools');
      setSchools(res.schools);
      setPlans(res.plans);
      setBackups(res.backups);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateSubscription = async (schoolId: number, action: 'renew_month' | 'renew_year' | 'suspend' | 'reactivate') => {
    setBusyId(schoolId);
    setError('');
    try {
      await apiRequest(`/admin/schools/${schoolId}/subscription`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setSuccess(`${action} — OK`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    setError('');
    try {
      await apiRequest('/admin/plans', {
        method: 'POST',
        body: JSON.stringify({
          code: planForm.code,
          name: planForm.name,
          countryCode: planForm.countryCode,
          currencyCode: planForm.currencyCode,
          monthlyPriceMinor: parseMajorToMinor(planForm.monthlyMajor, planForm.currencyCode),
          annualPriceMinor: parseMajorToMinor(planForm.annualMajor, planForm.currencyCode),
        }),
      });
      setPlanOpen(false);
      setPlanForm({ code: '', name: '', countryCode: 'GLOBAL', currencyCode: 'USD', monthlyMajor: '15', annualMajor: '150' });
      setSuccess(`${t.admin.addPlan} — OK`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Create plan failed');
    } finally {
      setSavingPlan(false);
    }
  };

  const triggerBackup = async () => {
    setBackingUp(true);
    setError('');
    try {
      const res = await apiRequest<{ backup: { filename: string } }>('/admin/backup', { method: 'POST' });
      setSuccess(res.backup.filename);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Backup failed');
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">
            {t.admin.title}
          </h1>
          <p className="text-sm text-[#4B615A] mt-1">{t.admin.subtitle}</p>
        </div>
        <button type="button" disabled={backingUp} onClick={triggerBackup} className={primaryBtnClass}>
          <Database className="w-4 h-4" />
          {backingUp ? t.common.loading : t.admin.backupBtn}
        </button>
      </div>

      {success ? <NoticeBanner tone="success" message={success} onDismiss={() => setSuccess('')} /> : null}
      {error ? <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /> : null}

      {loading ? (
        <LoadingRows count={4} />
      ) : schools.length === 0 ? (
        <EmptyState title="—" description={t.admin.subtitle} />
      ) : (
        <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
          {schools.map((s) => (
            <div key={s.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-[#0F1F1B]">{s.name}</p>
                <p className="text-xs text-[#4B615A] mt-0.5 tabular-nums">
                  <span>{s.countryCode}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{s.city}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{s.institutionType} ({s.sector})</span>
                  <span aria-hidden="true"> · </span>
                  <span>{s.classesCount} cls · {s.studentsCount} stu · {s.usersCount} usr</span>
                </p>
                <p className="text-xs mt-1 tabular-nums">
                  <span className={`font-semibold ${subscriptionStatusColor(s.subscriptionStatus)}`}>
                    {subscriptionStatusLabel(s.subscriptionStatus, t)}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="text-[#4B615A]">
                    {formatDateFr(s.subscriptionEndDate, dateFormat)} ·{' '}
                    {formatMoney(s.monthlyFeeMinor, s.currencyCode, numberFormat)}/{t.subscription.monthly}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() => updateSubscription(s.id, 'renew_month')}
                  className={`${secondaryBtnClass} min-h-[40px] py-1.5 px-3 text-sm`}
                >
                  <RefreshCw className="w-4 h-4" />
                  {t.admin.renewMonth}
                </button>
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() => updateSubscription(s.id, 'renew_year')}
                  className={`${secondaryBtnClass} min-h-[40px] py-1.5 px-3 text-sm`}
                >
                  +1y
                </button>
                {s.subscriptionStatus === 'suspended' ? (
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => updateSubscription(s.id, 'reactivate')}
                    className={`${primaryBtnClass} min-h-[40px] py-1.5 px-3 text-sm`}
                  >
                    {t.admin.reactivate}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => updateSubscription(s.id, 'suspend')}
                    className="min-h-[40px] rounded-xl border border-[#FECACA] bg-white hover:bg-[#FEF2F2] px-3 py-1.5 text-sm font-medium text-[#B91C1C] cursor-pointer"
                  >
                    {t.admin.suspend}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Plans régionaux multi-devises */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.admin.plansSectionTitle}</h2>
          <button type="button" onClick={() => setPlanOpen(true)} className={`${secondaryBtnClass} min-h-[40px] text-sm`}>
            <Plus className="w-4 h-4" />
            {t.admin.addPlan}
          </button>
        </div>
        <div className="divide-y divide-[#E2E8E5] text-sm tabular-nums">
          {plans.map((p) => (
            <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-[#0F1F1B] truncate">{p.name} ({p.code})</p>
                <p className="text-xs text-[#4B615A]">{p.countryCode} · {p.currencyCode}</p>
              </div>
              <span className="font-mono text-xs text-[#0D5C46] shrink-0">
                {formatMoney(p.monthlyPriceMinor, p.currencyCode, numberFormat)} / {formatMoney(p.annualPriceMinor, p.currencyCode, numberFormat)}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-5 space-y-3">
        <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.admin.backupsTitle}</h2>
        {backups.length === 0 ? (
          <p className="text-sm text-[#4B615A]">—</p>
        ) : (
          <div className="divide-y divide-[#E2E8E5] text-sm">
            {backups.slice(0, 10).map((b) => (
              <div key={b.filename} className="py-2.5 flex items-center justify-between gap-3 tabular-nums">
                <span className="font-mono text-xs text-[#0F1F1B] truncate">{b.filename}</span>
                <span className="text-xs text-[#4B615A] shrink-0">
                  {Math.max(1, Math.round(b.sizeBytes / 1024))} KB · {formatDateTimeFr(b.createdAt, locale)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <SheetModal open={planOpen} onClose={() => setPlanOpen(false)} title={t.admin.addPlan}>
        <form onSubmit={handleCreatePlan} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Code</label>
              <input type="text" required value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })} placeholder="STD_KE" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.auth.country}</label>
              <input type="text" required value={planForm.countryCode} onChange={(e) => setPlanForm({ ...planForm, countryCode: e.target.value })} placeholder="GLOBAL" className={inputClass} />
            </div>
          </div>
          <div>
            <label className={labelClass}>Name</label>
            <input type="text" required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t.auth.currency}</label>
            <select value={planForm.currencyCode} onChange={(e) => setPlanForm({ ...planForm, currencyCode: e.target.value })} className={inputClass}>
              {CURRENCY_LIST.map((cur) => (
                <option key={cur.code} value={cur.code}>{cur.code} — {cur.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>{t.subscription.monthly}</label>
              <input type="text" inputMode="decimal" required value={planForm.monthlyMajor} onChange={(e) => setPlanForm({ ...planForm, monthlyMajor: e.target.value })} className={`${inputClass} font-mono`} />
            </div>
            <div>
              <label className={labelClass}>{t.subscription.annual}</label>
              <input type="text" inputMode="decimal" required value={planForm.annualMajor} onChange={(e) => setPlanForm({ ...planForm, annualMajor: e.target.value })} className={`${inputClass} font-mono`} />
            </div>
          </div>
          <button type="submit" disabled={savingPlan} className={`${primaryBtnClass} w-full`}>{t.common.save}</button>
        </form>
      </SheetModal>
    </div>
  );
}
