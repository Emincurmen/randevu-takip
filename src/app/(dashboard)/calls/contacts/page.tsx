import { redirect } from "next/navigation";
import { requireTenantUser } from "@/lib/auth/guards";
import { CallContactsClient } from "@/features/calls/components/call-contacts-client";

export const dynamic = "force-dynamic";

export default async function CallContactsPage() {
  const user = await requireTenantUser();
  if (!user.tenant.callModuleEnabled) {
    redirect("/settings?tab=calls");
  }
  return <CallContactsClient />;
}
