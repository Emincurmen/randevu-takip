"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  resetStaffPasswordSchema,
  type ResetStaffPasswordInput,
} from "@/lib/schemas/staff";
import { resetStaffPasswordAction } from "@/lib/actions/staff";
import type { StaffListItem } from "../types";

interface ResetPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: StaffListItem | null;
}

export function ResetPasswordDialog({
  open,
  onOpenChange,
  staff,
}: ResetPasswordDialogProps) {
  const [isPending, startTransition] = React.useTransition();

  const form = useForm<ResetStaffPasswordInput>({
    resolver: zodResolver(resetStaffPasswordSchema) as never,
    defaultValues: { id: "", newPassword: "" },
  });

  React.useEffect(() => {
    if (open && staff) {
      form.reset({ id: staff.id, newPassword: "" });
    }
  }, [open, staff, form]);

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const res = await resetStaffPasswordAction(values);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `${staff?.fullName ?? "Kullanıcı"} şifresi güncellendi ve açık oturumları kapatıldı.`
      );
      onOpenChange(false);
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            Şifre Sıfırla
          </DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">{staff?.fullName}</span>{" "}
            için yeni bir şifre belirleyin. Güvenlik amacıyla kullanıcının tüm
            aktif oturumları anında kapatılır.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reset-new-password">Yeni Şifre</Label>
            <Input
              id="reset-new-password"
              type="password"
              placeholder="En az 8 karakter"
              autoComplete="new-password"
              {...form.register("newPassword")}
            />
            {form.formState.errors.newPassword?.message ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.newPassword.message}
              </p>
            ) : null}
          </div>

          <DialogFooter className="gap-2">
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
              Şifreyi Güncelle
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
