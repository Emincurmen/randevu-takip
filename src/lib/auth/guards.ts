import { redirect } from "next/navigation";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import {
  getSessionUser,
  type SessionTenantSummary,
  type SessionUser,
} from "./session";

export type TenantSessionUser = SessionUser & {
  tenantId: string;
  tenant: SessionTenantSummary;
};

/**
 * Server Component guard: requires an authenticated tenant user.
 * Redirects Super-Admin to /admin and unauthenticated users to /login.
 */
export async function requireTenantUser(): Promise<TenantSessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.isSuperAdmin) {
    redirect("/admin");
  }
  if (!user.tenantId || !user.tenant) {
    redirect("/login");
  }
  return user as TenantSessionUser;
}

/**
 * Server Component guard: requires an authenticated Super-Admin.
 */
export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (!user.isSuperAdmin) {
    redirect("/");
  }
  return user;
}

/**
 * Server Component guard: checks permission and redirects to /appointments or / if denied.
 */
export function requirePermission(user: SessionUser, key: PermissionKey): void {
  if (!hasPermission(user, key)) {
    if (key !== "dashboard_view" && hasPermission(user, "dashboard_view")) {
      redirect("/");
    }
    redirect("/appointments");
  }
}

/**
 * Server Action & API Route guard: NEVER throws redirect — returns structured result.
 */
export function assertPermission(
  user: SessionUser | null | undefined,
  key: PermissionKey
): { ok: true } | { ok: false; error: string } {
  if (!user) {
    return { ok: false, error: "Oturum açmanız gerekiyor." };
  }
  if (!hasPermission(user, key)) {
    return { ok: false, error: "Bu işlem için yetkiniz bulunmuyor." };
  }
  return { ok: true };
}
