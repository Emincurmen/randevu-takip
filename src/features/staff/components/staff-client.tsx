"use client";

import * as React from "react";
import { toast } from "sonner";
import type { UserRole } from "@prisma/client";
import {
  CalendarCheck2,
  Edit3,
  KeyRound,
  MoreHorizontal,
  Plus,
  Search,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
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
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { ROLE_LABELS_TR, type StaffPermissions } from "@/lib/permissions";
import type { PaginationMeta } from "@/lib/pagination";
import { toggleStaffActiveAction } from "@/lib/actions/staff";
import { formatDateTimeShort, getInitials } from "@/lib/utils";
import { StaffDialog } from "./staff-dialog";
import { PermissionsSheet } from "./permissions-sheet";
import { ResetPasswordDialog } from "./reset-password-dialog";
import { DeleteStaffDialog } from "./delete-staff-dialog";
import type {
  StaffApiResponse,
  StaffListItem,
  StaffPlanLimit,
  StaffServiceOption,
} from "../types";

interface StaffClientProps {
  initialItems: StaffListItem[];
  initialPagination: PaginationMeta;
  initialPlanLimit: StaffPlanLimit;
  services: StaffServiceOption[];
  actorId: string;
  actorRole: UserRole;
  actorPermissions: StaffPermissions;
  specialistLabel: string;
}

const ROLE_BADGE_VARIANT: Record<UserRole, "default" | "secondary" | "outline"> = {
  ADMIN: "default",
  MANAGER: "secondary",
  STAFF: "outline",
};

export function StaffClient({
  initialItems,
  initialPagination,
  initialPlanLimit,
  services,
  actorId,
  actorRole,
  actorPermissions,
  specialistLabel,
}: StaffClientProps) {
  const [items, setItems] = React.useState<StaffListItem[]>(initialItems);
  const [pagination, setPagination] = React.useState<PaginationMeta>(initialPagination);
  const [planLimit, setPlanLimit] = React.useState<StaffPlanLimit>(initialPlanLimit);
  const [loading, setLoading] = React.useState(false);

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [activeFilter, setActiveFilter] = React.useState<string>("all");
  const [bookableFilter, setBookableFilter] = React.useState<string>("all");
  const [page, setPage] = React.useState(initialPagination.page);
  const [limit, setLimit] = React.useState(initialPagination.limit);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingStaff, setEditingStaff] = React.useState<StaffListItem | null>(null);
  const [permStaff, setPermStaff] = React.useState<StaffListItem | null>(null);
  const [permOpen, setPermOpen] = React.useState(false);
  const [pwdStaff, setPwdStaff] = React.useState<StaffListItem | null>(null);
  const [pwdOpen, setPwdOpen] = React.useState(false);
  const [delStaff, setDelStaff] = React.useState<StaffListItem | null>(null);
  const [delOpen, setDelOpen] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const firstRender = React.useRef(true);

  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchStaff = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("page", String(page));
      qs.set("limit", String(limit));
      if (debouncedSearch) qs.set("search", debouncedSearch);
      if (roleFilter !== "all") qs.set("role", roleFilter);
      if (activeFilter !== "all") qs.set("isActive", activeFilter);
      if (bookableFilter !== "all") qs.set("isBookable", bookableFilter);

      const res = await fetch(`/api/staff?${qs.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as StaffApiResponse | { ok: false; error: string };
      if (!res.ok || !data.ok) {
        toast.error("error" in data ? data.error : "Liste yüklenemedi.");
        return;
      }
      setItems(data.items);
      setPagination(data.pagination);
      setPlanLimit(data.planLimit);
    } catch {
      toast.error("Bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, roleFilter, activeFilter, bookableFilter]);

  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    void fetchStaff();
  }, [fetchStaff]);

  const handleToggleActive = async (staff: StaffListItem, nextVal: boolean) => {
    setTogglingId(staff.id);
    try {
      const res = await toggleStaffActiveAction(staff.id, nextVal);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        nextVal
          ? `${staff.fullName} aktifleştirildi.`
          : `${staff.fullName} pasife alındı ve oturumları kapatıldı.`
      );
      void fetchStaff();
    } finally {
      setTogglingId(null);
    }
  };

  const quotaPercent =
    planLimit.maxStaff > 0
      ? Math.min(100, Math.round((planLimit.currentActive / planLimit.maxStaff) * 100))
      : 0;
  const isAtQuota = planLimit.currentActive >= planLimit.maxStaff;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Çalışanlar & Yetkiler
          </h1>
          <p className="text-sm text-muted-foreground">
            Ekip hesapları, hizmet atamaları ve detaylı yetki matrisi için tek
            yönetim merkezi.
          </p>
        </div>
        <Button
          className="min-h-11 sm:min-h-9"
          onClick={() => {
            setEditingStaff(null);
            setFormOpen(true);
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Yeni {specialistLabel} Ekle
        </Button>
      </div>

      {/* Plan quota summary card */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{planLimit.planName} Kullanım Kotası</p>
                {isAtQuota ? (
                  <Badge variant="destructive">Limit Dolu</Badge>
                ) : (
                  <Badge variant="secondary">Uygun</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {planLimit.currentActive} / {planLimit.maxStaff} aktif çalışan hesabı
                kullanılıyor
              </p>
            </div>
          </div>
          <div className="w-full sm:w-56">
            <Progress value={quotaPercent} className="h-2" />
          </div>
        </CardContent>
      </Card>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ad, e-posta veya telefon ara..."
                className="pl-9"
              />
            </div>

            <div className="md:col-span-2">
              <Select
                value={roleFilter}
                onValueChange={(val) => {
                  setRoleFilter(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Rol" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Roller</SelectItem>
                  <SelectItem value="ADMIN">Yönetici</SelectItem>
                  <SelectItem value="MANAGER">Müdür</SelectItem>
                  <SelectItem value="STAFF">Uzman</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-2">
              <Select
                value={activeFilter}
                onValueChange={(val) => {
                  setActiveFilter(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Durum" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tümü (Durum)</SelectItem>
                  <SelectItem value="true">Aktif</SelectItem>
                  <SelectItem value="false">Pasif</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-3">
              <Select
                value={bookableFilter}
                onValueChange={(val) => {
                  setBookableFilter(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Takvim Durumu" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tümü (Takvim)</SelectItem>
                  <SelectItem value="true">Randevu Alabilir</SelectItem>
                  <SelectItem value="false">Sadece Panel</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>

        {items.length === 0 && !loading ? (
          <div className="p-6 pt-0">
            <EmptyState
              icon={Users}
              title="Çalışan bulunamadı"
              description="Arama veya filtre kriterlerinize uygun kayıt yok."
            />
          </div>
        ) : (
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Çalışan</TableHead>
                  <TableHead className="hidden md:table-cell">İletişim</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead className="hidden sm:table-cell">Takvim</TableHead>
                  <TableHead className="hidden lg:table-cell text-center">
                    Hizmet
                  </TableHead>
                  <TableHead className="text-center">Aktif</TableHead>
                  <TableHead className="hidden xl:table-cell">Son Giriş</TableHead>
                  <TableHead className="w-[70px] text-right">İşlem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={loading ? "opacity-60 transition-opacity" : ""}>
                {items.map((staff) => {
                  const isSelf = staff.id === actorId;
                  const managerCannotTouchAdmin =
                    actorRole !== "ADMIN" && staff.role === "ADMIN";

                  return (
                    <TableRow key={staff.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 shrink-0">
                            <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
                              {getInitials(staff.fullName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-medium">
                                {staff.fullName}
                              </span>
                              {isSelf ? (
                                <Badge variant="outline" className="h-4 px-1 text-[10px]">
                                  Siz
                                </Badge>
                              ) : null}
                            </div>
                            <p className="truncate text-xs text-muted-foreground md:hidden">
                              {staff.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <div className="text-sm">{staff.email}</div>
                        <div className="text-xs text-muted-foreground">
                          {staff.phone || "Telefon eklenmedi"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={ROLE_BADGE_VARIANT[staff.role]}>
                            {ROLE_LABELS_TR[staff.role]}
                          </Badge>
                          {staff.overrideCount > 0 ? (
                            <span className="text-[11px] text-primary">
                              {staff.overrideCount} özel yetki
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {staff.isBookable ? (
                          <Badge variant="outline" className="gap-1">
                            <CalendarCheck2 className="h-3 w-3 text-emerald-600" />
                            Açık
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Sadece Panel</Badge>
                        )}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-center tabular-nums">
                        <Badge variant="outline">{staff.serviceCount}</Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Switch
                          checked={staff.isActive}
                          disabled={
                            isSelf || managerCannotTouchAdmin || togglingId === staff.id
                          }
                          onCheckedChange={(checked) =>
                            void handleToggleActive(staff, checked)
                          }
                          aria-label={`${staff.fullName} aktiflik durumu`}
                        />
                      </TableCell>
                      <TableCell className="hidden xl:table-cell text-xs text-muted-foreground tabular-nums">
                        {formatDateTimeShort(staff.lastLoginAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9"
                              aria-label={`${staff.fullName} işlemleri`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem
                              disabled={managerCannotTouchAdmin}
                              onClick={() => {
                                setEditingStaff(staff);
                                setFormOpen(true);
                              }}
                            >
                              <Edit3 className="mr-2 h-4 w-4" />
                              Düzenle
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={managerCannotTouchAdmin}
                              onClick={() => {
                                setPermStaff(staff);
                                setPermOpen(true);
                              }}
                            >
                              <Shield className="mr-2 h-4 w-4" />
                              Yetkiler
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={managerCannotTouchAdmin}
                              onClick={() => {
                                setPwdStaff(staff);
                                setPwdOpen(true);
                              }}
                            >
                              <KeyRound className="mr-2 h-4 w-4" />
                              Şifre Sıfırla
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              disabled={isSelf || managerCannotTouchAdmin}
                              className="text-destructive focus:text-destructive"
                              onClick={() => {
                                setDelStaff(staff);
                                setDelOpen(true);
                              }}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Sil
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <DataTablePagination
          meta={pagination}
          onPageChange={setPage}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          itemLabel="çalışan"
        />
      </Card>

      <StaffDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingStaff={editingStaff}
        services={services}
        actorRole={actorRole}
        actorId={actorId}
        specialistLabel={specialistLabel}
        onSuccess={() => void fetchStaff()}
      />

      <PermissionsSheet
        key={`${permStaff?.id ?? "none"}-${permOpen ? "open" : "closed"}`}
        open={permOpen}
        onOpenChange={setPermOpen}
        staff={permStaff}
        actorId={actorId}
        actorRole={actorRole}
        actorPermissions={actorPermissions}
        onSuccess={() => void fetchStaff()}
      />

      <ResetPasswordDialog
        open={pwdOpen}
        onOpenChange={setPwdOpen}
        staff={pwdStaff}
      />

      <DeleteStaffDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        staff={delStaff}
        onSuccess={() => void fetchStaff()}
      />
    </div>
  );
}
