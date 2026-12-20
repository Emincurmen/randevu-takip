"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  DAY_LABELS_SHORT_TR,
  addDaysToDateKey,
  getDayKeyFromDateKey,
  getTodayDateKey,
  getWeekStartKey,
  type WorkingHours,
} from "@/lib/scheduling/working-hours";
import type {
  AppointmentListItem,
  AppointmentPermissionsContext,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { TimeGridCalendar, type CalendarDay } from "./time-grid-calendar";

function formatMonthYear(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("tr-TR", {
    month: "long",
    year: "numeric",
  });
}

interface WeekCalendarProps {
  weekStartIso: string;
  appointments: AppointmentListItem[];
  workingHours: WorkingHours;
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
  slotMinutes?: number;
  onEmptySlotClick?: (prefill: {
    date: string;
    startTime: string;
    staffId?: string;
  }) => void;
}

export function WeekCalendar({
  weekStartIso,
  appointments,
  workingHours,
  permissions,
  tenant,
  slotMinutes = 30,
  onEmptySlotClick,
}: WeekCalendarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const todayKey = getTodayDateKey(tenant.timezone);
  const currentWeekKey = getWeekStartKey(todayKey);
  const lastWeekKey = addDaysToDateKey(currentWeekKey, -7);
  const nextWeekKey = addDaysToDateKey(currentWeekKey, 7);

  const weekShortcut =
    weekStartIso === currentWeekKey
      ? "current"
      : weekStartIso === lastWeekKey
        ? "last"
        : weekStartIso === nextWeekKey
          ? "next"
          : "";

  const days: CalendarDay[] = React.useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const key = addDaysToDateKey(weekStartIso, i);
        const dayKey = getDayKeyFromDateKey(key);
        const dayNumber = Number(key.split("-")[2]);
        return {
          dateKey: key,
          dayNumber,
          label: DAY_LABELS_SHORT_TR[dayKey],
          isToday: key === todayKey,
        };
      }),
    [weekStartIso, todayKey]
  );

  const appointmentsByDate = React.useMemo(() => {
    const map = new Map<string, AppointmentListItem[]>();
    for (const appt of appointments) {
      const list = map.get(appt.date) ?? [];
      list.push(appt);
      map.set(appt.date, list);
    }
    return map;
  }, [appointments]);

  function navigateToWeek(newWeekStartKey: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    params.set("view", "week");
    params.set("week", newWeekStartKey);
    router.push(`/appointments?${params.toString()}`);
  }

  function handleShortcut(value: string) {
    if (value === "last") navigateToWeek(lastWeekKey);
    else if (value === "current") navigateToWeek(currentWeekKey);
    else if (value === "next") navigateToWeek(nextWeekKey);
  }

  return (
    <div className="flex h-[calc(100dvh-230px)] max-h-[900px] min-h-[540px] flex-col gap-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base font-semibold capitalize text-foreground sm:text-lg">
          {formatMonthYear(weekStartIso)}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={weekShortcut}
            onValueChange={handleShortcut}
            aria-label="Hızlı hafta seçimi"
          >
            <ToggleGroupItem value="last" className="min-h-9 px-3">
              Geçen Hafta
            </ToggleGroupItem>
            <ToggleGroupItem value="current" className="min-h-9 px-3">
              Bu Hafta
            </ToggleGroupItem>
            <ToggleGroupItem value="next" className="min-h-9 px-3">
              Gelecek Hafta
            </ToggleGroupItem>
          </ToggleGroup>

          <div className="flex items-center gap-1 rounded-lg border bg-card p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-8 w-8"
              aria-label="Önceki hafta"
              onClick={() => navigateToWeek(addDaysToDateKey(weekStartIso, -7))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-8 w-8"
              aria-label="Sonraki hafta"
              onClick={() => navigateToWeek(addDaysToDateKey(weekStartIso, 7))}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      <TimeGridCalendar
        days={days}
        appointmentsByDate={appointmentsByDate}
        workingHours={workingHours}
        permissions={permissions}
        tenant={tenant}
        slotMinutes={slotMinutes}
        columnMinWidth="135px"
        onEmptySlotClick={onEmptySlotClick}
      />
    </div>
  );
}
