import React, { useEffect, useState } from 'react';
import { apiRequest, ApiError } from '../lib/api.ts';
import { formatDateFr, formatMoney, subscriptionStatusColor, subscriptionStatusLabel } from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import type { PaymentAdapterInfo, SubscriptionInfo, SubscriptionInvoice, SubscriptionPlan } from '../types.ts';
import { LoadingRows, NoticeBanner } from '../components/UiPrimitives.tsx';

interface SubscriptionResponse {
  schoolName: string;
  subscription: SubscriptionInfo;
  plans: SubscriptionPlan[];
  invoices: SubscriptionInvoice[];
  adapters: PaymentAdapterInfo[];
}

export function SubscriptionPage() {
  const { t, numberFormat, dateFormat } = useI18n();
  const [data, setData] = useState<SubscriptionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<SubscriptionResponse>('/subscription')
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Load error'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows count={3} />;
  if (error) return <NoticeBanner tone="error" message={error} />;
  if (!data) return null;

  const { subscription, plans, invoices, adapters } = data;
  const subCurrency = subscription.currencyCode || 'XAF';
  const monthlyFee = subscription.monthlyFeeMinor ?? subscription.monthlyFeeXaf;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">
          {t.subscription.title}
        </h1>
        <p className="text-sm text-[#4B615A] mt-1">{t.subscription.subtitle}</p>
      </div>

      <div className="rounded-2xl border border-[#E2E8E5] bg-white p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-[#4B615A]">{t.subscription.currentStatus}</p>
            <p className={`font-display text-2xl font-bold mt-1 ${subscriptionStatusColor(subscription.status)}`}>
              {subscriptionStatusLabel(subscription.status, t)}
            </p>
          </div>
          <div className="text-end">
            <p className="text-xs text-[#4B615A]">{t.subscription.monthlyRate}</p>
            <p className="font-mono tabular-nums text-xl font-bold text-[#0F1F1B] mt-1">
              {formatMoney(monthlyFee, subCurrency, numberFormat)}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#E2E8E5] grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm tabular-nums">
          <div>
            <span className="text-[#4B615A]">{t.subscription.dueDate}: </span>
            <span className="font-semibold text-[#0F1F1B]">{formatDateFr(subscription.endDate, dateFormat)}</span>
          </div>
          <div>
            <span className="text-[#4B615A]">
              {subscription.daysRemaining >= 0 ? t.subscription.daysLeft : t.subscription.graceDaysLeft}:{' '}
            </span>
            <span className="font-semibold text-[#0F1F1B]">
              {subscription.daysRemaining >= 0 ? subscription.daysRemaining : subscription.graceDaysLeft}
            </span>
          </div>
        </div>
      </div>

      {/* Plans internationaux */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.subscription.plansTitle}</h2>
        <div className="divide-y divide-[#E2E8E5]">
          {plans.map((p) => (
            <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div>
                <p className="font-semibold text-[#0F1F1B]">{p.name}</p>
                <p className="text-xs text-[#4B615A]">
                  {p.countryCode} · {p.currencyCode} · max {p.maxStudents}
                </p>
              </div>
              <div className="font-mono tabular-nums text-end">
                <p className="font-semibold text-[#0D5C46]">
                  {formatMoney(p.monthlyPriceMinor, p.currencyCode, numberFormat)} / {t.subscription.monthly}
                </p>
                <p className="text-xs text-[#4B615A]">
                  {formatMoney(p.annualPriceMinor, p.currencyCode, numberFormat)} / {t.subscription.annual}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Renouvellement & passerelles */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.subscription.renewInstructionsTitle}</h2>
        <p className="text-sm text-[#4B615A] leading-relaxed">{t.subscription.renewInstructionsBody}</p>
        <div className="divide-y divide-[#E2E8E5] text-sm">
          {adapters.map((a) => (
            <div key={a.key} className="py-2.5 flex items-center justify-between gap-3">
              <span className="font-medium text-[#0F1F1B]">{a.label}</span>
              <span className={`text-xs font-semibold ${a.connected ? 'text-[#15803D]' : 'text-[#4B615A]'}`}>
                {a.connected ? t.settings.connected : t.settings.notConnected}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Historique des factures */}
      <section className="rounded-2xl border border-[#E2E8E5] bg-white p-6 space-y-3">
        <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.subscription.invoicesTitle}</h2>
        {invoices.length === 0 ? (
          <p className="text-sm text-[#4B615A]">{t.subscription.noInvoices}</p>
        ) : (
          <div className="divide-y divide-[#E2E8E5] text-sm tabular-nums">
            {invoices.map((inv) => (
              <div key={inv.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-mono font-semibold text-[#0F1F1B]">{inv.invoiceNumber}</p>
                  <p className="text-xs text-[#4B615A]">
                    {inv.billingCycle === 'annual' ? t.subscription.annual : t.subscription.monthly} ·{' '}
                    {formatDateFr(inv.periodStart, dateFormat)} → {formatDateFr(inv.periodEnd, dateFormat)}
                  </p>
                </div>
                <p className="font-mono font-semibold text-[#0D5C46]">
                  {formatMoney(inv.amountMinor, inv.currencyCode, numberFormat)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
