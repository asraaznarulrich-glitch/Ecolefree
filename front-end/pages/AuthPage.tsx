import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Upload } from 'lucide-react';
import {
  COUNTRIES,
  getCountrySpec,
  INSTITUTION_TYPES,
  type InstitutionSector,
  type InstitutionType,
  type LocaleCode,
} from '../../shared/i18n/countries.ts';
import { CURRENCY_LIST } from '../../shared/i18n/currencies.ts';
import { apiRequest, ApiError } from '../lib/api.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import type { SessionState } from '../types.ts';
import { LanguageSwitcher } from '../components/LanguageSwitcher.tsx';
import {
  BrandMark,
  NoticeBanner,
  inputClass,
  labelClass,
  primaryBtnClass,
} from '../components/UiPrimitives.tsx';

type AuthMode = 'login' | 'register' | 'admin_setup';

const CAMPUS_IMAGE = '/src/assets/images/ndjamena_school_campus_1798051770657.jpg';

export function AuthPage({ onAuthenticated }: { onAuthenticated: (session: SessionState) => void }) {
  const { locale, t, setLocale } = useI18n();
  const [mode, setMode] = useState<AuthMode>('login');
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Connexion
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Inscription internationale
  const [schoolName, setSchoolName] = useState('');
  const [countryCode, setCountryCode] = useState('TD');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [currencyCode, setCurrencyCode] = useState('XAF');
  const [institutionType, setInstitutionType] = useState<InstitutionType>('middle_school');
  const [sector, setSector] = useState<InstitutionSector>('private');
  const [schoolPhone, setSchoolPhone] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [directorName, setDirectorName] = useState('');
  const [regId, setRegId] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [includePresetClasses, setIncludePresetClasses] = useState(true);

  // Configuration initiale Super Admin
  const [adminName, setAdminName] = useState('Administrateur École Free');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  useEffect(() => {
    apiRequest<{ needsSetup: boolean }>('/auth/admin-status')
      .then((res) => setNeedsAdminSetup(res.needsSetup))
      .catch(() => {});
  }, []);

  const handleCountryChange = (nextCode: string) => {
    setCountryCode(nextCode);
    const spec = getCountrySpec(nextCode);
    setCurrencyCode(spec.defaultCurrency);
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 300 * 1024) {
      setError('Max 300 KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const session = await apiRequest<SessionState>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: loginId, password: loginPassword }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const spec = getCountrySpec(countryCode);
    try {
      const session = await apiRequest<SessionState>('/auth/register-school', {
        method: 'POST',
        body: JSON.stringify({
          schoolName,
          countryCode,
          region,
          city,
          address,
          dialCode: spec.dialCode,
          currencyCode,
          timezone: spec.defaultTimezone,
          dateFormat: spec.defaultDateFormat,
          numberFormat: spec.defaultNumberFormat,
          defaultLocale: locale,
          institutionType,
          sector,
          schoolPhone,
          logoUrl,
          directorName,
          identifier: regId,
          password: regPassword,
          includePresetClasses,
        }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const session = await apiRequest<SessionState>('/auth/admin-setup', {
        method: 'POST',
        body: JSON.stringify({
          fullName: adminName,
          identifier: adminEmail,
          password: adminPassword,
          preferredLocale: locale,
        }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Setup error');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCountry = getCountrySpec(countryCode);

  return (
    <div className="min-h-screen bg-[#F6F8F7] grid lg:grid-cols-12 items-stretch">
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#0D3B2E] overflow-hidden">
        <img
          src={CAMPUS_IMAGE}
          alt="École Free International campus"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08241C]/90 via-[#08241C]/45 to-[#08241C]/30" />
        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <BrandMark light />
          <div className="max-w-lg space-y-5">
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight [text-wrap:balance]">
              {t.auth.heroTitle}
            </h1>
            <p className="text-base text-white/85 leading-relaxed">{t.auth.heroBody}</p>
            <div className="pt-4 border-t border-white/20 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/90">
              <span>{t.auth.heroTag1}</span>
              <span aria-hidden="true">·</span>
              <span>{t.auth.heroTag2}</span>
              <span aria-hidden="true">·</span>
              <span>{t.auth.heroTag3}</span>
            </div>
          </div>
          <p className="text-xs text-white/65">{t.auth.heroFootnote}</p>
        </div>
      </div>

      <div className="lg:col-span-6 flex flex-col justify-center px-5 py-8 sm:px-10 lg:px-14">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="lg:hidden">
              <BrandMark />
            </div>
            <div className="ms-auto">
              <LanguageSwitcher value={locale} onChange={(next: LocaleCode) => setLocale(next)} />
            </div>
          </div>

          <div className="mb-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1F1B] tracking-tight">
              {mode === 'login'
                ? t.auth.loginTitle
                : mode === 'register'
                  ? t.auth.registerTitle
                  : t.auth.adminSetupTitle}
            </h2>
            <p className="text-sm text-[#4B615A] mt-1.5">
              {mode === 'login'
                ? t.auth.loginSubtitle
                : mode === 'register'
                  ? t.auth.registerSubtitle
                  : t.auth.adminSetupSubtitle}
            </p>
          </div>

          {mode !== 'admin_setup' ? (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#E8EEEC] rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  mode === 'login' ? 'bg-white text-[#0F1F1B] shadow-sm' : 'text-[#4B615A]'
                }`}
              >
                {t.auth.tabLogin}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  mode === 'register' ? 'bg-white text-[#0F1F1B] shadow-sm' : 'text-[#4B615A]'
                }`}
              >
                {t.auth.tabRegister}
              </button>
            </div>
          ) : null}

          {error ? (
            <div className="mb-5">
              <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />
            </div>
          ) : null}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-id" className={labelClass}>{t.auth.identifierLabel}</label>
                <input
                  id="login-id"
                  type="text"
                  autoComplete="username"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={t.auth.identifierPlaceholder}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="login-password" className={labelClass}>{t.auth.passwordLabel}</label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className={`${inputClass} pe-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Toggle password"
                    className="absolute end-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-[#4B615A]"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={submitting} className={`${primaryBtnClass} w-full mt-2`}>
                {submitting ? t.common.loading : t.auth.submitLogin}
                {!submitting ? <ArrowRight className="w-4 h-4 rtl:rotate-180" /> : null}
              </button>
            </form>
          ) : null}

          {mode === 'register' ? (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label htmlFor="reg-school" className={labelClass}>{t.auth.schoolName}</label>
                <input id="reg-school" type="text" required value={schoolName} onChange={(e) => setSchoolName(e.target.value)} className={inputClass} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-country" className={labelClass}>{t.auth.country}</label>
                  <select id="reg-country" value={countryCode} onChange={(e) => handleCountryChange(e.target.value)} className={inputClass}>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name[locale]} ({c.dialCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-currency" className={labelClass}>{t.auth.currency}</label>
                  <select id="reg-currency" value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)} className={inputClass}>
                    {CURRENCY_LIST.map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code} — {cur.symbol}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-type" className={labelClass}>{t.auth.institutionType}</label>
                  <select id="reg-type" value={institutionType} onChange={(e) => setInstitutionType(e.target.value as InstitutionType)} className={inputClass}>
                    {INSTITUTION_TYPES.map((tp) => (
                      <option key={tp} value={tp}>{t.institutionTypes[tp]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-sector" className={labelClass}>{t.auth.sector}</label>
                  <select id="reg-sector" value={sector} onChange={(e) => setSector(e.target.value as InstitutionSector)} className={inputClass}>
                    <option value="private">{t.sectors.private}</option>
                    <option value="public">{t.sectors.public}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-city" className={labelClass}>{t.auth.city}</label>
                  <input id="reg-city" type="text" required value={city} onChange={(e) => setCity(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="reg-region" className={labelClass}>{t.auth.region}</label>
                  <input id="reg-region" type="text" value={region} onChange={(e) => setRegion(e.target.value)} className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-school-phone" className={labelClass}>
                    {t.auth.schoolPhone} ({selectedCountry.dialCode})
                  </label>
                  <input id="reg-school-phone" type="tel" required value={schoolPhone} onChange={(e) => setSchoolPhone(e.target.value)} placeholder={`${selectedCountry.dialCode} ...`} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="reg-logo" className={labelClass}>{t.auth.logoOptional}</label>
                  <label htmlFor="reg-logo" className="flex items-center justify-center gap-2 min-h-[46px] rounded-xl border border-dashed border-[#B7C7C0] bg-white px-3 text-sm text-[#4B615A] cursor-pointer">
                    <Upload className="w-4 h-4 shrink-0" />
                    <span className="truncate">{logoUrl ? 'OK' : t.common.add}</span>
                  </label>
                  <input id="reg-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoFile} className="sr-only" />
                </div>
              </div>

              <div className="pt-2 border-t border-[#E2E8E5]">
                <label htmlFor="reg-director" className={labelClass}>{t.auth.directorName}</label>
                <input id="reg-director" type="text" required value={directorName} onChange={(e) => setDirectorName(e.target.value)} className={inputClass} />
              </div>

              <div>
                <label htmlFor="reg-id" className={labelClass}>{t.auth.identifierLabel}</label>
                <input id="reg-id" type="text" required value={regId} onChange={(e) => setRegId(e.target.value)} className={inputClass} />
              </div>

              <div>
                <label htmlFor="reg-password" className={labelClass}>{t.auth.passwordLabel}</label>
                <input id="reg-password" type="password" minLength={6} required value={regPassword} onChange={(e) => setRegPassword(e.target.value)} className={inputClass} />
              </div>

              <label className="flex items-start gap-3 py-1 cursor-pointer">
                <input type="checkbox" checked={includePresetClasses} onChange={(e) => setIncludePresetClasses(e.target.checked)} className="mt-1 h-4 w-4 rounded accent-[#0D5C46]" />
                <span className="text-sm text-[#4B615A] leading-snug">{t.auth.presetClassesHint}</span>
              </label>

              <button type="submit" disabled={submitting} className={`${primaryBtnClass} w-full`}>
                {submitting ? t.common.saving : t.auth.submitRegister}
              </button>
            </form>
          ) : null}

          {mode === 'admin_setup' ? (
            <form onSubmit={handleAdminSetup} className="space-y-4">
              <div>
                <label className={labelClass}>{t.auth.directorName}</label>
                <input type="text" required value={adminName} onChange={(e) => setAdminName(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t.auth.identifierLabel}</label>
                <input type="email" required value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="admin@ecolefree.org" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t.auth.passwordLabel}</label>
                <input type="password" minLength={8} required value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className={inputClass} />
              </div>
              <button type="submit" disabled={submitting} className={`${primaryBtnClass} w-full`}>
                {submitting ? t.common.saving : t.common.confirm}
              </button>
              <button type="button" onClick={() => setMode('login')} className="w-full py-2 text-sm text-[#4B615A]">
                {t.common.back}
              </button>
            </form>
          ) : null}

          {needsAdminSetup && mode === 'login' ? (
            <div className="mt-8 pt-5 border-t border-[#E2E8E5] text-center">
              <button
                type="button"
                onClick={() => {
                  setMode('admin_setup');
                  setError('');
                }}
                className="text-xs text-[#4B615A] hover:text-[#0D5C46] underline underline-offset-4"
              >
                {t.auth.firstRunAdminLink}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
