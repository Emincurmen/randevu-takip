import type {
  CommunicationPreference,
  CustomerNoteType,
  Gender,
  PreferredTimeOfDay,
  PriceSensitivity,
} from "@prisma/client";
import type { ChurnRisk } from "@/lib/analytics/churn";
import type { PaginationMeta } from "@/lib/pagination";

export interface CustomerListItem {
  id: string;
  fullName: string;
  phoneDisplay: string;
  phoneWhatsapp: string | null;
  phoneEditable: string | null;
  email: string;
  birthDate: string | null;
  gender: Gender;
  isArchived: boolean;
  tags: string[];
  totalSpent: number;
  visitCount: number;
  noShowCount: number;
  cancelCount: number;
  lastVisitAt: string | null;
  avgDaysBetweenVisits: number | null;
  churnRisk: ChurnRisk;
  daysSinceLastVisit: number | null;
  aiScore: number;
  aiMissingChecks: string[];
  hasAllergy: boolean;
  hasWarningNote: boolean;
  createdAt: string;
}

export interface CustomerNoteItem {
  id: string;
  type: CustomerNoteType;
  text: string;
  isPinned: boolean;
  authorId: string;
  authorName: string;
  createdAt: string;
}

export interface CustomerAppointmentItem {
  id: string;
  groupId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  staffId: string;
  staffName: string;
  servicesLabel: string;
  status: string;
  price: number;
  customerPhoneDisplay: string;
  source: string;
  confirmationMethod: string;
  whatsappSentCount: number;
}

export interface CustomerTransactionShare {
  id: string;
  staffId: string;
  staffName: string;
  amount: number;
  serviceCount: number;
}

export interface CustomerTransactionItem {
  id: string;
  groupId: string;
  date: string;
  servicesLabel: string;
  totalAmount: number;
  paymentMethod: string;
  createdAt: string;
  staffShares: CustomerTransactionShare[];
}

export interface CustomerDetailData {
  id: string;
  fullName: string;
  phoneDisplay: string;
  phoneRawForEdit: string | null;
  phoneWhatsapp: string | null;
  telHref: string | null;
  email: string;
  birthDate: string | null;
  gender: Gender;
  isArchived: boolean;
  tags: string[];
  communicationPreference: CommunicationPreference;
  preferredTimeOfDay: PreferredTimeOfDay;
  priceSensitivity: PriceSensitivity;
  positiveTraits: string[];
  negativeTraits: string[];
  goodTraitsNote: string;
  badTraitsNote: string;
  allergiesOrSensitivities: string;
  aiProfileSummary: string;
  totalSpent: number;
  visitCount: number;
  noShowCount: number;
  cancelCount: number;
  lastVisitAt: string | null;
  avgDaysBetweenVisits: number | null;
  churnRisk: ChurnRisk;
  daysSinceLastVisit: number | null;
  createdAt: string;
  notes: CustomerNoteItem[];
  topServices: { name: string; count: number }[];
  initialAppointments: {
    items: CustomerAppointmentItem[];
    pagination: PaginationMeta;
  };
  initialTransactions: {
    items: CustomerTransactionItem[];
    pagination: PaginationMeta;
  };
}

export interface CustomersPermissions {
  canViewPhone: boolean;
  canManage: boolean;
  canDelete: boolean;
  canEditAiProfile: boolean;
  canCreateAppointment: boolean;
}
