"use client";

import * as React from "react";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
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
import { deleteStaffAction } from "@/lib/actions/staff";
import type { StaffListItem } from "../types";

interface DeleteStaffDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: StaffListItem | null;
  onSuccess: () => void;
}

export function DeleteStaffDialog({
  open,
  onOpenChange,
  staff,
  onSuccess,
}: DeleteStaffDialogProps) {
  const [isPending, startTransition] = React.useTransition();

  const handleDelete = () => {
    if (!staff) return;
    startTransition(async () => {
      const res = await deleteStaffAction(staff.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${staff.fullName} hesabı kalıcı olarak silindi.`);
      onOpenChange(false);
      onSuccess();
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Çalışan Hesabını Sil</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">{staff?.fullName}</span>{" "}
            ({staff?.email}) hesabını kalıcı olarak silmek üzeresiniz. Açık
            (bekleyen veya onaylı) randevusu varsa silme işlemi güvenlik
            nedeniyle engellenir. Hizmet eşleştirmeleri ve aktif oturumlar
            kaldırılacaktır.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Vazgeç</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleDelete();
            }}
            disabled={isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="mr-2 h-4 w-4" />
            )}
            Kalıcı Olarak Sil
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
