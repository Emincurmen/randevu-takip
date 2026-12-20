"use client";

import * as React from "react";
import Link from "next/link";
import { ScrollText, Search } from "lucide-react";
import { toast } from "sonner";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import { ACTIVITY_ACTION_LABELS_TR } from "@/lib/audit";
import type { PaginationMeta } from "@/lib/pagination";
import { formatDateTimeShort } from "@/lib/utils";

interface LogItem {
  id: string;
  tenantId: string | null;
  tenantName: string | null;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  description: string;
  metadata: unknown;
  createdAt: string;
}

interface LogsClientProps {
  tenants: { id: string; name: string }[];
}

const ACTION_ENTRIES = Object.entries(ACTIVITY_ACTION_LABELS_TR);

export function LogsClient({ tenants }: LogsClientProps) {
  const [items, setItems] = React.useState<LogItem[]>([]);
  const [pagination, setPagination] = React.useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false,
  });
  const [loading, setLoading] = React.useState(true);

  const [searchInput, setSearchInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [tenantFilter, setTenantFilter] = React.useState("all");
  const [actionFilter, setActionFilter] = React.useState("all");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);

  const [selectedLog, setSelectedLog] = React.useState<LogItem | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  React.useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (search) params.set("search", search);
    if (tenantFilter !== "all") params.set("tenantId", tenantFilter);
    if (actionFilter !== "all") params.set("action", actionFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);

    fetch(`/api/admin/logs?${params.toString()}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          ok: boolean;
          items?: LogItem[];
          pagination?: PaginationMeta;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !json.ok) {
          toast.error(json.error ?? "Loglar yüklenemedi.");
          return;
        }
        setItems(json.items ?? []);
        if (json.pagination) setPagination(json.pagination);
      })
      .catch(() => {
        if (active) {
          toast.error("Loglar yüklenirken bağlantı hatası oluştu.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, limit, search, tenantFilter, actionFilter, dateFrom, dateTo]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
          Platform Logları
        </h2>
        <p className="text-sm text-muted-foreground">
          Tüm işletmelerde ve platform genelinde gerçekleşen denetim kayıtları.
        </p>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Aktör, hedef veya açıklama..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-8"
              />
            </div>

            <Select
              value={tenantFilter}
              onValueChange={(v) => {
                setTenantFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="İşletme" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm İşletmeler</SelectItem>
                <SelectItem value="platform">Sadece Platform Logları</SelectItem>
                {tenants.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={actionFilter}
              onValueChange={(v) => {
                setActionFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="İşlem türü" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm İşlemler</SelectItem>
                {ACTION_ENTRIES.map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Başlangıç tarihi"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Bitiş tarihi"
            />
          </div>
        </CardContent>

        {loading ? (
          <div className="space-y-3 border-t p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="border-t p-6">
            <EmptyState
              icon={ScrollText}
              title="Log kaydı bulunamadı"
              description="Filtre veya tarih aralığını genişleterek tekrar deneyebilirsiniz."
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto border-t md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>İşletme</TableHead>
                    <TableHead>İşlem</TableHead>
                    <TableHead>Aktör</TableHead>
                    <TableHead>Hedef & Açıklama</TableHead>
                    <TableHead className="text-right">Metadata</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatDateTimeShort(log.createdAt)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {log.tenantId && log.tenantName ? (
                          <Link
                            href={`/admin/tenants/${log.tenantId}`}
                            className="font-medium hover:underline"
                          >
                            {log.tenantName}
                          </Link>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            Platform
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="whitespace-nowrap">
                          {ACTIVITY_ACTION_LABELS_TR[log.action] ?? log.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{log.actorName}</div>
                        <div className="text-muted-foreground">
                          {log.actorRole}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-md text-xs">
                        <div className="font-medium">{log.targetLabel}</div>
                        <div className="text-muted-foreground">
                          {log.description}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedLog(log)}
                        >
                          İncele
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y border-t md:hidden">
              {items.map((log) => (
                <div key={log.id} className="space-y-1.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant="outline" className="text-[11px]">
                      {ACTIVITY_ACTION_LABELS_TR[log.action] ?? log.action}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {formatDateTimeShort(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-medium">{log.targetLabel}</p>
                  <p className="text-xs text-muted-foreground">
                    {log.description}
                  </p>
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-muted-foreground">
                      {log.tenantName ?? "Platform"} • {log.actorName}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => setSelectedLog(log)}
                    >
                      İncele
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <DataTablePagination
          meta={pagination}
          onPageChange={setPage}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          itemLabel="log kaydı"
        />
      </Card>

      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base">
              {selectedLog
                ? ACTIVITY_ACTION_LABELS_TR[selectedLog.action] ??
                  selectedLog.action
                : "Log Detayı"}
            </DialogTitle>
            <DialogDescription>
              {selectedLog?.targetLabel} •{" "}
              {formatDateTimeShort(selectedLog?.createdAt)}
            </DialogDescription>
          </DialogHeader>
          {selectedLog ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3">
                <div>
                  <span className="text-muted-foreground">Aktör</span>
                  <p className="font-medium">
                    {selectedLog.actorName} ({selectedLog.actorRole})
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">İşletme</span>
                  <p className="font-medium">
                    {selectedLog.tenantName ?? "Platform Geneli"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Hedef Tipi</span>
                  <p className="font-mono">{selectedLog.targetType}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Hedef ID</span>
                  <p className="truncate font-mono">{selectedLog.targetId}</p>
                </div>
              </div>
              <div>
                <p className="mb-1 text-muted-foreground">Açıklama</p>
                <p className="rounded-lg border p-2.5 text-sm">
                  {selectedLog.description}
                </p>
              </div>
              <div>
                <p className="mb-1 text-muted-foreground">Metadata (JSON)</p>
                <pre className="max-h-[300px] overflow-auto rounded-lg border bg-muted p-3 font-mono text-[11px]">
                  {JSON.stringify(selectedLog.metadata ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
