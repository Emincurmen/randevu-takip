"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  MoreHorizontal,
  Plus,
  Receipt,
  Search,
} from "lucide-react";
import type { BillingCycle, InvoiceStatus } from "@prisma/client";
import { toast } from "sonner";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  BillingCycleBadge,
  InvoiceStatusBadge,
} from "@/features/admin/components/admin-badges";
import {
  createInvoiceAction,
  updateInvoiceStatusAction,
} from "@/lib/actions/admin";
import type { PaginationMeta } from "@/lib/pagination";
import {
  computePeriodEndDateKey,
  INVOICE_PAYMENT_METHODS,
  INVOICE_STATUS_LABELS_TR,
  INVOICE_STATUS_VALUES,
} from "@/lib/schemas/admin";
import { formatCurrency, formatDateShort } from "@/lib/utils";

export interface BillingTenantOption {
  id: string;
  name: string;
  currency: string;
  planName: string;
  billingCycle: BillingCycle;
  priceAmount: number;
}

interface InvoiceItem {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  planName: string;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  periodStart: string;
  periodEnd: string;
  status: InvoiceStatus;
  paymentMethod: string;
  notes: string;
  paidAt: string | null;
  createdAt: string;
}

interface BillingSummary {
  collectedThisMonth: number;
  collectedThisMonthCount: number;
  pendingAmount: number;
  pendingCount: number;
  overdueAmount: number;
  overdueCount: number;
}

interface BillingClientProps {
  tenants: BillingTenantOption[];
}

