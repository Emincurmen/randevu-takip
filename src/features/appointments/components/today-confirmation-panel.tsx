"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Layers,
  MessageCircle,
  MoreHorizontal,
  Phone,
  PhoneCall,
  Send,
  Settings2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { MetricCard } from "@/components/ui-kit/metric-card";
import { SegmentedControl } from "@/components/ui-kit/segmented-control";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  markWhatsappSent,
  updateAppointmentGroupStatus,
} from "@/lib/actions/appointments";
import { buildWhatsappUrl, formatDisplayPhone } from "@/lib/phone";
import {
  addDaysToDateKey,
  getTodayDateKey,
} from "@/lib/scheduling/working-hours";
import {
  cn,
  formatCurrency,
  formatDateShort,
  formatDateTimeShort,
  formatTurkishDate,
  summarizeServiceNames,
} from "@/lib/utils";
import {
  WHATSAPP_TEMPLATES,
  getWhatsappTemplateById,
  renderWhatsappTemplate,
} from "@/lib/whatsapp/templates";
import { dispatchPendingCount } from "@/features/appointments/lib/pending-count";
import { APPOINTMENT_SOURCE_LABELS } from "@/features/appointments/status-config";
import { formatDateTimeTR, sentCallLabel } from "@/lib/santral/scenario";
import type {
  AppointmentGroupListItem,
  AppointmentPermissionsContext,
  AppointmentPersonOption,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { AppointmentStatusBadge } from "./appointment-status-badge";
import { RescheduleDialog } from "./reschedule-dialog";

type SubFilter = "pending" | "confirmed" | "all";

interface TodayConfirmationPanelProps {
  selectedDate: string;
  initialGroups: AppointmentGroupListItem[];
  staff: AppointmentPersonOption[];
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
}

export function TodayConfirmationPanel({
  selectedDate,
  initialGroups,
  staff,
  permissions,
  tenant,
}: TodayConfirmationPanelProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [patches, setPatches] = React.useState<
    Record<string, Partial<AppointmentGroupListItem>>
  >({});
  const [subFilter, setSubFilter] = React.useState<SubFilter>("pending");
  const [templateId, setTemplateId] = React.useState<string>(
    tenant.whatsappDefaultTemplateId || WHATSAPP_TEMPLATES[0].id
  );
  const [busyGroupId, setBusyGroupId] = React.useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<AppointmentGroupListItem | null>(null);

  // Preview / edit message modal state
  const [previewTarget, setPreviewTarget] =
    React.useState<AppointmentGroupListItem | null>(null);
  const [previewMessage, setPreviewMessage] = React.useState("");

  const groups = React.useMemo(
    () =>
      initialGroups.map((item) =>
        patches[item.groupId] ? { ...item, ...patches[item.groupId] } : item
      ),
    [initialGroups, patches]
  );

  const todayKey = getTodayDateKey(tenant.timezone);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  const stats = React.useMemo(() => {
    const active = groups.filter((g) => g.status !== "RESCHEDULED");
    return {
      total: active.length,
      pending: active.filter((g) => g.status === "PENDING").length,
      whatsappSent: active.filter((g) => g.whatsappSentCount > 0).length,
      confirmed: active.filter((g) => g.status === "CONFIRMED").length,
    };
  }, [groups]);

  const filteredGroups = React.useMemo(() => {
    if (subFilter === "pending") {
      return groups.filter((g) => g.status === "PENDING");
    }
    if (subFilter === "confirmed") {
      return groups.filter((g) => g.status === "CONFIRMED");
    }
    return groups;
  }, [groups, subFilter]);

  function navigateToDate(dateKey: string) {
    if (!dateKey) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "today");
    params.set("date", dateKey);
    router.push(`/appointments?${params.toString()}`);
  }

  function buildMessageForGroup(group: AppointmentGroupListItem): string {
    const rawTemplate = getWhatsappTemplateById(
      templateId,
      tenant.whatsappCustomTemplate
    );
    return renderWhatsappTemplate(rawTemplate, {
      musteri: group.customerName,
      saat: group.startTime,
      tarih: formatDateShort(group.date),
      hizmetler: summarizeServiceNames(group.services),
      uzman: group.staffNames.join(", "),
      isletme: tenant.name,
    });
  }

  async function handleSendWhatsapp(
    group: AppointmentGroupListItem,
    customText?: string
  ) {
    if (!group.customerPhoneRaw) {
      toast.error("Bu numara için WhatsApp gönderim yetkiniz bulunmuyor.");
      return;
    }
    const text = customText ?? buildMessageForGroup(group);
    const url = buildWhatsappUrl(group.customerPhoneRaw, text);
    window.open(url, "_blank", "noopener,noreferrer");

    setBusyGroupId(group.groupId);
    try {
      const res = await markWhatsappSent({
        groupId: group.groupId,
        templateId,
      });
      if (!res.ok) {
        toast.error(res.error ?? "WhatsApp gönderim kaydı kaydedilemedi.");
        return;
      }
      setPatches((prev) => ({
        ...prev,
        [group.groupId]: {
          ...prev[group.groupId],
          whatsappSentCount: res.whatsappSentCount ?? group.whatsappSentCount + 1,
          whatsappSentAt: res.whatsappSentAt ?? new Date().toISOString(),
        },
      }));
      toast.success(
        "WhatsApp açıldı ve gönderim kaydı veritabanına işlendi. Müşteri yanıtladığında \"Onayla\" butonuna tıklayın."
      );
      setPreviewTarget(null);
    } finally {
      setBusyGroupId(null);
    }
  }

  async function handleStatusChange(
    group: AppointmentGroupListItem,
    status: "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW"
  ) {
    setBusyGroupId(group.groupId);
    try {
      const res = await updateAppointmentGroupStatus({
        groupId: group.groupId,
        status,
        confirmationMethod:
          status === "CONFIRMED"
            ? group.whatsappSentCount > 0
              ? "WHATSAPP_MANUAL"
              : "MANUAL_CRM"
            : undefined,
        cancelledReason: status === "CANCELLED" ? "Teyit merkezinden iptal edildi" : undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "İşlem başarısız oldu.");
        return;
      }
      dispatchPendingCount(res.pendingCount);
      setPatches((prev) => ({
        ...prev,
        [group.groupId]: {
          ...prev[group.groupId],
          status,
          confirmedAt:
            status === "CONFIRMED"
              ? new Date().toISOString()
              : group.confirmedAt,
        },
      }));
      const msgs = {
        CONFIRMED: "Randevu onaylandı ve bekleme listesinden çıkarıldı.",
        COMPLETED: "Randevu tamamlandı olarak işaretlendi.",
        CANCELLED: "Randevu iptal edildi.",
        NO_SHOW: "Gelmedi olarak işaretlendi.",
      };
      toast.success(msgs[status]);
    } finally {
      setBusyGroupId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Active Santral Automatic Call Module Banner (only when licensed) */}
      {tenant.callModuleEnabled ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/35 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground">
              <PhoneCall className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-foreground">
                  Otomatik Arama Modülü Aktif
                </p>
                <StatusBadge tone="success" dot={false}>
                  Santral Bağlı
                </StatusBadge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Randevularınız seçili arama senaryosuna göre otomatik aranır. İsterseniz
                aşağıdaki listeden manuel WhatsApp teyit de gönderebilirsiniz.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/calls">Aramalar</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings?tab=scenarios">
                <Settings2 className="mr-1.5 h-3.5 w-3.5" />
                Senaryolar
              </Link>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Unified Summary Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          compact
          label="Toplam Kayıt"
          value={stats.total}
          icon={CalendarClock}
        />
        <MetricCard
          compact
          label="Teyit Bekleyen"
          value={stats.pending}
          icon={Clock}
        />
        <MetricCard
          compact
          label="WhatsApp Gönderilen"
          value={stats.whatsappSent}
          icon={MessageCircle}
        />
        <MetricCard
          compact
          label="Onaylanan"
          value={stats.confirmed}
          icon={CheckCircle2}
        />
      </div>

      {/* Controls Row */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={selectedDate === todayKey ? "default" : "outline"}
            size="sm"
            className="h-9"
            onClick={() => navigateToDate(todayKey)}
          >
            Bugün
          </Button>
          <Button
            type="button"
            variant={selectedDate === tomorrowKey ? "default" : "outline"}
            size="sm"
            className="h-9"
            onClick={() => navigateToDate(tomorrowKey)}
          >
            Yarın
          </Button>
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => navigateToDate(e.target.value)}
            className="h-9 w-[155px]"
            aria-label="Tarih seç"
          />
          <span className="hidden text-xs font-medium capitalize text-muted-foreground xl:inline">
            {formatTurkishDate(selectedDate)}
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Label htmlFor="wa-template" className="text-xs text-muted-foreground whitespace-nowrap">
              Mesaj Şablonu
            </Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger id="wa-template" className="h-9 w-full sm:w-[210px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WHATSAPP_TEMPLATES.map((tpl) => (
                  <SelectItem key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </SelectItem>
                ))}
                {tenant.whatsappCustomTemplate.trim() ? (
                  <SelectItem value="custom">İşletme Özel Şablonu</SelectItem>
                ) : null}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Sub-filter Segmented Control */}
      <SegmentedControl
        size="sm"
        ariaLabel="Teyit durumu filtresi"
        value={subFilter}
        onChange={setSubFilter}
        options={[
          { value: "pending", label: "Teyit Bekleyenler", badge: stats.pending },
          { value: "confirmed", label: "Onaylananlar", badge: stats.confirmed },
          { value: "all", label: "Tümü", badge: stats.total },
        ]}
      />

      {/* Confirmation Queue List */}
      {filteredGroups.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title={
            subFilter === "pending"
              ? "Teyit bekleyen randevu yok"
              : subFilter === "confirmed"
                ? "Bu tarihte onaylanmış randevu yok"
                : "Bu tarihte randevu bulunamadı"
          }
          description={
            subFilter === "pending"
              ? "Tüm randevular onaylanmış veya seçili tarihte bekleyen kayıt bulunmuyor."
              : "Farklı bir tarih seçebilir veya filtreyi değiştirebilirsiniz."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border/60">
          {filteredGroups.map((group) => {
            const isBusy = busyGroupId === group.groupId;
            const canSendWa =
              permissions.canWhatsapp &&
              permissions.canViewPhone &&
              Boolean(group.customerPhoneRaw);
            return (
              <div
                key={group.groupId}
                className={cn(
                  "flex flex-col gap-3 p-4 transition-colors hover:bg-muted/25 lg:flex-row lg:items-center lg:justify-between",
                  group.status === "CONFIRMED" && "bg-muted/10"
                )}
              >
                  {/* Left: Time + Customer + Details */}
                  <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-4">
                    <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-start sm:gap-0.5 sm:min-w-[82px]">
                      <span className="inline-flex items-center rounded-md border border-border/80 bg-muted/50 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-foreground">
                        {group.startTime}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums sm:pl-1">
                        → {group.endTime}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/customers/${group.customerId}`}
                          className="truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {group.customerName}
                        </Link>
                        <AppointmentStatusBadge status={group.status} short />
                        <Badge variant="secondary" className="text-[10px]">
                          {APPOINTMENT_SOURCE_LABELS[group.source]}
                        </Badge>
                        {group.legCount > 1 ? (
                          <Badge variant="outline" className="gap-1 text-[10px]">
                            <Layers className="h-3 w-3" />
                            {group.legCount} Aşama
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="h-3 w-3" />
                          {permissions.canViewPhone
                            ? formatDisplayPhone(group.customerPhone)
                            : group.customerPhone}
                        </span>
                        <span className="truncate font-medium text-foreground/90">
                          {summarizeServiceNames(group.services)}
                        </span>
                        <span>· {group.staffNames.join(", ")}</span>
                        <span className="font-semibold text-foreground tabular-nums">
                          {formatCurrency(group.totalPrice, tenant.currency)}
                        </span>
                      </div>

                      {/* DB-persisted WhatsApp & Santral Call Tracking Chip */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {tenant.callModuleEnabled && group.callJob ? (
                          <StatusBadge
                            tone={
                              group.callJob.status === "error"
                                ? "danger"
                                : group.callJob.result === "confirm"
                                  ? "success"
                                  : group.callJob.result === "cancel"
                                    ? "danger"
                                    : group.callJob.status === "pending"
                                      ? "info"
                                      : "warning"
                            }
                            dot={false}
                            className="gap-1"
                          >
                            <PhoneCall className="h-3 w-3" />
                            {group.callJob.status === "pending"
                              ? `Aranacak: ${formatDateTimeTR(group.callJob.scheduledAt)}`
                              : group.callJob.status === "sent"
                                ? sentCallLabel(group.callJob)
                                : group.callJob.status === "error"
                                  ? `Aranamadı: ${group.callJob.errorMessage ?? group.callJob.errorCode}`
                                  : (group.callJob.resultText ?? "Arama bitti")}
                          </StatusBadge>
                        ) : null}
                        {group.whatsappSentCount > 0 ? (
                          <StatusBadge tone="success" dot={false} className="gap-1">
                            <Check className="h-3 w-3" />
                            Mesaj Gönderildi ({group.whatsappSentCount}x)
                            {group.whatsappSentAt
                              ? ` · ${formatDateTimeShort(group.whatsappSentAt)}`
                              : ""}
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral" dot={false}>
                            WhatsApp Gönderilmedi
                          </StatusBadge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    {canSendWa ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 gap-1.5 border-emerald-600/30 text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300 dark:hover:bg-emerald-400/10"
                          disabled={isBusy}
                          onClick={() => handleSendWhatsapp(group)}
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp Gönder
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="h-9 w-9"
                          aria-label="Mesajı önizle ve düzenle"
                          onClick={() => {
                            setPreviewTarget(group);
                            setPreviewMessage(buildMessageForGroup(group));
                          }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </>
                    ) : null}

                    {group.status === "PENDING" && permissions.canConfirm ? (
                      <Button
                        type="button"
                        size="sm"
                        className="h-9 gap-1.5"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(group, "CONFIRMED")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Onayla
                      </Button>
                    ) : null}

                    {group.status === "CONFIRMED" && permissions.canConfirm ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 gap-1.5"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(group, "COMPLETED")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Tamamla
                      </Button>
                    ) : null}

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          className="h-9 w-9"
                          aria-label="Diğer işlemler"
                          disabled={isBusy}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/customers/${group.customerId}`}>
                            Müşteri Profilini Aç
                          </Link>
                        </DropdownMenuItem>
                        {permissions.canEdit &&
                        (group.status === "PENDING" ||
                          group.status === "CONFIRMED") ? (
                          <DropdownMenuItem
                            onClick={() => setRescheduleTarget(group)}
                          >
                            <CalendarClock className="mr-2 h-4 w-4" />
                            Ertele
                          </DropdownMenuItem>
                        ) : null}
                        {permissions.canCancel &&
                        (group.status === "PENDING" ||
                          group.status === "CONFIRMED") ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => handleStatusChange(group, "NO_SHOW")}
                            >
                              Gelmedi İşaretle
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => handleStatusChange(group, "CANCELLED")}
                            >
                              <XCircle className="mr-2 h-4 w-4" />
                              İptal Et
                            </DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
              </div>
            );
          })}
        </div>
      )}

      {/* WhatsApp Message Preview & Edit Modal */}
      <Dialog
        open={Boolean(previewTarget)}
        onOpenChange={(open) => {
          if (!open) setPreviewTarget(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>WhatsApp Mesaj Önizleme</DialogTitle>
            <DialogDescription>
              {previewTarget
                ? `${previewTarget.customerName} (${formatDisplayPhone(previewTarget.customerPhone)})`
                : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            <Label htmlFor="wa-preview-text">Mesaj İçeriği</Label>
            <Textarea
              id="wa-preview-text"
              rows={5}
              value={previewMessage}
              onChange={(e) => setPreviewMessage(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              Gönderdiğinizde WhatsApp sohbeti açılır ve gönderim zamanı veritabanına
              kaydedilir. Randevu durumu siz &ldquo;Onayla&rdquo; diyene kadar
              beklemede kalır.
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewTarget(null)}
            >
              Kapat
            </Button>
            <Button
              type="button"
              disabled={!previewTarget || !previewMessage.trim() || busyGroupId !== null}
              onClick={() => {
                if (previewTarget) {
                  handleSendWhatsapp(previewTarget, previewMessage.trim());
                }
              }}
            >
              <Send className="mr-1.5 h-4 w-4" />
              WhatsApp&apos;ta Aç ve Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Shared Multi-Leg Reschedule Dialog */}
      <RescheduleDialog
        group={rescheduleTarget}
        staff={staff}
        timezone={tenant.timezone}
        canReassignStaff={permissions.canViewAll}
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
        onRescheduled={() => router.refresh()}
      />
    </div>
  );
}
