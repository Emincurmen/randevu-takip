import { db } from "@/lib/db";
import { requirePermission, requireTenantUser } from "@/lib/auth/guards";
import { buildPaginationMeta } from "@/lib/pagination";
import {
  ALL_PERMISSION_KEYS,
  resolvePermissions,
  type PermissionKey,
} from "@/lib/permissions";
import { StaffClient } from "@/features/staff/components/staff-client";
import type { StaffListItem } from "@/features/staff/types";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const user = await requireTenantUser();
  requirePermission(user, "staff_manage");

  const tenantId = user.tenantId;
  const limit = 20;

  const [total, users, activeCount, subscription, services] = await Promise.all([
    db.user.count({ where: { tenantId } }),
    db.user.findMany({
      where: { tenantId },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      take: limit,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        avatarUrl: true,
        role: true,
        isActive: true,
        isBookable: true,
        permissions: true,
        lastLoginAt: true,
        createdAt: true,
        serviceSpecialists: { select: { serviceId: true } },
      },
    }),
    db.user.count({ where: { tenantId, isActive: true } }),
    db.tenantSubscription.findUnique({
      where: { tenantId },
      include: { plan: { select: { name: true, maxStaff: true } } },
    }),
    db.service.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, category: true, isActive: true },
    }),
  ]);

  const initialItems: StaffListItem[] = users.map((u) => {
    const resolved = resolvePermissions(u.role, u.permissions);
    const defaults = resolvePermissions(u.role, {});
    const overrides: Partial<Record<PermissionKey, boolean>> = {};
    let overrideCount = 0;

    if (
      u.role !== "ADMIN" &&
      u.permissions &&
      typeof u.permissions === "object" &&
      !Array.isArray(u.permissions)
    ) {
      const rec = u.permissions as Record<string, unknown>;
      for (const k of ALL_PERMISSION_KEYS) {
        if (typeof rec[k] === "boolean") overrides[k] = rec[k];
      }
    }
    if (u.role !== "ADMIN") {
      for (const k of ALL_PERMISSION_KEYS) {
        if (resolved[k] !== defaults[k]) overrideCount++;
      }
    }

    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      avatarUrl: u.avatarUrl,
      role: u.role,
      isActive: u.isActive,
      isBookable: u.isBookable,
      serviceIds: u.serviceSpecialists.map((ss) => ss.serviceId),
      serviceCount: u.serviceSpecialists.length,
      permissions: resolved,
      permissionOverrides: overrides,
      overrideCount,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
    };
  });

  return (
    <StaffClient
      initialItems={initialItems}
      initialPagination={buildPaginationMeta(1, limit, total)}
      initialPlanLimit={{
        planName: subscription?.plan.name ?? "Standart Paket",
        currentActive: activeCount,
        maxStaff: subscription?.plan.maxStaff ?? 5,
      }}
      services={services}
      actorId={user.id}
      actorRole={user.role}
      actorPermissions={user.permissions}
      specialistLabel={user.tenant.terminology.specialistLabel}
    />
  );
}
