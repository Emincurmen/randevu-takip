import * as React from "react";
import { redirect } from "next/navigation";
import { CalendarCheck, CheckCircle2, ShieldCheck, Users } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "Giriş Yap",
};

const HIGHLIGHTS = [
  {
    icon: CalendarCheck,
    title: "Çoklu Uzman & Çapraz Randevu Takvimi",
    description: "Sıfır kaydırmalı gün, hafta ve ay görünümleriyle tüm ekibi tek ekranda planlayın.",
  },
  {
    icon: CheckCircle2,
    title: "Tek Akışlı Teyit Merkezi",
    description: "WhatsApp hatırlatma takibi, veritabanı kayıtlı onaylar ve Santral / NetGSM entegrasyon altyapısı.",
  },
  {
    icon: Users,
    title: "360° Müşteri CRM & Granüler Yetkiler",
    description: "Her çalışan için ayrı görüntüleme/işlem izinleri ve AI analizine hazır müşteri profili.",
  },
];

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    if (user.isSuperAdmin) redirect("/admin");
    if (hasPermission(user, "dashboard_view")) redirect("/");
    redirect("/appointments");
  }

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-12">
      {/* Left: Architectural Login Column */}
      <section className="relative flex flex-col justify-between px-6 py-8 sm:px-10 lg:col-span-6 xl:col-span-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-2xs">
              <CalendarCheck className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-foreground">
              RandevuTakip
            </span>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-[380px] py-12">
          <React.Suspense fallback={null}>
            <LoginForm />
          </React.Suspense>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} RandevuTakip</span>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            Kurumsal SSL Oturum
          </span>
        </div>
      </section>

      {/* Right: Corporate Swiss Panel */}
      <aside className="relative hidden overflow-hidden border-l border-border bg-muted/40 p-12 lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7">
        {/* Subtle dot grid pattern */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full text-border/70"
        >
          <defs>
            <pattern
              id="swiss-dot-grid"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1.5" cy="1.5" r="1" fill="currentColor" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#swiss-dot-grid)" />
        </svg>

        <div className="relative z-10 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          Çok Kiracılı Randevu & CRM Platformu
        </div>

        <div className="relative z-10 max-w-lg space-y-8">
          <div className="space-y-3">
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-foreground xl:text-4xl">
              Operasyonunuzu sade, ölçülebilir ve ölçeklenebilir yönetin.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Güzellik salonları, klinikler, danışmanlık merkezleri ve randevu tabanlı tüm kurumsal işletmeler için tek merkezden yönetim.
            </p>
          </div>

          <div className="space-y-3">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-xl border border-border/80 bg-card/85 p-4 backdrop-blur-sm"
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
                    <Icon className="h-4 w-4" strokeWidth={1.7} />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {item.title}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-6 border-t border-border/70 pt-6 text-xs text-muted-foreground">
          <div>
            <p className="font-semibold text-foreground tabular-nums">6 Tema</p>
            <p>Açık & Koyu Mod Uyumlu</p>
          </div>
          <div className="h-6 w-px bg-border" />
          <div>
            <p className="font-semibold text-foreground tabular-nums">18 Yetki</p>
            <p>Granüler Rol Denetimi</p>
          </div>
          <div className="h-6 w-px bg-border" />
          <div>
            <p className="font-semibold text-foreground">Faz 2 Hazır</p>
            <p>NetGSM / Santral API</p>
          </div>
        </div>
      </aside>
    </main>
  );
}
