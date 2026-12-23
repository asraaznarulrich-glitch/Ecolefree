import type {
  BillingPeriodType,
  InstitutionSector,
  InstitutionType,
  LocaleCode,
} from '../shared/i18n/countries.ts';

export type UserRole = 'director' | 'secretary' | 'superadmin';
export type PaymentMethod = string;
export type PaymentStatus = 'valid' | 'cancelled';
export type SubscriptionStatus = 'trial' | 'active' | 'readonly' | 'suspended';
export type StudentPaymentState = 'paid' | 'partial' | 'overdue' | 'unpaid';
export type FeeCategory = 'tuition' | 'registration' | 'ancillary';

export interface AuthUser {
  id: number;
  schoolId: number | null;
  fullName: string;
  identifier: string;
  role: UserRole;
  preferredLocale: LocaleCode;
}

export interface SchoolProfile {
  id: number;
  name: string;
  countryCode: string;
  region: string;
  city: string;
  neighborhood: string;
  address: string;
  dialCode: string;
  phone: string;
  logoUrl: string;
  currencyCode: string;
  currencyExponent: number;
  timezone: string;
  dateFormat: string;
  numberFormat: string;
  defaultLocale: LocaleCode;
  institutionType: InstitutionType;
  sector: InstitutionSector;
  reminderTemplate: string;
}

export interface SubscriptionInfo {
  status: SubscriptionStatus;
  storedStatus: SubscriptionStatus;
  endDate: string;
  daysRemaining: number;
  graceDaysLeft: number;
  monthlyFeeXaf: number;
  monthlyFeeMinor: number;
  currencyCode: string;
}

