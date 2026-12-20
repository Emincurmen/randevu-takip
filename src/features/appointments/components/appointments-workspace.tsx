"use client";

import * as React from "react";
import {
  BellRing,
  Calendar,
  CalendarDays,
  Clock,
  History,
  Plus,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type {
  SchedulingSettings,
  WorkingHours,
} from "@/lib/scheduling/working-hours";
import { cn } from "@/lib/utils";
import { pluralizeTr } from "@/lib/terminology";
import { dispatchPendingCount } from "@/features/appointments/lib/pending-count";
import type {
  AppointmentGroupListItem,
  AppointmentListItem,
  AppointmentPermissionsContext,
  AppointmentPersonOption,
  AppointmentServiceOption,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import {
  AppointmentFormDialog,
  type AppointmentFormPrefill,
} from "./appointment-form-dialog";
import { DayCalendar } from "./day-calendar";
import { HistoryAppointmentsPanel } from "./history-appointments-panel";
import { MonthCalendar } from "./month-calendar";
import { PendingAppointmentsPanel } from "./pending-appointments-panel";
import { TodayConfirmationPanel } from "./today-confirmation-panel";
import { WeekCalendar } from "./week-calendar";

type ActiveTab = "calendar" | "today" | "pending" | "history";
type CalendarView = "day" | "week" | "month";

interface AppointmentsWorkspaceProps {
  activeTab: ActiveTab;
  calendarView: CalendarView;
  dateIso: string;
  weekStartIso: string;
  monthIso: string;
  calendarAppointments: AppointmentListItem[];
  todayGroups: AppointmentGroupListItem[];
  initialPendingCount: number;
  customers: AppointmentPersonOption[];
  services: AppointmentServiceOption[];
  staff: AppointmentPersonOption[];
  workingHours: WorkingHours;
  schedulingSettings: SchedulingSettings;
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
  autoOpenNew?: boolean;
}

export function AppointmentsWorkspace({
  activeTab,
  calendarView,
  dateIso,
  weekStartIso,
  monthIso,
  calendarAppointments,
  todayGroups,
  initialPendingCount,
  customers,
  services,
  staff,
  workingHours,
  schedulingSettings,
  permissions,
  tenant,
  autoOpenNew = false,
}: AppointmentsWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [formOpen, setFormOpen] = React.useState(
    autoOpenNew && permissions.canCreate
  );
  const [formPrefill, setFormPrefill] = React.useState<AppointmentFormPrefill>({
    date: dateIso,
  });
  const [livePendingCount, setLivePendingCount] = React.useState<number | null>(null);
  const pendingCount = livePendingCount ?? initialPendingCount;

  React.useEffect(() => {
    dispatchPendingCount(initialPendingCount);
  }, [initialPendingCount]);

  React.useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<number>;
      if (typeof custom.detail === "number") {
        setLivePendingCount(custom.detail);
      }
    };
    window.addEventListener("rt:pending-count", handler);
    return () => window.removeEventListener("rt:pending-count", handler);
  }, []);

  function switchTab(nextTab: ActiveTab) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("new");
    if (nextTab === "calendar") {
      params.delete("tab");
    } else {
      params.set("tab", nextTab);
    }
    const qs = params.toString();
    router.push(qs ? `/appointments?${qs}` : "/appointments");
  }

  function switchView(nextView: string) {
    if (!nextView) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    params.set("view", nextView);
    router.push(`/appointments?${params.toString()}`);
  }

  function handleEmptySlotClick(prefill: {
    date: string;
    startTime: string;
    staffId?: string;
  }) {
    if (!permissions.canCreate) return;
    setFormPrefill(prefill);
    setFormOpen(true);
  }

  function handleOpenNew() {
    setFormPrefill({ date: dateIso, startTime: "10:00" });
    setFormOpen(true);
  }

  const apptPlural = pluralizeTr(tenant.appointmentLabel);

  const tabs: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "calendar", label: "Takvim", icon: Calendar },
    { id: "today", label: "Teyit Merkezi", icon: Clock },
    {
      id: "pending",
      label: "Onay Bekleyenler",
      icon: BellRing,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    { id: "history", label: "Geçmiş", icon: History },
  ];

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {apptPlural}
          </h1>
          <p className="text-sm text-muted-foreground">
            {activeTab === "calendar"
              ? "Günlük, haftalık ve aylık programı yönetin. Boş saate tıklayarak hızlıca kayıt ekleyin."
              : activeTab === "today"
                ? "Günlük WhatsApp teyit mesajlarını gönderin ve müşteri onaylarını tek ekrandan yönetin."
                : activeTab === "pending"
                  ? "Web sitesinden ve panelden gelen tüm onay bekleyen talepler."
                  : "Tamamlanan, iptal edilen ve ertelenen geçmiş kayıtları inceleyin."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "calendar" ? (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={calendarView}
              onValueChange={switchView}
              aria-label="Takvim görünümü"
            >
              <ToggleGroupItem value="day" className="min-h-9 gap-1.5 px-3">
                <CalendarDays className="h-3.5 w-3.5" />
                Gün
              </ToggleGroupItem>
              <ToggleGroupItem value="week" className="min-h-9 px-3">
                Hafta
              </ToggleGroupItem>
              <ToggleGroupItem value="month" className="min-h-9 px-3">
                Ay
              </ToggleGroupItem>
            </ToggleGroup>
          ) : null}

          {permissions.canCreate ? (
            <Button
              type="button"
              size="sm"
              className="min-h-9 gap-1.5"
              onClick={handleOpenNew}
            >
              <Plus className="h-4 w-4" />
              Yeni {tenant.appointmentLabel}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Main Section Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              className={cn(
                "flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-border bg-card text-foreground hover:bg-muted"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              {tab.badge ? (
                <Badge
                  variant={active ? "secondary" : "default"}
                  className="h-5 min-w-5 px-1.5 text-[10px] tabular-nums"
                >
                  {tab.badge > 99 ? "99+" : tab.badge}
                </Badge>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Active View */}
      {activeTab === "calendar" ? (
        calendarView === "day" ? (
          <DayCalendar
            dateIso={dateIso}
            appointments={calendarAppointments}
            workingHours={workingHours}
            staff={staff}
            permissions={permissions}
            tenant={tenant}
            slotMinutes={schedulingSettings.schedulingSlotMinutes}
            onEmptySlotClick={handleEmptySlotClick}
          />
        ) : calendarView === "week" ? (
          <WeekCalendar
            weekStartIso={weekStartIso}
            appointments={calendarAppointments}
            workingHours={workingHours}
            permissions={permissions}
            tenant={tenant}
            slotMinutes={schedulingSettings.schedulingSlotMinutes}
            onEmptySlotClick={handleEmptySlotClick}
          />
        ) : (
          <MonthCalendar
            monthIso={monthIso}
            appointments={calendarAppointments}
            workingHours={workingHours}
            permissions={permissions}
            tenant={tenant}
          />
        )
      ) : activeTab === "today" ? (
        <TodayConfirmationPanel
          selectedDate={dateIso}
          initialGroups={todayGroups}
          staff={staff}
          permissions={permissions}
          tenant={tenant}
        />
      ) : activeTab === "pending" ? (
        <PendingAppointmentsPanel
          staff={staff}
          permissions={permissions}
          tenant={tenant}
        />
      ) : (
        <HistoryAppointmentsPanel
          staff={staff}
          permissions={permissions}
          tenant={tenant}
        />
      )}

      {/* Shared Appointment Create Dialog */}
      {permissions.canCreate ? (
        <AppointmentFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          prefill={formPrefill}
          customers={customers}
          services={services}
          staff={staff}
          workingHours={workingHours}
          schedulingSettings={schedulingSettings}
          timezone={tenant.timezone}
          currency={tenant.currency}
          appointmentLabel={tenant.appointmentLabel}
          restrictToStaffId={
            permissions.canViewAll ? null : permissions.currentUserId
          }
          onSuccess={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}
