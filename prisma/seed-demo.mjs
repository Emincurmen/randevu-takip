import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEFAULT_WORKING_HOURS = {
  mon: { open: "09:00", close: "19:00", isOpen: true },
  tue: { open: "09:00", close: "19:00", isOpen: true },
  wed: { open: "09:00", close: "19:00", isOpen: true },
  thu: { open: "09:00", close: "19:00", isOpen: true },
  fri: { open: "09:00", close: "19:00", isOpen: true },
  sat: { open: "10:00", close: "17:00", isOpen: true },
  sun: { open: "10:00", close: "17:00", isOpen: false },
};

const DEFAULT_THEME = {
  palette: "ocean",
  mode: "light",
  fontFamily: "fira",
  fontScale: "md",
  radius: "balanced",
};

function getDateKeyOffset(daysOffset = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

async function main() {
  const proPlan = await prisma.subscriptionPlan.findUnique({ where: { code: "pro" } });
  if (!proPlan) {
    throw new Error("Önce prisma/seed.mjs çalıştırılmalı (pro paketi bulunamadı).");
  }

  const slug = "aura-guzellik";
  const existing = await prisma.tenant.findUnique({ where: { slug } });
  if (existing) {
    console.log("[seed-demo] Demo işletme zaten mevcut, atlanıyor.");
    return;
  }

  console.log("[seed-demo] Demo işletme oluşturuluyor: Aura Güzellik Merkezi...");

  const now = new Date();
  const oneYearLater = new Date(now);
  oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);

  const tenant = await prisma.tenant.create({
    data: {
      name: "Aura Güzellik Merkezi",
      slug,
      businessType: "BEAUTY_SALON",
      terminology: {
        businessLabel: "Güzellik Salonu",
        specialistLabel: "Uzman",
        customerLabel: "Müşteri",
        serviceLabel: "Hizmet",
        appointmentLabel: "Randevu",
      },
      phone: "0212 555 01 99",
      address: "Bağdat Cad. No:142, Kadıköy / İstanbul",
      email: "iletisim@auraguzellik.local",
      timezone: "Europe/Istanbul",
      currency: "TRY",
      bookingSiteUrl: "https://randevu.auraguzellik.local",
      isActive: true,
    },
  });

  const subscription = await prisma.tenantSubscription.create({
    data: {
      tenantId: tenant.id,
      planId: proPlan.id,
      billingCycle: "YEARLY",
      status: "ACTIVE",
      startsAt: now,
      endsAt: oneYearLater,
      autoRenew: true,
      priceAmount: proPlan.yearlyPrice,
      callModuleEnabled: false,
      publicBookingEnabled: true,
      analyticsEnabled: true,
      notes: "Demo kurumsal abonelik",
    },
  });

  const lastMonth = new Date(now);
  lastMonth.setMonth(lastMonth.getMonth() - 1);
  await prisma.subscriptionInvoice.createMany({
    data: [
      {
        tenantId: tenant.id,
        subscriptionId: subscription.id,
        planName: proPlan.name,
        billingCycle: "YEARLY",
        amount: proPlan.yearlyPrice,
        currency: "TRY",
        periodStart: now,
        periodEnd: oneYearLater,
        status: "PAID",
        paymentMethod: "Havale / EFT",
        notes: "Yıllık peşin ödeme",
        paidAt: now,
      },
      {
        tenantId: tenant.id,
        subscriptionId: subscription.id,
        planName: "Başlangıç",
        billingCycle: "MONTHLY",
        amount: 990,
        currency: "TRY",
        periodStart: lastMonth,
        periodEnd: now,
        status: "PAID",
        paymentMethod: "Kredi Kartı",
        notes: "Önceki dönem",
        paidAt: lastMonth,
      },
    ],
  });

  await prisma.tenantSettings.create({
    data: {
      tenantId: tenant.id,
      workingHours: DEFAULT_WORKING_HOURS,
      serviceRecoveryMinutes: 20,
      schedulingSlotMinutes: 30,
      crossStaffTransitionMinutes: 10,
      autoCompleteEnabled: true,
      autoCompleteGraceMinutes: 0,
      whatsappDefaultTemplateId: "polite_confirmation",
      whatsappCustomTemplate: "",
      themeConfig: DEFAULT_THEME,
    },
  });

  await prisma.tenantCallIntegration.create({
    data: {
      tenantId: tenant.id,
      isEnabled: false,
      provider: "MOCK",
    },
  });

  const demoPasswordHash = await bcrypt.hash("Demo123!", 12);

  const adminUser = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      isSuperAdmin: false,
      fullName: "Selin Kaya",
      email: "selin@auraguzellik.local",
      phone: "0532 100 20 30",
      passwordHash: demoPasswordHash,
      role: "ADMIN",
      isActive: true,
      isBookable: true,
      permissions: {},
    },
  });

  const staff1 = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      isSuperAdmin: false,
      fullName: "Deniz Yılmaz",
      email: "deniz@auraguzellik.local",
      phone: "0533 200 30 40",
      passwordHash: demoPasswordHash,
      role: "MANAGER",
      isActive: true,
      isBookable: true,
      permissions: {
        dashboard_view: true,
        appointments_view_all: true,
        appointments_view_own: true,
        appointments_create: true,
        appointments_edit: true,
        appointments_cancel: true,
        appointments_confirm: true,
        appointments_whatsapp: true,
        customers_view: true,
        customers_view_phone: true,
        customers_manage: true,
        customers_notes_traits: true,
        services_manage: true,
        staff_manage: false,
        analytics_view: true,
        logs_view: true,
        settings_manage: false,
        data_management: false,
      },
    },
  });

  const staff2 = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      isSuperAdmin: false,
      fullName: "Elif Demir",
      email: "elif@auraguzellik.local",
      phone: "0534 300 40 50",
      passwordHash: demoPasswordHash,
      role: "STAFF",
      isActive: true,
      isBookable: true,
      permissions: {
        dashboard_view: false,
        appointments_view_all: false,
        appointments_view_own: true,
        appointments_create: false,
        appointments_edit: false,
        appointments_cancel: false,
        appointments_confirm: true,
        appointments_whatsapp: false,
        customers_view: true,
        customers_view_phone: false,
        customers_manage: false,
        customers_notes_traits: true,
        services_manage: false,
        staff_manage: false,
        analytics_view: false,
        logs_view: false,
        settings_manage: false,
        data_management: false,
      },
    },
  });

  const serviceDefs = [
    { name: "Cilt Bakımı (Hydrafacial)", category: "Cilt Bakımı", durationMinutes: 60, price: 1800, colorTag: "#0284c7", specialists: [adminUser.id, staff1.id] },
    { name: "Klasik Cilt Bakımı", category: "Cilt Bakımı", durationMinutes: 45, price: 1100, colorTag: "#0ea5e9", specialists: [adminUser.id, staff1.id] },
    { name: "Kalıcı Oje", category: "Tırnak", durationMinutes: 45, price: 650, colorTag: "#be185d", specialists: [staff2.id] },
    { name: "Manikür & Pedikür", category: "Tırnak", durationMinutes: 60, price: 950, colorTag: "#e11d48", specialists: [staff2.id] },
    { name: "Kaş Laminasyon", category: "Kaş & Kirpik", durationMinutes: 40, price: 850, colorTag: "#059669", specialists: [staff1.id, staff2.id] },
    { name: "İpek Kirpik", category: "Kaş & Kirpik", durationMinutes: 90, price: 1650, colorTag: "#047857", specialists: [staff1.id] },
    { name: "Lazer Epilasyon (Tüm Vücut)", category: "Epilasyon", durationMinutes: 60, price: 2400, colorTag: "#4f46e5", specialists: [adminUser.id] },
    { name: "Bölgesel İncelme Seansı", category: "Vücut", durationMinutes: 45, price: 1400, colorTag: "#b45309", specialists: [adminUser.id, staff1.id] },
  ];

  const createdServices = [];
  for (let i = 0; i < serviceDefs.length; i++) {
    const def = serviceDefs[i];
    const svc = await prisma.service.create({
      data: {
        tenantId: tenant.id,
        name: def.name,
        category: def.category,
        description: `${def.name} profesyonel uygulama seansı.`,
        durationMinutes: def.durationMinutes,
        price: def.price,
        colorTag: def.colorTag,
        isActive: true,
        sortOrder: i,
        specialists: {
          create: def.specialists.map((userId) => ({
            userId,
            tenantId: tenant.id,
          })),
        },
      },
    });
    createdServices.push({ ...svc, specialists: def.specialists });
  }

  const customerDefs = [
    {
      fullName: "Ayşe Şahin",
      phoneRaw: "0532 411 22 33",
      phoneNormalized: "905324112233",
      email: "ayse.sahin@example.com",
      tags: ["VIP", "Düzenli"],
      positiveTraits: ["Dakik", "Paket alımına açık", "Tavsiye ediyor"],
      negativeTraits: [],
      goodTraitsNote: "Aylık cilt bakım paketini düzenli yeniler.",
      preferredTimeOfDay: "MORNING",
      priceSensitivity: "LOW",
      aiProfileSummary: "Yüksek sadakatli VIP müşteri. Sabah seanslarını tercih eder.",
    },
    {
      fullName: "Zeynep Arslan",
      phoneRaw: "0533 522 33 44",
      phoneNormalized: "905335223344",
      tags: ["Düzenli"],
      positiveTraits: ["İletişimi güçlü", "Sakin"],
      negativeTraits: ["Bazen 10 dk gecikebiliyor"],
      allergiesOrSensitivities: "Aseton bazlı ürünlere hafif hassasiyet",
      preferredTimeOfDay: "AFTERNOON",
      priceSensitivity: "MEDIUM",
    },
    {
      fullName: "Merve Öztürk",
      phoneRaw: "0535 633 44 55",
      phoneNormalized: "905356334455",
      tags: ["Yeni"],
      positiveTraits: ["Sorgulayıcı", "Kibar"],
      negativeTraits: [],
      preferredTimeOfDay: "EVENING",
      priceSensitivity: "UNKNOWN",
    },
    {
      fullName: "Fatma Çelik",
      phoneRaw: "0536 744 55 66",
      phoneNormalized: "905367445566",
      tags: ["Risk Altında"],
      positiveTraits: ["Kibar"],
      negativeTraits: ["Son anda erteleyebiliyor"],
      badTraitsNote: "Randevu gününde mutlaka teyit alınmalı.",
      preferredTimeOfDay: "ANY",
      priceSensitivity: "HIGH",
    },
    {
      fullName: "Ece Aydın",
      phoneRaw: "0537 855 66 77",
      phoneNormalized: "905378556677",
      tags: ["VIP"],
      positiveTraits: ["Dakik", "Referans getirdi"],
      negativeTraits: [],
      preferredTimeOfDay: "MORNING",
      priceSensitivity: "LOW",
    },
    {
      fullName: "Burcu Koç",
      phoneRaw: "0538 966 77 88",
      phoneNormalized: "905389667788",
      tags: [],
      positiveTraits: ["Samimi"],
      negativeTraits: [],
      preferredTimeOfDay: "AFTERNOON",
      priceSensitivity: "MEDIUM",
    },
    {
      fullName: "Gamze Yıldız",
      phoneRaw: "0539 177 88 99",
      phoneNormalized: "905391778899",
      tags: ["Düzenli"],
      positiveTraits: ["Dakik", "Ödeme düzenli"],
      negativeTraits: [],
      preferredTimeOfDay: "EVENING",
      priceSensitivity: "LOW",
    },
    {
      fullName: "Derya Aksoy",
      phoneRaw: "0541 288 99 00",
      phoneNormalized: "905412889900",
      tags: [],
      positiveTraits: ["Hızlı karar verir"],
      negativeTraits: ["SMS tercih ediyor"],
      communicationPreference: "SMS",
      preferredTimeOfDay: "MORNING",
      priceSensitivity: "MEDIUM",
    },
    {
      fullName: "İrem Karaca",
      phoneRaw: "0542 399 00 11",
      phoneNormalized: "905423990011",
      tags: ["Yeni"],
      positiveTraits: ["Kibar"],
      negativeTraits: [],
      preferredTimeOfDay: "AFTERNOON",
      priceSensitivity: "UNKNOWN",
    },
    {
      fullName: "Ceren Güneş",
      phoneRaw: "0543 400 11 22",
      phoneNormalized: "905434001122",
      tags: ["VIP", "Düzenli"],
      positiveTraits: ["Dakik", "Paket müşterisi"],
      negativeTraits: [],
      preferredTimeOfDay: "MORNING",
      priceSensitivity: "LOW",
    },
    {
      fullName: "Aslı Kurt",
      phoneRaw: "0544 511 22 33",
      phoneNormalized: "905445112233",
      tags: [],
      positiveTraits: ["Sakin"],
      negativeTraits: [],
      preferredTimeOfDay: "AFTERNOON",
      priceSensitivity: "MEDIUM",
    },
    {
      fullName: "Nihan Bulut",
      phoneRaw: "0545 622 33 44",
      phoneNormalized: "905456223344",
      tags: ["Kayıp Riski"],
      positiveTraits: [],
      negativeTraits: ["Ulaşılması zor"],
      badTraitsNote: "6 aydır gelmedi, geri kazanım araması planlanabilir.",
      preferredTimeOfDay: "ANY",
      priceSensitivity: "HIGH",
    },
  ];

  const createdCustomers = [];
  for (const c of customerDefs) {
    const row = await prisma.customer.create({
      data: {
        tenantId: tenant.id,
        fullName: c.fullName,
        phoneRaw: c.phoneRaw,
        phoneNormalized: c.phoneNormalized,
        email: c.email ?? "",
        gender: "FEMALE",
        tags: c.tags,
        communicationPreference: c.communicationPreference ?? "WHATSAPP",
        preferredTimeOfDay: c.preferredTimeOfDay ?? "ANY",
        priceSensitivity: c.priceSensitivity ?? "UNKNOWN",
        positiveTraits: c.positiveTraits ?? [],
        negativeTraits: c.negativeTraits ?? [],
        goodTraitsNote: c.goodTraitsNote ?? "",
        badTraitsNote: c.badTraitsNote ?? "",
        allergiesOrSensitivities: c.allergiesOrSensitivities ?? "",
        aiProfileSummary: c.aiProfileSummary ?? "",
        createdBy: adminUser.id,
      },
    });
    createdCustomers.push(row);
  }

  // Add sample notes
  await prisma.customerNote.createMany({
    data: [
      {
        tenantId: tenant.id,
        customerId: createdCustomers[0].id,
        authorId: adminUser.id,
        authorName: adminUser.fullName,
        type: "PREFERENCE",
        text: "Bitki çayı tercih ediyor, oda sıcaklığının ılık olmasını seviyor.",
        isPinned: true,
      },
      {
        tenantId: tenant.id,
        customerId: createdCustomers[1].id,
        authorId: staff2.id,
        authorName: staff2.fullName,
        type: "WARNING",
        text: "Hassas cilt nedeniyle düşük asitli ürünler kullanılmalı.",
        isPinned: true,
      },
      {
        tenantId: tenant.id,
        customerId: createdCustomers[3].id,
        authorId: staff1.id,
        authorName: staff1.fullName,
        type: "FOLLOW_UP",
        text: "1 gün önce WhatsApp hatırlatma gönderilmesi önerilir.",
        isPinned: false,
      },
    ],
  });

  const yesterday = getDateKeyOffset(-1);
  const today = getDateKeyOffset(0);
  const tomorrow = getDateKeyOffset(1);

  const sampleGroups = [
    {
      customer: createdCustomers[0],
      staff: adminUser,
      service: createdServices[0],
      date: yesterday,
      startTime: "10:00",
      endTime: "11:30",
      status: "COMPLETED",
      source: "CRM",
      createTx: true,
    },
    {
      customer: createdCustomers[1],
      staff: staff2,
      service: createdServices[2],
      date: yesterday,
      startTime: "13:00",
      endTime: "14:00",
      status: "COMPLETED",
      source: "WEBSITE",
      createTx: true,
    },
    {
      customer: createdCustomers[4],
      staff: staff1,
      service: createdServices[5],
      date: today,
      startTime: "10:00",
      endTime: "12:00",
      status: "CONFIRMED",
      source: "CRM",
    },
    {
      customer: createdCustomers[2],
      staff: staff2,
      service: createdServices[3],
      date: today,
      startTime: "11:00",
      endTime: "12:30",
      status: "PENDING",
      source: "WEBSITE",
    },
    {
      customer: createdCustomers[6],
      staff: adminUser,
      service: createdServices[6],
      date: today,
      startTime: "14:00",
      endTime: "15:30",
      status: "PENDING",
      source: "CRM",
    },
    {
      customer: createdCustomers[3],
      staff: staff1,
      service: createdServices[4],
      date: tomorrow,
      startTime: "10:30",
      endTime: "11:30",
      status: "PENDING",
      source: "WEBSITE",
    },
    {
      customer: createdCustomers[9],
      staff: adminUser,
      service: createdServices[0],
      date: tomorrow,
      startTime: "13:00",
      endTime: "14:30",
      status: "CONFIRMED",
      source: "CRM",
    },
  ];

  for (const item of sampleGroups) {
    const group = await prisma.appointmentGroup.create({
      data: {
        tenantId: tenant.id,
        customerId: item.customer.id,
        date: item.date,
        source: item.source,
        notes: "Demo randevu kaydı",
        createdById: adminUser.id,
      },
    });

    const snapshot = [
      {
        serviceId: item.service.id,
        serviceName: item.service.name,
        durationMinutes: item.service.durationMinutes,
        price: Number(item.service.price),
      },
    ];

    await prisma.appointment.create({
      data: {
        tenantId: tenant.id,
        groupId: group.id,
        legIndex: 0,
        legCount: 1,
        customerId: item.customer.id,
        customerName: item.customer.fullName,
        customerPhone: item.customer.phoneRaw,
        staffId: item.staff.id,
        staffName: item.staff.fullName,
        servicesSnapshot: snapshot,
        rawDurationMinutes: item.service.durationMinutes + 20,
        durationMinutes: 90,
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        status: item.status,
        price: Number(item.service.price),
        confirmedAt: item.status === "CONFIRMED" ? now : null,
        confirmationMethod: item.status === "CONFIRMED" ? "MANUAL_CRM" : "NONE",
      },
    });

    if (item.createTx) {
      const txRow = await prisma.transaction.create({
        data: {
          tenantId: tenant.id,
          customerId: item.customer.id,
          groupId: group.id,
          date: item.date,
          servicesSnapshot: snapshot,
          totalAmount: Number(item.service.price),
          paymentMethod: "CARD",
          createdById: adminUser.id,
        },
      });
      await prisma.transactionStaffShare.create({
        data: {
          tenantId: tenant.id,
          transactionId: txRow.id,
          staffId: item.staff.id,
          staffName: item.staff.fullName,
          amount: Number(item.service.price),
          serviceCount: 1,
        },
      });
      await prisma.customer.update({
        where: { id: item.customer.id },
        data: {
          totalSpent: Number(item.service.price),
          visitCount: 1,
          lastVisitAt: new Date(`${item.date}T12:00:00Z`),
        },
      });
    }
  }

  await prisma.activityLog.create({
    data: {
      tenantId: tenant.id,
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: "ADMIN",
      action: "tenant_created",
      targetType: "tenant",
      targetId: tenant.id,
      targetLabel: tenant.name,
      description: "Demo işletme ve örnek veriler yüklendi.",
    },
  });

  console.log("[seed-demo] Tamamlandı!");
  console.log("  Yönetici: selin@auraguzellik.local / Demo123!");
  console.log("  Müdür:    deniz@auraguzellik.local / Demo123!");
  console.log("  Uzman:    elif@auraguzellik.local  / Demo123!");
}

main()
  .catch((err) => {
    console.error("[seed-demo] Hata:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
