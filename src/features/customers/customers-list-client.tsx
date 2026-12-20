"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Copy,
  Eye,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { buildWhatsappUrl } from "@/lib/phone";
import { deleteCustomer, toggleCustomerArchive } from "@/lib/actions/customers";
import type { PaginationMeta } from "@/lib/pagination";
import {
  cn,
  formatCurrency,
  formatDateShort,
  getInitials,
} from "@/lib/utils";
import { ChurnBadge } from "./churn-badge";
import { CustomerFormDialog } from "./customer-form-dialog";
import type { CustomerListItem, CustomersPermissions } from "./types";

interface CustomersListClientProps {
  initialItems: CustomerListItem[];
  initialPagination: PaginationMeta;
  initialTags: string[];
  initialFilters: {
    search: string;
    churn: string;
    archived: string;
    tag: string;
    sortBy: string;
    sortDir: "asc" | "desc";
  };
  currency: string;
  customerLabel: string;
  customerPluralLabel: string;
  permissions: CustomersPermissions;
}

const CHURN_CHIPS = [
  { value: "all", label: "Tümü" },
  { value: "loyal", label: "Sadık" },
  { value: "normal", label: "Normal" },
  { value: "at_risk", label: "Risk Altında" },
  { value: "lost", label: "Kayıp" },
];

