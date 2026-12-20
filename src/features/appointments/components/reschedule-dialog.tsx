"use client";

import * as React from "react";
import { toast } from "sonner";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { rescheduleAppointmentGroup } from "@/lib/actions/appointments";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import { dispatchPendingCount } from "@/features/appointments/lib/pending-count";
import type {
  AppointmentGroupListItem,
  AppointmentPersonOption,
} from "@/features/appointments/types";

interface RescheduleDialogProps {
  group: AppointmentGroupListItem | null;
  staff: AppointmentPersonOption[];
  timezone: string;
  canReassignStaff: boolean;
  onOpenChange: (open: boolean) => void;
  onRescheduled?: () => void;
}

function RescheduleFormContent({
  group,
  staff,
  timezone,
  canReassignStaff,
  onOpenChange,
  onRescheduled,
}: Omit<RescheduleDialogProps, "group"> & { group: AppointmentGroupListItem }) {
  const todayKey = getTodayDateKey(timezone);
  const [newDate, setNewDate] = React.useState(
    group.date >= todayKey ? group.date : todayKey
  );
  const [newStartTime, setNewStartTime] = React.useState(group.startTime);
  const [newStaffId, setNewStaffId] = React.useState(group.staffIds[0] ?? "");
  const [isPending, setIsPending] = React.useState(false);

  async function handleSave() {
    setIsPending(true);
    try {
      const result = await rescheduleAppointmentGroup({
        groupId: group.groupId,
        newDate,
        newStartTime,
        newStaffId:
          group.legCount === 1 && canReassignStaff && newStaffId
            ? newStaffId
            : undefined,
        preserveSnapshots: true,
      });
      if (!result.ok) {
        toast.error(result.error ?? "Erteleme başarısız oldu.");
        return;
      }
      dispatchPendingCount(result.pendingCount);
      toast.success(
        group.legCount > 1
          ? `Randevu (${group.legCount} aşama) ertelendi.`
          : "Randevu başarıyla ertelendi."
      );
      onOpenChange(false);
      onRescheduled?.();
    } finally {
      setIsPending(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Randevuyu Ertele</DialogTitle>
        <DialogDescription>
          <span className="font-medium text-foreground">{group.customerName}</span>{" "}
          — mevcut: {group.date} {group.startTime}–{group.endTime}
          {group.legCount > 1 ? ` (${group.legCount} aşama birlikte taşınır)` : ""}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4 py-1">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="dialog-resched-date">Yeni Tarih</Label>
            <Input
              id="dialog-resched-date"
              type="date"
              min={todayKey}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dialog-resched-time">Başlangıç Saati</Label>
            <Input
              id="dialog-resched-time"
              type="time"
              value={newStartTime}
              onChange={(e) => setNewStartTime(e.target.value)}
            />
          </div>
        </div>

        {group.legCount === 1 && canReassignStaff && staff.length > 1 ? (
          <div className="space-y-1.5">
            <Label>Uzman (Opsiyonel Değişiklik)</Label>
            <Select value={newStaffId} onValueChange={setNewStaffId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Uzman seçin" />
              </SelectTrigger>
              <SelectContent>
                {staff.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <p className="text-xs text-muted-foreground">
          Hizmet ve fiyat bilgileri korunarak yeni tarih/saate taşınır. Çakışma ve
          çalışma saati kontrolü yeniden yapılır.
        </p>
      </div>

      <DialogFooter className="gap-2 sm:gap-0">
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
        >
          Vazgeç
        </Button>
        <Button
          type="button"
          disabled={isPending || !newDate || !newStartTime}
          onClick={handleSave}
        >
          {isPending ? "Kaydediliyor..." : "Ertele ve Kaydet"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function RescheduleDialog({
  group,
  staff,
  timezone,
  canReassignStaff,
  onOpenChange,
  onRescheduled,
}: RescheduleDialogProps) {
  return (
    <Dialog open={Boolean(group)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        {group ? (
          <RescheduleFormContent
            key={group.groupId}
            group={group}
            staff={staff}
            timezone={timezone}
            canReassignStaff={canReassignStaff}
            onOpenChange={onOpenChange}
            onRescheduled={onRescheduled}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
