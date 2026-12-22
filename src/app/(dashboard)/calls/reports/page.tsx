import { redirect } from "next/navigation";
import { requireTenantUser } from "@/lib/auth/guards";
import { CallReportsClient } from "@/features/calls/components/call-reports-client";

export const dynamic = "force-dynamic";

export default async function CallReportsPage() {
  const user = await requireTenantUser();
  if (!user.tenant.callModuleEnabled) {
    redirect("/settings?tab=calls");
  }
  return <CallReportsClient />;
}