export function CustomersListClient({
  initialItems,
  initialPagination,
  initialTags,
  initialFilters,
  currency,
  customerLabel,
  customerPluralLabel,
  permissions,
}: CustomersListClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<CustomerListItem[]>(initialItems);
  const [pagination, setPagination] = useState<PaginationMeta>(initialPagination);
  const [availableTags, setAvailableTags] = useState<string[]>(initialTags);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, startTransition] = useTransition();

  const [searchInput, setSearchInput] = useState(initialFilters.search);
  const [search, setSearch] = useState(initialFilters.search);
  const [churn, setChurn] = useState(initialFilters.churn);
  const [archived, setArchived] = useState(initialFilters.archived);
  const [tag, setTag] = useState(initialFilters.tag);
  const [sortKey, setSortKey] = useState(
    `${initialFilters.sortBy}:${initialFilters.sortDir}`
  );
  const [page, setPage] = useState(initialPagination.page);
  const [limit, setLimit] = useState(initialPagination.limit);

  const [createOpen, setCreateOpen] = useState(
    () => searchParams.get("new") === "1" && permissions.canManage
  );
  const [editTarget, setEditTarget] = useState<CustomerListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerListItem | null>(null);

  const firstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchList = useCallback(
    async (opts?: {
      page?: number;
      limit?: number;
      search?: string;
      churn?: string;
      archived?: string;
      tag?: string;
      sortKey?: string;
      syncUrl?: boolean;
    }) => {
      const nextPage = opts?.page ?? page;
      const nextLimit = opts?.limit ?? limit;
      const nextSearch = opts?.search ?? search;
      const nextChurn = opts?.churn ?? churn;
      const nextArchived = opts?.archived ?? archived;
      const nextTag = opts?.tag ?? tag;
      const nextSortKey = opts?.sortKey ?? sortKey;
      const [sortBy, sortDir] = nextSortKey.split(":");

      const params = new URLSearchParams();
      params.set("page", String(nextPage));
      params.set("limit", String(nextLimit));
      if (nextSearch) params.set("search", nextSearch);
      if (nextChurn !== "all") params.set("churn", nextChurn);
      if (nextArchived !== "false") params.set("archived", nextArchived);
      if (nextTag && nextTag !== "all") params.set("tag", nextTag);
      params.set("sortBy", sortBy || "createdAt");
      params.set("sortDir", sortDir === "asc" ? "asc" : "desc");

      if (opts?.syncUrl !== false) {
        const urlParams = new URLSearchParams(params.toString());
        if (nextPage === 1) urlParams.delete("page");
        if (nextLimit === 20) urlParams.delete("limit");
        if (nextSortKey === "createdAt:desc") {
          urlParams.delete("sortBy");
          urlParams.delete("sortDir");
        }
        const qs = urlParams.toString();
        router.replace(qs ? `/customers?${qs}` : "/customers", { scroll: false });
      }

      setIsLoading(true);
      try {
        const res = await fetch(`/api/customers?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok: boolean;
          items?: CustomerListItem[];
          pagination?: PaginationMeta;
          availableTags?: string[];
          error?: string;
        };
        if (!res.ok || !data.ok || !data.items || !data.pagination) {
          toast.error(data.error ?? "Liste yenilenemedi.");
          return;
        }
        setItems(data.items);
        setPagination(data.pagination);
        if (data.availableTags) setAvailableTags(data.availableTags);
      } catch {
        toast.error("Bağlantı hatası nedeniyle liste yüklenemedi.");
      } finally {
        setIsLoading(false);
      }
    },
    [page, limit, search, churn, archived, tag, sortKey, router]
  );

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    void fetchList();
  }, [page, limit, search, churn, archived, tag, sortKey, fetchList]);

  function handleCopyPhone(phone: string) {
    navigator.clipboard
      .writeText(phone)
      .then(() => toast.success("Telefon numarası kopyalandı."))
      .catch(() => toast.error("Kopyalanamadı."));
  }

  function handleArchiveToggle(item: CustomerListItem) {
    startTransition(async () => {
      const res = await toggleCustomerArchive(item.id, !item.isArchived);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.isArchived
          ? `${item.fullName} arşivlendi.`
          : `${item.fullName} geri yüklendi.`
      );
      void fetchList({ syncUrl: false });
    });
  }

  function handleDeleteConfirm() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const res = await deleteCustomer(target.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${target.fullName} kalıcı olarak silindi.`);
      setDeleteTarget(null);
      void fetchList({ syncUrl: false });
    });
  }

  const aiBarColor = (score: number) =>
    score >= 75
      ? "[&>[data-slot=progress-indicator]]:bg-emerald-500"
      : score >= 45
      ? "[&>[data-slot=progress-indicator]]:bg-sky-500"
      : "[&>[data-slot=progress-indicator]]:bg-amber-500";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {customerPluralLabel}
          </h1>
          <p className="text-sm text-muted-foreground">
            {pagination.total} kayıt · Ziyaret geçmişi, kayıp riski ve yapay zeka
            profil doluluk durumu
          </p>
        </div>
        {permissions.canManage ? (
          <Button
            onClick={() => setCreateOpen(true)}
            className="h-11 gap-2 self-start sm:h-9 sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            Yeni {customerLabel}
          </Button>
        ) : null}
      </div>

      {/* Filters & Toolbar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Ad soyad, ${
                permissions.canViewPhone ? "telefon, " : ""
              }e-posta veya etiket ara...`}
              className="h-11 pl-9 sm:h-9"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Select
              value={tag}
              onValueChange={(v) => {
                setTag(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-11 w-full sm:h-9 sm:w-[155px]">
                <SelectValue placeholder="Etiket" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Etiketler</SelectItem>
                {availableTags.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={archived}
              onValueChange={(v) => {
                setArchived(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-11 w-full sm:h-9 sm:w-[140px]">
                <SelectValue placeholder="Durum" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="false">Aktif</SelectItem>
                <SelectItem value="true">Arşivde</SelectItem>
                <SelectItem value="all">Tümü</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={sortKey}
              onValueChange={(v) => {
                setSortKey(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="col-span-2 h-11 w-full sm:h-9 sm:w-[185px]">
                <SelectValue placeholder="Sıralama" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="createdAt:desc">En Yeni Eklenen</SelectItem>
                <SelectItem value="lastVisitAt:desc">Son Ziyaret (Yeni)</SelectItem>
                <SelectItem value="lastVisitAt:asc">Son Ziyaret (Eski)</SelectItem>
                <SelectItem value="totalSpent:desc">Harcama (Yüksek)</SelectItem>
                <SelectItem value="visitCount:desc">Ziyaret (Yüksek)</SelectItem>
                <SelectItem value="fullName:asc">Ada Göre (A–Z)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CHURN_CHIPS.map((chip) => {
            const active = churn === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setChurn(chip.value);
                  setPage(1);
                }}
                className={cn(
                  "min-h-9 rounded-full border px-3 text-xs font-medium transition-colors sm:min-h-7",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Content */}
      <Card className="gap-0 py-0 overflow-hidden">
        {items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title={`Eşleşen ${customerLabel.toLocaleLowerCase("tr-TR")} bulunamadı`}
              description="Arama filtresini değiştirebilir veya yeni bir kayıt ekleyebilirsiniz."
              action={
                permissions.canManage ? (
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    Yeni {customerLabel}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div
              className={cn(
                "divide-y md:hidden",
                isLoading && "opacity-60 transition-opacity"
              )}
            >
              {items.map((item) => (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/customers/${item.id}`}
                      className="flex min-w-0 items-center gap-3"
                    >
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                          {getInitials(item.fullName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-medium text-foreground">
                            {item.fullName}
                          </span>
                          {item.hasAllergy || item.hasWarningNote ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          {!permissions.canViewPhone ? (
                            <Lock className="h-3 w-3" />
                          ) : null}
                          <span className="tabular-nums">{item.phoneDisplay}</span>
                        </div>
                      </div>
                    </Link>

                    <ChurnBadge risk={item.churnRisk} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                    <div>
                      <div className="text-muted-foreground">Ziyaret</div>
                      <div className="font-semibold tabular-nums">
                        {item.visitCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Harcama</div>
                      <div className="font-semibold tabular-nums">
                        {formatCurrency(item.totalSpent, currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">AI Skor</div>
                      <div className="font-semibold tabular-nums">
                        %{item.aiScore}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {item.tags.slice(0, 2).map((t) => (
                        <Badge
                          key={t}
                          variant="secondary"
                          className="text-[11px] font-normal"
                        >
                          {t}
                        </Badge>
                      ))}
                      {item.tags.length > 2 ? (
                        <Badge variant="outline" className="text-[11px] font-normal">
                          +{item.tags.length - 2}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1">
                      {item.phoneWhatsapp ? (
                        <Button
                          variant="outline"
                          size="icon-sm"
                          asChild
                          className="h-10 w-10 sm:h-8 sm:w-8"
                        >
                          <a
                            href={buildWhatsappUrl(
                              item.phoneWhatsapp,
                              `Merhaba ${item.fullName}, `
                            )}
                            target="_blank"
                            rel="noreferrer"
                            aria-label="WhatsApp"
                          >
                            <MessageCircle className="h-4 w-4 text-emerald-600" />
                          </a>
                        </Button>
                      ) : null}
                      <Button variant="outline" size="sm" asChild className="h-10 sm:h-8">
                        <Link href={`/customers/${item.id}`}>Profili Gör</Link>
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div
              className={cn(
                "hidden md:block overflow-x-auto",
                isLoading && "opacity-60 transition-opacity"
              )}
            >
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-[220px]">{customerLabel}</TableHead>
                    <TableHead className="min-w-[170px]">Telefon</TableHead>
                    <TableHead className="text-right">Ziyaret</TableHead>
                    <TableHead className="text-right">Toplam Harcama</TableHead>
                    <TableHead>Son Ziyaret</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="min-w-[120px]">AI Profil</TableHead>
                    <TableHead className="w-[60px] text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Link
                          href={`/customers/${item.id}`}
                          className="flex items-center gap-3 group"
                        >
                          <Avatar className="h-9 w-9 shrink-0">
                            <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                              {getInitials(item.fullName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-medium text-foreground group-hover:text-primary transition-colors">
                                {item.fullName}
                              </span>
                              {item.isArchived ? (
                                <Badge variant="outline" className="text-[10px]">
                                  Arşiv
                                </Badge>
                              ) : null}
                              {item.hasAllergy || item.hasWarningNote ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    Alerji veya sabitlenmiş uyarı notu mevcut
                                  </TooltipContent>
                                </Tooltip>
                              ) : null}
                            </div>
                            {item.tags.length > 0 ? (
                              <div className="mt-0.5 flex flex-wrap gap-1">
                                {item.tags.slice(0, 2).map((t) => (
                                  <Badge
                                    key={t}
                                    variant="secondary"
                                    className="h-4 px-1.5 text-[10px] font-normal"
                                  >
                                    {t}
                                  </Badge>
                                ))}
                                {item.tags.length > 2 ? (
                                  <span className="text-[10px] text-muted-foreground">
                                    +{item.tags.length - 2}
                                  </span>
                                ) : null}
                              </div>
                            ) : item.email ? (
                              <div className="truncate text-xs text-muted-foreground">
                                {item.email}
                              </div>
                            ) : null}
                          </div>
                        </Link>
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          {!permissions.canViewPhone ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums text-xs">
                                  <Lock className="h-3 w-3" />
                                  {item.phoneDisplay}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                Telefon numarasını görüntüleme yetkiniz yok
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <>
                              <span className="tabular-nums text-sm">
                                {item.phoneDisplay}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyPhone(item.phoneDisplay)}
                                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                aria-label="Numarayı kopyala"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              {item.phoneWhatsapp ? (
                                <a
                                  href={buildWhatsappUrl(
                                    item.phoneWhatsapp,
                                    `Merhaba ${item.fullName}, `
                                  )}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded p-1 text-emerald-600 hover:bg-emerald-500/10"
                                  aria-label="WhatsApp mesajı"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                </a>
                              ) : null}
                            </>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-right tabular-nums font-medium">
                        {item.visitCount}
                      </TableCell>

                      <TableCell className="text-right tabular-nums font-medium">
                        {formatCurrency(item.totalSpent, currency)}
                      </TableCell>

                      <TableCell>
                        {item.lastVisitAt ? (
                          <div className="text-sm tabular-nums">
                            <div>{formatDateShort(item.lastVisitAt)}</div>
                            {item.daysSinceLastVisit !== null ? (
                              <div className="text-xs text-muted-foreground">
                                {item.daysSinceLastVisit === 0
                                  ? "Bugün"
                                  : `${item.daysSinceLastVisit} gün önce`}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Ziyaret yok
                          </span>
                        )}
                      </TableCell>

                      <TableCell>
                        <ChurnBadge risk={item.churnRisk} />
                      </TableCell>

                      <TableCell>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="space-y-1 cursor-default">
                              <div className="flex items-center justify-between text-xs">
                                <span className="inline-flex items-center gap-1 text-muted-foreground">
                                  <Sparkles className="h-3 w-3 text-primary" />
                                  Hazırlık
                                </span>
                                <span className="font-medium tabular-nums">
                                  %{item.aiScore}
                                </span>
                              </div>
                              <Progress
                                value={item.aiScore}
                                className={cn("h-1.5", aiBarColor(item.aiScore))}
                              />
                            </div>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            {item.aiMissingChecks.length === 0 ? (
                              <span>AI profili tamamen dolu!</span>
                            ) : (
                              <div className="space-y-1 text-xs">
                                <div className="font-medium">Eksik alanlar:</div>
                                <ul className="list-disc pl-3.5 space-y-0.5">
                                  {item.aiMissingChecks.slice(0, 4).map((m) => (
                                    <li key={m}>{m}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </TooltipContent>
                        </Tooltip>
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
                            <DropdownMenuItem asChild>
                              <Link href={`/customers/${item.id}`}>
                                <Eye className="mr-2 h-4 w-4" />
                                Profili Gör
                              </Link>
                            </DropdownMenuItem>
                            {permissions.canManage ? (
                              <>
                                <DropdownMenuItem
                                  onClick={() => setEditTarget(item)}
                                >
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Düzenle
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={isMutating}
                                  onClick={() => handleArchiveToggle(item)}
                                >
                                  {item.isArchived ? (
                                    <>
                                      <ArchiveRestore className="mr-2 h-4 w-4" />
                                      Geri Al
                                    </>
                                  ) : (
                                    <>
                                      <Archive className="mr-2 h-4 w-4" />
                                      Arşivle
                                    </>
                                  )}
                                </DropdownMenuItem>
                              </>
                            ) : null}
                            {permissions.canDelete ? (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => setDeleteTarget(item)}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Kalıcı Sil
                                </DropdownMenuItem>
                              </>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <DataTablePagination
              meta={pagination}
              itemLabel={customerLabel.toLocaleLowerCase("tr-TR")}
              onPageChange={(next) => setPage(next)}
              onLimitChange={(next) => {
                setLimit(next);
                setPage(1);
              }}
            />
          </>
        )}
      </Card>

      {/* Create Dialog */}
      <CustomerFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        customerLabel={customerLabel}
        mode="create"
        onSuccess={() => {
          void fetchList({ page: 1, syncUrl: false });
        }}
      />

      {/* Edit Dialog */}
      <CustomerFormDialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        customerLabel={customerLabel}
        mode="edit"
        initialValues={
          editTarget
            ? {
                id: editTarget.id,
                fullName: editTarget.fullName,
                phone: editTarget.phoneEditable ?? "",
                email: editTarget.email,
                birthDate: editTarget.birthDate ?? "",
                gender: editTarget.gender,
                tags: editTarget.tags,
              }
            : undefined
        }
        onSuccess={() => {
          setEditTarget(null);
          void fetchList({ syncUrl: false });
        }}
      />

      {/* Permanent Delete Dialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kalıcı olarak silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{deleteTarget?.fullName}</strong> kaydı ve ilişkili tüm
              randevu/not/işlem geçmişi kalıcı olarak silinecektir. Bu işlem geri
              alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isMutating}>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={isMutating}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isMutating ? "Siliniyor..." : "Evet, Kalıcı Sil"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
