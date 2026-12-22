"use client";

import {
  getDayKeyFromDateKey,
  getNowDateTimeInTimezone,
  getVisibleTimeRange,
  type WorkingHours,
} from "@/lib/scheduling/working-hours";
import { cn } from "@/lib/utils";
import type {
  AppointmentListItem,
  AppointmentPermissionsContext,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { TimeGridColumn } from "./time-grid-column";

export interface CalendarDay {
  dateKey: string;
  dayNumber: number;
  label: string;
  isToday: boolean;
}

function formatHourLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  return `${String(h).padStart(2, "0")}:00`;
}

interface TimeGridCalendarProps {
  days: CalendarDay[];
  appointmentsByDate: Map<string, AppointmentListItem[]>;
  workingHours: WorkingHours;
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
  slotMinutes?: number;
  columnMinWidth?: string;
  onEmptySlotClick?: (prefill: {
    date: string;
    startTime: string;
    staffId?: string;
  }) => void;
}

export function TimeGridCalendar({
  days,
  appointmentsByDate,
  workingHours,
  permissions,
  tenant,
  slotMinutes = 30,
  columnMinWidth,
  onEmptySlotClick,
}: TimeGridCalendarProps) {
  const { startMinutes, endMinutes } = getVisibleTimeRange(workingHours);
  const rangeMinutes = Math.max(60, endMinutes - startMinutes);

  const hourMarks: number[] = [];
  for (let m = startMinutes; m < endMinutes; m += 60) {
    hourMarks.push(m);
  }

  const nowInfo = getNowDateTimeInTimezone(tenant.timezone);
  const gridTemplateColumns = `56px repeat(${days.length}, minmax(${columnMinWidth ?? "120px"}, 1fr))`;
  const showDayHeaderRow = days.length > 1;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xs dark:shadow-none">
      <div className="flex h-full flex-col overflow-x-auto">
        {showDayHeaderRow ? (
          <div
            className="grid min-w-fit shrink-0 border-b border-border/80 bg-muted/25"
            style={{ gridTemplateColumns }}
          >
            <div />
            {days.map((day) => (
              <div key={day.dateKey} className="border-l border-border/70 p-2 text-center">
                <p className="text-xs text-muted-foreground">{day.label}</p>
                <p
                  className={cn(
                    "mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
                    day.isToday && "bg-primary text-primary-foreground"
                  )}
                >
                  {day.dayNumber}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        <div
          className="grid min-h-0 min-w-fit flex-1 py-3"
          style={{ gridTemplateColumns }}
        >
          <div className="relative">
            {hourMarks.map((minutes) => (
              <span
                key={minutes}
                className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums"
                style={{
                  top: `${((minutes - startMinutes) / rangeMinutes) * 100}%`,
                }}
              >
                {formatHourLabel(minutes)}
              </span>
            ))}
          </div>

          {days.map((day) => {
            const dayKey = getDayKeyFromDateKey(day.dateKey);
            return (
              <div key={day.dateKey} className="relative border-l border-border/70">
                <TimeGridColumn
                  dateKey={day.dateKey}
                  dayKey={dayKey}
                  appointments={appointmentsByDate.get(day.dateKey) ?? []}
                  workingHours={workingHours}
                  rangeStartMinutes={startMinutes}
                  rangeEndMinutes={endMinutes}
                  hourMarks={hourMarks}
                  isToday={day.dateKey === nowInfo.dateKey}
                  nowMinutes={nowInfo.totalMinutes}
                  permissions={permissions}
                  tenant={tenant}
                  slotMinutes={slotMinutes}
                  compact={days.length > 1}
                  onEmptySlotClick={onEmptySlotClick}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
