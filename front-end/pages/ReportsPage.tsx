import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api.ts';
import { downloadReportXlsx } from '../lib/excelExport.ts';
import { formatDateFr, formatMoney, methodLabel } from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import { downloadReportPdf } from '../lib/pdfExport.ts';
import type { ReportsData } from '../types.ts';
import {
  LoadingRows,
  NoticeBanner,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../components/UiPrimitives.tsx';

export function ReportsPage() {
  const { locale, t, currencyCode, numberFormat, dateFormat } = useI18n();
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const res = await apiRequest<ReportsData>(`/reports?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Report error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const activeCurrency = data?.currencyCode || currencyCode;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">
            {t.reports.title}
          </h1>
          <p className="text-sm text-[#4B615A] mt-1">{t.reports.subtitle}</p>
        </div>

        {data ? (
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => downloadReportXlsx(data, locale)} className={secondaryBtnClass}>
              <Download className="w-4 h-4" />
              {t.common.exportExcel}
            </button>
            <button type="button" onClick={() => downloadReportPdf(data, locale, numberFormat)} className={primaryBtnClass}>
              <Download className="w-4 h-4" />
              {t.common.exportPdf}
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 sm:flex sm:items-end gap-3">
        <div>
          <label htmlFor="rep-from" className="text-xs font-medium text-[#4B615A] block mb-1">{t.reports.from}</label>
          <input id="rep-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="rep-to" className="text-xs font-medium text-[#4B615A] block mb-1">{t.reports.to}</label>
          <input id="rep-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
        </div>
        {from || to ? (
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
            }}
            className="col-span-2 sm:col-auto min-h-[46px] px-4 text-sm font-medium text-[#0D5C46] hover:underline cursor-pointer"
          >
            {t.common.reset}
          </button>
        ) : null}
      </div>

      {error ? <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /> : null}

      {loading && !data ? (
        <LoadingRows count={5} />
      ) : data ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E2E8E5] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-sm text-[#4B615A]">{t.reports.totalPeriod}</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#0D5C46] mt-1">
                {formatMoney(data.totalCollectedPeriodXaf, activeCurrency, numberFormat)}
              </p>
            </div>
            <p className="text-sm text-[#4B615A] tabular-nums">
              {data.paymentCountPeriod} · {t.reports.paymentsCount}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5">
              <h2 className="font-display text-lg font-semibold text-[#0F1F1B] mb-3">{t.reports.byMethod}</h2>
              <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
                {data.byMethod.length === 0 ? (
                  <p className="p-5 text-sm text-[#4B615A]">—</p>
                ) : (
                  data.byMethod.map((m) => (
                    <div key={m.method} className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-[#0F1F1B]">{methodLabel(m.method, t)}</p>
                        <p className="text-xs text-[#4B615A] tabular-nums">{m.count}</p>
                      </div>
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#0F1F1B]">
                        {formatMoney(m.totalXaf, activeCurrency, numberFormat)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="lg:col-span-7">
              <h2 className="font-display text-lg font-semibold text-[#0F1F1B] mb-3">{t.reports.byDay}</h2>
              <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
                {data.byDay.length === 0 ? (
                  <p className="p-5 text-sm text-[#4B615A]">—</p>
                ) : (
                  data.byDay.map((d) => (
                    <div key={d.date} className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-[#0F1F1B] tabular-nums">{formatDateFr(d.date, dateFormat)}</p>
                        <p className="text-xs text-[#4B615A] tabular-nums">{d.count}</p>
                      </div>
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#0D5C46]">
                        {formatMoney(d.totalXaf, activeCurrency, numberFormat)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <section>
            <h2 className="font-display text-lg font-semibold text-[#0F1F1B] mb-3">{t.reports.byClass}</h2>
            <div className="rounded-2xl border border-[#E2E8E5] bg-white overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8E5] text-xs font-semibold text-[#4B615A] bg-[#FAFBFB]">
                    <th className="py-3 px-4">{t.students.classLabel}</th>
                    <th className="py-3 px-4 text-end">{t.nav.students}</th>
                    <th className="py-3 px-4 text-end">{t.dashboard.totalExpected}</th>
                    <th className="py-3 px-4 text-end">{t.dashboard.totalCollected}</th>
                    <th className="py-3 px-4 text-end">{t.dashboard.remaining}</th>
                    <th className="py-3 px-4 text-end">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8E5] text-sm tabular-nums">
                  {data.byClass.map((c) => (
                    <tr key={c.classId}>
                      <td className="py-3 px-4 font-semibold text-[#0F1F1B]">{c.className}</td>
                      <td className="py-3 px-4 text-end text-[#4B615A]">{c.studentCount}</td>
                      <td className="py-3 px-4 text-end font-mono">{formatMoney(c.expectedXaf, activeCurrency, numberFormat)}</td>
                      <td className="py-3 px-4 text-end font-mono text-[#0D5C46]">{formatMoney(c.collectedXaf, activeCurrency, numberFormat)}</td>
                      <td className="py-3 px-4 text-end font-mono">{formatMoney(c.remainingXaf, activeCurrency, numberFormat)}</td>
                      <td className="py-3 px-4 text-end font-mono font-semibold">{c.ratePercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
