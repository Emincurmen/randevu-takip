"use client";

import * as React from "react";
import Link from "next/link";
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Globe,
  Layers,
  MessageCircle,
  Search,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { DataTableShell } from "@/components/ui-kit/data-table-shell";
import { SegmentedControl } from "@/components/ui-kit/segmented-control";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLiveEvents } from "@/hooks/use-live-events";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  markWhatsappSent,
  updateAppointmentGroupStatus,
} from "@/lib/actions/appointments";
import type { PaginationMeta } from "@/lib/pagination";
import { buildWhatsappUrl, formatDisplayPhone } from "@/lib/phone";
import {
  formatCurrency,
  formatDateShort,
  summarizeServiceNames,
} from "@/lib/utils";
import {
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

type SourceFilter = "ALL" | "WEBSITE" | "CRM";

interface PendingAppointmentsPanelProps {
  staff: AppointmentPersonOption[];
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
}

const EMPTY_META: PaginationMeta = {
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 1,
  hasNext: false,
  hasPrev: false,
};

export function PendingAppointmentsPanel({
  staff,
  permissions,
  tenant,
}: PendingAppointmentsPanelProps) {
  const [items, setItems] = React.useState<AppointmentGroupListItem[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta>(EMPTY_META);
  const [loading, setLoading] = React.useState(true);
  const [sourceFilter, setSourceFilter] = React.useState<SourceFilter>("ALL");
  const [searchInput, setSearchInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(10);
  const [busyGroupId, setBusyGroupId] = React.useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<AppointmentGroupListItem | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const [refreshTick, setRefreshTick] = React.useState(0);
  const silentRef = React.useRef(false);
  useLiveEvents(["appointments"], () => {
    silentRef.current = true;
    setRefreshTick((t) => t + 1);
  });

  const reloadPending = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!silentRef.current) setLoading(true);
      silentRef.current = false;
      try {
        const qs = new URLSearchParams({
          tab: "pending",
          page: String(page),
          limit: String(limit),
        });
        if (sourceFilter !== "ALL") qs.set("source", sourceFilter);
        if (search) qs.set("search", search);

        const res = await fetch(`/api/appointments?${qs.toString()}`);
        const json = (await res.json()) as {
          ok: boolean;
          items?: AppointmentGroupListItem[];
          pagination?: PaginationMeta;
          error?: string;
        };
        if (cancelled) return;
        if (!json.ok) {
          toast.error(json.error ?? "Bekleyen talepler yüklenemedi.");
          return;
        }
        setItems(json.items ?? []);
        setMeta(json.pagination ?? EMPTY_META);
      } catch {
        if (!cancelled) {
          toast.error("Bekleyen talepler yüklenirken bir hata oluştu.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [page, limit, sourceFilter, search, refreshTick]);

  const fetchPending = reloadPending;

  async function handleAction(
    group: AppointmentGroupListItem,
    status: "CONFIRMED" | "CANCELLED"
  ) {
    setBusyGroupId(group.groupId);
    try {
      const res = await updateAppointmentGroupStatus({
        groupId: group.groupId,
        status,
        confirmationMethod: status === "CONFIRMED" ? "MANUAL_CRM" : undefined,
        cancelledReason: status === "CANCELLED" ? "Talep reddedildi" : undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "İşlem başarısız oldu.");
        return;
      }
      dispatchPendingCount(res.pendingCount);
      toast.success(
        status === "CONFIRMED" ? "Talep onaylandı." : "Talep iptal edildi."
      );
      void fetchPending();
    } finally {
      setBusyGroupId(null);
    }
  }

  async function handleWhatsapp(group: AppointmentGroupListItem) {
    if (!group.customerPhoneRaw) return;
    const tpl = getWhatsappTemplateById(
      tenant.whatsappDefaultTemplateId,
      tenant.whatsappCustomTemplate
    );
    const text = renderWhatsappTemplate(tpl, {
      musteri: group.customerName,
      saat: group.startTime,
      tarih: formatDateShort(group.date),
      hizmetler: summarizeServiceNames(group.services),
      uzman: group.staffNames.join(", "),
      isletme: tenant.name,
    });
    window.open(buildWhatsappUrl(group.customerPhoneRaw, text), "_blank", "noopener,noreferrer");
    const res = await markWhatsappSent({
      groupId: group.groupId,
      templateId: tenant.whatsappDefaultTemplateId,
    });
    if (res.ok) {
      toast.success("WhatsApp gönderim kaydı kaydedildi.");
      void fetchPending();
    }
  }

  return (
    <DataTableShell
      toolbar={
        <>
          <SegmentedControl
            size="sm"
            ariaLabel="Talep kaynağı filtresi"
            value={sourceFilter}
            onChange={(val) => {
              setSourceFilter(val);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "Tümü" },
              { value: "WEBSITE", label: "Web Talepleri", icon: Globe },
              { value: "CRM", label: "Panel" },
            ]}
          />

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Müşteri, telefon veya uzman ara..."
              className="h-9 pl-9"
            />
          </div>
        </>
      }
      footer={
        <DataTablePagination
          meta={meta}
          onPageChange={(nextPage) => setPage(nextPage)}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          itemLabel="talep"
        />
      }
    >
      {/* Content */}
      {loading ? (
        <div className="space-y-3 p-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-lg" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={BellRing}
            title="Onay bekleyen talep yok"
            description="Seçili filtrelerle eşleşen bekleyen randevu bulunmuyor."
          />
        </div>
      ) : (
        <div className="divide-y divide-border/60">
          {items.map((group) => {
            const isBusy = busyGroupId === group.groupId;
            const isWebsite = group.source === "WEBSITE";
            const canSendWa =
              permissions.canWhatsapp &&
              permissions.canViewPhone &&
              Boolean(group.customerPhoneRaw);
            return (
              <div
                key={group.groupId}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/25 lg:flex-row lg:items-center lg:justify-between"
              >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/customers/${group.customerId}`}
                        className="truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {group.customerName}
                      </Link>
                      <AppointmentStatusBadge status={group.status} short />
                      <Badge
                        variant={isWebsite ? "default" : "secondary"}
                        className="gap-1 text-[10px]"
                      >
                        {isWebsite ? <Globe className="h-3 w-3" /> : null}
                        {APPOINTMENT_SOURCE_LABELS[group.source]}
                      </Badge>
                      {group.legCount > 1 ? (
                        <Badge variant="outline" className="gap-1 text-[10px]">
                          <Layers className="h-3 w-3" />
                          {group.legCount} Aşama
                        </Badge>
                      ) : null}
                      {group.whatsappSentCount > 0 ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                        >
                          WA {group.whatsappSentCount}x
                        </Badge>
                      ) : null}
                      {tenant.callModuleEnabled && group.callJob ? (
                        <Badge variant="outline" className="text-[10px]">
                          {group.callJob.status === "pending"
                            ? `Aranacak: ${formatDateTimeTR(group.callJob.scheduledAt)}`
                            : group.callJob.status === "sent"
                              ? sentCallLabel(group.callJob)
                              : group.callJob.status === "error"
                                ? `Aranamadı: ${group.callJob.errorMessage ?? group.callJob.errorCode}`
                                : (group.callJob.resultText ?? "Arama bitti")}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground tabular-nums">
                        {formatDateShort(group.date)} · {group.startTime}–{group.endTime}
                      </span>
                      <span className="tabular-nums">
                        {permissions.canViewPhone
                          ? formatDisplayPhone(group.customerPhone)
                          : group.customerPhone}
                      </span>
                      <span className="truncate">
                        {summarizeServiceNames(group.services)}
                      </span>
                      <span>· {group.staffNames.join(", ")}</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatCurrency(group.totalPrice, tenant.currency)}
                      </span>
                    </div>
                    {group.notes ? (
                      <p className="text-xs italic text-muted-foreground">
                        Not: {group.notes}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    {canSendWa ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-9 gap-1.5 text-emerald-700 hover:text-emerald-700 dark:text-emerald-400"
                        disabled={isBusy}
                        onClick={() => handleWhatsapp(group)}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </Button>
                    ) : null}
                    {permissions.canEdit ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-9 gap-1.5"
                        disabled={isBusy}
                        onClick={() => setRescheduleTarget(group)}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        Ertele
                      </Button>
                    ) : null}
                    {permissions.canConfirm ? (
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-9 gap-1.5"
                        disabled={isBusy}
                        onClick={() => handleAction(group, "CONFIRMED")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Onayla
                      </Button>
                    ) : null}
                    {permissions.canCancel ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-9 gap-1.5 text-destructive hover:text-destructive"
                        disabled={isBusy}
                        onClick={() => handleAction(group, "CANCELLED")}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reddet
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
          })}
        </div>
      )}

      <RescheduleDialog
        group={rescheduleTarget}
        staff={staff}
        timezone={tenant.timezone}
        canReassignStaff={permissions.canViewAll}
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
        onRescheduled={() => void fetchPending()}
      />
    </DataTableShell>
  );
}
