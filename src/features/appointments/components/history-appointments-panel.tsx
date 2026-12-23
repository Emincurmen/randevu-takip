"use client";

import * as React from "react";
import Link from "next/link";
import { Edit3, History, Layers, Search } from "lucide-react";
import { toast } from "sonner";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { DataTableShell } from "@/components/ui-kit/data-table-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLiveEvents } from "@/hooks/use-live-events";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { updateAppointmentGroupStatus } from "@/lib/actions/appointments";
import { sentCallLabel } from "@/lib/santral/scenario";
import type { PaginationMeta } from "@/lib/pagination";
import { formatDisplayPhone } from "@/lib/phone";
import {
  addDaysToDateKey,
  getTodayDateKey,
} from "@/lib/scheduling/working-hours";
import {
  formatCurrency,
  formatDateShort,
  summarizeServiceNames,
} from "@/lib/utils";
import { dispatchPendingCount } from "@/features/appointments/lib/pending-count";
import { PAYMENT_METHOD_LABELS } from "@/features/appointments/status-config";
import type {
  AppointmentGroupListItem,
  AppointmentPermissionsContext,
  AppointmentPersonOption,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { AppointmentStatusBadge } from "./appointment-status-badge";

type DatePreset = "all" | "today" | "yesterday" | "last7" | "thisMonth";

interface HistoryAppointmentsPanelProps {
  staff: AppointmentPersonOption[];
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
}

const EMPTY_META: PaginationMeta = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
  hasNext: false,
  hasPrev: false,
};

