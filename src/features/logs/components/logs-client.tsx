"use client";

import * as React from "react";
import { toast } from "sonner";
import type { UserRole } from "@prisma/client";
import { Eye, FilterX, ScrollText, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { ACTIVITY_ACTION_LABELS_TR } from "@/lib/audit";
import type { PaginationMeta } from "@/lib/pagination";
import { ROLE_LABELS_TR } from "@/lib/permissions";
import { formatDateTimeShort } from "@/lib/utils";
import { LogDiffDialog, getActionLabelTr } from "./log-diff-dialog";
import type { ActivityLogItem, LogActorOption, LogsApiResponse } from "../types";

interface LogsClientProps {
  initialItems: ActivityLogItem[];
  initialPagination: PaginationMeta;
  actors: LogActorOption[];
}

const TARGET_TYPE_OPTIONS = [
  { value: "all", label: "Tüm Hedefler" },
  { value: "appointment", label: "Randevu" },
  { value: "customer", label: "Müşteri" },
  { value: "service", label: "Hizmet" },
  { value: "user", label: "Çalışan" },
  { value: "settings", label: "Ayarlar" },
  { value: "tenant", label: "İşletme" },
  { value: "call_integration", label: "Santral" },
  { value: "export", label: "Dışa Aktarım" },
  { value: "tenant_data", label: "Toplu Veri" },
];

const ACTION_OPTIONS = [
  ...Object.entries(ACTIVITY_ACTION_LABELS_TR),
  ["user_permissions_updated", "Yetkiler Güncellendi"] as const,
  ["user_deleted", "Çalışan Silindi"] as const,
  ["data_deleted", "Toplu Veri Silindi"] as const,
];

function getRoleBadgeLabel(role: string): string {
  if (role === "ADMIN" || role === "MANAGER" || role === "STAFF") {
    return ROLE_LABELS_TR[role as UserRole];
  }
  return role;
}

export function LogsClient({
  initialItems,
  initialPagination,
  actors,
}: LogsClientProps) {
  const [items, setItems] = React.useState<ActivityLogItem[]>(initialItems);
  const [pagination, setPagination] = React.useState<PaginationMeta>(initialPagination);
  const [loading, setLoading] = React.useState(false);

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [action, setAction] = React.useState("all");
  const [actorId, setActorId] = React.useState("all");
  const [targetType, setTargetType] = React.useState("all");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(initialPagination.page);
  const [limit, setLimit] = React.useState(initialPagination.limit);

  const [selectedLog, setSelectedLog] = React.useState<ActivityLogItem | null>(null);
  const [diffOpen, setDiffOpen] = React.useState(false);

  const firstRender = React.useRef(true);

  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchLogs = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (debouncedSearch) qs.set("search", debouncedSearch);
      if (action !== "all") qs.set("action", action);
      if (actorId !== "all") qs.set("actorId", actorId);
      if (targetType !== "all") qs.set("targetType", targetType);
      if (dateFrom) qs.set("dateFrom", dateFrom);
      if (dateTo) qs.set("dateTo", dateTo);

      const res = await fetch(`/api/logs?${qs.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as LogsApiResponse | { ok: false; error: string };
      if (!res.ok || !data.ok) {
        toast.error("error" in data ? data.error : "Loglar yüklenemedi.");
        return;
      }
      setItems(data.items);
      setPagination(data.pagination);
    } catch {
      toast.error("Bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, action, actorId, targetType, dateFrom, dateTo]);

  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    void fetchLogs();
  }, [fetchLogs]);

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setAction("all");
    setActorId("all");
    setTargetType("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sistem Logları</h1>
        <p className="text-sm text-muted-foreground">
          İşletmenizde gerçekleştirilen tüm işlemlerin değiştirilemez denetim
          kayıtları.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Açıklama, kişi veya hedef ara..."
                className="pl-9"
              />
            </div>

            <div className="md:col-span-3">
              <Select
                value={action}
                onValueChange={(v) => {
                  setAction(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="İşlem Türü" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm İşlemler</SelectItem>
                  {ACTION_OPTIONS.map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-3">
              <Select
                value={actorId}
                onValueChange={(v) => {
                  setActorId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Kullanıcı" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Kullanıcılar</SelectItem>
                  {actors.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-2">
              <Select
                value={targetType}
                onValueChange={(v) => {
                  setTargetType(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Hedef" />
                </SelectTrigger>
                <SelectContent>
                  {TARGET_TYPE_OPTIONS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Başlangıç</span>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="h-9 w-40"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Bitiş</span>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="h-9 w-40"
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="ml-auto"
            >
              <FilterX className="mr-1.5 h-4 w-4" />
              Filtreleri Temizle
            </Button>
          </div>
        </CardContent>

        {items.length === 0 && !loading ? (
          <div className="p-6 pt-0">
            <EmptyState
              icon={ScrollText}
              title="Kayıt bulunamadı"
              description="Seçtiğiniz filtrelere uygun denetim kaydı yok."
            />
          </div>
        ) : (
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[150px]">Tarih & Saat</TableHead>
                  <TableHead>İşlem</TableHead>
                  <TableHead>Kullanıcı</TableHead>
                  <TableHead className="hidden md:table-cell">Hedef</TableHead>
                  <TableHead className="hidden lg:table-cell">Açıklama</TableHead>
                  <TableHead className="w-[110px] text-right">Detay</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={loading ? "opacity-60 transition-opacity" : ""}>
                {items.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDateTimeShort(log.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="whitespace-nowrap">
                        {getActionLabelTr(log.action)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-0.5">
                        <span className="text-sm font-medium">{log.actorName}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {getRoleBadgeLabel(log.actorRole)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className="text-sm">{log.targetLabel}</span>
                    </TableCell>
                    <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground lg:table-cell">
                      {log.description}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5"
                        onClick={() => {
                          setSelectedLog(log);
                          setDiffOpen(true);
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Değişiklik</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <DataTablePagination
          meta={pagination}
          onPageChange={setPage}
          onLimitChange={(nextLim) => {
            setLimit(nextLim);
            setPage(1);
          }}
          itemLabel="kayıt"
        />
      </Card>

      <LogDiffDialog
        open={diffOpen}
        onOpenChange={setDiffOpen}
        log={selectedLog}
      />
    </div>
  );
}
