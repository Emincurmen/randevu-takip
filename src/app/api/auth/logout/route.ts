import { NextResponse } from "next/server";
import { logActivity } from "@/lib/audit";
import { destroyCurrentSession, getSessionUser } from "@/lib/auth/session";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (user) {
      await logActivity({
        tenantId: user.tenantId,
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.isSuperAdmin ? "SUPER_ADMIN" : user.role,
        action: "auth_logout",
        targetType: "user",
        targetId: user.id,
        targetLabel: user.fullName,
        description: `${user.fullName} oturumu kapattı.`,
      }).catch(() => undefined);
    }
    await destroyCurrentSession();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/auth/logout]", err);
    return NextResponse.json({ ok: true });
  }
}
