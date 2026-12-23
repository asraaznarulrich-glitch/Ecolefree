import React, { useEffect, useState } from 'react';
import { Download, Upload, UserPlus } from 'lucide-react';
import {
  COUNTRIES,
  DATE_FORMATS,
  getCountrySpec,
  INSTITUTION_TYPES,
  NUMBER_FORMATS,
  PERIOD_TYPES,
  type BillingPeriodType,
  type InstitutionSector,
  type InstitutionType,
  type LocaleCode,
} from '../../shared/i18n/countries.ts';
import { CURRENCY_LIST } from '../../shared/i18n/currencies.ts';
import { SUPPORTED_LOCALES } from '../../shared/i18n/index.ts';
import { apiRequest, ApiError } from '../lib/api.ts';
import { formatDateTimeFr, methodLabel } from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import type { AcademicYearInfo, PaymentAdapterInfo, SchoolProfile, UserRole } from '../types.ts';
import {
  LoadingRows,
  NoticeBanner,
  SheetModal,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../components/UiPrimitives.tsx';

interface StaffUser {
  id: number;
  fullName: string;
  identifier: string;
  role: UserRole;
  preferredLocale: LocaleCode;
  isActive: boolean;
}

interface AuditEntry {
  id: number;
  userName: string;
  action: string;
  entityType: string;
  details: string;
  createdAt: string;
}

interface PaymentMethodConfig {
  methodKey: string;
  providerKey: string;
  isEnabled: boolean;
  instructions: string;
}

export function SettingsPage({ onSchoolUpdated }: { onSchoolUpdated: () => void }) {
  const { locale, t } = useI18n();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [years, setYears] = useState<AcademicYearInfo[]>([]);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [methods, setMethods] = useState<PaymentMethodConfig[]>([]);
  const [adapters, setAdapters] = useState<PaymentAdapterInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingMethods, setSavingMethods] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [userOpen, setUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserId, setNewUserId] = useState('');
  const [newUserPwd, setNewUserPwd] = useState('');
  const [newUserRole, setNewUserRole] = useState<'secretary' | 'director'>('secretary');
  const [newUserLocale, setNewUserLocale] = useState<LocaleCode>('fr');

  const [yearOpen, setYearOpen] = useState(false);
  const [yearLabel, setYearLabel] = useState('2027-2028');
  const [yearPeriodType, setYearPeriodType] = useState<BillingPeriodType>('annual');
  const [yearStart, setYearStart] = useState('2027-09-15');
  const [yearEnd, setYearEnd] = useState('2028-06-30');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [res, pmRes] = await Promise.all([
        apiRequest<{
          school: SchoolProfile;
          users: StaffUser[];
          academicYears: AcademicYearInfo[];
          auditLogs: AuditEntry[];
        }>('/settings'),
        apiRequest<{ methods: PaymentMethodConfig[]; adapters: PaymentAdapterInfo[] }>('/settings/payment-methods'),
      ]);
      setSchool(res.school);
      setUsers(res.users);
      setYears(res.academicYears);
      setLogs(res.auditLogs);
      setMethods(pmRes.methods);
      setAdapters(pmRes.adapters);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Director access required');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest('/settings/school', {
        method: 'PUT',
        body: JSON.stringify(school),
      });
      setSuccess(`${t.common.save} — OK`);
      onSchoolUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMethods = async () => {
    setSavingMethods(true);
    setError('');
    try {
      await apiRequest('/settings/payment-methods', {
        method: 'PUT',
        body: JSON.stringify({
          methods: methods.map((m) => ({
            methodKey: m.methodKey,
            isEnabled: m.isEnabled,
            instructions: m.instructions,
          })),
        }),
      });
      setSuccess(`${t.settings.paymentMethodsTitle} — OK`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed');
    } finally {
      setSavingMethods(false);
    }
  };

  const handleExportJson = async () => {
    setExporting(true);
    setError('');
    try {
      const payload = await apiRequest<Record<string, unknown>>('/compliance/export');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ecole-free-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSuccess(`${t.common.exportJson} — OK`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !school) return;
    if (file.size > 300 * 1024) {
      setError('Max 300 KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSchool({ ...school, logoUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/settings/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newUserName,
          identifier: newUserId,
          password: newUserPwd,
          role: newUserRole,
          preferredLocale: newUserLocale,
        }),
      });
      setUserOpen(false);
      setNewUserName('');
      setNewUserId('');
      setNewUserPwd('');
      setSuccess(`${t.settings.staffTitle} — OK`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Create failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleUser = async (userId: number) => {
    try {
      await apiRequest(`/settings/users/${userId}/toggle`, { method: 'PATCH' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    }
  };

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/settings/academic-years', {
        method: 'POST',
        body: JSON.stringify({
          label: yearLabel,
          periodType: yearPeriodType,
          startDate: yearStart,
          endDate: yearEnd,
          activate: true,
        }),
      });
      setYearOpen(false);
      setSuccess(`${yearLabel} — OK`);
      await load();
      onSchoolUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Create failed');
    } finally {
      setSaving(false);
    }
  };

  const activateYear = async (id: number) => {
    try {
      await apiRequest(`/settings/academic-years/${id}/activate`, { method: 'POST' });
      await load();
      onSchoolUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Activate failed');
    }
  };

  if (loading && !school) return <LoadingRows count={5} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">
          {t.settings.title}
        </h1>
        <p className="text-sm text-[#4B615A] mt-1">{t.settings.subtitle}</p>
      </div>

      {success ? <NoticeBanner tone="success" message={success} onDismiss={() => setSuccess('')} /> : null}
      {error ? <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /> : null}

      {school ? (
        <form onSubmit={handleSaveSchool} className="rounded-2xl border border-[#E2E8E5] bg-white p-5 sm:p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.settings.schoolInfo}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>{t.auth.schoolName}</label>
              <input type="text" required value={school.name} onChange={(e) => setSchool({ ...school, name: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.auth.schoolPhone}</label>
              <input type="tel" required value={school.phone} onChange={(e) => setSchool({ ...school, phone: e.target.value })} dir="ltr" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.auth.institutionType}</label>
              <select
                value={school.institutionType}
                onChange={(e) => setSchool({ ...school, institutionType: e.target.value as InstitutionType })}
                className={inputClass}
              >
                {INSTITUTION_TYPES.map((typeKey) => (
                  <option key={typeKey} value={typeKey}>{t.institutionTypes[typeKey]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>{t.auth.sector}</label>
              <select
                value={school.sector}
                onChange={(e) => setSchool({ ...school, sector: e.target.value as InstitutionSector })}
                className={inputClass}
              >
                <option value="private">{t.sectors.private}</option>
                <option value="public">{t.sectors.public}</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8E5] space-y-4">
            <h3 className="font-display text-base font-semibold text-[#0F1F1B]">{t.settings.localization}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>{t.auth.country}</label>
                <select
                  value={school.countryCode}
                  onChange={(e) => {
                    const spec = getCountrySpec(e.target.value);
                    setSchool({
                      ...school,
                      countryCode: spec.code,
                      dialCode: spec.dialCode,
                      timezone: spec.defaultTimezone,
                    });
                  }}
                  className={inputClass}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name[locale] || c.name.en} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t.auth.region}</label>
                <input type="text" value={school.region} onChange={(e) => setSchool({ ...school, region: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t.auth.city}</label>
                <input type="text" required value={school.city} onChange={(e) => setSchool({ ...school, city: e.target.value })} className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>{t.auth.address}</label>
                <input type="text" value={school.address} onChange={(e) => setSchool({ ...school, address: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t.settings.dialCode}</label>
                <input type="text" value={school.dialCode} onChange={(e) => setSchool({ ...school, dialCode: e.target.value })} dir="ltr" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t.auth.currency} (ISO 4217)</label>
                <select
                  value={school.currencyCode}
                  onChange={(e) => setSchool({ ...school, currencyCode: e.target.value })}
                  className={inputClass}
                >
                  {CURRENCY_LIST.map((cur) => (
                    <option key={cur.code} value={cur.code}>
                      {cur.code} — {cur.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t.common.language}</label>
                <select
                  value={school.defaultLocale}
                  onChange={(e) => setSchool({ ...school, defaultLocale: e.target.value as LocaleCode })}
                  className={inputClass}
                >
                  {SUPPORTED_LOCALES.map((loc) => (
                    <option key={loc.code} value={loc.code}>{loc.nativeName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t.settings.timezone}</label>
                <input type="text" value={school.timezone} onChange={(e) => setSchool({ ...school, timezone: e.target.value })} dir="ltr" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t.settings.dateFormat}</label>
                <select value={school.dateFormat} onChange={(e) => setSchool({ ...school, dateFormat: e.target.value })} className={inputClass}>
                  {DATE_FORMATS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t.settings.numberFormat}</label>
                <select value={school.numberFormat} onChange={(e) => setSchool({ ...school, numberFormat: e.target.value })} className={inputClass}>
                  {NUMBER_FORMATS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {school.logoUrl ? (
              <img
                src={school.logoUrl}
                alt={school.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-xl object-cover border border-[#E2E8E5]"
              />
            ) : null}
            <label htmlFor="settings-logo" className={`${secondaryBtnClass} min-h-[40px] text-sm cursor-pointer`}>
              <Upload className="w-4 h-4" />
              {t.auth.logoOptional}
            </label>
            <input id="settings-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoFile} className="sr-only" />
          </div>

          <div className="pt-2 border-t border-[#E2E8E5]">
            <label className={labelClass}>{t.settings.reminderTemplate}</label>
            <textarea
              rows={4}
              required
              value={school.reminderTemplate}
              onChange={(e) => setSchool({ ...school, reminderTemplate: e.target.value })}
              className={inputClass}
            />
            <p className="text-xs text-[#4B615A] mt-1.5" dir="ltr">
              {'{{parent}} {{eleve}} {{classe}} {{ecole}} {{reste}} {{tranches}}'}
            </p>
          </div>

          <button type="submit" disabled={saving} className={primaryBtnClass}>
            {saving ? t.common.saving : t.common.save}
          </button>
        </form>
      ) : null}

      {/* Moyens de paiement configurables + état honnête des passerelles */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.settings.paymentMethodsTitle}</h2>
          <p className="text-sm text-[#4B615A] mt-1">{t.settings.paymentProvidersNotice}</p>
        </div>

        <div className="divide-y divide-[#E2E8E5]">
          {methods.map((m, idx) => (
            <div key={m.methodKey} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-3 text-sm font-medium text-[#0F1F1B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={m.isEnabled}
                  onChange={(e) => {
                    const copy = [...methods];
                    copy[idx] = { ...m, isEnabled: e.target.checked };
                    setMethods(copy);
                  }}
                  className="w-4 h-4 accent-[#0D5C46]"
                />
                <span>{methodLabel(m.methodKey, t)}</span>
              </label>
              <input
                type="text"
                value={m.instructions}
                onChange={(e) => {
                  const copy = [...methods];
                  copy[idx] = { ...m, instructions: e.target.value };
                  setMethods(copy);
                }}
                placeholder="Ref / Account info"
                className="sm:w-72 rounded-xl border border-[#CFD9D4] bg-white px-3 py-2 text-xs text-[#0F1F1B] focus:outline-none focus:ring-2 focus:ring-[#0D5C46]/25"
              />
            </div>
          ))}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <button type="button" disabled={savingMethods} onClick={handleSaveMethods} className={secondaryBtnClass}>
            {savingMethods ? t.common.saving : t.common.save}
          </button>
        </div>

        {adapters.length > 0 ? (
          <div className="pt-4 border-t border-[#E2E8E5] space-y-2">
            <div className="divide-y divide-[#E2E8E5] text-sm">
              {adapters.map((a) => (
                <div key={a.key} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[#0F1F1B]">{a.label}</p>
                    <p className="text-xs text-[#4B615A]">
                      {a.mode === 'manual' ? t.settings.manualMode : a.envVarsRequired.join(', ')}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold shrink-0 ${a.connected ? 'text-[#15803D]' : 'text-[#4B615A]'}`}>
                    {a.connected ? t.settings.connected : t.settings.notConnected}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* Personnel */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.settings.staffTitle}</h2>
          <button type="button" onClick={() => setUserOpen(true)} className={`${secondaryBtnClass} min-h-[40px] text-sm`}>
            <UserPlus className="w-4 h-4" />
            {t.common.add}
          </button>
        </div>
        <div className="divide-y divide-[#E2E8E5]">
          {users.map((u) => (
            <div key={u.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F1F1B] truncate">{u.fullName}</p>
                <p className="text-xs text-[#4B615A]">
                  {u.identifier} · {t.roles[u.role]} · {u.preferredLocale.toUpperCase()} ·{' '}
                  <span className={u.isActive ? 'text-[#15803D]' : 'text-[#B91C1C]'}>
                    {u.isActive ? t.common.active : t.common.inactive}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleUser(u.id)}
                className="text-xs font-medium text-[#0D5C46] hover:underline shrink-0 cursor-pointer"
              >
                {u.isActive ? t.admin.suspend : t.admin.reactivate}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Périodes académiques */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.settings.periodsTitle}</h2>
          <button type="button" onClick={() => setYearOpen(true)} className={`${secondaryBtnClass} min-h-[40px] text-sm`}>
            {t.common.add}
          </button>
        </div>
        <div className="divide-y divide-[#E2E8E5]">
          {years.map((y) => (
            <div key={y.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0F1F1B]">{y.label}</p>
                <p className="text-xs text-[#4B615A] tabular-nums">
                  {t.periodTypes[y.periodType]} · {y.startDate} → {y.endDate} · {y.isActive ? t.common.active : t.common.inactive}
                </p>
              </div>
              {!y.isActive ? (
                <button
                  type="button"
                  onClick={() => activateYear(y.id)}
                  className="text-xs font-semibold text-[#0D5C46] hover:underline cursor-pointer"
                >
                  {t.common.confirm}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {/* Conformité & export JSON */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.settings.complianceTitle}</h2>
          <p className="text-sm text-[#4B615A] mt-1">{t.settings.complianceDesc}</p>
        </div>
        <button type="button" disabled={exporting} onClick={handleExportJson} className={secondaryBtnClass}>
          <Download className="w-4 h-4" />
          {exporting ? t.common.loading : t.settings.downloadExport}
        </button>
      </section>

      {/* Journal d'activité */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-5 sm:p-6 space-y-3">
        <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.settings.auditTitle}</h2>
        <div className="divide-y divide-[#E2E8E5] max-h-96 overflow-y-auto">
          {logs.map((l) => (
            <div key={l.id} className="py-2.5 text-sm">
              <p className="text-[#0F1F1B]">{l.details}</p>
              <p className="text-xs text-[#4B615A] mt-0.5 tabular-nums">
                {l.userName || 'System'} · {formatDateTimeFr(l.createdAt, locale)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <SheetModal open={userOpen} onClose={() => setUserOpen(false)} title={t.settings.staffTitle}>
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className={labelClass}>{t.auth.directorName}</label>
            <input type="text" required value={newUserName} onChange={(e) => setNewUserName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t.auth.identifierLabel}</label>
            <input type="text" required value={newUserId} onChange={(e) => setNewUserId(e.target.value)} dir="ltr" className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Role</label>
              <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value as 'secretary' | 'director')} className={inputClass}>
                <option value="secretary">{t.roles.secretary}</option>
                <option value="director">{t.roles.director}</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>{t.common.language}</label>
              <select value={newUserLocale} onChange={(e) => setNewUserLocale(e.target.value as LocaleCode)} className={inputClass}>
                {SUPPORTED_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code}>{loc.nativeName}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>{t.auth.passwordLabel}</label>
            <input type="password" minLength={6} required value={newUserPwd} onChange={(e) => setNewUserPwd(e.target.value)} className={inputClass} />
          </div>
          <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full`}>{t.common.save}</button>
        </form>
      </SheetModal>

      <SheetModal open={yearOpen} onClose={() => setYearOpen(false)} title={t.settings.periodsTitle}>
        <form onSubmit={handleCreateYear} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Label</label>
              <input type="text" required value={yearLabel} onChange={(e) => setYearLabel(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.settings.periodType}</label>
              <select value={yearPeriodType} onChange={(e) => setYearPeriodType(e.target.value as BillingPeriodType)} className={inputClass}>
                {PERIOD_TYPES.map((p) => (
                  <option key={p} value={p}>{t.periodTypes[p]}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>{t.reports.from}</label>
              <input type="date" required value={yearStart} onChange={(e) => setYearStart(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.reports.to}</label>
              <input type="date" required value={yearEnd} onChange={(e) => setYearEnd(e.target.value)} className={inputClass} />
            </div>
          </div>
          <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full`}>{t.common.save}</button>
        </form>
      </SheetModal>
    </div>
  );
}
