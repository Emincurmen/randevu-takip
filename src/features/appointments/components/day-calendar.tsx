"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn, formatTurkishDate, getInitials } from "@/lib/utils";
import {
  addDaysToDateKey,
  getDayKeyFromDateKey,
  getNowDateTimeInTimezone,
  getVisibleTimeRange,
  type WorkingHours,
} from "@/lib/scheduling/working-hours";
import type {
  AppointmentListItem,
  AppointmentPermissionsContext,
  AppointmentPersonOption,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { TimeGridColumn } from "./time-grid-column";

function formatHourLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  return `${String(h).padStart(2, "0")}:00`;
}

interface DayCalendarProps {
  dateIso: string;
  appointments: AppointmentListItem[];
  workingHours: WorkingHours;
  staff: AppointmentPersonOption[];
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
  slotMinutes?: number;
  capacityWarning?: {
    day: string;
    count: number;
    capacity: number;
    windowLabel: string;
  } | null;
  onEmptySlotClick?: (prefill: {
    date: string;
    startTime: string;
    staffId?: string;
  }) => void;
}

export function DayCalendar({
  dateIso,
  appointments,
  workingHours,
  staff,
  permissions,
  tenant,
  slotMinutes = 30,
  capacityWarning = null,
  onEmptySlotClick,
}: DayCalendarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const nowInfo = getNowDateTimeInTimezone(tenant.timezone);
  const todayKey = nowInfo.dateKey;
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  const isToday = dateIso === todayKey;
  const dayKey = getDayKeyFromDateKey(dateIso);

  const dayShortcut =
    dateIso === todayKey
      ? "today"
      : dateIso === yesterdayKey
        ? "yesterday"
        : dateIso === tomorrowKey
          ? "tomorrow"
          : "";

  const appointmentsByStaff = React.useMemo(() => {
    const map = new Map<string, AppointmentListItem[]>();
    for (const appt of appointments) {
      const list = map.get(appt.staffId) ?? [];
      list.push(appt);
      map.set(appt.staffId, list);
    }
    return map;
  }, [appointments]);

  // Include any deactivated staff who still have appointments on this date
  const staffColumns = React.useMemo(() => {
    const known = new Set(staff.map((s) => s.id));
    const extra: AppointmentPersonOption[] = [...appointmentsByStaff.entries()]
      .filter(([id]) => !known.has(id))
      .map(([id, list]) => ({ id, label: list[0]?.staffName ?? "Uzman" }));
    return [...staff, ...extra];
  }, [staff, appointmentsByStaff]);

  // Mobile (< md) specialist switcher state
  const [selectedMobileStaffId, setSelectedMobileStaffId] = React.useState<string>(
    staffColumns[0]?.id ?? ""
  );
  const effectiveMobileStaffId = staffColumns.some(
    (s) => s.id === selectedMobileStaffId
  )
    ? selectedMobileStaffId
    : (staffColumns[0]?.id ?? "");

  const mobileColumn = staffColumns.find((s) => s.id === effectiveMobileStaffId);

  const { startMinutes, endMinutes } = getVisibleTimeRange(workingHours);
  const rangeMinutes = Math.max(60, endMinutes - startMinutes);
  const hourMarks: number[] = [];
  for (let m = startMinutes; m < endMinutes; m += 60) hourMarks.push(m);

  const totalToday = appointments.length;
  const activeStaffCount = appointmentsByStaff.size;

  function navigateToDate(newDateKey: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    params.set("view", "day");
    params.set("date", newDateKey);
    router.push(`/appointments?${params.toString()}`);
  }

  function handleShortcut(value: string) {
    if (value === "yesterday") navigateToDate(yesterdayKey);
    else if (value === "today") navigateToDate(todayKey);
    else if (value === "tomorrow") navigateToDate(tomorrowKey);
  }

  const columnCount = Math.max(staffColumns.length, 1);
  const desktopGridCols = `56px repeat(${columnCount}, minmax(180px, 1fr))`;

  return (
    <div className="flex h-[calc(100dvh-230px)] max-h-[900px] min-h-[540px] flex-col gap-3">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-base font-semibold capitalize text-foreground sm:text-lg">
            {formatTurkishDate(dateIso)}
          </p>
          <p className="text-xs text-muted-foreground">
            {totalToday > 0
              ? `${totalToday} ${tenant.appointmentLabel.toLocaleLowerCase("tr-TR")} · ${activeStaffCount} ${tenant.staffLabel.toLocaleLowerCase("tr-TR")} aktif`
              : `Seçili gün için ${tenant.appointmentLabel.toLocaleLowerCase("tr-TR")} yok`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={dayShortcut}
            onValueChange={handleShortcut}
            aria-label="Hızlı tarih seçimi"
          >
            <ToggleGroupItem value="yesterday" className="min-h-9 px-3">
              Dün
            </ToggleGroupItem>
            <ToggleGroupItem value="today" className="min-h-9 px-3">
              Bugün
            </ToggleGroupItem>
            <ToggleGroupItem value="tomorrow" className="min-h-9 px-3">
              Yarın
            </ToggleGroupItem>
          </ToggleGroup>

          <div className="flex items-center gap-1 rounded-lg border bg-card p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-8 w-8"
              aria-label="Önceki gün"
              onClick={() => navigateToDate(addDaysToDateKey(dateIso, -1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-8 w-8"
              aria-label="Sonraki gün"
              onClick={() => navigateToDate(addDaysToDateKey(dateIso, 1))}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile Specialist Switcher (< md) */}
      {staffColumns.length > 1 ? (
        <div className="flex gap-1.5 overflow-x-auto pb-1 md:hidden">
          {staffColumns.map((s) => {
            const count = appointmentsByStaff.get(s.id)?.length ?? 0;
            const active = s.id === effectiveMobileStaffId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedMobileStaffId(s.id)}
                className={cn(
                  "flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-foreground hover:bg-muted"
                )}
              >
                <span className="truncate">{s.label}</span>
                <span
                  className={cn(
                    "flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] tabular-nums",
                    active
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Calendar Surface */}
      {capacityWarning ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>{capacityWarning.day}</strong> tarihinde{" "}
              <strong>{capacityWarning.count}</strong> randevu var,{" "}
              {capacityWarning.windowLabel} arasında en çok{" "}
              <strong>{capacityWarning.capacity}</strong> kişi aranabilir. Aralığı
              uzatın ya da arama hızını artırın.
            </span>
          </div>
          <Link
            href="/settings?tab=scenarios"
            className="font-medium underline underline-offset-2"
          >
            Senaryoyu düzenle
          </Link>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xs dark:shadow-none">
        {staffColumns.length === 0 ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
            Aktif {tenant.staffLabel.toLocaleLowerCase("tr-TR")} bulunamadı.
          </div>
        ) : (
          <>
            {/* Mobile Single-Specialist Time Grid */}
            <div className="flex h-full flex-col md:hidden">
              {mobileColumn ? (
                <>
                  <div className="flex items-center gap-2 border-b px-3 py-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {getInitials(mobileColumn.label)}
                    </div>
                    <span className="truncate text-sm font-medium">
                      {mobileColumn.label}
                    </span>
                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                      {appointmentsByStaff.get(mobileColumn.id)?.length ?? 0} kayıt
                    </span>
                  </div>
                  <div className="grid min-h-0 flex-1 grid-cols-[50px_1fr] py-3">
                    <div className="relative">
                      {hourMarks.map((minutes) => (
                        <span
                          key={minutes}
                          className="absolute right-1.5 -translate-y-1/2 text-[11px] text-muted-foreground tabular-nums"
                          style={{
                            top: `${((minutes - startMinutes) / rangeMinutes) * 100}%`,
                          }}
                        >
                          {formatHourLabel(minutes)}
                        </span>
                      ))}
                    </div>
                    <div className="relative border-l">
                      <TimeGridColumn
                        dateKey={dateIso}
                        dayKey={dayKey}
                        staffId={mobileColumn.id}
                        appointments={appointmentsByStaff.get(mobileColumn.id) ?? []}
                        workingHours={workingHours}
                        rangeStartMinutes={startMinutes}
                        rangeEndMinutes={endMinutes}
                        hourMarks={hourMarks}
                        isToday={isToday}
                        nowMinutes={nowInfo.totalMinutes}
                        permissions={permissions}
                        tenant={tenant}
                        slotMinutes={slotMinutes}
                        onEmptySlotClick={onEmptySlotClick}
                      />
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            {/* Desktop Multi-Specialist Time Grid */}
            <div className="hidden h-full flex-col overflow-x-auto md:flex">
              <div
                className="grid min-w-fit shrink-0 border-b border-border/80 bg-muted/25"
                style={{ gridTemplateColumns: desktopGridCols }}
              >
                <div />
                {staffColumns.map((s) => {
                  const count = appointmentsByStaff.get(s.id)?.length ?? 0;
                  return (
                    <div key={s.id} className="border-l border-border/70 p-2.5 text-center">
                      <div className="mx-auto flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background text-[11px] font-semibold text-foreground">
                        {getInitials(s.label)}
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-foreground">
                        {s.label}
                      </p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        {count} kayıt
                      </p>
                    </div>
                  );
                })}
              </div>

              <div
                className="grid min-h-0 min-w-fit flex-1 py-3"
                style={{ gridTemplateColumns: desktopGridCols }}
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

                {staffColumns.map((s) => (
                  <div key={s.id} className="relative border-l border-border/70">
                    <TimeGridColumn
                      dateKey={dateIso}
                      dayKey={dayKey}
                      staffId={s.id}
                      appointments={appointmentsByStaff.get(s.id) ?? []}
                      workingHours={workingHours}
                      rangeStartMinutes={startMinutes}
                      rangeEndMinutes={endMinutes}
                      hourMarks={hourMarks}
                      isToday={isToday}
                      nowMinutes={nowInfo.totalMinutes}
                      permissions={permissions}
                      tenant={tenant}
                      slotMinutes={slotMinutes}
                      onEmptySlotClick={onEmptySlotClick}
                    />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
