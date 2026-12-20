import type { Metadata } from "next";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AdminHeader } from "@/features/admin/components/admin-header";
import { AdminSidebar } from "@/features/admin/components/admin-sidebar";
import { requireSuperAdmin } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: {
    default: "Süper Admin Paneli",
    template: "%s | RandevuTakip Admin",
  },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireSuperAdmin();

  return (
    <SidebarProvider>
      <AdminSidebar
        user={{
          fullName: user.fullName,
          email: user.email,
        }}
      />
      <SidebarInset className="min-w-0">
        <AdminHeader />
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
