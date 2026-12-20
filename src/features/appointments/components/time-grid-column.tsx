"use client";

import * as React from "react";
import {
  minutesToTime,
  timeToMinutes,
  type DayKey,
  type WorkingHours,
} from "@/lib/scheduling/working-hours";
import { cn } from "@/lib/utils";
import { packAppointmentsIntoLanes } from "@/features/appointments/lib/pack-lanes";
import type {
  AppointmentListItem,
  AppointmentPermissionsContext,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { AppointmentBlock } from "./appointment-block";

function pct(value: number, rangeMinutes: number) {
  return `${(value / rangeMinutes) * 100}%`;
}

const CLOSED_STRIPE_BG =
  "bg-[repeating-linear-gradient(-45deg,transparent,transparent_6px,var(--muted)_6px,var(--muted)_12px)]";

interface TimeGridColumnProps {
  dateKey: string;
  dayKey: DayKey;
  staffId?: string;
  appointments: AppointmentListItem[];
  workingHours: WorkingHours;
  rangeStartMinutes: number;
  rangeEndMinutes: number;
  hourMarks: number[];
  isToday: boolean;
  nowMinutes: number;
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
  slotMinutes?: number;
  compact?: boolean;
  onEmptySlotClick?: (prefill: {
    date: string;
    startTime: string;
    staffId?: string;
  }) => void;
}

export function TimeGridColumn({
  dateKey,
  dayKey,
  staffId,
  appointments,
  workingHours,
  rangeStartMinutes,
  rangeEndMinutes,
  hourMarks,
  isToday,
  nowMinutes,
  permissions,
  tenant,
  slotMinutes = 30,
  compact = false,
  onEmptySlotClick,
}: TimeGridColumnProps) {
  const hours = workingHours[dayKey];
  const rangeMinutes = Math.max(60, rangeEndMinutes - rangeStartMinutes);
  const packed = React.useMemo(
    () => packAppointmentsIntoLanes(appointments),
    [appointments]
  );

  const openMinutes = timeToMinutes(hours.open);
  const closeMinutes = timeToMinutes(hours.close);
  const isNowVisible =
    nowMinutes >= rangeStartMinutes && nowMinutes <= rangeEndMinutes;

  function handleColumnClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!onEmptySlotClick || !permissions.canCreate || !hours.isOpen) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.height <= 0) return;
    const ratio = Math.min(Math.max(0, (event.clientY - rect.top) / rect.height), 1);
    const rawMinutes = rangeStartMinutes + ratio * rangeMinutes;
    const safeSlot = Math.max(15, slotMinutes);
    const snapped = Math.floor(rawMinutes / safeSlot) * safeSlot;
    const clamped = Math.min(Math.max(snapped, openMinutes), Math.max(openMinutes, closeMinutes - safeSlot));
    onEmptySlotClick({
      date: dateKey,
      startTime: minutesToTime(clamped),
      staffId,
    });
  }

  return (
    <div
      className={cn(
        "relative h-full",
        onEmptySlotClick && permissions.canCreate && hours.isOpen && "cursor-pointer"
      )}
      onClick={handleColumnClick}
      role={onEmptySlotClick && permissions.canCreate && hours.isOpen ? "button" : undefined}
      tabIndex={onEmptySlotClick && permissions.canCreate && hours.isOpen ? -1 : undefined}
      aria-label={
        onEmptySlotClick && permissions.canCreate && hours.isOpen
          ? `${dateKey} boş saat seçerek randevu ekle`
          : undefined
      }
    >
      {/* Hour divider lines */}
      {hourMarks.map((minutes) => (
        <div
          key={minutes}
          className="pointer-events-none absolute inset-x-0 border-t border-border/60"
          style={{ top: pct(minutes - rangeStartMinutes, rangeMinutes) }}
        />
      ))}

      {/* Closed day/hours hatching */}
      {!hours.isOpen ? (
        <div
          className={cn("pointer-events-none absolute inset-0 opacity-70", CLOSED_STRIPE_BG)}
          aria-hidden="true"
        />
      ) : (
        <>
          {openMinutes > rangeStartMinutes ? (
            <div
              className={cn(
                "pointer-events-none absolute inset-x-0 top-0 opacity-70",
                CLOSED_STRIPE_BG
              )}
              style={{ height: pct(openMinutes - rangeStartMinutes, rangeMinutes) }}
              aria-hidden="true"
            />
          ) : null}
          {closeMinutes < rangeEndMinutes ? (
            <div
              className={cn(
                "pointer-events-none absolute inset-x-0 bottom-0 opacity-70",
                CLOSED_STRIPE_BG
              )}
              style={{ height: pct(rangeEndMinutes - closeMinutes, rangeMinutes) }}
              aria-hidden="true"
            />
          ) : null}
        </>
      )}

      {/* Current time indicator line */}
      {isToday && isNowVisible ? (
        <div
          className="pointer-events-none absolute inset-x-0 z-10 h-px bg-rose-500"
          style={{ top: pct(nowMinutes - rangeStartMinutes, rangeMinutes) }}
        >
          <span className="absolute top-1/2 left-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500" />
        </div>
      ) : null}

      {/* Appointment cards */}
      {packed.map(({ appointment, lane, laneCount }) => {
        const start = timeToMinutes(appointment.startTime);
        const end = Math.max(timeToMinutes(appointment.endTime), start + 15);
        return (
          <AppointmentBlock
            key={appointment.id}
            appointment={appointment}
            permissions={permissions}
            tenant={tenant}
            compact={compact}
            style={{
              top: pct(start - rangeStartMinutes, rangeMinutes),
              height: `calc(${pct(end - start, rangeMinutes)} - 2px)`,
              left: `${(lane / laneCount) * 100}%`,
              width: `calc(${100 / laneCount}% - 3px)`,
            }}
          />
        );
      })}
    </div>
  );
}
