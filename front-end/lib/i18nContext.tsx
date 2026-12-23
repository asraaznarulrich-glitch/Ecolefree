import React, { createContext, useContext, useEffect } from 'react';
import type { LocaleCode } from '../../shared/i18n/countries.ts';
import { getLocaleDir, getTranslations, type Translations } from '../../shared/i18n/index.ts';

interface I18nContextValue {
  locale: LocaleCode;
  dir: 'ltr' | 'rtl';
  t: Translations;
  currencyCode: string;
  numberFormat: string;
  dateFormat: string;
  dialCode: string;
  setLocale: (next: LocaleCode) => void;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'fr',
  dir: 'ltr',
  t: getTranslations('fr'),
  currencyCode: 'XAF',
  numberFormat: 'fr-FR',
  dateFormat: 'DD/MM/YYYY',
  dialCode: '+235',
  setLocale: () => {},
});

export function I18nProvider({
  locale,
  currencyCode,
  numberFormat,
  dateFormat,
  dialCode,
  onLocaleChange,
  children,
}: {
  locale: LocaleCode;
  currencyCode: string;
  numberFormat: string;
  dateFormat: string;
  dialCode: string;
  onLocaleChange: (next: LocaleCode) => void;
  children: React.ReactNode;
}) {
  const dir = getLocaleDir(locale);
  const t = getTranslations(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);

  return (
    <I18nContext.Provider
      value={{
        locale,
        dir,
        t,
        currencyCode,
        numberFormat,
        dateFormat,
        dialCode,
        setLocale: onLocaleChange,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
