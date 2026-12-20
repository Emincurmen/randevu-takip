import type { ChurnRisk } from "@/lib/analytics/churn";

export interface DashboardTrendPoint {
  dateKey: string;
  label: string;
  appointments: number;
  revenue: number;
}

export interface DashboardUpcomingItem {
  id: string;
  groupId: string;
  date: string;
  startTime: string;
  endTime: string;
  customerId: string;
  customerName: string;
  staffName: string;
  servicesLabel: string;
  status: string;
  whatsappSent: boolean;
}

export interface DashboardStaffLoadItem {
  id: string;
  fullName: string;
  appointmentCount: number;
  totalMinutes: number;
  loadPercent: number;
}

export interface DashboardConfirmationBreakdown {
  total: number;
  confirmed: number;
  whatsappSentOnly: number;
  pendingNoAction: number;
  confirmedPercent: number;
}

export interface DashboardChurnSummary {
  loyal: number;
  normal: number;
  at_risk: number;
  lost: number;
  total: number;
}

export interface DashboardData {
  firstName: string;
  todayKey: string;
  todayLabel: string;
  businessLabel: string;
  currency: string;
  canViewRevenue: boolean;
  canManageCustomers: boolean;
  canCreateAppointment: boolean;
  canViewCustomers: boolean;
  kpis: {
    todayActiveCount: number;
    todayPendingCount: number;
    todayConfirmedCount: number;
    todayCompletedCount: number;
    weeklyRevenue: number;
    weeklyRevenueDeltaPercent: number | null;
    todayRevenue: number;
    myTodayCount: number;
    awaitingConfirmationCount: number;
    totalActiveCustomers: number;
    newCustomersThisMonth: number;
  };
  trend: DashboardTrendPoint[];
  upcoming: DashboardUpcomingItem[];
  confirmation: DashboardConfirmationBreakdown;
  staffLoad: DashboardStaffLoadItem[];
  churn: DashboardChurnSummary;
}

export type DashboardChurnKey = ChurnRisk;
