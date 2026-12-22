import * as React from "react";
import { redirect } from "next/navigation";
import { requireTenantUser } from "@/lib/auth/guards";
import { CallsListClient } from "@/features/calls/components/calls-list-client";

export const dynamic = "force-dynamic";

export default async function CallsPage() {
  const user = await requireTenantUser();
  if (!user.tenant.callModuleEnabled) {
    redirect("/settings?tab=calls");
  }
  return (
    <React.Suspense fallback={null}>
      <CallsListClient />
    </React.Suspense>
  );
}
