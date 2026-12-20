import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, requireTenantUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/permissions";
import { buildPaginationMeta } from "@/lib/pagination";
import { computeChurnRisk } from "@/lib/analytics/churn";
import { formatDisplayPhone, maskPhone } from "@/lib/phone";
import { summarizeServiceNames } from "@/lib/utils";
import { CustomerDetailClient } from "@/features/customers/customer-detail-client";
import type {
  CustomerAppointmentItem,
  CustomerDetailData,
  CustomerTransactionItem,
} from "@/features/customers/types";

function extractTopServices(snapshots: unknown[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const snap of snapshots) {
    if (!Array.isArray(snap)) continue;
    for (const item of snap) {
      if (item && typeof item === "object") {
        const obj = item as { serviceName?: string; name?: string };
        const name = (obj.serviceName ?? obj.name ?? "").trim();
        if (!name) continue;
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
}

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ customerId: string }>;
}) {
  const user = await requireTenantUser();
  requirePermission(user, "customers_view");

  const { customerId } = await params;
  const canViewPhone = hasPermission(user, "customers_view_phone");
  const canManage = hasPermission(user, "customers_manage");
  const canDelete = canManage && user.role === "ADMIN";
  const canEditAiProfile = hasPermission(user, "customers_notes_traits");
  const canCreateAppointment = hasPermission(user, "appointments_create");
  const canViewAllAppointments = hasPermission(user, "appointments_view_all");

  const customer = await db.customer.findFirst({
    where: { id: customerId, tenantId: user.tenantId },
    include: {
      notes: {
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      },
    },
  });

  if (!customer) {
    notFound();
  }

  const apptWhere = {
    tenantId: user.tenantId,
    customerId: customer.id,
    ...(!canViewAllAppointments ? { staffId: user.id } : {}),
  };
  const txWhere = { tenantId: user.tenantId, customerId: customer.id };

  const [apptTotal, apptRows, txTotal, txRows, allCompletedSnapshots] =
    await Promise.all([
      db.appointment.count({ where: apptWhere }),
      db.appointment.findMany({
        where: apptWhere,
        include: { group: { select: { source: true } } },
        orderBy: [{ date: "desc" }, { startTime: "desc" }],
        take: 10,
      }),
      db.transaction.count({ where: txWhere }),
      db.transaction.findMany({
        where: txWhere,
        include: { staffShares: true },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 10,
      }),
      db.appointment.findMany({
        where: {
          tenantId: user.tenantId,
          customerId: customer.id,
          status: { in: ["COMPLETED", "CONFIRMED", "PENDING"] },
        },
        select: { servicesSnapshot: true },
        take: 100,
      }),
    ]);

  const { risk, daysSinceLastVisit } = computeChurnRisk(
    customer,
    user.tenant.timezone
  );

  const initialAppointments: CustomerAppointmentItem[] = apptRows.map((a) => ({
    id: a.id,
    groupId: a.groupId,
    date: a.date,
    startTime: a.startTime,
    endTime: a.endTime,
    durationMinutes: a.durationMinutes,
    staffId: a.staffId,
    staffName: a.staffName,
    servicesLabel: summarizeServiceNames(a.servicesSnapshot),
    status: a.status,
    price: Number(a.price),
    customerPhoneDisplay: canViewPhone
      ? formatDisplayPhone(a.customerPhone)
      : maskPhone(a.customerPhone),
    source: a.group.source,
    confirmationMethod: a.confirmationMethod,
    whatsappSentCount: a.whatsappSentCount,
  }));

  const initialTransactions: CustomerTransactionItem[] = txRows.map((t) => ({
    id: t.id,
    groupId: t.groupId,
    date: t.date,
    servicesLabel: summarizeServiceNames(t.servicesSnapshot),
    totalAmount: Number(t.totalAmount),
    paymentMethod: t.paymentMethod,
    createdAt: t.createdAt.toISOString(),
    staffShares: t.staffShares.map((s) => ({
      id: s.id,
      staffId: s.staffId,
      staffName: s.staffName,
      amount: Number(s.amount),
      serviceCount: s.serviceCount,
    })),
  }));

  const detailData: CustomerDetailData = {
    id: customer.id,
    fullName: customer.fullName,
    phoneDisplay: canViewPhone
      ? formatDisplayPhone(customer.phoneNormalized)
      : maskPhone(customer.phoneNormalized),
    phoneRawForEdit: canViewPhone
      ? formatDisplayPhone(customer.phoneNormalized)
      : null,
    phoneWhatsapp: canViewPhone ? customer.phoneNormalized : null,
    telHref: canViewPhone ? `tel:+${customer.phoneNormalized}` : null,
    email: customer.email,
    birthDate: customer.birthDate ? customer.birthDate.toISOString().slice(0, 10) : null,
    gender: customer.gender,
    isArchived: customer.isArchived,
    tags: customer.tags,
    communicationPreference: customer.communicationPreference,
    preferredTimeOfDay: customer.preferredTimeOfDay,
    priceSensitivity: customer.priceSensitivity,
    positiveTraits: customer.positiveTraits,
    negativeTraits: customer.negativeTraits,
    goodTraitsNote: customer.goodTraitsNote,
    badTraitsNote: customer.badTraitsNote,
    allergiesOrSensitivities: customer.allergiesOrSensitivities,
    aiProfileSummary: customer.aiProfileSummary,
    totalSpent: Number(customer.totalSpent),
    visitCount: customer.visitCount,
    noShowCount: customer.noShowCount,
    cancelCount: customer.cancelCount,
    lastVisitAt: customer.lastVisitAt ? customer.lastVisitAt.toISOString() : null,
    avgDaysBetweenVisits: customer.avgDaysBetweenVisits,
    churnRisk: risk,
    daysSinceLastVisit,
    createdAt: customer.createdAt.toISOString(),
    notes: customer.notes.map((n) => ({
      id: n.id,
      type: n.type,
      text: n.text,
      isPinned: n.isPinned,
      authorId: n.authorId,
      authorName: n.authorName,
      createdAt: n.createdAt.toISOString(),
    })),
    topServices: extractTopServices(
      allCompletedSnapshots.map((s) => s.servicesSnapshot)
    ),
    initialAppointments: {
      items: initialAppointments,
      pagination: buildPaginationMeta(1, 10, apptTotal),
    },
    initialTransactions: {
      items: initialTransactions,
      pagination: buildPaginationMeta(1, 10, txTotal),
    },
  };

  return (
    <CustomerDetailClient
      customer={detailData}
      currency={user.tenant.currency}
      customerLabel={user.tenant.terminology.customerLabel}
      permissions={{
        canViewPhone,
        canManage,
        canDelete,
        canEditAiProfile,
        canCreateAppointment,
      }}
    />
  );
}
