"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import {
  DAY_KEYS,
  DAY_LABELS_SHORT_TR,
  addDaysToDateKey,
  getDayKeyFromDateKey,
  getMonthGridStartKey,
  getTodayDateKey,
  type WorkingHours,
} from "@/lib/scheduling/working-hours";
import { APPOINTMENT_STATUS_CONFIG } from "@/features/appointments/status-config";
import type {
  AppointmentListItem,
  AppointmentPermissionsContext,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { AppointmentDetailPopover } from "./appointment-detail-popover";

const MAX_VISIBLE_PER_DAY = 3;

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthYear(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("tr-TR", {
    month: "long",
    year: "numeric",
  });
}

interface MonthCalendarProps {
  monthIso: string;
  appointments: AppointmentListItem[];
  workingHours: WorkingHours;
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
}

export function MonthCalendar({
  monthIso,
  appointments,
  workingHours,
  permissions,
  tenant,
}: MonthCalendarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const todayKey = getTodayDateKey(tenant.timezone);
  const currentMonthKey = todayKey.slice(0, 7);
  const lastMonthKey = shiftMonthKey(currentMonthKey, -1);
  const nextMonthKey = shiftMonthKey(currentMonthKey, 1);

  const monthShortcut =
    monthIso === currentMonthKey
      ? "current"
      : monthIso === lastMonthKey
        ? "last"
        : monthIso === nextMonthKey
          ? "next"
          : "";

  const gridStartKey = React.useMemo(
    () => getMonthGridStartKey(monthIso),
    [monthIso]
  );

  const days = React.useMemo(
    () => Array.from({ length: 42 }, (_, i) => addDaysToDateKey(gridStartKey, i)),
    [gridStartKey]
  );

  const appointmentsByDate = React.useMemo(() => {
    const map = new Map<string, AppointmentListItem[]>();
    for (const appt of appointments) {
      const list = map.get(appt.date) ?? [];
      list.push(appt);
      map.set(appt.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [appointments]);

  function navigateToMonth(newMonthKey: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    params.set("view", "month");
    params.set("month", newMonthKey);
    router.push(`/appointments?${params.toString()}`);
  }

  function handleShortcut(value: string) {
    if (value === "last") navigateToMonth(lastMonthKey);
    else if (value === "current") navigateToMonth(currentMonthKey);
    else if (value === "next") navigateToMonth(nextMonthKey);
  }

  function goToDay(dateKey: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    params.set("view", "day");
    params.set("date", dateKey);
    router.push(`/appointments?${params.toString()}`);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base font-semibold capitalize text-foreground sm:text-lg">
          {formatMonthYear(monthIso)}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={monthShortcut}
            onValueChange={handleShortcut}
            aria-label="Hızlı ay seçimi"
          >
            <ToggleGroupItem value="last" className="min-h-9 px-3">
              Geçen Ay
            </ToggleGroupItem>
            <ToggleGroupItem value="current" className="min-h-9 px-3">
              Bu Ay
            </ToggleGroupItem>
            <ToggleGroupItem value="next" className="min-h-9 px-3">
              Gelecek Ay
            </ToggleGroupItem>
          </ToggleGroup>

          <div className="flex items-center gap-1 rounded-lg border bg-card p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-8 w-8"
              aria-label="Önceki ay"
              onClick={() => navigateToMonth(shiftMonthKey(monthIso, -1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-8 w-8"
              aria-label="Sonraki ay"
              onClick={() => navigateToMonth(shiftMonthKey(monthIso, 1))}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs dark:shadow-none">
        <div className="grid grid-cols-7 border-b border-border/80 bg-muted/25">
          {DAY_KEYS.map((day) => (
            <div
              key={day}
              className="border-l border-border/70 p-2 text-center text-xs font-medium text-muted-foreground first:border-l-0"
            >
              {DAY_LABELS_SHORT_TR[day]}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {days.map((dateKey) => {
            const isCurrentMonth = dateKey.slice(0, 7) === monthIso;
            const isToday = dateKey === todayKey;
            const dayKey = getDayKeyFromDateKey(dateKey);
            const isClosed = !workingHours[dayKey].isOpen;
            const dayAppointments = appointmentsByDate.get(dateKey) ?? [];
            const visible = dayAppointments.slice(0, MAX_VISIBLE_PER_DAY);
            const overflowCount = dayAppointments.length - visible.length;
            const dayNum = Number(dateKey.split("-")[2]);

            return (
              <div
                key={dateKey}
                className={cn(
                  "min-h-[72px] space-y-1 border-t border-l border-border/60 p-1 sm:min-h-[104px] sm:p-1.5 first:border-l-0 nth-[7n+1]:border-l-0",
                  !isCurrentMonth && "bg-muted/30",
                  isClosed && isCurrentMonth && "bg-muted/20"
                )}
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => goToDay(dateKey)}
                    aria-label={`${dateKey} gününe git`}
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium tabular-nums transition-shadow hover:ring-2 hover:ring-ring",
                      isToday && "bg-primary text-primary-foreground",
                      !isCurrentMonth && !isToday && "text-muted-foreground"
                    )}
                  >
                    {dayNum}
                  </button>
                  {dayAppointments.length > 0 ? (
                    <span className="text-[10px] font-medium text-muted-foreground tabular-nums sm:hidden">
                      {dayAppointments.length}
                    </span>
                  ) : null}
                </div>

                {/* Mobile compact dots */}
                <div className="flex flex-wrap gap-1 px-0.5 sm:hidden">
                  {dayAppointments.slice(0, 5).map((appt) => (
                    <span
                      key={appt.id}
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        APPOINTMENT_STATUS_CONFIG[appt.status].dotClassName
                      )}
                    />
                  ))}
                </div>

                {/* Desktop pills */}
                <div className="hidden space-y-0.5 sm:block">
                  {visible.map((appointment) => (
                    <AppointmentDetailPopover
                      key={appointment.id}
                      appointment={appointment}
                      permissions={permissions}
                      tenant={tenant}
                    >
                      <button
                        type="button"
                        className="flex w-full items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[11px] hover:bg-muted"
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
                            APPOINTMENT_STATUS_CONFIG[appointment.status].dotClassName
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate tabular-nums">
                          {appointment.startTime} {appointment.customerName}
                        </span>
                      </button>
                    </AppointmentDetailPopover>
                  ))}
                  {overflowCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => goToDay(dateKey)}
                      className="px-1 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      +{overflowCount} daha
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
