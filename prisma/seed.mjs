import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEFAULT_PLANS = [
  {
    code: "starter",
    name: "Başlangıç",
    description: "Küçük ve yeni başlayan işletmeler için temel randevu ve müşteri yönetimi.",
    monthlyPrice: 990,
    yearlyPrice: 9900,
    maxStaff: 3,
    maxMonthlyAppointments: 500,
    includesCallModule: false,
    includesPublicBooking: true,
    includesAnalytics: false,
    isActive: true,
    sortOrder: 1,
  },
  {
    code: "pro",
    name: "Profesyonel",
    description: "Büyüyen ekipler için gelişmiş analitik, WhatsApp şablonları ve tam yetki yönetimi.",
    monthlyPrice: 1990,
    yearlyPrice: 19900,
    maxStaff: 10,
    maxMonthlyAppointments: 2500,
    includesCallModule: false,
    includesPublicBooking: true,
    includesAnalytics: true,
    isActive: true,
    sortOrder: 2,
  },
  {
    code: "enterprise",
    name: "Kurumsal",
    description: "Çok uzmanlı merkezler için sınırsız randevu, özel terminoloji ve sesli arama altyapısı.",
    monthlyPrice: 3490,
    yearlyPrice: 34900,
    maxStaff: 50,
    maxMonthlyAppointments: null,
    includesCallModule: true,
    includesPublicBooking: true,
    includesAnalytics: true,
    isActive: true,
    sortOrder: 3,
  },
];

async function main() {
  console.log("[seed] Abonelik paketleri kontrol ediliyor...");
  for (const plan of DEFAULT_PLANS) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      create: plan,
      update: {
        name: plan.name,
        description: plan.description,
        monthlyPrice: plan.monthlyPrice,
        yearlyPrice: plan.yearlyPrice,
        maxStaff: plan.maxStaff,
        maxMonthlyAppointments: plan.maxMonthlyAppointments,
        includesCallModule: plan.includesCallModule,
        includesPublicBooking: plan.includesPublicBooking,
        includesAnalytics: plan.includesAnalytics,
        isActive: plan.isActive,
        sortOrder: plan.sortOrder,
      },
    });
  }
  console.log("[seed] 3 paket hazır.");

  const envEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.SUPER_ADMIN_PASSWORD?.trim();
  const isProd = process.env.NODE_ENV === "production";

  const adminEmail = envEmail || (isProd ? "" : "admin@randevutakip.local");
  const adminPassword = envPassword || (isProd ? "" : "Admin123!");

  if (!adminEmail || !adminPassword) {
    console.log(
      "[seed] SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD tanımlı değil; Süper Admin oluşturma atlandı."
    );
    return;
  }

  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.create({
      data: {
        tenantId: null,
        isSuperAdmin: true,
        fullName: "Platform Yöneticisi",
        email: adminEmail,
        phone: "",
        passwordHash,
        role: "ADMIN",
        isActive: true,
        isBookable: false,
        permissions: {},
      },
    });
    console.log(`[seed] Süper Admin oluşturuldu: ${adminEmail}`);
  } else {
    console.log(`[seed] Süper Admin zaten mevcut: ${adminEmail}`);
  }
}

main()
  .catch((err) => {
    console.error("[seed] Hata:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
