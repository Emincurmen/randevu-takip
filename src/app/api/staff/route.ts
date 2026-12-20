import { NextResponse, type NextRequest } from "next/server";
import type { Prisma, UserRole } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import {
  ALL_PERMISSION_KEYS,
  resolvePermissions,
  type PermissionKey,
} from "@/lib/permissions";

function countCustomOverrides(role: UserRole, rawOverrides: unknown): number {
  if (role === "ADMIN") return 0;
  const defaults = resolvePermissions(role, {});
  const effective = resolvePermissions(role, rawOverrides);
  let count = 0;
  for (const key of ALL_PERMISSION_KEYS) {
    if (effective[key] !== defaults[key]) count++;
  }
  return count;
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  const perm = assertPermission(user, "staff_manage");
  if (!perm.ok) {
    return NextResponse.json({ ok: false, error: perm.error }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const { page, limit, search } = parsePaginationParams(sp);
  const roleParam = sp.get("role");
  const isActiveParam = sp.get("isActive");
  const isBookableParam = sp.get("isBookable");

  const where: Prisma.UserWhereInput = {
    tenantId: user.tenantId,
  };

  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
    ];
  }

  if (roleParam === "ADMIN" || roleParam === "MANAGER" || roleParam === "STAFF") {
    where.role = roleParam;
  }

  if (isActiveParam === "true" || isActiveParam === "false") {
    where.isActive = isActiveParam === "true";
  }

  if (isBookableParam === "true" || isBookableParam === "false") {
    where.isBookable = isBookableParam === "true";
  }

  try {
    const [total, users, activeCount, subscription] = await Promise.all([
      db.user.count({ where }),
      db.user.findMany({
        where,
        orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
        skip: (page - 1) * limit,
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
          serviceSpecialists: {
            select: { serviceId: true },
          },
        },
      }),
      db.user.count({
        where: { tenantId: user.tenantId, isActive: true },
      }),
      db.tenantSubscription.findUnique({
        where: { tenantId: user.tenantId },
        include: { plan: { select: { name: true, maxStaff: true } } },
      }),
    ]);

    const pagination = buildPaginationMeta(page, limit, total);

    const items = users.map((u) => {
      const resolved = resolvePermissions(u.role, u.permissions);
      const rawOverrides: Partial<Record<PermissionKey, boolean>> = {};
      if (
        u.permissions &&
        typeof u.permissions === "object" &&
        !Array.isArray(u.permissions)
      ) {
        const rec = u.permissions as Record<string, unknown>;
        for (const k of ALL_PERMISSION_KEYS) {
          if (typeof rec[k] === "boolean") rawOverrides[k] = rec[k];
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
        permissionOverrides: rawOverrides,
        overrideCount: countCustomOverrides(u.role, u.permissions),
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
      };
    });

    return NextResponse.json({
      ok: true,
      items,
      pagination,
      planLimit: {
        planName: subscription?.plan.name ?? "Standart Paket",
        currentActive: activeCount,
        maxStaff: subscription?.plan.maxStaff ?? 5,
      },
    });
  } catch (err) {
    console.error("[GET /api/staff]", err);
    return NextResponse.json(
      { ok: false, error: "Çalışan listesi yüklenemedi." },
      { status: 500 }
    );
  }
}
