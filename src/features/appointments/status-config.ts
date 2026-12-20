import type {
  AppointmentSource,
  AppointmentStatus,
  ConfirmationMethod,
  PaymentMethod,
} from "@prisma/client";

export interface AppointmentStatusMeta {
  label: string;
  shortLabel: string;
  dotClassName: string;
  badgeClassName: string;
  /** Used ONLY on calendar AppointmentBlock (sharp border-l-[3px] accent) */
  accentClassName: string;
  isVoided: boolean;
  isFinal: boolean;
}

export const APPOINTMENT_STATUS_CONFIG: Record<
  AppointmentStatus,
  AppointmentStatusMeta
> = {
  PENDING: {
    label: "Onay Bekliyor",
    shortLabel: "Bekliyor",
    dotClassName: "bg-amber-500",
    badgeClassName:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    accentClassName: "border-l-amber-500",
    isVoided: false,
    isFinal: false,
  },
  CONFIRMED: {
    label: "Onaylandı",
    shortLabel: "Onaylı",
    dotClassName: "bg-sky-500",
    badgeClassName:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    accentClassName: "border-l-sky-500",
    isVoided: false,
    isFinal: false,
  },
  COMPLETED: {
    label: "Tamamlandı",
    shortLabel: "Bitti",
    dotClassName: "bg-emerald-500",
    badgeClassName:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    accentClassName: "border-l-emerald-500",
    isVoided: false,
    isFinal: true,
  },
  CANCELLED: {
    label: "İptal Edildi",
    shortLabel: "İptal",
    dotClassName: "bg-rose-500",
    badgeClassName:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    accentClassName: "border-l-rose-500",
    isVoided: true,
    isFinal: true,
  },
  NO_SHOW: {
    label: "Gelmedi",
    shortLabel: "Gelmedi",
    dotClassName: "bg-orange-500",
    badgeClassName:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    accentClassName: "border-l-orange-500",
    isVoided: true,
    isFinal: true,
  },
  RESCHEDULED: {
    label: "Ertelendi",
    shortLabel: "Ertelendi",
    dotClassName: "bg-slate-400",
    badgeClassName:
      "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
    accentClassName: "border-l-slate-400",
    isVoided: true,
    isFinal: true,
  },
};

export const APPOINTMENT_SOURCE_LABELS: Record<AppointmentSource, string> = {
  CRM: "Panel",
  WEBSITE: "Online",
};

export const CONFIRMATION_METHOD_LABELS: Record<ConfirmationMethod, string> = {
  NONE: "—",
  MANUAL_CRM: "Manuel Onay",
  WHATSAPP_MANUAL: "WhatsApp Teyit",
  PBX_DTMF: "Santral Tuşlama",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Nakit",
  CARD: "Kart",
  TRANSFER: "Havale / EFT",
  OTHER: "Diğer",
};
