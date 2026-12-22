"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { DataTableShell } from "@/components/ui-kit/data-table-shell";
import { PageHeader } from "@/components/ui-kit/page-header";
import { deleteService, toggleServiceActive } from "@/lib/actions/services";
import type { PaginationMeta } from "@/lib/pagination";
import { cn, formatCurrency } from "@/lib/utils";
import { ServiceFormDialog } from "./service-form-dialog";
import type { ServiceListItem, ServiceSpecialistSummary } from "./types";

interface ServicesListClientProps {
  initialItems: ServiceListItem[];
  initialPagination: PaginationMeta;
  initialCategories: string[];
  specialists: ServiceSpecialistSummary[];
  initialFilters: {
    search: string;
    category: string;
    isActive: string;
    sortBy: string;
    sortDir: "asc" | "desc";
  };
  currency: string;
  serviceLabel: string;
  servicePluralLabel: string;
  specialistLabel: string;
}

export function ServicesListClient({
  initialItems,
  initialPagination,
  initialCategories,
  specialists,
  initialFilters,
  currency,
  serviceLabel,
  servicePluralLabel,
  specialistLabel,
}: ServicesListClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<ServiceListItem[]>(initialItems);
  const [pagination, setPagination] = useState<PaginationMeta>(initialPagination);
  const [categories, setCategories] = useState<string[]>(initialCategories);
  const [availableSpecialists, setAvailableSpecialists] =
    useState<ServiceSpecialistSummary[]>(specialists);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, startTransition] = useTransition();

  const [searchInput, setSearchInput] = useState(initialFilters.search);
  const [search, setSearch] = useState(initialFilters.search);
  const [category, setCategory] = useState(initialFilters.category);
  const [isActiveFilter, setIsActiveFilter] = useState(initialFilters.isActive);
  const [sortKey, setSortKey] = useState(
    `${initialFilters.sortBy}:${initialFilters.sortDir}`
  );
  const [page, setPage] = useState(initialPagination.page);
  const [limit, setLimit] = useState(initialPagination.limit);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ServiceListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServiceListItem | null>(null);

  const firstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchList = useCallback(
    async (opts?: { page?: number; syncUrl?: boolean }) => {
      const nextPage = opts?.page ?? page;
      const [sortBy, sortDir] = sortKey.split(":");
      const params = new URLSearchParams();
      params.set("page", String(nextPage));
      params.set("limit", String(limit));
      if (search) params.set("search", search);
      if (category && category !== "all") params.set("category", category);
      if (isActiveFilter !== "all") params.set("isActive", isActiveFilter);
      params.set("sortBy", sortBy || "sortOrder");
      params.set("sortDir", sortDir === "desc" ? "desc" : "asc");

      if (opts?.syncUrl !== false) {
        const urlParams = new URLSearchParams(params.toString());
        if (nextPage === 1) urlParams.delete("page");
        if (limit === 20) urlParams.delete("limit");
        if (sortKey === "sortOrder:asc") {
          urlParams.delete("sortBy");
          urlParams.delete("sortDir");
        }
        const qs = urlParams.toString();
        router.replace(qs ? `/services?${qs}` : "/services", { scroll: false });
      }

      setIsLoading(true);
      try {
        const res = await fetch(`/api/services?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok: boolean;
          items?: ServiceListItem[];
          pagination?: PaginationMeta;
          categories?: string[];
          specialists?: ServiceSpecialistSummary[];
          error?: string;
        };
        if (!res.ok || !data.ok || !data.items || !data.pagination) {
          toast.error(data.error ?? "Liste yenilenemedi.");
          return;
        }
        setItems(data.items);
        setPagination(data.pagination);
        if (data.categories) setCategories(data.categories);
        if (data.specialists) setAvailableSpecialists(data.specialists);
      } catch {
        toast.error("Hizmetler yüklenirken hata oluştu.");
      } finally {
        setIsLoading(false);
      }
    },
    [page, limit, search, category, isActiveFilter, sortKey, router]
  );

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    void fetchList();
  }, [page, limit, search, category, isActiveFilter, sortKey, fetchList]);

  function handleToggleActive(item: ServiceListItem, checked: boolean) {
    const previous = item.isActive;
    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, isActive: checked } : row
      )
    );
    startTransition(async () => {
      const res = await toggleServiceActive(item.id, checked);
      if (!res.ok) {
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, isActive: previous } : row
          )
        );
        toast.error(res.error);
        return;
      }
      toast.success(
        checked ? `${item.name} aktifleştirildi.` : `${item.name} pasife alındı.`
      );
    });
  }

  function handleDeleteConfirm() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const res = await deleteService(target.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${target.name} silindi.`);
      setDeleteTarget(null);
      void fetchList({ syncUrl: false });
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={servicePluralLabel}
        description={`${pagination.total} kayıt · Fiyat, süre ve ${specialistLabel.toLocaleLowerCase("tr-TR")} atamaları`}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditTarget(null);
              setDialogOpen(true);
            }}
            className="h-9 gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Yeni {serviceLabel}
          </Button>
        }
      />

      {/* Unified Toolbar & Table Shell */}
      <DataTableShell
        toolbar={
          <div className="flex w-full flex-col gap-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={`${serviceLabel} adı, kategori veya açıklama ara...`}
                  className="h-9 pl-9"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <Select
                  value={category}
                  onValueChange={(v) => {
                    setCategory(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-full sm:w-[165px]">
                    <SelectValue placeholder="Kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tüm Kategoriler</SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={isActiveFilter}
                  onValueChange={(v) => {
                    setIsActiveFilter(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-full sm:w-[135px]">
                    <SelectValue placeholder="Durum" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tümü</SelectItem>
                    <SelectItem value="true">Aktif</SelectItem>
                    <SelectItem value="false">Pasif</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={sortKey}
                  onValueChange={(v) => {
                    setSortKey(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="col-span-2 h-9 w-full sm:w-[175px]">
                    <SelectValue placeholder="Sıralama" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sortOrder:asc">Varsayılan Sıra</SelectItem>
                    <SelectItem value="name:asc">Ada Göre (A–Z)</SelectItem>
                    <SelectItem value="price:asc">Fiyat (Artan)</SelectItem>
                    <SelectItem value="price:desc">Fiyat (Azalan)</SelectItem>
                    <SelectItem value="durationMinutes:asc">Süre (Kısa)</SelectItem>
                    <SelectItem value="durationMinutes:desc">Süre (Uzun)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {categories.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCategory("all");
                    setPage(1);
                  }}
                  className={cn(
                    "h-7 rounded-md border px-2.5 text-xs font-medium transition-colors",
                    category === "all"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  Tümü
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setPage(1);
                    }}
                    className={cn(
                      "h-7 rounded-md border px-2.5 text-xs font-medium transition-colors",
                      category === cat
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        }
        footer={
          items.length > 0 ? (
            <DataTablePagination
              meta={pagination}
              itemLabel={serviceLabel.toLocaleLowerCase("tr-TR")}
              onPageChange={(next) => setPage(next)}
              onLimitChange={(next) => {
                setLimit(next);
                setPage(1);
              }}
            />
          ) : undefined
        }
      >
        {items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Sparkles}
              title={`Eşleşen ${serviceLabel.toLocaleLowerCase("tr-TR")} bulunamadı`}
              description="Yeni bir hizmet ekleyerek randevu takviminde kullanıma açabilirsiniz."
              action={
                <Button
                  onClick={() => {
                    setEditTarget(null);
                    setDialogOpen(true);
                  }}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Yeni {serviceLabel}
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className={cn("divide-y md:hidden", isLoading && "opacity-60")}>
              {items.map((item) => (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.colorTag }}
                        />
                        <span className="font-medium text-foreground truncate">
                          {item.name}
                        </span>
                      </div>
                      <Badge variant="secondary" className="text-[11px] font-normal">
                        {item.category}
                      </Badge>
                    </div>
                    <Switch
                      checked={item.isActive}
                      disabled={isMutating}
                      onCheckedChange={(v) => handleToggleActive(item, v)}
                    />
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {item.durationMinutes} dk
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(item.price, currency)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {item.specialists.length === 0 ? (
                      <Badge variant="outline" className="text-[11px] font-normal">
                        Tüm Personel
                      </Badge>
                    ) : (
                      item.specialists.map((sp) => (
                        <Badge
                          key={sp.id}
                          variant="outline"
                          className="text-[11px] font-normal"
                        >
                          {sp.fullName}
                        </Badge>
                      ))
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9"
                      onClick={() => {
                        setEditTarget(item);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="mr-1.5 h-3.5 w-3.5" />
                      Düzenle
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div
              className={cn(
                "hidden md:block overflow-x-auto",
                isLoading && "opacity-60"
              )}
            >
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-[220px]">{serviceLabel}</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead className="text-right">Süre</TableHead>
                    <TableHead className="text-right">Fiyat</TableHead>
                    <TableHead className="min-w-[200px]">
                      Atanmış {specialistLabel}lar
                    </TableHead>
                    <TableHead>Aktif</TableHead>
                    <TableHead className="w-[60px] text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow
                      key={item.id}
                      className={cn(!item.isActive && "opacity-65")}
                    >
                      <TableCell>
                        <div className="flex items-start gap-2.5">
                          <span
                            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.colorTag }}
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-foreground">
                              {item.name}
                            </div>
                            {item.description ? (
                              <div className="truncate max-w-xs text-xs text-muted-foreground">
                                {item.description}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <Badge variant="secondary" className="font-normal">
                          {item.category}
                        </Badge>
                      </TableCell>

                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {item.durationMinutes} dk
                      </TableCell>

                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(item.price, currency)}
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {item.specialists.length === 0 ? (
                            <Badge variant="outline" className="font-normal">
                              Tüm Personel
                            </Badge>
                          ) : (
                            <>
                              {item.specialists.slice(0, 3).map((sp) => (
                                <Badge
                                  key={sp.id}
                                  variant="outline"
                                  className="font-normal"
                                >
                                  {sp.fullName}
                                </Badge>
                              ))}
                              {item.specialists.length > 3 ? (
                                <Badge variant="secondary" className="font-normal">
                                  +{item.specialists.length - 3}
                                </Badge>
                              ) : null}
                            </>
                          )}
                        </div>
                      </TableCell>

                      <TableCell>
                        <Switch
                          checked={item.isActive}
                          disabled={isMutating}
                          onCheckedChange={(v) => handleToggleActive(item, v)}
                          aria-label={`${item.name} aktif durumu`}
                        />
                      </TableCell>

                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="İşlemler"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => {
                                setEditTarget(item);
                                setDialogOpen(true);
                              }}
                            >
                              <Pencil className="mr-2 h-4 w-4" />
                              Düzenle
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Sil
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

          </>
        )}
      </DataTableShell>

      {/* Form Dialog */}
      <ServiceFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        serviceLabel={serviceLabel}
        specialistLabel={specialistLabel}
        categories={categories}
        specialists={availableSpecialists}
        initialService={editTarget}
        onSuccess={() => {
          void fetchList({ syncUrl: false });
        }}
      />

      {/* Safe Delete Dialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteTarget?.name} silinsin mi?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Geçmiş randevu ve işlem kayıtları hizmet adı/fiyat bilgisini kendi
              içinde sakladığı için geçmiş raporlarınız etkilenmez. Hizmeti
              geçici olarak kapatmak isterseniz silmek yerine pasife
              alabilirsiniz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isMutating}>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={isMutating}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isMutating ? "Siliniyor..." : "Evet, Sil"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