export function HistoryAppointmentsPanel({
  staff,
  permissions,
  tenant,
}: HistoryAppointmentsPanelProps) {
  const [items, setItems] = React.useState<AppointmentGroupListItem[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta>(EMPTY_META);
  const [loading, setLoading] = React.useState(true);

  const [datePreset, setDatePreset] = React.useState<DatePreset>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [staffFilter, setStaffFilter] = React.useState<string>("all");
  const [searchInput, setSearchInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);

  // Status correction dialog
  const [editTarget, setEditTarget] =
    React.useState<AppointmentGroupListItem | null>(null);
  const [nextStatus, setNextStatus] = React.useState<
    "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW"
  >("COMPLETED");
  const [cancelReason, setCancelReason] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);

  const todayKey = getTodayDateKey(tenant.timezone);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const computeDateBounds = React.useCallback((): {
    dateFrom?: string;
    dateTo?: string;
  } => {
    if (datePreset === "today") return { dateFrom: todayKey, dateTo: todayKey };
    if (datePreset === "yesterday") {
      const y = addDaysToDateKey(todayKey, -1);
      return { dateFrom: y, dateTo: y };
    }
    if (datePreset === "last7") {
      return { dateFrom: addDaysToDateKey(todayKey, -6), dateTo: todayKey };
    }
    if (datePreset === "thisMonth") {
      return { dateFrom: `${todayKey.slice(0, 7)}-01`, dateTo: todayKey };
    }
    return {};
  }, [datePreset, todayKey]);

  const [refreshTick, setRefreshTick] = React.useState(0);
  const silentRef = React.useRef(false);
  useLiveEvents(["appointments"], () => {
    silentRef.current = true;
    setRefreshTick((t) => t + 1);
  });

  const reloadHistory = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!silentRef.current) setLoading(true);
      silentRef.current = false;
      try {
        const qs = new URLSearchParams({
          tab: "history",
          page: String(page),
          limit: String(limit),
        });
        if (statusFilter !== "ALL") qs.set("status", statusFilter);
        if (permissions.canViewAll && staffFilter !== "all") {
          qs.set("staffId", staffFilter);
        }
        if (search) qs.set("search", search);
        const bounds = computeDateBounds();
        if (bounds.dateFrom) qs.set("dateFrom", bounds.dateFrom);
        if (bounds.dateTo) qs.set("dateTo", bounds.dateTo);

        const res = await fetch(`/api/appointments?${qs.toString()}`);
        const json = (await res.json()) as {
          ok: boolean;
          items?: AppointmentGroupListItem[];
          pagination?: PaginationMeta;
          error?: string;
        };
        if (cancelled) return;
        if (!json.ok) {
          toast.error(json.error ?? "Geçmiş randevular yüklenemedi.");
          return;
        }
        setItems(json.items ?? []);
        setMeta(json.pagination ?? EMPTY_META);
      } catch {
        if (!cancelled) {
          toast.error("Geçmiş randevular yüklenirken bir hata oluştu.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [page, limit, statusFilter, staffFilter, search, permissions.canViewAll, computeDateBounds, refreshTick]);

  const fetchHistory = reloadHistory;

  function openCorrection(group: AppointmentGroupListItem) {
    setEditTarget(group);
    setNextStatus(
      group.status === "CANCELLED" || group.status === "NO_SHOW"
        ? "COMPLETED"
        : "CANCELLED"
    );
    setCancelReason(group.cancelledReason ?? "");
  }

  async function handleSaveCorrection() {
    if (!editTarget) return;
    setIsSaving(true);
    try {
      const res = await updateAppointmentGroupStatus({
        groupId: editTarget.groupId,
        status: nextStatus,
        cancelledReason: nextStatus === "CANCELLED" ? cancelReason : undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Durum güncellenemedi.");
        return;
      }
      dispatchPendingCount(res.pendingCount);
      toast.success("Randevu durumu güncellendi.");
      setEditTarget(null);
      void fetchHistory();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <DataTableShell
      toolbar={
        <>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Select
              value={datePreset}
              onValueChange={(v) => {
                setDatePreset(v as DatePreset);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-[140px]">
                <SelectValue placeholder="Tarih aralığı" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Tarihler</SelectItem>
                <SelectItem value="today">Bugün</SelectItem>
                <SelectItem value="yesterday">Dün</SelectItem>
                <SelectItem value="last7">Son 7 Gün</SelectItem>
                <SelectItem value="thisMonth">Bu Ay</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-[150px]">
                <SelectValue placeholder="Durum" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tüm Durumlar</SelectItem>
                <SelectItem value="COMPLETED">Tamamlandı</SelectItem>
                <SelectItem value="CANCELLED">İptal Edildi</SelectItem>
                <SelectItem value="NO_SHOW">Gelmedi</SelectItem>
                <SelectItem value="RESCHEDULED">Ertelendi</SelectItem>
              </SelectContent>
            </Select>

            {permissions.canViewAll && staff.length > 1 ? (
              <Select
                value={staffFilter}
                onValueChange={(v) => {
                  setStaffFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="col-span-2 h-9 w-full sm:w-[165px]">
                  <SelectValue placeholder="Uzman" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Uzmanlar</SelectItem>
                  {staff.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>

          <div className="relative w-full lg:w-72">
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
          itemLabel="randevu"
        />
      }
    >
      <div>
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={History}
              title="Geçmiş randevu bulunamadı"
              description="Filtreleri genişleterek diğer tarih veya durumlardaki kayıtları görebilirsiniz."
            />
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="divide-y md:hidden">
              {items.map((group) => (
                <div key={group.groupId} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/customers/${group.customerId}`}
                        className="truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {group.customerName}
                      </Link>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatDateShort(group.date)} · {group.startTime}–{group.endTime}
                      </p>
                    </div>
                    <AppointmentStatusBadge status={group.status} short />
                  </div>
                  {tenant.callModuleEnabled && group.callJob ? (
                    <Badge variant="outline" className="text-[10px]">
                      {group.callJob.status === "pending"
                        ? "Arama planlandı"
                        : group.callJob.status === "sent"
                          ? sentCallLabel(group.callJob)
                          : group.callJob.status === "error"
                            ? `Aranamadı: ${group.callJob.errorMessage ?? group.callJob.errorCode}`
                            : (group.callJob.resultText ?? "Arama bitti")}
                    </Badge>
                  ) : null}
                  <p className="truncate text-xs text-foreground/90">
                    {summarizeServiceNames(group.services)}
                  </p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{group.staffNames.join(", ")}</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatCurrency(group.totalPrice, tenant.currency)}
                    </span>
                  </div>
                  {permissions.canRevertCompleted &&
                  group.status !== "RESCHEDULED" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-1 h-8 gap-1.5"
                      onClick={() => openCorrection(group)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Durumu Düzelt
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih / Saat</TableHead>
                    <TableHead>Müşteri</TableHead>
                    <TableHead>Hizmetler</TableHead>
                    <TableHead>Uzman</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((group) => (
                    <TableRow key={group.groupId}>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        <div className="font-medium text-foreground">
                          {formatDateShort(group.date)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {group.startTime}–{group.endTime}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/customers/${group.customerId}`}
                          className="font-medium text-foreground hover:text-primary hover:underline"
                        >
                          {group.customerName}
                        </Link>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {permissions.canViewPhone
                            ? formatDisplayPhone(group.customerPhone)
                            : group.customerPhone}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[240px]">
                        <p className="truncate text-sm">
                          {summarizeServiceNames(group.services)}
                        </p>
                        {group.legCount > 1 ? (
                          <Badge variant="outline" className="mt-0.5 gap-1 text-[10px]">
                            <Layers className="h-3 w-3" />
                            {group.legCount} Aşama
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {group.staffNames.join(", ")}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        <div className="font-medium">
                          {formatCurrency(group.totalPrice, tenant.currency)}
                        </div>
                        {group.paymentMethod ? (
                          <div className="text-[11px] text-muted-foreground">
                            {PAYMENT_METHOD_LABELS[group.paymentMethod]}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <AppointmentStatusBadge status={group.status} short />
                          {tenant.callModuleEnabled && group.callJob ? (
                            <span className="text-[11px] text-muted-foreground">
                              {group.callJob.status === "pending"
                                ? "Arama planlandı"
                                : group.callJob.status === "sent"
                                  ? sentCallLabel(group.callJob)
                                  : group.callJob.status === "error"
                                    ? `Aranamadı: ${group.callJob.errorMessage ?? group.callJob.errorCode}`
                                    : (group.callJob.resultText ?? "Arama bitti")}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {permissions.canRevertCompleted &&
                        group.status !== "RESCHEDULED" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5"
                            onClick={() => openCorrection(group)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Düzelt
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>

      {/* Status Correction Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Randevu Durumunu Düzelt</DialogTitle>
            <DialogDescription>
              {editTarget
                ? `${editTarget.customerName} — ${formatDateShort(editTarget.date)} ${editTarget.startTime}`
                : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label>Yeni Durum</Label>
              <Select
                value={nextStatus}
                onValueChange={(v) =>
                  setNextStatus(
                    v as "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW"
                  )
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COMPLETED">Tamamlandı</SelectItem>
                  <SelectItem value="CONFIRMED">Onaylandı (Geri Al)</SelectItem>
                  <SelectItem value="NO_SHOW">Gelmedi</SelectItem>
                  <SelectItem value="CANCELLED">İptal Edildi</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {nextStatus === "CANCELLED" ? (
              <div className="space-y-1.5">
                <Label htmlFor="hist-cancel-reason">İptal Sebebi (Opsiyonel)</Label>
                <Input
                  id="hist-cancel-reason"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Örn. Müşteri talebiyle iptal edildi"
                />
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Gelir kayıtları ve müşteri ziyaret istatistikleri işlemle birlikte
              otomatik olarak yeniden hesaplanır.
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditTarget(null)}
            >
              Vazgeç
            </Button>
            <Button
              type="button"
              disabled={isSaving}
              onClick={handleSaveCorrection}
            >
              {isSaving ? "Güncelleniyor..." : "Kaydet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DataTableShell>
  );
}
