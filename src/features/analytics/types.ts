import type { PaymentMethod } from "@prisma/client";
import type { PaginationMeta } from "@/lib/pagination";

export type AnalyticsRange = "7d" | "30d" | "90d" | "month";

export interface AnalyticsKpis {
  totalRevenue: number;
  completedTransactions: number;
  averageBasket: number;
  newCustomers: number;
  repeatRate: number;
  activeAppointments: number;
  cancelledCount: number;
  noShowCount: number;
}

export interface AnalyticsDailyPoint {
  date: string;
  label: string;
  revenue: number;
  appointments: number;
}

export interface AnalyticsPaymentItem {
  method: PaymentMethod;
  label: string;
  amount: number;
  count: number;
}

export interface AnalyticsTopService {
  serviceName: string;
  count: number;
  revenue: number;
  sharePercent: number;
}

export interface AnalyticsStaffPerformance {
  staffId: string;
  staffName: string;
  revenue: number;
  serviceCount: number;
  transactionCount: number;
  sharePercent: number;
}

export interface AnalyticsCustomerRow {
  id: string;
  fullName: string;
  visitCount: number;
  totalSpent: number;
  lastVisitAt: string | null;
  daysSinceLastVisit: number | null;
  avgDaysBetweenVisits?: number | null;
  risk: "loyal" | "at_risk" | "lost";
}

export interface AnalyticsResponse {
  ok: true;
  range: AnalyticsRange;
  fromDate: string;
  toDate: string;
  kpis: AnalyticsKpis;
  dailyTrend: AnalyticsDailyPoint[];
  paymentBreakdown: AnalyticsPaymentItem[];
  topServices: AnalyticsTopService[];
  staffPerformance: AnalyticsStaffPerformance[];
  loyalCustomers: {
    ok: true;
    items: AnalyticsCustomerRow[];
    pagination: PaginationMeta;
  };
  atRiskCustomers: {
    ok: true;
    items: AnalyticsCustomerRow[];
    pagination: PaginationMeta;
  };
}
