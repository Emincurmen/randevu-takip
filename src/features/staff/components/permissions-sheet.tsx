"use client";

import * as React from "react";
import { toast } from "sonner";
import { Loader2, RotateCcw, Shield, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_GROUPS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS_TR,
  type PermissionKey,
  type StaffPermissions,
} from "@/lib/permissions";
import {
  resetStaffPermissionsAction,
  updateStaffPermissionsAction,
} from "@/lib/actions/staff";
import type { StaffListItem } from "../types";

interface PermissionsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: StaffListItem | null;
  actorId: string;
  actorRole: "ADMIN" | "MANAGER" | "STAFF";
  actorPermissions: StaffPermissions;
  onSuccess: () => void;
}

export function PermissionsSheet({
  open,
  onOpenChange,
  staff,
  actorId,
  actorRole,
  actorPermissions,
  onSuccess,
}: PermissionsSheetProps) {
  const [draft, setDraft] = React.useState<StaffPermissions | null>(() =>
    staff ? { ...staff.permissions } : null
  );
  const [isPending, startTransition] = React.useTransition();

  if (!staff || !draft) return null;

  const isTargetAdmin = staff.role === "ADMIN";
  const isSelf = staff.id === actorId;
  const roleDefaults = ROLE_DEFAULT_PERMISSIONS[staff.role];

  const overrideKeys = ALL_PERMISSION_KEYS.filter(
    (k) => draft[k] !== roleDefaults[k]
  );

  const handleToggle = (key: PermissionKey, nextVal: boolean) => {
    if (isTargetAdmin) return;
    if (actorRole !== "ADMIN") {
      if (nextVal && !actorPermissions[key]) {
        toast.error("Sahip olmadığınız bir yetkiyi tanımlayamazsınız.");
        return;
      }
      if (isSelf && key === "staff_manage" && !nextVal) {
        toast.error("Kendi çalışan yönetimi yetkinizi kaldıramazsınız.");
        return;
      }
    }
    setDraft((prev) => (prev ? { ...prev, [key]: nextVal } : prev));
  };

  const handleSave = () => {
    if (isTargetAdmin) {
      onOpenChange(false);
      return;
    }
    const overrides: Partial<Record<PermissionKey, boolean>> = {};
    for (const key of ALL_PERMISSION_KEYS) {
      if (draft[key] !== roleDefaults[key]) {
        overrides[key] = draft[key];
      }
    }
    startTransition(async () => {
      const res = await updateStaffPermissionsAction({
        id: staff.id,
        overrides,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${staff.fullName} yetkileri kaydedildi.`);
      onOpenChange(false);
      onSuccess();
    });
  };

  const handleReset = () => {
    startTransition(async () => {
      const res = await resetStaffPermissionsAction(staff.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDraft({ ...roleDefaults });
      toast.success("Yetkiler rol varsayılanına sıfırlandı.");
      onSuccess();
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-4">
          <div className="flex items-center gap-2">
            {isTargetAdmin ? (
              <ShieldCheck className="h-5 w-5 text-primary" />
            ) : (
              <Shield className="h-5 w-5 text-primary" />
            )}
            <SheetTitle>Yetki Yönetimi</SheetTitle>
          </div>
          <SheetDescription className="flex flex-wrap items-center gap-2 pt-1">
            <span className="font-medium text-foreground">{staff.fullName}</span>
            <Badge variant="secondary">{ROLE_LABELS_TR[staff.role]}</Badge>
            {overrideKeys.length > 0 ? (
              <Badge variant="outline" className="border-primary/40 text-primary">
                {overrideKeys.length} özel ayar
              </Badge>
            ) : (
              <Badge variant="outline">Rol varsayılanı</Badge>
            )}
          </SheetDescription>
        </SheetHeader>

        {isTargetAdmin ? (
          <div className="mx-6 mt-4 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
            Yönetici (Admin) rolündeki kullanıcılar işletmedeki tüm 18 yetkiye
            varsayılan olarak sahiptir ve güvenlik nedeniyle kısıtlanamaz.
          </div>
        ) : null}

        <ScrollArea className="flex-1 px-6 py-4">
          <div className="space-y-6 pb-4">
            {PERMISSION_GROUPS.map((group) => (
              <div key={group.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    {group.label}
                  </h4>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {group.permissions.filter((p) => draft[p.key]).length}/
                    {group.permissions.length}
                  </span>
                </div>
                <div className="divide-y rounded-lg border">
                  {group.permissions.map((perm) => {
                    const isOverridden = draft[perm.key] !== roleDefaults[perm.key];
                    const actorLacks =
                      actorRole !== "ADMIN" &&
                      !actorPermissions[perm.key] &&
                      !draft[perm.key];
                    const selfLocked =
                      isSelf &&
                      perm.key === "staff_manage" &&
                      actorRole !== "ADMIN";
                    const disabled =
                      isTargetAdmin || actorLacks || selfLocked || isPending;

                    return (
                      <div
                        key={perm.key}
                        className="flex items-start justify-between gap-4 px-3.5 py-3"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium leading-none">
                              {perm.label}
                            </span>
                            {isOverridden ? (
                              <Badge
                                variant="secondary"
                                className="h-4 px-1.5 text-[10px]"
                              >
                                Özel
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {perm.description}
                          </p>
                        </div>
                        <Switch
                          checked={draft[perm.key]}
                          disabled={disabled}
                          onCheckedChange={(checked) =>
                            handleToggle(perm.key, checked)
                          }
                          aria-label={perm.label}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <Separator />
        <SheetFooter className="flex-col gap-2 px-6 py-4 sm:flex-row sm:justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={handleReset}
            disabled={isTargetAdmin || isPending || overrideKeys.length === 0}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            Rol Varsayılanına Sıfırla
          </Button>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Kapat
            </Button>
            {!isTargetAdmin ? (
              <Button type="button" onClick={handleSave} disabled={isPending}>
                {isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Yetkileri Kaydet
              </Button>
            ) : null}
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
