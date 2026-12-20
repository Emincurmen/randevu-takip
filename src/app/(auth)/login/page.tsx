import * as React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "Giriş Yap",
};

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    if (user.isSuperAdmin) redirect("/admin");
    if (hasPermission(user, "dashboard_view")) redirect("/");
    redirect("/appointments");
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-accent/40 p-4">
      <React.Suspense fallback={null}>
        <LoginForm />
      </React.Suspense>
      <p className="mt-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} RandevuTakip • Çok Kiracılı Randevu ve CRM Platformu
      </p>
    </main>
  );
}
