import { redirect } from "next/navigation";
import { requireTenantUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { formatDisplayPhone, maskPhone } from "@/lib/phone";
import {
  DEFAULT_SCHEDULING_SETTINGS,
  DEFAULT_WORKING_HOURS,
  addDaysToDateKey,
  getMonthGridStartKey,
  getTodayDateKey,
  getWeekStartKey,
  isValidDateKey,
  normalizeWorkingHours,
} from "@/lib/scheduling/working-hours";
import { getTerminology } from "@/lib/terminology";
import {
  countPendingAppointmentGroups,
  getAppointmentGroupsForDate,
  getCalendarAppointments,
} from "@/features/appointments/lib/queries";
import {
  callingHours,
  getFirmScenarioOptions,
  getFirmScenarios,
  getLatestCallJobsForGroups,
} from "@/lib/santral/appointment-calls";
import {
  windowCapacity,
  type ScenarioOptionItem,
} from "@/lib/santral/scenario";
import { isSantralConfigured, santral } from "@/lib/santral/client";
import { AppointmentsWorkspace } from "@/features/appointments/components/appointments-workspace";
import type {
  AppointmentPermissionsContext,
  AppointmentTenantContext,
} from "@/features/appointments/types";

export const dynamic = "force-dynamic";

interface AppointmentsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export default async function AppointmentsPage({
  searchParams,
}: AppointmentsPageProps) {
  const user = await requireTenantUser();
  const canViewAll = hasPermission(user, "appointments_view_all");
  const canViewOwn = hasPermission(user, "appointments_view_own");
  if (!canViewAll && !canViewOwn) {
    redirect("/");
  }

  const sp = await searchParams;
  const tabParam = pickParam(sp.tab);
  const viewParam = pickParam(sp.view);
  const dateParam = pickParam(sp.date);
  const weekParam = pickParam(sp.week);
  const monthParam = pickParam(sp.month);
  const autoOpenNew = pickParam(sp.new) === "1";

  const activeTab: "calendar" | "today" | "pending" | "history" =
    tabParam === "today" || tabParam === "pending" || tabParam === "history"
      ? tabParam
      : "calendar";

  const calendarView: "day" | "week" | "month" =
    viewParam === "week" || viewParam === "month" ? viewParam : "day";

  const tenantRecord = await db.tenant.findUnique({
    where: { id: user.tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      timezone: true,
      currency: true,
      terminology: true,
      subscription: { select: { callModuleEnabled: true } },
      settings: true,
    },
  });

  if (!tenantRecord) {
    redirect("/login");
  }

  const timezone = tenantRecord.timezone || "Europe/Istanbul";
  const todayKey = getTodayDateKey(timezone);
  const dateIso = isValidDateKey(dateParam) ? dateParam : todayKey;
  const weekStartIso = isValidDateKey(weekParam)
    ? getWeekStartKey(weekParam)
    : getWeekStartKey(dateIso);
  const monthIso = /^\d{4}-\d{2}$/.test(monthParam)
    ? monthParam
    : dateIso.slice(0, 7);

  const workingHours = tenantRecord.settings
    ? normalizeWorkingHours(tenantRecord.settings.workingHours)
    : DEFAULT_WORKING_HOURS;

  const schedulingSettings = {
    serviceRecoveryMinutes:
      tenantRecord.settings?.serviceRecoveryMinutes ??
      DEFAULT_SCHEDULING_SETTINGS.serviceRecoveryMinutes,
    schedulingSlotMinutes:
      tenantRecord.settings?.schedulingSlotMinutes ??
      DEFAULT_SCHEDULING_SETTINGS.schedulingSlotMinutes,
    crossStaffTransitionMinutes:
      tenantRecord.settings?.crossStaffTransitionMinutes ??
      DEFAULT_SCHEDULING_SETTINGS.crossStaffTransitionMinutes,
  };

  const canViewPhone = hasPermission(user, "customers_view_phone");
  const staffScopeId = canViewAll ? null : user.id;

  const permissions: AppointmentPermissionsContext = {
    canViewAll,
    canCreate: hasPermission(user, "appointments_create"),
    canEdit: hasPermission(user, "appointments_edit"),
    canCancel: hasPermission(user, "appointments_cancel"),
    canConfirm: hasPermission(user, "appointments_confirm"),
    canWhatsapp: hasPermission(user, "appointments_whatsapp"),
    canViewPhone,
    canRevertCompleted: user.role === "ADMIN" || user.role === "MANAGER",
    currentUserId: user.id,
  };

  const terminology = getTerminology(tenantRecord.businessType, tenantRecord.terminology);
  const tenantCtx: AppointmentTenantContext = {
    id: tenantRecord.id,
    name: tenantRecord.name,
    slug: tenantRecord.slug,
    timezone,
    currency: tenantRecord.currency || "TRY",
    callModuleEnabled: Boolean(tenantRecord.subscription?.callModuleEnabled),
    whatsappDefaultTemplateId:
      tenantRecord.settings?.whatsappDefaultTemplateId ?? "polite_confirmation",
    whatsappCustomTemplate: tenantRecord.settings?.whatsappCustomTemplate ?? "",
    appointmentLabel: terminology.appointmentLabel,
    customerLabel: terminology.customerLabel,
    serviceLabel: terminology.serviceLabel,
    staffLabel: terminology.specialistLabel,
  };

  // Compute calendar date range
  let calStart = dateIso;
  let calEnd = dateIso;
  if (calendarView === "week") {
    calStart = weekStartIso;
    calEnd = addDaysToDateKey(weekStartIso, 6);
  } else if (calendarView === "month") {
    calStart = getMonthGridStartKey(monthIso);
    calEnd = addDaysToDateKey(calStart, 41);
  }

  const [
    staffRows,
    serviceRows,
    customerRows,
    pendingCount,
    calendarAppointments,
    todayGroups,
  ] = await Promise.all([
    db.user.findMany({
      where: {
        tenantId: user.tenantId,
        isActive: true,
        isBookable: true,
        ...(staffScopeId ? { id: staffScopeId } : {}),
      },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    }),
    db.service.findMany({
      where: { tenantId: user.tenantId, isActive: true },
      include: { specialists: { select: { userId: true } } },
      orderBy: [{ sortOrder: "asc" }, { category: "asc" }, { name: "asc" }],
    }),
    permissions.canCreate
      ? db.customer.findMany({
          where: { tenantId: user.tenantId, isArchived: false },
          select: { id: true, fullName: true, phoneRaw: true },
          orderBy: { fullName: "asc" },
          take: 500,
        })
      : Promise.resolve([]),
    countPendingAppointmentGroups(user.tenantId, staffScopeId),
    activeTab === "calendar"
      ? getCalendarAppointments({
          tenantId: user.tenantId,
          startDate: calStart,
          endDate: calEnd,
          staffScopeId,
          canViewPhone,
        })
      : Promise.resolve([]),
    activeTab === "today"
      ? getAppointmentGroupsForDate({
          tenantId: user.tenantId,
          date: dateIso,
          staffScopeId,
          canViewPhone,
        })
      : Promise.resolve([]),
  ]);

  const activeStaffIds = new Set(staffRows.map((s) => s.id));

  let callScenarios: ScenarioOptionItem[] = [];
  let dayCapacityWarning: {
    day: string;
    count: number;
    capacity: number;
    windowLabel: string;
  } | null = null;
  if (tenantCtx.callModuleEnabled) {
    callScenarios = await getFirmScenarioOptions(user.tenantId).catch(() => []);
    const allGroupIds = [
      ...new Set([
        ...calendarAppointments.map((a) => a.groupId),
        ...todayGroups.map((g) => g.groupId),
      ]),
    ];
    if (allGroupIds.length > 0) {
      const jobsMap = await getLatestCallJobsForGroups(
        user.tenantId,
        allGroupIds
      ).catch(() => new Map());
      for (const a of calendarAppointments) {
        a.callJob = jobsMap.get(a.groupId) ?? null;
      }
      for (const g of todayGroups) {
        g.callJob = jobsMap.get(g.groupId) ?? null;
      }
    }

    if (activeTab === "calendar" && calendarView === "day") {
      try {
        const scenarios = await getFirmScenarios(user.tenantId);
        const defaultSc = scenarios.find((s) => s.isDefault) ?? scenarios[0];
        if (
          defaultSc &&
          (defaultSc.timing.mode === "days_before" ||
            defaultSc.timing.mode === "same_day")
        ) {
          const pendingGroupsForDay = new Set(
            calendarAppointments
              .filter((a) => a.date === dateIso && a.status === "PENDING")
              .map((a) => a.groupId)
          ).size;
          if (pendingGroupsForDay > 0) {
            const hours = await callingHours(user.tenantId);
            let intervalSeconds = 300;
            if (isSantralConfigured()) {
              try {
                const sub = await santral(user.tenantId).get();
                intervalSeconds = sub.settings.call_interval_seconds;
              } catch {
                // fallback 300s
              }
            }
            const cap = windowCapacity(
              defaultSc.timing.window,
              hours,
              intervalSeconds
            );
            if (pendingGroupsForDay > cap) {
              dayCapacityWarning = {
                day: dateIso,
                count: pendingGroupsForDay,
                capacity: cap,
                windowLabel: `${defaultSc.timing.window.start}–${defaultSc.timing.window.end}`,
              };
            }
          }
        }
      } catch {
        // non-fatal
      }
    }
  }
  const staffOptions = staffRows.map((u) => ({ id: u.id, label: u.fullName }));
  const serviceOptions = serviceRows.map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    durationMinutes: s.durationMinutes,
    price: Number(s.price),
    colorTag: s.colorTag,
    specialistIds: s.specialists
      .map((sp) => sp.userId)
      .filter((id) => activeStaffIds.has(id)),
  }));
  const customerOptions = customerRows.map((c) => ({
    id: c.id,
    label: c.fullName,
    description: canViewPhone
      ? formatDisplayPhone(c.phoneRaw)
      : maskPhone(c.phoneRaw),
  }));

  return (
    <AppointmentsWorkspace
      activeTab={activeTab}
      calendarView={calendarView}
      dateIso={dateIso}
      weekStartIso={weekStartIso}
      monthIso={monthIso}
      calendarAppointments={calendarAppointments}
      todayGroups={todayGroups}
      initialPendingCount={pendingCount}
      customers={customerOptions}
      services={serviceOptions}
      staff={staffOptions}
      workingHours={workingHours}
      schedulingSettings={schedulingSettings}
      permissions={permissions}
      tenant={tenantCtx}
      autoOpenNew={autoOpenNew}
      callScenarios={callScenarios}
      dayCapacityWarning={dayCapacityWarning}
    />
  );
}
