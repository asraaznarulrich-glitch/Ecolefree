import React from 'react';
import { Globe } from 'lucide-react';
import type { LocaleCode } from '../../shared/i18n/countries.ts';
import { SUPPORTED_LOCALES } from '../../shared/i18n/index.ts';

export function LanguageSwitcher({
  value,
  onChange,
  compact = false,
}: {
  value: LocaleCode;
  onChange: (next: LocaleCode) => void;
  compact?: boolean;
}) {
  return (
    <label className="inline-flex items-center gap-1.5 text-sm text-[#4B615A] shrink-0">
      <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
      <select
        aria-label="Language"
        value={value}
        onChange={(e) => onChange(e.target.value as LocaleCode)}
        className={`bg-transparent text-[#0F1F1B] font-medium cursor-pointer focus:outline-none ${
          compact ? 'text-xs' : 'text-sm'
        }`}
      >
        {SUPPORTED_LOCALES.map((loc) => (
          <option key={loc.code} value={loc.code}>
            {loc.nativeName}
          </option>
        ))}
      </select>
    </label>
  );
}
