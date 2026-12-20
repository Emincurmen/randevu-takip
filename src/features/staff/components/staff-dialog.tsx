"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { UserRole } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ROLE_LABELS_TR } from "@/lib/permissions";
import {
  createStaffSchema,
  updateStaffSchema,
  type CreateStaffInput,
  type UpdateStaffInput,
} from "@/lib/schemas/staff";
import { createStaffAction, updateStaffAction } from "@/lib/actions/staff";
import type { StaffListItem, StaffServiceOption } from "../types";

interface StaffDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingStaff: StaffListItem | null;
  services: StaffServiceOption[];
  actorRole: UserRole;
  actorId: string;
  specialistLabel: string;
  onSuccess: () => void;
}

export function StaffDialog({
  open,
  onOpenChange,
  editingStaff,
  services,
  actorRole,
  actorId,
  specialistLabel,
  onSuccess,
}: StaffDialogProps) {
  const isEditing = Boolean(editingStaff);
  const isSelf = editingStaff?.id === actorId;
  const [isPending, startTransition] = React.useTransition();

  const createForm = useForm<CreateStaffInput>({
    resolver: zodResolver(createStaffSchema) as never,
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      role: "STAFF",
      password: "",
      isBookable: true,
      serviceIds: [],
    },
  });

  const editForm = useForm<UpdateStaffInput>({
    resolver: zodResolver(updateStaffSchema) as never,
    defaultValues: {
      id: "",
      fullName: "",
      email: "",
      phone: "",
      role: "STAFF",
      isBookable: true,
      isActive: true,
      serviceIds: [],
    },
  });

  React.useEffect(() => {
    if (!open) return;
    if (editingStaff) {
      editForm.reset({
        id: editingStaff.id,
        fullName: editingStaff.fullName,
        email: editingStaff.email,
        phone: editingStaff.phone,
        role: editingStaff.role,
        isBookable: editingStaff.isBookable,
        isActive: editingStaff.isActive,
        serviceIds: editingStaff.serviceIds,
      });
    } else {
      createForm.reset({
        fullName: "",
        email: "",
        phone: "",
        role: "STAFF",
        password: "",
        isBookable: true,
        serviceIds: [],
      });
    }
  }, [open, editingStaff, createForm, editForm]);

  const roleOptions: UserRole[] =
    actorRole === "ADMIN" ? ["ADMIN", "MANAGER", "STAFF"] : ["MANAGER", "STAFF"];

  const watchedServiceIds = isEditing
    ? editForm.watch("serviceIds")
    : createForm.watch("serviceIds");

  const toggleService = (serviceId: string) => {
    const current = watchedServiceIds ?? [];
    const next = current.includes(serviceId)
      ? current.filter((id) => id !== serviceId)
      : [...current, serviceId];
    if (isEditing) {
      editForm.setValue("serviceIds", next, { shouldDirty: true });
    } else {
      createForm.setValue("serviceIds", next, { shouldDirty: true });
    }
  };

  const handleSubmit = isEditing
    ? editForm.handleSubmit((values) => {
        startTransition(async () => {
          const res = await updateStaffAction(values);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(`${specialistLabel} bilgileri güncellendi.`);
          onOpenChange(false);
          onSuccess();
        });
      })
    : createForm.handleSubmit((values) => {
        startTransition(async () => {
          const res = await createStaffAction(values);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(`Yeni ${specialistLabel.toLocaleLowerCase("tr-TR")} eklendi.`);
          onOpenChange(false);
          onSuccess();
        });
      });

  const errors = isEditing ? editForm.formState.errors : createForm.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? `${specialistLabel} Düzenle` : `Yeni ${specialistLabel} Ekle`}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Hesap bilgilerini, rolünü ve verebileceği hizmetleri güncelleyin."
              : "Yeni kullanıcı oluşturun ve takvimde randevu alabilmesi için hizmetlerini atayın."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="staff-fullName">Ad Soyad</Label>
              <Input
                id="staff-fullName"
                placeholder="Örn. Selin Yılmaz"
                {...(isEditing
                  ? editForm.register("fullName")
                  : createForm.register("fullName"))}
              />
              {errors.fullName?.message ? (
                <p className="text-xs text-destructive">{errors.fullName.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-email">E-posta</Label>
              <Input
                id="staff-email"
                type="email"
                placeholder="ornek@isletme.com"
                {...(isEditing
                  ? editForm.register("email")
                  : createForm.register("email"))}
              />
              {errors.email?.message ? (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-phone">Telefon</Label>
              <Input
                id="staff-phone"
                placeholder="05XX XXX XX XX"
                {...(isEditing
                  ? editForm.register("phone")
                  : createForm.register("phone"))}
              />
              {errors.phone?.message ? (
                <p className="text-xs text-destructive">{errors.phone.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-role">Rol</Label>
              <Select
                value={isEditing ? editForm.watch("role") : createForm.watch("role")}
                onValueChange={(val) => {
                  const r = val as UserRole;
                  if (isEditing) {
                    editForm.setValue("role", r, { shouldDirty: true });
                  } else {
                    createForm.setValue("role", r, { shouldDirty: true });
                  }
                }}
                disabled={isSelf}
              >
                <SelectTrigger id="staff-role" className="w-full">
                  <SelectValue placeholder="Rol seçin" />
                </SelectTrigger>
                <SelectContent>
                  {roleOptions.map((role) => (
                    <SelectItem key={role} value={role}>
                      {ROLE_LABELS_TR[role]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isSelf ? (
                <p className="text-xs text-muted-foreground">
                  Kendi rolünüzü buradan değiştiremezsiniz.
                </p>
              ) : null}
            </div>

            {!isEditing ? (
              <div className="space-y-1.5">
                <Label htmlFor="staff-password">Geçici Şifre</Label>
                <Input
                  id="staff-password"
                  type="password"
                  placeholder="En az 8 karakter"
                  {...createForm.register("password")}
                />
                {createForm.formState.errors.password?.message ? (
                  <p className="text-xs text-destructive">
                    {createForm.formState.errors.password.message}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
                <div>
                  <Label htmlFor="staff-active" className="text-sm font-medium">
                    Hesap Aktif
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Kapatılırsa oturumları sonlandırılır.
                  </p>
                </div>
                <Switch
                  id="staff-active"
                  checked={editForm.watch("isActive")}
                  disabled={isSelf}
                  onCheckedChange={(checked) =>
                    editForm.setValue("isActive", checked, { shouldDirty: true })
                  }
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
            <div>
              <Label htmlFor="staff-bookable" className="text-sm font-medium">
                Takvimde randevu alabilir
              </Label>
              <p className="text-xs text-muted-foreground">
                Kapalıysa yalnızca panel kullanıcısı olur, takvimde görünmez.
              </p>
            </div>
            <Switch
              id="staff-bookable"
              checked={
                isEditing
                  ? editForm.watch("isBookable")
                  : createForm.watch("isBookable")
              }
              onCheckedChange={(checked) => {
                if (isEditing) {
                  editForm.setValue("isBookable", checked, { shouldDirty: true });
                } else {
                  createForm.setValue("isBookable", checked, { shouldDirty: true });
                }
              }}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Atanan Hizmetler ({watchedServiceIds?.length ?? 0})</Label>
              {services.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    const allIds = services.map((s) => s.id);
                    const next =
                      watchedServiceIds?.length === allIds.length ? [] : allIds;
                    if (isEditing) {
                      editForm.setValue("serviceIds", next, { shouldDirty: true });
                    } else {
                      createForm.setValue("serviceIds", next, { shouldDirty: true });
                    }
                  }}
                >
                  {watchedServiceIds?.length === services.length
                    ? "Tümünü Kaldır"
                    : "Tümünü Seç"}
                </Button>
              ) : null}
            </div>
            {services.length === 0 ? (
              <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                Henüz tanımlı hizmet yok. Hizmetler sayfasından ekleyebilirsiniz.
              </div>
            ) : (
              <ScrollArea className="h-40 rounded-lg border p-2">
                <div className="space-y-1.5">
                  {services.map((svc) => {
                    const checked = (watchedServiceIds ?? []).includes(svc.id);
                    return (
                      <label
                        key={svc.id}
                        className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/60"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleService(svc.id)}
                        />
                        <span className="flex-1 text-sm leading-none">
                          {svc.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {svc.category}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Vazgeç
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {isEditing ? "Değişiklikleri Kaydet" : "Çalışan Oluştur"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
