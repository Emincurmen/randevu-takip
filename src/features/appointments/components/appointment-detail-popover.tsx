"use client";

import * as React from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Layers,
  MessageCircle,
  MessageSquareText,
  Phone,
  RotateCcw,
  Scissors,
  User,
  UserRound,
  Wallet,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import {
  markWhatsappSent,
  rescheduleAppointmentGroup,
  revertCompletedAppointmentGroup,
  updateAppointmentGroupStatus,
} from "@/lib/actions/appointments";
import { buildWhatsappUrl, formatDisplayPhone } from "@/lib/phone";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import {
  formatCurrency,
  formatDateShort,
  formatTurkishDate,
  summarizeServiceNames,
} from "@/lib/utils";
import {
  getWhatsappTemplateById,
  renderWhatsappTemplate,
} from "@/lib/whatsapp/templates";
import { dispatchPendingCount } from "@/features/appointments/lib/pending-count";
import {
  APPOINTMENT_SOURCE_LABELS,
  APPOINTMENT_STATUS_CONFIG,
} from "@/features/appointments/status-config";
import type {
  AppointmentListItem,
  AppointmentPermissionsContext,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { formatDateTimeTR, sentCallLabel } from "@/lib/santral/scenario";
import { AppointmentStatusBadge } from "./appointment-status-badge";

interface AppointmentDetailPopoverProps {
  appointment: AppointmentListItem;
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
  children: React.ReactElement;
}

export function AppointmentDetailPopover({
  appointment,
  permissions,
  tenant,
  children,
}: AppointmentDetailPopoverProps) {
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"view" | "reschedule">("view");
  const [newDate, setNewDate] = React.useState(appointment.date);
  const [newStartTime, setNewStartTime] = React.useState(appointment.startTime);
  const [isPending, setIsPending] = React.useState(false);

  const statusMeta = APPOINTMENT_STATUS_CONFIG[appointment.status];
  const isPendingStatus = appointment.status === "PENDING";
  const isCompleted = appointment.status === "COMPLETED";
  const isFinal = statusMeta.isFinal;
  const todayKey = getTodayDateKey(tenant.timezone);

  const totalGroupPrice = React.useMemo(() => {
    if (appointment.siblingLegs && appointment.siblingLegs.length > 1) {
      return appointment.siblingLegs.reduce((sum, l) => sum + l.price, 0);
    }
    return appointment.price;
  }, [appointment]);

  function resetAndClose() {
    setMode("view");
    setOpen(false);
  }

  async function handleStatus(
    status: "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW",
    extra?: { cancelledReason?: string; confirmationMethod?: "MANUAL_CRM" | "WHATSAPP_MANUAL" }
  ) {
    setIsPending(true);
    try {
      const result = await updateAppointmentGroupStatus({
        groupId: appointment.groupId,
        status,
        ...extra,
      });
      if (!result.ok) {
        toast.error(result.error ?? "İşlem başarısız oldu.");
        return;
      }
      dispatchPendingCount(result.pendingCount);
      const messages = {
        CONFIRMED: "Randevu onaylandı.",
        COMPLETED: "Randevu tamamlandı olarak işaretlendi.",
        CANCELLED: "Randevu iptal edildi.",
        NO_SHOW: "Gelmedi olarak işaretlendi.",
      };
      toast.success(messages[status]);
      resetAndClose();
    } finally {
      setIsPending(false);
    }
  }

  async function handleRevert() {
    setIsPending(true);
    try {
      const result = await revertCompletedAppointmentGroup(appointment.groupId);
      if (!result.ok) {
        toast.error(result.error ?? "Geri alma başarısız oldu.");
        return;
      }
      dispatchPendingCount(result.pendingCount);
      toast.success("Tamamlandı işareti geri alındı.");
      resetAndClose();
    } finally {
      setIsPending(false);
    }
  }

  async function handleReschedule() {
    setIsPending(true);
    try {
      const result = await rescheduleAppointmentGroup({
        groupId: appointment.groupId,
        newDate,
        newStartTime,
        preserveSnapshots: true,
      });
      if (!result.ok) {
        toast.error(result.error ?? "Erteleme başarısız oldu.");
        return;
      }
      dispatchPendingCount(result.pendingCount);
      toast.success(
        appointment.legCount > 1
          ? `Randevu (${appointment.legCount} aşama) ertelendi.`
          : "Randevu ertelendi."
      );
      resetAndClose();
    } finally {
      setIsPending(false);
    }
  }

  async function handleWhatsapp() {
    if (!appointment.customerPhoneRaw) return;
    const template = getWhatsappTemplateById(
      tenant.whatsappDefaultTemplateId,
      tenant.whatsappCustomTemplate
    );
    const serviceNames = summarizeServiceNames(
      appointment.siblingLegs && appointment.siblingLegs.length > 0
        ? appointment.siblingLegs.flatMap((l) => l.services)
        : appointment.services
    );
    const staffNames =
      appointment.siblingLegs && appointment.siblingLegs.length > 0
        ? [...new Set(appointment.siblingLegs.map((l) => l.staffName))].join(", ")
        : appointment.staffName;

    const text = renderWhatsappTemplate(template, {
      musteri: appointment.customerName,
      saat:
        appointment.siblingLegs && appointment.siblingLegs.length > 0
          ? appointment.siblingLegs[0].startTime
          : appointment.startTime,
      tarih: formatDateShort(appointment.date),
      hizmetler: serviceNames,
      uzman: staffNames,
      isletme: tenant.name,
    });
    const url = buildWhatsappUrl(appointment.customerPhoneRaw, text);
    window.open(url, "_blank", "noopener,noreferrer");

    const res = await markWhatsappSent({
      groupId: appointment.groupId,
      templateId: tenant.whatsappDefaultTemplateId,
    });
    if (res.ok) {
      toast.success("WhatsApp gönderim kaydı kaydedildi.");
    }
  }

  const canWhatsapp =
    permissions.canWhatsapp &&
    permissions.canViewPhone &&
    Boolean(appointment.customerPhoneRaw);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setNewDate(appointment.date);
          setNewStartTime(appointment.startTime);
        } else {
          setMode("view");
        }
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        className="w-[330px] max-w-[calc(100vw-24px)] p-0"
        align="start"
        sideOffset={8}
      >
        <div className="flex items-start justify-between gap-2 border-b p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {appointment.customerName}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <AppointmentStatusBadge status={appointment.status} short />
              <Badge variant="secondary" className="text-[10px]">
                {APPOINTMENT_SOURCE_LABELS[appointment.source]}
              </Badge>
              {appointment.legCount > 1 ? (
                <Badge variant="outline" className="gap-1 text-[10px]">
                  <Layers className="h-3 w-3" />
                  {appointment.legCount} Aşama
                </Badge>
              ) : null}
            </div>
          </div>
        </div>

        {mode === "view" ? (
          <>
            <div className="space-y-2.5 p-3 text-sm">
              <div className="flex items-center gap-2.5">
                <CalendarClock
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {formatTurkishDate(appointment.date)} · {appointment.startTime}–
                  {appointment.endTime}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Scissors
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {summarizeServiceNames(appointment.services)}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <UserRound
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="truncate">{appointment.staffName}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="truncate tabular-nums">
                  {permissions.canViewPhone
                    ? formatDisplayPhone(appointment.customerPhone)
                    : appointment.customerPhone}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Wallet
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="font-medium tabular-nums">
                  {formatCurrency(appointment.price, tenant.currency)}
                  {appointment.legCount > 1 ? (
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                      (Toplam: {formatCurrency(totalGroupPrice, tenant.currency)})
                    </span>
                  ) : null}
                </span>
              </div>

              {appointment.whatsappSentCount > 0 ? (
                <div className="rounded-md bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                  WhatsApp teyit mesajı {appointment.whatsappSentCount} kez gönderildi
                </div>
              ) : null}

              {tenant.callModuleEnabled && appointment.callJob ? (
                <div className="rounded-md border border-border/80 bg-muted/35 px-2.5 py-1.5 text-xs space-y-0.5">
                  <div className="font-medium text-foreground">
                    Otomatik Arama
                  </div>
                  {appointment.callJob.status === "pending" ? (
                    <p className="text-muted-foreground">
                      Aranacak: {formatDateTimeTR(appointment.callJob.scheduledAt)}
                    </p>
                  ) : appointment.callJob.status === "sent" ? (
                    <p className="text-muted-foreground">
                      {sentCallLabel(appointment.callJob)}
                    </p>
                  ) : appointment.callJob.status === "error" ? (
                    <p className="text-destructive">
                      Aranamadı: {appointment.callJob.errorMessage ?? appointment.callJob.errorCode}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      {appointment.callJob.resultText ?? "Tamamlandı"}
                      {appointment.callJob.pressedKey
                        ? ` (Tuş ${appointment.callJob.pressedKey})`
                        : ""}
                    </p>
                  )}
                </div>
              ) : null}

              {appointment.siblingLegs && appointment.siblingLegs.length > 1 ? (
                <div className="space-y-1.5 rounded-md border bg-muted/40 p-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <Layers className="h-3.5 w-3.5" />
                    Tüm Aşamalar ({appointment.siblingLegs.length})
                  </p>
                  {appointment.siblingLegs.map((leg) => (
                    <div
                      key={leg.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-medium tabular-nums">
                          {leg.startTime}–{leg.endTime}
                        </span>{" "}
                        · {leg.staffName}
                      </span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {formatCurrency(leg.price, tenant.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {appointment.notes ? (
                <div className="flex items-start gap-2.5">
                  <MessageSquareText
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="text-xs text-muted-foreground">
                    {appointment.notes}
                  </span>
                </div>
              ) : null}
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-2 p-3">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/customers/${appointment.customerId}`}>
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  Müşteri Profili
                  <ExternalLink className="ml-auto h-3 w-3 opacity-60" />
                </Link>
              </Button>
              {canWhatsapp ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-emerald-700 hover:text-emerald-700 dark:text-emerald-400"
                  disabled={isPending}
                  onClick={handleWhatsapp}
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  WhatsApp
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  WhatsApp
                </Button>
              )}
            </div>

            {isPendingStatus && permissions.canConfirm ? (
              <div className="grid grid-cols-2 gap-2 border-t p-3">
                <Button
                  size="sm"
                  disabled={isPending}
                  onClick={() =>
                    handleStatus("CONFIRMED", { confirmationMethod: "MANUAL_CRM" })
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Onayla
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={isPending || !permissions.canCancel}
                  onClick={() =>
                    handleStatus("CANCELLED", {
                      cancelledReason: "Talep reddedildi",
                    })
                  }
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  İptal
                </Button>
              </div>
            ) : null}

            {!isFinal && !isPendingStatus ? (
              <div className="grid grid-cols-3 gap-2 border-t p-3">
                {permissions.canConfirm ? (
                  <Button
                    size="sm"
                    disabled={isPending}
                    onClick={() => handleStatus("COMPLETED")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Tamamla
                  </Button>
                ) : null}
                {permissions.canCancel ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleStatus("NO_SHOW")}
                    >
                      Gelmedi
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      disabled={isPending}
                      onClick={() => handleStatus("CANCELLED")}
                    >
                      İptal
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}

            {!isFinal && permissions.canEdit ? (
              <div className="border-t p-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  disabled={isPending}
                  onClick={() => setMode("reschedule")}
                >
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  Ertele
                  {appointment.legCount > 1 ? ` (${appointment.legCount} aşama)` : ""}
                </Button>
              </div>
            ) : null}

            {isCompleted && permissions.canRevertCompleted ? (
              <div className="border-t p-3">
                <p className="mb-2 text-xs text-muted-foreground">
                  Yanlışlıkla tamamlandı işaretlenen randevuları geri alabilirsiniz.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  disabled={isPending}
                  onClick={handleRevert}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Tamamlandı İşaretini Geri Al
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="space-y-3 p-3">
            <p className="text-sm font-medium">Randevuyu Ertele</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="resched-date" className="text-xs">
                  Yeni Tarih
                </Label>
                <Input
                  id="resched-date"
                  type="date"
                  min={todayKey}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="resched-time" className="text-xs">
                  Başlangıç
                </Label>
                <Input
                  id="resched-time"
                  type="time"
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {appointment.legCount > 1
                ? "Tüm aşamalar aynı uzman ve hizmetlerle birlikte yeni saate taşınır; çakışma kontrolü tekrar yapılır."
                : "Aynı uzman ve hizmetlerle yeni saate taşınır; çakışma kontrolü tekrar yapılır."}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" disabled={isPending} onClick={handleReschedule}>
                Kaydet
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => setMode("view")}
              >
                Vazgeç
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
