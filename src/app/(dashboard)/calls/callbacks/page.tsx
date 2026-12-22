import { redirect } from "next/navigation";
import { requireTenantUser } from "@/lib/auth/guards";
import { CallbacksClient } from "@/features/calls/components/callbacks-client";

export const dynamic = "force-dynamic";

export default async function CallbacksPage() {
  const user = await requireTenantUser();
  if (!user.tenant.callModuleEnabled) {
    redirect("/settings?tab=calls");
  }
  return <CallbacksClient />;
}
