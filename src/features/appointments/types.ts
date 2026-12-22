import type {
  AppointmentSource,
  AppointmentStatus,
  ConfirmationMethod,
  PaymentMethod,
} from "@prisma/client";
import type { AppointmentServiceLine } from "@/lib/scheduling/leg-planner";
import type { AppointmentCallJobSummary } from "@/lib/santral/scenario";

export interface AppointmentSiblingLeg {
  id: string;
  legIndex: number;
  staffId: string;
  staffName: string;
  startTime: string;
  endTime: string;
  services: AppointmentServiceLine[];
  price: number;
  status: AppointmentStatus;
}

export interface AppointmentListItem {
  id: string;
  groupId: string;
  legIndex: number;
  legCount: number;
  customerId: string;
  customerName: string;
  /** Masked server-side if viewer lacks customers_view_phone */
  customerPhone: string;
  /** Raw normalized phone only sent when viewer has customers_view_phone */
  customerPhoneRaw: string | null;
  staffId: string;
  staffName: string;
  services: AppointmentServiceLine[];
  rawDurationMinutes: number;
  durationMinutes: number;
  date: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  price: number;
  notes: string;
  cancelledReason: string | null;
  confirmedAt: string | null;
  confirmationMethod: ConfirmationMethod;
  whatsappSentAt: string | null;
  whatsappSentCount: number;
  autoCompletedAt: string | null;
  siblingLegs?: AppointmentSiblingLeg[];
  callJob?: AppointmentCallJobSummary | null;
}

export interface AppointmentGroupListItem {
  groupId: string;
  date: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  notes: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerPhoneRaw: string | null;
  totalPrice: number;
  totalDurationMinutes: number;
  legCount: number;
  services: AppointmentServiceLine[];
  staffNames: string[];
  staffIds: string[];
  confirmedAt: string | null;
  confirmationMethod: ConfirmationMethod;
  whatsappSentAt: string | null;
  whatsappSentCount: number;
  cancelledReason: string | null;
  paymentMethod: PaymentMethod | null;
  legs: AppointmentSiblingLeg[];
  createdAt: string;
  callJob?: AppointmentCallJobSummary | null;
}

export interface AppointmentServiceOption {
  id: string;
  name: string;
  category: string;
  durationMinutes: number;
  price: number;
  colorTag: string | null;
  specialistIds: string[];
}

export interface AppointmentPersonOption {
  id: string;
  label: string;
  description?: string;
}

export interface AppointmentPermissionsContext {
  canViewAll: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canCancel: boolean;
  canConfirm: boolean;
  canWhatsapp: boolean;
  canViewPhone: boolean;
  canRevertCompleted: boolean;
  currentUserId: string;
}

export interface AppointmentTenantContext {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  callModuleEnabled: boolean;
  whatsappDefaultTemplateId: string;
  whatsappCustomTemplate: string;
  appointmentLabel: string;
  customerLabel: string;
  serviceLabel: string;
  staffLabel: string;
}
