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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
      {/* Phase 2 Call Module Banner (only when licensed) */}
      {tenant.callModuleEnabled ? (
        <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <PhoneCall className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-foreground">
                  Otomatik Santral / NetGSM Arama Modülü Aktif
                </p>
                <Badge variant="outline" className="text-[10px]">
                  Faz 2 Hazır
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                İşletmenizin otomatik sesli teyit lisansı tanımlı. Şu an Faz 1 kapsamında
                manuel WhatsApp teyit akışı devrede; santral ayarlarını yapılandırabilirsiniz.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild className="shrink-0">
            <Link href="/settings?tab=calls">
              <Settings2 className="mr-1.5 h-3.5 w-3.5" />
              Arama Ayarları
            </Link>
          </Button>
        </div>
      ) : null}

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="py-3">
          <CardContent className="flex items-center justify-between px-4 py-0">
            <div>
              <p className="text-xs text-muted-foreground">Toplam Kayıt</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums text-foreground">
                {stats.total}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <CalendarClock className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="py-3">
          <CardContent className="flex items-center justify-between px-4 py-0">
            <div>
              <p className="text-xs text-muted-foreground">Teyit Bekleyen</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {stats.pending}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="py-3">
          <CardContent className="flex items-center justify-between px-4 py-0">
            <div>
              <p className="text-xs text-muted-foreground">WhatsApp Gönderilen</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats.whatsappSent}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <MessageCircle className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="py-3">
          <CardContent className="flex items-center justify-between px-4 py-0">
            <div>
              <p className="text-xs text-muted-foreground">Onaylanan</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                {stats.confirmed}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Controls Row */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={selectedDate === todayKey ? "default" : "outline"}
            size="sm"
            className="min-h-9"
            onClick={() => navigateToDate(todayKey)}
          >
            Bugün
          </Button>
          <Button
            type="button"
            variant={selectedDate === tomorrowKey ? "default" : "outline"}
            size="sm"
            className="min-h-9"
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

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant={subFilter === "pending" ? "default" : "outline"}
          size="sm"
          className="min-h-9 gap-1.5"
          onClick={() => setSubFilter("pending")}
        >
          Teyit Bekleyenler
          <Badge
            variant={subFilter === "pending" ? "secondary" : "outline"}
            className="h-5 min-w-5 px-1.5 text-[10px] tabular-nums"
          >
            {stats.pending}
          </Badge>
        </Button>
        <Button
          type="button"
          variant={subFilter === "confirmed" ? "default" : "outline"}
          size="sm"
          className="min-h-9 gap-1.5"
          onClick={() => setSubFilter("confirmed")}
        >
          Onaylananlar
          <Badge
            variant={subFilter === "confirmed" ? "secondary" : "outline"}
            className="h-5 min-w-5 px-1.5 text-[10px] tabular-nums"
          >
            {stats.confirmed}
          </Badge>
        </Button>
        <Button
          type="button"
          variant={subFilter === "all" ? "default" : "outline"}
          size="sm"
          className="min-h-9 gap-1.5"
          onClick={() => setSubFilter("all")}
        >
          Tümü
          <Badge
            variant={subFilter === "all" ? "secondary" : "outline"}
            className="h-5 min-w-5 px-1.5 text-[10px] tabular-nums"
          >
            {stats.total}
          </Badge>
        </Button>
      </div>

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
        <div className="space-y-2.5">
          {filteredGroups.map((group) => {
            const isBusy = busyGroupId === group.groupId;
            const canSendWa =
              permissions.canWhatsapp &&
              permissions.canViewPhone &&
              Boolean(group.customerPhoneRaw);
            return (
              <Card
                key={group.groupId}
                className={cn(
                  "transition-colors",
                  group.status === "CONFIRMED" && "bg-card/70"
                )}
              >
                <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Time + Customer + Details */}
                  <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-4">
                    <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-start sm:gap-0.5 sm:min-w-[84px]">
                      <span className="inline-flex items-center rounded-md bg-muted px-2.5 py-1 text-sm font-semibold tabular-nums text-foreground">
                        {group.startTime}
                      </span>
                      <span className="text-[11px] text-muted-foreground tabular-nums sm:pl-1">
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

                      {/* DB-persisted WhatsApp Tracking Chip */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {group.whatsappSentCount > 0 ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                          >
                            <Check className="mr-1 h-3 w-3" />
                            Mesaj Gönderildi ({group.whatsappSentCount}x)
                            {group.whatsappSentAt
                              ? ` · ${formatDateTimeShort(group.whatsappSentAt)}`
                              : ""}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[11px] font-normal text-muted-foreground"
                          >
                            WhatsApp Gönderilmedi
                          </Badge>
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
                          className="min-h-10 gap-1.5 border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-400"
                          disabled={isBusy}
                          onClick={() => handleSendWhatsapp(group)}
                        >
                          <MessageCircle className="h-4 w-4" />
                          WhatsApp Gönder
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="h-10 w-10"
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
                        className="min-h-10 gap-1.5"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(group, "CONFIRMED")}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Onayla
                      </Button>
                    ) : null}

                    {group.status === "CONFIRMED" && permissions.canConfirm ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-10 gap-1.5"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(group, "COMPLETED")}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Tamamla
                      </Button>
                    ) : null}

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          className="h-10 w-10"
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
                </CardContent>
              </Card>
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
