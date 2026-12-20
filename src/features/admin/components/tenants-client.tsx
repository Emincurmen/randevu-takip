"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, PhoneCall, Search, Settings2 } from "lucide-react";
import type { BillingCycle, BusinessType, SubscriptionStatus } from "@prisma/client";
import { toast } from "sonner";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BillingCycleBadge,
  SubscriptionStatusBadge,
} from "@/features/admin/components/admin-badges";
import {
  CreateTenantDialog,
  type PlanOption,
} from "@/features/admin/components/create-tenant-dialog";
import type { PaginationMeta } from "@/lib/pagination";
import {
  SUBSCRIPTION_STATUS_LABELS_TR,
  SUBSCRIPTION_STATUS_VALUES,
} from "@/lib/schemas/admin";
import { BUSINESS_TYPE_LABELS_TR } from "@/lib/terminology";
import { formatCurrency, formatDateShort } from "@/lib/utils";

interface TenantListItem {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  phone: string;
  email: string;
  currency: string;
  isActive: boolean;
  suspendedReason: string | null;
  createdAt: string;
  counts: {
    users: number;
    customers: number;
    appointments: number;
  };
  subscription: {
    id: string;
    planId: string;
    planCode: string;
    planName: string;
    billingCycle: BillingCycle;
    status: SubscriptionStatus;
    priceAmount: number;
    startsAt: string;
    endsAt: string;
    autoRenew: boolean;
    callModuleEnabled: boolean;
    publicBookingEnabled: boolean;
    analyticsEnabled: boolean;
  } | null;
}

interface TenantsClientProps {
  plans: PlanOption[];
}

export function TenantsClient({ plans }: TenantsClientProps) {
  const [items, setItems] = React.useState<TenantListItem[]>([]);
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
  const [planFilter, setPlanFilter] = React.useState("all");
  const [cycleFilter, setCycleFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);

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
    if (planFilter !== "all") params.set("planId", planFilter);
    if (cycleFilter !== "all") params.set("billingCycle", cycleFilter);

    fetch(`/api/admin/tenants?${params.toString()}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          ok: boolean;
          items?: TenantListItem[];
          pagination?: PaginationMeta;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !json.ok) {
          toast.error(json.error ?? "İşletmeler yüklenemedi.");
          return;
        }
        setItems(json.items ?? []);
        if (json.pagination) setPagination(json.pagination);
      })
      .catch(() => {
        if (active) {
          toast.error("İşletmeler yüklenirken bağlantı hatası oluştu.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, limit, search, statusFilter, planFilter, cycleFilter, refreshTick]);

  const refetchTenants = React.useCallback(() => {
    setLoading(true);
    setRefreshTick((n) => n + 1);
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            İşletmeler
          </h2>
          <p className="text-sm text-muted-foreground">
            Platformdaki tüm işletmeleri görüntüleyin, filtreleyin ve yeni işletme
            ekleyin.
          </p>
        </div>
        <CreateTenantDialog plans={plans} onCreated={refetchTenants} />
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Ad, slug, e-posta veya telefon..."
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
                <SelectValue placeholder="Durum filtrele" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Durumlar</SelectItem>
                {SUBSCRIPTION_STATUS_VALUES.map((st) => (
                  <SelectItem key={st} value={st}>
                    {SUBSCRIPTION_STATUS_LABELS_TR[st]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={planFilter}
              onValueChange={(v) => {
                setPlanFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Plan filtrele" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Planlar</SelectItem>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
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
                <SelectValue placeholder="Döngü filtrele" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Döngüler</SelectItem>
                <SelectItem value="MONTHLY">Aylık</SelectItem>
                <SelectItem value="YEARLY">Yıllık</SelectItem>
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
              icon={Building2}
              title="Eşleşen işletme bulunamadı"
              description="Arama veya filtre kriterlerinizi değiştirerek tekrar deneyebilirsiniz."
            />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto border-t md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>İşletme</TableHead>
                    <TableHead>Plan & Döngü</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead>Kullanım</TableHead>
                    <TableHead>Bitiş Tarihi</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                    <TableHead className="text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((tenant) => (
                    <TableRow key={tenant.id}>
                      <TableCell>
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/admin/tenants/${tenant.id}`}
                              className="font-medium hover:underline"
                            >
                              {tenant.name}
                            </Link>
                            {!tenant.isActive ? (
                              <Badge variant="destructive" className="text-[10px]">
                                Kapalı
                              </Badge>
                            ) : null}
                            {tenant.subscription?.callModuleEnabled ? (
                              <Badge
                                variant="outline"
                                className="gap-1 border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                              >
                                <PhoneCall className="h-2.5 w-2.5" />
                                Arama
                              </Badge>
                            ) : null}
                          </div>
                          <span className="text-xs text-muted-foreground">
                            /{tenant.slug} •{" "}
                            {BUSINESS_TYPE_LABELS_TR[tenant.businessType]}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {tenant.subscription ? (
                          <div className="flex flex-col items-start gap-1">
                            <span className="text-sm font-medium">
                              {tenant.subscription.planName}
                            </span>
                            <BillingCycleBadge
                              cycle={tenant.subscription.billingCycle}
                            />
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {tenant.subscription ? (
                          <SubscriptionStatusBadge
                            status={tenant.subscription.status}
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {tenant.counts.users} kullanıcı •{" "}
                        {tenant.counts.customers} müşteri
                        <br />
                        {tenant.counts.appointments} randevu
                      </TableCell>
                      <TableCell className="text-sm tabular-nums">
                        {tenant.subscription
                          ? formatDateShort(tenant.subscription.endsAt)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {tenant.subscription
                          ? formatCurrency(
                              tenant.subscription.priceAmount,
                              tenant.currency
                            )
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/admin/tenants/${tenant.id}`}>
                            <Settings2 className="mr-1.5 h-3.5 w-3.5" />
                            Yönet
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile cards */}
            <div className="divide-y border-t md:hidden">
              {items.map((tenant) => (
                <div key={tenant.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/tenants/${tenant.id}`}
                        className="font-semibold hover:underline"
                      >
                        {tenant.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        /{tenant.slug} •{" "}
                        {BUSINESS_TYPE_LABELS_TR[tenant.businessType]}
                      </p>
                    </div>
                    {tenant.subscription ? (
                      <SubscriptionStatusBadge
                        status={tenant.subscription.status}
                      />
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {!tenant.isActive ? (
                      <Badge variant="destructive" className="text-[10px]">
                        Kapalı
                      </Badge>
                    ) : null}
                    {tenant.subscription ? (
                      <>
                        <Badge variant="outline">
                          {tenant.subscription.planName}
                        </Badge>
                        <BillingCycleBadge
                          cycle={tenant.subscription.billingCycle}
                        />
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(
                            tenant.subscription.priceAmount,
                            tenant.currency
                          )}
                        </span>
                      </>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {tenant.counts.users} kul. • {tenant.counts.customers}{" "}
                      müş. • {tenant.counts.appointments} rand.
                    </span>
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/admin/tenants/${tenant.id}`}>Yönet</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <DataTablePagination
          meta={pagination}
          onPageChange={(next) => setPage(next)}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          itemLabel="işletme"
        />
      </Card>
    </div>
  );
}
