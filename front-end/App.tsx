import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  BookOpen,
  CreditCard,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  ShieldCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import type { LocaleCode } from '../shared/i18n/countries.ts';
import { getTranslations, normalizeLocale } from '../shared/i18n/index.ts';
import { apiRequest, ApiError, setAuthToken } from './lib/api.ts';
import { I18nProvider } from './lib/i18nContext.tsx';
import { getOfflinePayments, removeOfflinePayment } from './lib/offlineQueue.ts';
import type { AppPage, DashboardData, OfflinePaymentDraft, SessionState, StudentRecord } from './types.ts';
import { LanguageSwitcher } from './components/LanguageSwitcher.tsx';
import { BrandMark, SheetModal } from './components/UiPrimitives.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ClassesPage } from './pages/ClassesPage.tsx';
import { StudentsPage } from './pages/StudentsPage.tsx';
import { StudentDetailPage } from './pages/StudentDetailPage.tsx';
import { QuickPaymentPage } from './pages/QuickPaymentPage.tsx';
import { RemindersPage } from './pages/RemindersPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { SubscriptionPage } from './pages/SubscriptionPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';

const UI_LOCALE_KEY = 'ecole_free_ui_locale';

export default function App() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [locale, setLocale] = useState<LocaleCode>(() => {
    try {
      const saved = window.localStorage.getItem(UI_LOCALE_KEY);
      if (saved) return normalizeLocale(saved);
    } catch {
      // Ignore storage restrictions
    }
    return 'fr';
  });

  const [page, setPage] = useState<AppPage>('dashboard');
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [quickPayStudent, setQuickPayStudent] = useState<StudentRecord | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflinePaymentDraft[]>([]);
  const [syncingOffline, setSyncingOffline] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleLocaleChange = useCallback(
    async (next: LocaleCode) => {
      setLocale(next);
      try {
        window.localStorage.setItem(UI_LOCALE_KEY, next);
      } catch {
        // Ignore storage restrictions
      }
      if (session) {
        setSession((prev) => (prev ? { ...prev, user: { ...prev.user, preferredLocale: next } } : null));
        try {
          await apiRequest('/auth/locale', {
            method: 'PUT',
            body: JSON.stringify({ locale: next }),
          });
        } catch {
          // Keep local preference active
        }
      }
    },
    [session]
  );

  const refreshQueue = useCallback(() => {
    if (session?.school?.id) {
      setOfflineQueue(getOfflinePayments(session.school.id));
    } else {
      setOfflineQueue([]);
    }
  }, [session?.school?.id]);

  const loadDashboard = useCallback(async () => {
    if (!session || session.user.role === 'superadmin') return;
    setDashboardLoading(true);
    setDashboardError('');
    try {
      const data = await apiRequest<DashboardData>('/dashboard');
      setDashboardData(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.data.code === 'SUBSCRIPTION_SUSPENDED') {
        setPage('subscription');
      } else {
        setDashboardError(err instanceof ApiError ? err.message : 'Dashboard load error');
      }
    } finally {
      setDashboardLoading(false);
    }
  }, [session]);

  const refreshProfile = useCallback(async () => {
    if (!session) return;
    try {
      const me = await apiRequest<Omit<SessionState, 'token'>>('/auth/me');
      setSession((prev) => (prev ? { ...prev, ...me } : null));
    } catch {
      // Keep current state
    }
  }, [session]);

  const syncOfflinePayments = useCallback(async () => {
    if (!session?.school?.id || !isOnline || syncingOffline) return;
    const items = getOfflinePayments(session.school.id);
    if (items.length === 0) return;

    setSyncingOffline(true);
    for (const draft of items) {
      try {
        await apiRequest('/payments', {
          method: 'POST',
          body: JSON.stringify({
            studentId: draft.studentId,
            amountXaf: draft.amountXaf,
            paidAt: draft.paidAt,
            method: draft.method,
            feeCategory: draft.feeCategory || 'tuition',
            reference: draft.reference,
            note: draft.note,
            confirmOverpayment: draft.confirmOverpayment,
            clientTempId: draft.clientTempId,
          }),
        });
        removeOfflinePayment(draft.clientTempId);
      } catch {
        // Retry next time connection is restored
      }
    }
    setSyncingOffline(false);
    refreshQueue();
    await loadDashboard();
  }, [session?.school?.id, isOnline, syncingOffline, refreshQueue, loadDashboard]);

  useEffect(() => {
    refreshQueue();
  }, [refreshQueue]);

  useEffect(() => {
    if (session && session.user.role !== 'superadmin' && page === 'dashboard') {
      loadDashboard();
    }
  }, [session, page, loadDashboard]);

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0 && session?.school?.id) {
      syncOfflinePayments();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const handleAuthenticated = (newSession: SessionState) => {
    setAuthToken(newSession.token);
    setSession(newSession);
    const nextLocale = normalizeLocale(newSession.user.preferredLocale || newSession.school?.defaultLocale || locale);
    setLocale(nextLocale);
    try {
      window.localStorage.setItem(UI_LOCALE_KEY, nextLocale);
    } catch {
      // Ignore storage restrictions
    }
    if (newSession.user.role === 'superadmin') {
      setPage('admin');
    } else if (newSession.subscription?.status === 'suspended') {
      setPage('subscription');
    } else {
      setPage('dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session even when offline
    }
    setAuthToken(null);
    setSession(null);
    setDashboardData(null);
    setSelectedStudentId(null);
    setQuickPayStudent(null);
    setMoreOpen(false);
    setPage('dashboard');
  };

  const navigate = (nextPage: AppPage) => {
    if (nextPage !== 'quick_payment') {
      setQuickPayStudent(null);
    }
    setMoreOpen(false);
    setPage(nextPage);
  };

  const openStudent = (id: number) => {
    setSelectedStudentId(id);
    setPage('student_detail');
  };

  const startQuickPay = (st: StudentRecord) => {
    setQuickPayStudent(st);
    setPage('quick_payment');
  };

  const t = getTranslations(locale);
  const currencyCode = session?.school?.currencyCode || 'XAF';
  const numberFormat = session?.school?.numberFormat || 'fr-FR';
  const dateFormat = session?.school?.dateFormat || 'DD/MM/YYYY';
  const dialCode = session?.school?.dialCode || '+235';

  const isSuperAdmin = session?.user.role === 'superadmin';
  const isDirector = session?.user.role === 'director';

  const schoolNav: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }>; show: boolean }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard, show: true },
    { id: 'quick_payment', label: t.nav.quickPayment, icon: Banknote, show: true },
    { id: 'students', label: t.nav.students, icon: Users, show: true },
    { id: 'reminders', label: t.nav.reminders, icon: MessageCircle, show: true },
    { id: 'classes', label: t.nav.classes, icon: BookOpen, show: true },
    { id: 'reports', label: t.nav.reports, icon: FileSpreadsheet, show: true },
    { id: 'subscription', label: t.nav.subscription, icon: CreditCard, show: true },
    { id: 'settings', label: t.nav.settings, icon: Settings, show: Boolean(isDirector) },
  ];

  const activeNav = isSuperAdmin
    ? [{ id: 'admin' as AppPage, label: t.nav.adminSchools, icon: ShieldCheck, show: true }]
    : schoolNav.filter((n) => n.show);

  return (
    <I18nProvider
      locale={locale}
      currencyCode={currencyCode}
      numberFormat={numberFormat}
      dateFormat={dateFormat}
      dialCode={dialCode}
      onLocaleChange={handleLocaleChange}
    >
      {!session ? (
        <AuthPage onAuthenticated={handleAuthenticated} />
      ) : (
        <div className="min-h-screen bg-[#F6F8F7] text-[#0F1F1B] flex">
          <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 bg-white border-e border-[#E2E8E5] sticky top-0 h-screen">
            <div className="h-16 px-5 flex items-center border-b border-[#E2E8E5]">
              <BrandMark />
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {activeNav.map((item) => {
                const Icon = item.icon;
                const active = page === item.id || (page === 'student_detail' && item.id === 'students');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full min-h-[42px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#E8F3EE] text-[#0D5C46] font-semibold'
                        : 'text-[#4B615A] hover:bg-[#F6F8F7] hover:text-[#0F1F1B]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-[#E2E8E5] space-y-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F1F1B] truncate">{session.user.fullName}</p>
                <p className="text-xs text-[#4B615A] truncate">{t.roles[session.user.role]}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#CFD9D4] hover:bg-[#F6F8F7] flex items-center justify-center gap-2 text-sm font-medium text-[#1F342E] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {t.common.logout}
              </button>
            </div>
          </aside>

          <div className="flex-1 min-w-0 flex flex-col">
            <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8E5] px-4 lg:px-8 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="lg:hidden">
                  <BrandMark />
                </span>
                <p className="hidden lg:block text-sm font-semibold text-[#0F1F1B] truncate">
                  {session.school ? session.school.name : t.admin.title}
                </p>
                {session.activeYear ? (
                  <span className="hidden sm:inline text-xs text-[#4B615A] whitespace-nowrap shrink-0">
                    {session.activeYear.label}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {!isOnline ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B45309] whitespace-nowrap">
                    <WifiOff className="w-3.5 h-3.5" />
                    {t.common.offline}
                  </span>
                ) : null}
                <LanguageSwitcher compact value={locale} onChange={handleLocaleChange} />
                {!isSuperAdmin ? (
                  <button
                    type="button"
                    onClick={() => navigate('quick_payment')}
                    className="hidden sm:inline-flex items-center gap-2 min-h-[40px] rounded-xl bg-[#0D5C46] hover:bg-[#094434] px-4 text-sm font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Banknote className="w-4 h-4" />
                    {t.nav.quickPayment}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label={t.common.logout}
                  className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4B615A] hover:bg-[#F6F8F7]"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            </header>

            <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-7 pb-24 lg:pb-10">
              {isSuperAdmin ? (
                <AdminPage />
              ) : page === 'dashboard' ? (
                <DashboardPage
                  data={dashboardData}
                  loading={dashboardLoading}
                  error={dashboardError}
                  offlineQueue={offlineQueue}
                  syncingOffline={syncingOffline}
                  isOnline={isOnline}
                  onSyncOffline={syncOfflinePayments}
                  onNavigate={navigate}
                  onOpenStudent={openStudent}
                />
              ) : page === 'students' ? (
                <StudentsPage onOpenStudent={openStudent} onQuickPay={startQuickPay} />
              ) : page === 'student_detail' && selectedStudentId ? (
                <StudentDetailPage
                  studentId={selectedStudentId}
                  cashierName={session.user.fullName}
                  userRole={session.user.role}
                  onBack={() => navigate('students')}
                  onQuickPay={startQuickPay}
                  onOpenStudent={openStudent}
                />
              ) : page === 'quick_payment' && session.school ? (
                <QuickPaymentPage
                  schoolId={session.school.id}
                  initialStudent={quickPayStudent}
                  onDone={() => {
                    navigate('dashboard');
                    loadDashboard();
                  }}
                  onQueuedOffline={refreshQueue}
                />
              ) : page === 'classes' ? (
                <ClassesPage role={session.user.role} onClassesChanged={loadDashboard} />
              ) : page === 'reminders' ? (
                <RemindersPage onOpenStudent={openStudent} />
              ) : page === 'reports' ? (
                <ReportsPage />
              ) : page === 'settings' && isDirector ? (
                <SettingsPage
                  onSchoolUpdated={() => {
                    refreshProfile();
                    loadDashboard();
                  }}
                />
              ) : page === 'subscription' ? (
                <SubscriptionPage />
              ) : null}
            </main>
          </div>

          {!isSuperAdmin ? (
            <nav
              aria-label="Mobile navigation"
              className="lg:hidden fixed bottom-0 start-0 end-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E8E5] grid grid-cols-5 items-center h-16 pb-safe"
            >
              {[
                { id: 'dashboard' as AppPage, label: t.nav.homeShort, icon: LayoutDashboard },
                { id: 'students' as AppPage, label: t.nav.students, icon: Users },
                { id: 'quick_payment' as AppPage, label: t.nav.quickPayment, icon: Banknote },
                { id: 'reminders' as AppPage, label: t.nav.reminders, icon: MessageCircle },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = page === tab.id || (page === 'student_detail' && tab.id === 'students');
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => navigate(tab.id)}
                    className={`flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium ${
                      active ? 'text-[#0D5C46] font-semibold' : 'text-[#4B615A]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="mt-0.5 leading-none">{tab.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                className={`flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium ${
                  ['classes', 'reports', 'settings', 'subscription'].includes(page)
                    ? 'text-[#0D5C46] font-semibold'
                    : 'text-[#4B615A]'
                }`}
              >
                <Menu className="w-5 h-5" />
                <span className="mt-0.5 leading-none">{t.common.more}</span>
              </button>
            </nav>
          ) : null}

          <SheetModal open={moreOpen} onClose={() => setMoreOpen(false)} title={t.common.more}>
            <div className="divide-y divide-[#E2E8E5]">
              {[
                { id: 'classes' as AppPage, label: t.nav.classes, icon: BookOpen, show: true },
                { id: 'reports' as AppPage, label: t.nav.reports, icon: FileSpreadsheet, show: true },
                { id: 'subscription' as AppPage, label: t.nav.subscription, icon: CreditCard, show: true },
                { id: 'settings' as AppPage, label: t.nav.settings, icon: Settings, show: Boolean(isDirector) },
              ]
                .filter((x) => x.show)
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className="w-full py-3.5 flex items-center gap-3 text-start text-[15px] font-medium text-[#0F1F1B]"
                    >
                      <Icon className="w-5 h-5 text-[#0D5C46]" />
                      {item.label}
                    </button>
                  );
                })}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-3.5 flex items-center gap-3 text-start text-[15px] font-medium text-[#B91C1C]"
              >
                <LogOut className="w-5 h-5" />
                {t.common.logout}
              </button>
            </div>
          </SheetModal>
        </div>
      )}
    </I18nProvider>
  );
}
