import type { BusinessType } from "@prisma/client";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

export interface PublicTenantRecord {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  phone: string;
  address: string;
  email: string;
  timezone: string;
  currency: string;
  allowedOrigins: string;
  terminology: unknown;
  isActive: boolean;
  subscription: {
    publicBookingEnabled: boolean;
    callModuleEnabled: boolean;
    status: string;
  } | null;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function buildPublicCorsHeaders(
  origin: string | null,
  allowedOriginsRaw: string
): HeadersInit {
  const allowedList = allowedOriginsRaw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  let allowOrigin = "*";
  if (allowedList.length > 0) {
    allowOrigin = origin && allowedList.includes(origin) ? origin : allowedList[0];
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export async function resolvePublicTenant(
  tenantSlug: string
): Promise<PublicTenantRecord | null> {
  if (!tenantSlug || !/^[a-z0-9-]+$/i.test(tenantSlug)) return null;
  const tenant = await db.tenant.findUnique({
    where: { slug: tenantSlug.toLowerCase() },
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      phone: true,
      address: true,
      email: true,
      timezone: true,
      currency: true,
      allowedOrigins: true,
      terminology: true,
      isActive: true,
      subscription: {
        select: {
          publicBookingEnabled: true,
          callModuleEnabled: true,
          status: true,
        },
      },
    },
  });
  return tenant;
}

export function isPublicBookingAllowed(tenant: PublicTenantRecord): boolean {
  if (!tenant.isActive) return false;
  if (!tenant.subscription) return true;
  if (
    tenant.subscription.status === "SUSPENDED" ||
    tenant.subscription.status === "CANCELLED" ||
    tenant.subscription.status === "EXPIRED"
  ) {
    return false;
  }
  return tenant.subscription.publicBookingEnabled;
}

export async function publicRateLimit(
  request: Request,
  bucket: string,
  maxRequests: number,
  windowSeconds: number
) {
  const ip = getClientIp(request);
  return checkRateLimit(`pub:${bucket}:${ip}`, maxRequests, windowSeconds);
}

export function tooManyRequestsResponse(headers: HeadersInit) {
  return NextResponse.json(
    { ok: false, error: "Çok fazla istek gönderildi. Lütfen daha sonra tekrar deneyin." },
    { status: 429, headers }
  );
}
