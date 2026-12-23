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
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PageHeader } from "@/components/ui-kit/page-header";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui-kit/segmented-control";
import { useLiveEvents } from "@/hooks/use-live-events";
import type {
  SchedulingSettings,
  WorkingHours,
} from "@/lib/scheduling/working-hours";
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
import type { ScenarioOptionItem } from "@/lib/santral/scenario";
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
  callScenarios?: ScenarioOptionItem[];
  dayCapacityWarning?: {
    day: string;
    count: number;
    capacity: number;
    windowLabel: string;
  } | null;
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
  callScenarios = [],
  dayCapacityWarning = null,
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

  useLiveEvents(["appointments"], () => router.refresh());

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

  const tabs: SegmentedOption<ActiveTab>[] = [
    { value: "calendar", label: "Takvim", icon: Calendar },
    { value: "today", label: "Teyit Merkezi", icon: Clock },
    {
      value: "pending",
      label: "Onay Bekleyenler",
      icon: BellRing,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    { value: "history", label: "Geçmiş", icon: History },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={apptPlural}
        description={
          activeTab === "calendar"
            ? "Günlük, haftalık ve aylık programı yönetin. Boş saate tıklayarak hızlıca kayıt ekleyin."
            : activeTab === "today"
              ? "Günlük WhatsApp teyit mesajlarını gönderin ve müşteri onaylarını tek ekrandan yönetin."
              : activeTab === "pending"
                ? "Web sitesinden ve panelden gelen tüm onay bekleyen talepler."
                : "Tamamlanan, iptal edilen ve ertelenen geçmiş kayıtları inceleyin."
        }
        actions={
          <>
            {activeTab === "calendar" ? (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={calendarView}
                onValueChange={switchView}
                aria-label="Takvim görünümü"
              >
                <ToggleGroupItem value="day" className="h-9 gap-1.5 px-3">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Gün
                </ToggleGroupItem>
                <ToggleGroupItem value="week" className="h-9 px-3">
                  Hafta
                </ToggleGroupItem>
                <ToggleGroupItem value="month" className="h-9 px-3">
                  Ay
                </ToggleGroupItem>
              </ToggleGroup>
            ) : null}

            {permissions.canCreate ? (
              <Button
                type="button"
                size="sm"
                className="h-9 gap-1.5"
                onClick={handleOpenNew}
              >
                <Plus className="h-4 w-4" />
                Yeni {tenant.appointmentLabel}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="overflow-x-auto pb-0.5">
        <SegmentedControl
          options={tabs}
          value={activeTab}
          onChange={switchTab}
          ariaLabel="Randevu çalışma alanı sekmeleri"
        />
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
            capacityWarning={dayCapacityWarning}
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
          callScenarios={callScenarios}
          onSuccess={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}
