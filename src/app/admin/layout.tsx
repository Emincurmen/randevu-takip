import type { Metadata } from "next";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { ThemeHydrator } from "@/components/theme-hydrator";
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
    <>
      <ThemeHydrator userId={user.id} theme={user.effectiveTheme} />
      <SidebarProvider>
        <AdminSidebar
          user={{
            fullName: user.fullName,
            email: user.email,
          }}
        />
        <SidebarInset className="min-w-0">
          <AdminHeader />
          <div className="flex-1 p-4 md:p-6 lg:p-7">
            <div className="mx-auto w-full max-w-[1440px]">{children}</div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </>
  );
}