export function BillingClient({ tenants }: BillingClientProps) {
  const [items, setItems] = React.useState<InvoiceItem[]>([]);
  const [summary, setSummary] = React.useState<BillingSummary>({
    collectedThisMonth: 0,
    collectedThisMonthCount: 0,
    pendingAmount: 0,
    pendingCount: 0,
    overdueAmount: 0,
    overdueCount: 0,
  });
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
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [cycleFilter, setCycleFilter] = React.useState("all");
  const [tenantFilter, setTenantFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);

  // Create invoice modal
  const firstTenant = tenants[0] ?? null;
  const [createOpen, setCreateOpen] = React.useState(false);
  const [invTenantId, setInvTenantId] = React.useState(firstTenant?.id ?? "");
  const [invAmount, setInvAmount] = React.useState(
    String(firstTenant?.priceAmount ?? 0)
  );
  const [invPlanName, setInvPlanName] = React.useState(
    firstTenant?.planName ?? ""
  );
  const [invCycle, setInvCycle] = React.useState<BillingCycle>(
    firstTenant?.billingCycle ?? "MONTHLY"
  );
  const [invCurrency, setInvCurrency] = React.useState(
    firstTenant?.currency ?? "TRY"
  );
  const [invStart, setInvStart] = React.useState(
    new Date().toISOString().slice(0, 10)
  );
  const [invEnd, setInvEnd] = React.useState(
    computePeriodEndDateKey(
      new Date().toISOString().slice(0, 10),
      firstTenant?.billingCycle ?? "MONTHLY"
    )
  );
  const [invStatus, setInvStatus] = React.useState<InvoiceStatus>("PAID");
  const [invMethod, setInvMethod] = React.useState("Havale / EFT");
  const [invNotes, setInvNotes] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (search) params.set("search", search);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (cycleFilter !== "all") params.set("billingCycle", cycleFilter);
    if (tenantFilter !== "all") params.set("tenantId", tenantFilter);

    fetch(`/api/admin/billing?${params.toString()}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          ok: boolean;
          items?: InvoiceItem[];
          pagination?: PaginationMeta;
          summary?: BillingSummary;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !json.ok) {
          toast.error(json.error ?? "Faturalar yüklenemedi.");
          return;
        }
        setItems(json.items ?? []);
        if (json.pagination) setPagination(json.pagination);
        if (json.summary) setSummary(json.summary);
      })
      .catch(() => {
        if (active) {
          toast.error("Faturalar yüklenirken bağlantı hatası oluştu.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, limit, search, statusFilter, cycleFilter, tenantFilter, refreshTick]);

  const fetchInvoices = React.useCallback(() => {
    setLoading(true);
    setRefreshTick((n) => n + 1);
  }, []);

  const handleSelectTenant = (nextTenantId: string) => {
    setInvTenantId(nextTenantId);
    const t = tenants.find((x) => x.id === nextTenantId);
    if (t) {
      setInvAmount(String(t.priceAmount));
      setInvPlanName(t.planName);
      setInvCycle(t.billingCycle);
      setInvCurrency(t.currency);
      setInvEnd(computePeriodEndDateKey(invStart, t.billingCycle));
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invTenantId) {
      toast.error("Lütfen bir işletme seçin.");
      return;
    }
    setCreating(true);
    try {
      const res = await createInvoiceAction({
        tenantId: invTenantId,
        amount: Number(invAmount),
        billingCycle: invCycle,
        planName: invPlanName,
        currency: invCurrency,
        periodStart: invStart,
        periodEnd: invEnd,
        status: invStatus,
        paymentMethod: invMethod,
        notes: invNotes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Fatura başarıyla oluşturuldu.");
      setCreateOpen(false);
      setInvNotes("");
      void fetchInvoices();
    } finally {
      setCreating(false);
    }
  };

  const handleStatusUpdate = async (
    invoiceId: string,
    nextStatus: InvoiceStatus
  ) => {
    const res = await updateInvoiceStatusAction(invoiceId, nextStatus);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      `Fatura "${INVOICE_STATUS_LABELS_TR[nextStatus]}" olarak işaretlendi.`
    );
    void fetchInvoices();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Faturalar & Ödemeler
          </h2>
          <p className="text-sm text-muted-foreground">
            Tüm işletmelerin abonelik faturaları ve tahsilat hareketleri.
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button disabled={tenants.length === 0}>
              <Plus className="mr-1.5 h-4 w-4" />
              Manuel Fatura Oluştur
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Manuel Fatura Oluştur</DialogTitle>
              <DialogDescription>
                B2B tahsilat veya bekleyen abonelik faturası ekleyin.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="bl-tenant">İşletme</Label>
                  <Select value={invTenantId} onValueChange={handleSelectTenant}>
                    <SelectTrigger id="bl-tenant" className="w-full">
                      <SelectValue placeholder="İşletme seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {tenants.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name} ({t.planName})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bl-plan">Plan Adı</Label>
                  <Input
                    id="bl-plan"
                    value={invPlanName}
                    onChange={(e) => setInvPlanName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bl-amount">Tutar ({invCurrency})</Label>
                  <Input
                    id="bl-amount"
                    type="number"
                    min={1}
                    value={invAmount}
                    onChange={(e) => setInvAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bl-cycle">Döngü</Label>
                  <Select
                    value={invCycle}
                    onValueChange={(v) => {
                      const c = v as BillingCycle;
                      setInvCycle(c);
                      setInvEnd(computePeriodEndDateKey(invStart, c));
                    }}
                  >
                    <SelectTrigger id="bl-cycle" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MONTHLY">Aylık</SelectItem>
                      <SelectItem value="YEARLY">Yıllık</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bl-status">Durum</Label>
                  <Select
                    value={invStatus}
                    onValueChange={(v) => setInvStatus(v as InvoiceStatus)}
                  >
                    <SelectTrigger id="bl-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INVOICE_STATUS_VALUES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {INVOICE_STATUS_LABELS_TR[st]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bl-start">Dönem Başlangıcı</Label>
                  <Input
                    id="bl-start"
                    type="date"
                    value={invStart}
                    onChange={(e) => {
                      setInvStart(e.target.value);
                      setInvEnd(computePeriodEndDateKey(e.target.value, invCycle));
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bl-end">Dönem Bitişi</Label>
                  <Input
                    id="bl-end"
                    type="date"
                    value={invEnd}
                    onChange={(e) => setInvEnd(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="bl-method">Ödeme Yöntemi</Label>
                  <Select value={invMethod} onValueChange={setInvMethod}>
                    <SelectTrigger id="bl-method" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INVOICE_PAYMENT_METHODS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bl-notes">Notlar</Label>
                <Textarea
                  id="bl-notes"
                  rows={2}
                  value={invNotes}
                  onChange={(e) => setInvNotes(e.target.value)}
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                >
                  Vazgeç
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : null}
                  Fatura Oluştur
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* KPI Summary Bar — zero border-l-4 */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Bu Ay Tahsil Edilen
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {formatCurrency(summary.collectedThisMonth)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.collectedThisMonthCount} ödenmiş fatura
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Bekleyen Tahsilat
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {formatCurrency(summary.pendingAmount)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.pendingCount} bekleyen fatura
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Geciken Faturalar
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {formatCurrency(summary.overdueAmount)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.overdueCount} gecikmiş fatura
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="İşletme, plan veya ödeme yöntemi..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-8"
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Durum" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Durumlar</SelectItem>
                {INVOICE_STATUS_VALUES.map((st) => (
                  <SelectItem key={st} value={st}>
                    {INVOICE_STATUS_LABELS_TR[st]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={cycleFilter}
              onValueChange={(v) => {
                setCycleFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Döngü" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Döngüler</SelectItem>
                <SelectItem value="MONTHLY">Aylık</SelectItem>
                <SelectItem value="YEARLY">Yıllık</SelectItem>
              </SelectContent>
            </Select>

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
                {tenants.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>

        {loading ? (
          <div className="space-y-3 border-t p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="border-t p-6">
            <EmptyState
              icon={Receipt}
              title="Fatura kaydı bulunamadı"
              description="Filtre kriterlerinize uyan fatura bulunmuyor."
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto border-t md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>İşletme</TableHead>
                    <TableHead>Plan / Dönem</TableHead>
                    <TableHead>Tutar</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead>Yöntem</TableHead>
                    <TableHead>Tarih</TableHead>
                    <TableHead className="text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell>
                        <Link
                          href={`/admin/tenants/${inv.tenantId}`}
                          className="font-medium hover:underline"
                        >
                          {inv.tenantName}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm">{inv.planName}</span>
                          <BillingCycleBadge cycle={inv.billingCycle} />
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {formatDateShort(inv.periodStart)} –{" "}
                          {formatDateShort(inv.periodEnd)}
                        </div>
                      </TableCell>
                      <TableCell className="font-semibold tabular-nums">
                        {formatCurrency(inv.amount, inv.currency)}
                      </TableCell>
                      <TableCell>
                        <InvoiceStatusBadge status={inv.status} />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {inv.paymentMethod || "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {formatDateShort(inv.paidAt ?? inv.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Fatura işlemleri"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => void handleStatusUpdate(inv.id, "PAID")}
                            >
                              Ödendi İşaretle
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                void handleStatusUpdate(inv.id, "PENDING")
                              }
                            >
                              Bekliyor Yap
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                void handleStatusUpdate(inv.id, "OVERDUE")
                              }
                            >
                              Gecikmiş İşaretle
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                void handleStatusUpdate(inv.id, "REFUNDED")
                              }
                              className="text-destructive focus:text-destructive"
                            >
                              İade Edildi İşaretle
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y border-t md:hidden">
              {items.map((inv) => (
                <div key={inv.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/admin/tenants/${inv.tenantId}`}
                        className="font-semibold hover:underline"
                      >
                        {inv.tenantName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {inv.planName} • {formatDateShort(inv.periodStart)} –{" "}
                        {formatDateShort(inv.periodEnd)}
                      </p>
                    </div>
                    <InvoiceStatusBadge status={inv.status} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold tabular-nums">
                      {formatCurrency(inv.amount, inv.currency)}
                    </span>
                    <div className="flex gap-1.5">
                      {inv.status !== "PAID" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleStatusUpdate(inv.id, "PAID")}
                        >
                          Ödendi
                        </Button>
                      ) : null}
                      {inv.status !== "OVERDUE" && inv.status !== "REFUNDED" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void handleStatusUpdate(inv.id, "OVERDUE")
                          }
                        >
                          Gecikmiş
                        </Button>
                      ) : null}
                    </div>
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
          itemLabel="fatura"
        />
      </Card>
    </div>
  );
}
