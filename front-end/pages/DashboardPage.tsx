import React from 'react';
import { ArrowRight, Banknote, MessageCircle, RefreshCw, Users } from 'lucide-react';
import type { AppPage, DashboardData, OfflinePaymentDraft } from '../types.ts';
import {
  formatDateFr,
  formatMoney,
  methodLabel,
  subscriptionStatusColor,
  subscriptionStatusLabel,
} from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import { EmptyState, LoadingRows, NoticeBanner, primaryBtnClass, secondaryBtnClass } from '../components/UiPrimitives.tsx';

export function DashboardPage({
  data,
  loading,
  error,
  offlineQueue,
  syncingOffline,
  isOnline,
  onSyncOffline,
  onNavigate,
  onOpenStudent,
}: {
  data: DashboardData | null;
  loading: boolean;
  error: string;
  offlineQueue: OfflinePaymentDraft[];
  syncingOffline: boolean;
  isOnline: boolean;
  onSyncOffline: () => void;
  onNavigate: (page: AppPage) => void;
  onOpenStudent: (studentId: number) => void;
}) {
  const { t, currencyCode, numberFormat, dateFormat } = useI18n();

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl border border-[#E2E8E5] bg-white animate-pulse" />
          ))}
        </div>
        <LoadingRows count={4} />
      </div>
    );
  }

  if (error) return <NoticeBanner tone="error" message={error} />;
  if (!data) return null;

  const activeCurrency = data.currencyCode || currencyCode;
  const { kpis, recentPayments, methodTotals, subscription } = data;
  const isReadOnly = subscription.status === 'readonly';
  const methodEntries = Object.entries(methodTotals).filter(([, v]) => v > 0);

  return (
    <div className="space-y-6">
      {isReadOnly ? (
        <NoticeBanner tone="warning" message={`${t.dashboard.readonlyBanner} (${subscription.graceDaysLeft})`} />
      ) : null}

      {offlineQueue.length > 0 ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3.5 text-[#92400E]">
          <p className="text-sm font-medium">
            {offlineQueue.length} {t.dashboard.offlinePending}
          </p>
          <button
            type="button"
            disabled={!isOnline || syncingOffline}
            onClick={onSyncOffline}
            className={`${secondaryBtnClass} border-[#FCD34D] bg-white text-[#92400E] min-h-[42px]`}
          >
            <RefreshCw className={`w-4 h-4 ${syncingOffline ? 'animate-spin' : ''}`} />
            {syncingOffline ? t.common.syncing : t.common.sync}
          </button>
        </div>
      ) : null}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">
            {t.dashboard.title}
          </h1>
          <p className="text-sm text-[#4B615A] mt-1 tabular-nums">
            <span>{kpis.activeStudentsCount} {t.dashboard.activeStudents}</span>
            <span aria-hidden="true"> · </span>
            <span>{data.classesCount} {t.dashboard.classesCount}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono">{activeCurrency}</span>
            <span aria-hidden="true"> · </span>
            <span className={subscriptionStatusColor(subscription.status)}>
              {subscriptionStatusLabel(subscription.status, t)}
            </span>
          </p>
        </div>
        <button type="button" onClick={() => onNavigate('quick_payment')} className={primaryBtnClass}>
          <Banknote className="w-5 h-5" />
          {t.dashboard.collectCta}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[#E2E8E5] bg-white p-4 sm:p-5">
          <p className="text-xs sm:text-sm text-[#4B615A]">{t.dashboard.totalCollected}</p>
          <p className="font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[#0D5C46] mt-2 leading-tight">
            {formatMoney(kpis.totalCollectedXaf, activeCurrency, numberFormat)}
          </p>
          <p className="text-xs text-[#4B615A] mt-2 tabular-nums">
            {kpis.paidStudentsCount} {t.dashboard.studentsPaid}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8E5] bg-white p-4 sm:p-5">
          <p className="text-xs sm:text-sm text-[#4B615A]">{t.dashboard.totalExpected}</p>
          <p className="font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[#0F1F1B] mt-2 leading-tight">
            {formatMoney(kpis.totalExpectedXaf, activeCurrency, numberFormat)}
          </p>
          <p className="text-xs text-[#4B615A] mt-2 tabular-nums">
            {t.dashboard.remaining}: {formatMoney(kpis.totalRemainingXaf, activeCurrency, numberFormat)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8E5] bg-white p-4 sm:p-5">
          <p className="text-xs sm:text-sm text-[#4B615A]">{t.dashboard.collectionRate}</p>
          <p className="font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[#0F1F1B] mt-2 leading-tight">
            {kpis.collectionRatePercent}%
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#E8EEEC] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0D5C46]"
              style={{ width: `${Math.min(100, Math.max(0, kpis.collectionRatePercent))}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('reminders')}
          className="text-start rounded-2xl border border-[#E2E8E5] hover:border-[#0D5C46]/40 bg-white p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs sm:text-sm text-[#4B615A]">{t.dashboard.overdueStudents}</p>
          <p className="font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[#B91C1C] mt-2 leading-tight">
            {kpis.overdueStudentsCount}
          </p>
          <p className="text-xs text-[#B91C1C] mt-2 tabular-nums inline-flex items-center gap-1">
            <span>{t.dashboard.overdueAmount}: {formatMoney(kpis.totalOverdueAmountXaf, activeCurrency, numberFormat)}</span>
            <ArrowRight className="w-3 h-3 shrink-0 rtl:rotate-180" />
          </p>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <button type="button" onClick={() => onNavigate('reminders')} className={`${secondaryBtnClass} justify-start px-4`}>
          <MessageCircle className="w-4 h-4 text-[#0D5C46]" />
          {t.dashboard.remindLate}
        </button>
        <button type="button" onClick={() => onNavigate('students')} className={`${secondaryBtnClass} justify-start px-4`}>
          <Users className="w-4 h-4 text-[#0D5C46]" />
          {t.dashboard.viewStudents}
        </button>
        <button type="button" onClick={() => onNavigate('reports')} className={`${secondaryBtnClass} justify-start px-4 col-span-2 sm:col-span-1`}>
          {t.dashboard.reportsShort}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg font-semibold text-[#0F1F1B]">{t.dashboard.recentPayments}</h2>
            <button type="button" onClick={() => onNavigate('reports')} className="text-sm font-medium text-[#0D5C46] hover:underline">
              {t.common.seeAll}
            </button>
          </div>

          {recentPayments.length === 0 ? (
            <EmptyState
              title={t.dashboard.emptyPaymentsTitle}
              description={t.dashboard.emptyPaymentsDesc}
              action={
                <button
                  type="button"
                  onClick={() => onNavigate(kpis.activeStudentsCount === 0 ? 'students' : 'quick_payment')}
                  className={primaryBtnClass}
                >
                  {kpis.activeStudentsCount === 0 ? t.students.addBtn : t.dashboard.collectCta}
                </button>
              }
            />
          ) : (
            <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
              {recentPayments.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenStudent(p.studentId)}
                  className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-[#F6F8F7] cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[#0F1F1B] truncate">{p.studentName}</p>
                    <p className="text-xs text-[#4B615A] mt-0.5 tabular-nums truncate">
                      <span>{p.className}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{methodLabel(p.method, t)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{formatDateFr(p.paidAt, dateFormat)}</span>
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="font-mono tabular-nums text-[15px] font-semibold text-[#0D5C46]">
                      +{formatMoney(p.amountXaf, p.currencyCode || activeCurrency, numberFormat)}
                    </p>
                    <p className="font-mono text-[11px] text-[#4B615A] mt-0.5">{p.receiptNumber}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4">
          <h2 className="font-display text-lg font-semibold text-[#0F1F1B] mb-3">{t.dashboard.byMethod}</h2>
          <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
            {(methodEntries.length > 0 ? methodEntries : [['cash', 0], ['bank_transfer', 0], ['card', 0]] as const).map(([m, total]) => (
              <div key={String(m)} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm text-[#1F342E]">{methodLabel(String(m), t)}</span>
                <span className="font-mono tabular-nums text-sm font-semibold text-[#0F1F1B]">
                  {formatMoney(Number(total), activeCurrency, numberFormat)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
