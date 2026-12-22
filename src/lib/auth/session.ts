import crypto from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import type { BusinessType, SubscriptionStatus, UserRole } from "@prisma/client";
import { db } from "@/lib/db";
import { resolvePermissions, type StaffPermissions } from "@/lib/permissions";
import { getTerminology, type TenantTerminology } from "@/lib/terminology";
import { resolveThemeConfig, sanitizeThemeConfig, type ThemeConfig } from "@/lib/theme";
import { SESSION_COOKIE_NAME, SESSION_TTL_MS } from "./constants";

export interface SessionTenantSummary {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  terminology: TenantTerminology;
  timezone: string;
  currency: string;
  isActive: boolean;
  subscriptionStatus: SubscriptionStatus | null;
  callModuleEnabled: boolean;
  publicBookingEnabled: boolean;
  analyticsEnabled: boolean;
  themeConfig: ThemeConfig;
  whatsappDefaultTemplateId: string;
  whatsappCustomTemplate: string;
  autoCompleteEnabled: boolean;
}

export interface SessionUser {
  id: string;
  tenantId: string | null;
  isSuperAdmin: boolean;
  fullName: string;
  email: string;
  phone: string;
  avatarUrl: string | null;
  role: UserRole;
  isBookable: boolean;
  permissions: StaffPermissions;
  themeOverride: Partial<ThemeConfig> | null;
  effectiveTheme: ThemeConfig;
  tenant: SessionTenantSummary | null;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  userId: string,
  meta?: { ipAddress?: string | null; userAgent?: string | null }
): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent?.slice(0, 500) ?? null,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      process.env.NODE_ENV === "production" &&
      process.env.COOKIE_SECURE !== "false",
    path: "/",
    expires: expiresAt,
  });

  return { token, expiresAt };
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const tokenHash = hashSessionToken(token);
    await db.session.deleteMany({ where: { tokenHash } }).catch(() => undefined);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}

export async function revokeTenantSessions(tenantId: string): Promise<void> {
  await db.session.deleteMany({
    where: {
      user: { tenantId },
    },
  });
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const session = await db.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          tenant: {
            include: {
              subscription: true,
              settings: true,
            },
          },
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt <= new Date()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  const user = session.user;
  if (!user.isActive) return null;

  let tenantSummary: SessionTenantSummary | null = null;

  if (!user.isSuperAdmin) {
    if (!user.tenant || !user.tenant.isActive) return null;
    const sub = user.tenant.subscription;
    if (sub && sub.status === "SUSPENDED") return null;

    const settings = user.tenant.settings;
    const themeConfig = resolveThemeConfig(settings?.themeConfig);
    tenantSummary = {
      id: user.tenant.id,
      name: user.tenant.name,
      slug: user.tenant.slug,
      businessType: user.tenant.businessType,
      terminology: getTerminology(user.tenant.businessType, user.tenant.terminology),
      timezone: user.tenant.timezone || "Europe/Istanbul",
      currency: user.tenant.currency || "TRY",
      isActive: user.tenant.isActive,
      subscriptionStatus: sub?.status ?? null,
      callModuleEnabled: Boolean(sub?.callModuleEnabled),
      publicBookingEnabled: sub ? sub.publicBookingEnabled : true,
      analyticsEnabled: sub ? sub.analyticsEnabled : true,
      themeConfig,
      whatsappDefaultTemplateId:
        settings?.whatsappDefaultTemplateId ?? "polite_confirmation",
      whatsappCustomTemplate: settings?.whatsappCustomTemplate ?? "",
      autoCompleteEnabled: settings ? settings.autoCompleteEnabled : true,
    };
  }

  const themeOverride = user.themeOverride
    ? sanitizeThemeConfig(user.themeOverride)
    : null;
  const effectiveTheme = resolveThemeConfig(
    user.isSuperAdmin ? { palette: "slate" } : tenantSummary?.themeConfig,
    themeOverride
  );

  return {
    id: user.id,
    tenantId: user.tenantId,
    isSuperAdmin: user.isSuperAdmin,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    role: user.role,
    isBookable: user.isBookable,
    permissions: resolvePermissions(user.role, user.permissions),
    themeOverride,
    effectiveTheme,
    tenant: tenantSummary,
  };
});
