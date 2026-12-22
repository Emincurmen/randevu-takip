// Shared session/permission guard & error mapper for /api/santral/* routes.
import { NextResponse } from "next/server";
import { getSessionUser, type SessionTenantSummary, type SessionUser } from "@/lib/auth/session";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import { SantralError } from "./client";

type AuthorizedResult =
  | {
      ok: true;
      user: SessionUser & { tenantId: string; tenant: SessionTenantSummary };
      firmId: string;
    }
  | { ok: false; response: NextResponse };

/**
 * Every Santral route MUST call this helper.
 * firmId is derived strictly from the authenticated session — never from browser input.
 */
export async function requireSantralTenant(
  required?: PermissionKey | PermissionKey[],
  options?: { allowWhenModuleDisabled?: boolean }
): Promise<AuthorizedResult> {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Oturum açmanız gerekiyor." },
        { status: 401 }
      ),
    };
  }

  if (!options?.allowWhenModuleDisabled && !user.tenant.callModuleEnabled) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          code: "MODULE_DISABLED",
          error: "Otomatik arama modülü aboneliğinizde aktif değil.",
        },
        { status: 403 }
      ),
    };
  }

  if (required) {
    const keys = Array.isArray(required) ? required : [required];
    const allowed = keys.some((k) => hasPermission(user, k));
    if (!allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          { ok: false, error: "Bu işlem için yetkiniz bulunmuyor." },
          { status: 403 }
        ),
      };
    }
  }

  return {
    ok: true,
    user: user as SessionUser & { tenantId: string; tenant: SessionTenantSummary },
    firmId: user.tenantId,
  };
}

export function santralErrorResponse(err: unknown): NextResponse {
  if (err instanceof SantralError) {
    if (err.status === 401) {
      console.error("[santral] UNAUTHORIZED — check SANTRAL_API_KEY configuration");
      return NextResponse.json(
        {
          ok: false,
          code: "UNAVAILABLE",
          error: "Arama servisi şu an kullanılamıyor. Lütfen yöneticiye bildirin.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        code: err.code,
        error: err.message,
        details: err.details,
      },
      { status: err.status >= 400 && err.status < 600 ? err.status : 500 }
    );
  }

  console.error("[santral] unexpected route error", err);
  return NextResponse.json(
    {
      ok: false,
      code: "INTERNAL",
      error: "Arama servisi ile iletişim sırasında beklenmeyen bir hata oluştu.",
    },
    { status: 500 }
  );
}
