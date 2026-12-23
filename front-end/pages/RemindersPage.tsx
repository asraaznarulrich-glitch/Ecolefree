import React, { useEffect, useState } from 'react';
import { Check, Mail, MessageCircle } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api.ts';
import { buildWhatsAppHref, formatDateFr, formatMoney } from '../lib/format.ts';
import { useI18n } from '../lib/i18nContext.tsx';
import type { ReminderItem } from '../types.ts';
import { EmptyState, LoadingRows, NoticeBanner } from '../components/UiPrimitives.tsx';

export function RemindersPage({ onOpenStudent }: { onOpenStudent: (id: number) => void }) {
  const { t, currencyCode, numberFormat, dateFormat } = useI18n();
  const [items, setItems] = useState<ReminderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ reminders: ReminderItem[] }>('/reminders');
      setItems(res.reminders);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markReminded = async (studentId: number, channel: 'whatsapp' | 'email' | 'sms' = 'whatsapp') => {
    try {
      const res = await apiRequest<{ lastRemindedAt: string }>(`/reminders/${studentId}/mark`, {
        method: 'POST',
        body: JSON.stringify({ channel }),
      });
      setItems((prev) =>
        prev.map((it) => (it.studentId === studentId ? { ...it, lastRemindedAt: res.lastRemindedAt } : it))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    }
  };

  const visible = onlyPending ? items.filter((i) => !i.lastRemindedAt) : items;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1F1B]">{t.reminders.title}</h1>
          <p className="text-sm text-[#4B615A] mt-1">{t.reminders.subtitle}</p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#E8EEEC] rounded-xl self-start">
          <button
            type="button"
            onClick={() => setOnlyPending(false)}
            className={`min-h-[38px] px-3.5 rounded-lg text-sm font-medium cursor-pointer ${
              !onlyPending ? 'bg-white text-[#0F1F1B] shadow-sm' : 'text-[#4B615A]'
            }`}
          >
            {t.reminders.allTab} ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyPending(true)}
            className={`min-h-[38px] px-3.5 rounded-lg text-sm font-medium cursor-pointer ${
              onlyPending ? 'bg-white text-[#0F1F1B] shadow-sm' : 'text-[#4B615A]'
            }`}
          >
            {t.reminders.pendingTab} ({items.filter((i) => !i.lastRemindedAt).length})
          </button>
        </div>
      </div>

      {error ? <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /> : null}

      {loading ? (
        <LoadingRows count={5} />
      ) : visible.length === 0 ? (
        <EmptyState title={t.reminders.emptyTitle} description={t.reminders.emptyDesc} />
      ) : (
        <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
          {visible.map((item) => {
            const waHref = buildWhatsAppHref(item.whatsappPhone, item.whatsappMessage);
            const mailHref = item.parentEmail
              ? `mailto:${encodeURIComponent(item.parentEmail)}?subject=${encodeURIComponent(item.className)}&body=${encodeURIComponent(item.whatsappMessage)}`
              : '';
            return (
              <div key={item.studentId} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0">
                  <button type="button" onClick={() => onOpenStudent(item.studentId)} className="text-start hover:text-[#0D5C46] cursor-pointer">
                    <p className="text-[15px] font-semibold text-[#0F1F1B]">{item.fullName}</p>
                  </button>
                  <p className="text-xs text-[#4B615A] mt-0.5 tabular-nums">
                    <span>{item.className}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{item.parentName} ({item.parentPhone})</span>
                    <span aria-hidden="true"> · </span>
                    <span className="uppercase">{item.preferredLocale}</span>
                    {item.siblingCount > 1 ? (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="text-[#0D5C46]">
                          {t.students.familyRemaining}: {formatMoney(item.familyRemainingXaf, currencyCode, numberFormat)}
                        </span>
                      </>
                    ) : null}
                  </p>
                  <p className="text-xs text-[#B91C1C] mt-1 tabular-nums">
                    {t.dashboard.overdueAmount}:{' '}
                    <span className="font-mono font-semibold">{formatMoney(item.overdueAmountXaf, currencyCode, numberFormat)}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{item.overdueInstallments}</span>
                  </p>
                  {item.lastRemindedAt ? (
                    <p className="text-xs text-[#15803D] mt-1 tabular-nums">
                      {t.reminders.remindedOn} {formatDateFr(item.lastRemindedAt, dateFormat)}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markReminded(item.studentId, 'whatsapp')}
                    className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl bg-[#15803D] hover:bg-[#166534] px-3.5 text-sm font-semibold text-white"
                  >
                    <MessageCircle className="w-4 h-4" />
                    {t.reminders.openWhatsApp}
                  </a>
                  {mailHref ? (
                    <a
                      href={mailHref}
                      onClick={() => markReminded(item.studentId, 'email')}
                      className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-[#CFD9D4] bg-white hover:bg-[#F6F8F7] px-3.5 text-sm font-medium text-[#0F1F1B]"
                    >
                      <Mail className="w-4 h-4" />
                      {t.reminders.emailBtn}
                    </a>
                  ) : null}
                  {!item.lastRemindedAt ? (
                    <button
                      type="button"
                      onClick={() => markReminded(item.studentId, 'whatsapp')}
                      className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-[#CFD9D4] bg-white px-3 text-sm font-medium text-[#0F1F1B] cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      {t.reminders.markReminded}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
