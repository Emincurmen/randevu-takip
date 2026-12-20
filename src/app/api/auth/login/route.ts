import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { hasPermission, resolvePermissions } from "@/lib/permissions";

const loginSchema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta adresi girin."),
  password: z.string().min(1, "Şifre zorunludur."),
});

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    const ipLimit = await checkRateLimit(`auth:login:ip:${ip}`, 20, 60);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Çok fazla giriş denemesi yapıldı. Lütfen biraz bekleyin." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Geçersiz giriş bilgileri." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const emailLimit = await checkRateLimit(`auth:login:email:${email}`, 10, 300);
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Bu hesap için çok fazla deneme yapıldı. 5 dakika sonra tekrar deneyin." },
        { status: 429 }
      );
    }

    const user = await db.user.findUnique({
      where: { email },
      include: {
        tenant: {
          include: { subscription: true },
        },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "E-posta veya şifre hatalı." },
        { status: 401 }
      );
    }

    const passwordValid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!passwordValid) {
      return NextResponse.json(
        { error: "E-posta veya şifre hatalı." },
        { status: 401 }
      );
    }

    if (!user.isSuperAdmin) {
      if (!user.tenant || !user.tenant.isActive) {
        return NextResponse.json(
          {
            error:
              user.tenant?.suspendedReason ||
              "İşletme hesabınız şu anda askıya alınmış durumda. Lütfen yönetici ile iletişime geçin.",
          },
          { status: 403 }
        );
      }
      if (user.tenant.subscription?.status === "SUSPENDED") {
        return NextResponse.json(
          { error: "İşletme aboneliğiniz askıya alınmış durumda." },
          { status: 403 }
        );
      }
    }

    await createSession(user.id, {
      ipAddress: ip,
      userAgent: request.headers.get("user-agent"),
    });

    await db.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await logActivity({
      tenantId: user.tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.isSuperAdmin ? "SUPER_ADMIN" : user.role,
      action: "auth_login",
      targetType: "user",
      targetId: user.id,
      targetLabel: user.fullName,
      description: `${user.fullName} oturum açtı.`,
    });

    const permissions = resolvePermissions(user.role, user.permissions);
    const defaultRedirect = user.isSuperAdmin
      ? "/admin"
      : hasPermission({ isSuperAdmin: false, role: user.role, permissions }, "dashboard_view")
        ? "/"
        : "/appointments";

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        isSuperAdmin: user.isSuperAdmin,
        tenantId: user.tenantId,
      },
      redirectTo: defaultRedirect,
    });
  } catch (err) {
    console.error("[api/auth/login]", err);
    return NextResponse.json(
      { error: "Giriş sırasında beklenmeyen bir hata oluştu." },
      { status: 500 }
    );
  }
}