export interface AcademicYearInfo {
  id: number;
  label: string;
  periodType: BillingPeriodType;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface SessionState {
  token: string;
  user: AuthUser;
  school: SchoolProfile | null;
  subscription: SubscriptionInfo | null;
  activeYear: AcademicYearInfo | null;
}

export interface InstallmentItem {
  id?: number;
  number: number;
  label: string;
  amountXaf: number;
  dueDate: string;
}

export interface InstallmentStatusView {
  id: number;
  number: number;
  label: string;
  amountDueXaf: number;
  allocatedXaf: number;
  remainingXaf: number;
  dueDate: string;
  isPaid: boolean;
  isOverdue: boolean;
}

export interface SchoolClass {
  id: number;
  name: string;
  level: string;
  annualFeeXaf: number;
  academicYearId: number;
  studentCount: number;
  totalExpectedXaf: number;
  totalCollectedXaf: number;
  installments: InstallmentItem[];
}

export interface FeeItem {
  id: number;
  classId: number | null;
  name: string;
  category: FeeCategory;
  amountMinor: number;
  currencyCode: string;
  dueDate: string | null;
  isMandatory: boolean;
}

export interface StudentFinancials {
  studentId: number;
  grossFeeXaf: number;
  discountXaf: number;
  netFeeXaf: number;
  totalPaidXaf: number;
  remainingXaf: number;
  overpaidXaf: number;
  isOverdue: boolean;
  overdueAmountXaf: number;
  overdueInstallmentsCount: number;
  paymentState: StudentPaymentState;
  installmentStatuses: InstallmentStatusView[];
}

export interface StudentRecord {
  id: number;
  classId: number;
  className: string;
  classLevel: string;
  matricule: string;
  lastName: string;
  firstName: string;
  fullName: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  preferredLocale: string;
  normalizedParentPhone: string;
  whatsappPhone: string;
  discountXaf: number;
  discountReason: string;
  status: 'active' | 'inactive';
  isAnonymized: boolean;
  lastRemindedAt: string | null;
  siblingCount: number;
  familyRemainingXaf: number;
  currencyCode: string;
  financials: StudentFinancials;
}

export interface PaymentRecord {
  id: number;
  receiptNumber: string;
  studentId?: number;
  studentName?: string;
  className?: string;
  installmentId?: number | null;
  amountXaf: number;
  currencyCode?: string;
  feeCategory?: FeeCategory;
  paidAt: string;
  method: PaymentMethod;
  providerKey?: string;
  reference: string;
  note: string;
  createdByName: string;
  status: PaymentStatus;
  cancelReason: string;
  cancelledAt: string | null;
  createdAt: string;
}

export interface ReceiptPayload {
  receiptNumber: string;
  schoolName: string;
  schoolCity: string;
  schoolNeighborhood: string;
  schoolPhone: string;
  currencyCode: string;
  numberFormat?: string;
  dateFormat?: string;
  locale?: LocaleCode;
  studentName: string;
  matricule: string;
  className: string;
  parentName: string;
  parentPhone: string;
  whatsappPhone: string;
  amountXaf: number;
  paidAt: string;
  method: PaymentMethod;
  reference: string;
  note: string;
  remainingAfterXaf: number;
  cashierName: string;
}

export interface DashboardData {
  kpis: {
    totalExpectedXaf: number;
    totalCollectedXaf: number;
    totalRemainingXaf: number;
    collectionRatePercent: number;
    activeStudentsCount: number;
    paidStudentsCount: number;
    overdueStudentsCount: number;
    totalOverdueAmountXaf: number;
  };
  currencyCode: string;
  classesCount: number;
  recentPayments: Array<{
    id: number;
    receiptNumber: string;
    studentId: number;
    studentName: string;
    className: string;
    amountXaf: number;
    currencyCode: string;
    paidAt: string;
    method: PaymentMethod;
    createdByName: string;
  }>;
  methodTotals: Record<string, number>;
  subscription: SubscriptionInfo;
  activeYear: AcademicYearInfo | null;
  schoolName: string;
}

export interface ReminderItem {
  studentId: number;
  fullName: string;
  className: string;
  matricule: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  preferredLocale: LocaleCode;
  whatsappPhone: string;
  overdueAmountXaf: number;
  remainingXaf: number;
  familyRemainingXaf: number;
  siblingCount: number;
  overdueInstallments: string;
  lastRemindedAt: string | null;
  whatsappMessage: string;
}

export interface ReportsData {
  currencyCode: string;
  totalCollectedPeriodXaf: number;
  paymentCountPeriod: number;
  byDay: Array<{ date: string; count: number; totalXaf: number }>;
  byClass: Array<{
    classId: number;
    className: string;
    level: string;
    studentCount: number;
    expectedXaf: number;
    collectedXaf: number;
    periodCollectedXaf: number;
    remainingXaf: number;
    ratePercent: number;
  }>;
  byMethod: Array<{ method: PaymentMethod; count: number; totalXaf: number }>;
  schoolName: string;
  activeYearLabel: string;
}

export interface PaymentAdapterInfo {
  key: string;
  label: string;
  mode: 'manual' | 'online_gateway';
  supportedRegions: string[];
  supportedMethods: string[];
  envVarsRequired: string[];
  connected: boolean;
}

export interface SubscriptionPlan {
  id: number;
  code: string;
  name: string;
  countryCode: string;
  currencyCode: string;
  monthlyPriceMinor: number;
  annualPriceMinor: number;
  maxStudents: number;
  isActive?: boolean;
}

export interface SubscriptionInvoice {
  id: number;
  invoiceNumber: string;
  planCode: string;
  billingCycle: 'monthly' | 'annual';
  amountMinor: number;
  currencyCode: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  paymentMethod: string;
  createdAt: string;
}

export interface OfflinePaymentDraft {
  clientTempId: string;
  schoolId: number;
  studentId: number;
  studentName: string;
  className: string;
  amountXaf: number;
  paidAt: string;
  method: PaymentMethod;
  feeCategory?: FeeCategory;
  reference: string;
  note: string;
  confirmOverpayment: boolean;
  queuedAt: string;
}

export type AppPage =
  | 'dashboard'
  | 'students'
  | 'student_detail'
  | 'quick_payment'
  | 'classes'
  | 'reminders'
  | 'reports'
  | 'settings'
  | 'subscription'
  | 'admin';
