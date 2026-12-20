import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { summarizeServiceNames } from "@/lib/utils";

type ExportEntity = "customers" | "appointments" | "services" | "transactions";

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(";"),
    ...rows.map((r) => r.map(escapeCsvCell).join(";")),
  ];
  // UTF-8 BOM for proper Turkish character rendering in Excel
  return `\uFEFF${lines.join("\r\n")}`;
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  const perm = assertPermission(user, "data_management");
  if (!perm.ok) {
    return NextResponse.json({ ok: false, error: perm.error }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const entityParam = sp.get("entity");
  const format = sp.get("format") === "csv" ? "csv" : "json";

  const validEntities: ExportEntity[] = [
    "customers",
    "appointments",
    "services",
    "transactions",
  ];
  if (!entityParam || !validEntities.includes(entityParam as ExportEntity)) {
    return NextResponse.json(
      { ok: false, error: "Geçersiz veri türü seçildi." },
      { status: 400 }
    );
  }
  const entity = entityParam as ExportEntity;
  const tenantId = user.tenantId;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const slug = user.tenant.slug || "isletme";

  try {
    let payload: unknown = [];
    let csvContent = "";

    if (entity === "customers") {
      const rows = await db.customer.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          fullName: true,
          phoneRaw: true,
          email: true,
          gender: true,
          isArchived: true,
          tags: true,
          visitCount: true,
          totalSpent: true,
          noShowCount: true,
          cancelCount: true,
          lastVisitAt: true,
          createdAt: true,
        },
      });
      const normalized = rows.map((r) => ({
        ...r,
        totalSpent: Number(r.totalSpent),
        lastVisitAt: r.lastVisitAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      }));
      payload = normalized;
      csvContent = toCsv(
        [
          "ID",
          "Ad Soyad",
          "Telefon",
          "E-posta",
          "Cinsiyet",
          "Arşivli",
          "Etiketler",
          "Ziyaret",
          "Toplam Harcama",
          "Gelmedi",
          "İptal",
          "Son Ziyaret",
          "Kayıt Tarihi",
        ],
        normalized.map((r) => [
          r.id,
          r.fullName,
          r.phoneRaw,
          r.email,
          r.gender,
          r.isArchived ? "Evet" : "Hayır",
          r.tags.join(", "),
          r.visitCount,
          r.totalSpent,
          r.noShowCount,
          r.cancelCount,
          r.lastVisitAt ?? "",
          r.createdAt,
        ])
      );
    } else if (entity === "appointments") {
      const rows = await db.appointment.findMany({
        where: { tenantId },
        orderBy: [{ date: "desc" }, { startTime: "desc" }],
        select: {
          id: true,
          groupId: true,
          date: true,
          startTime: true,
          endTime: true,
          customerName: true,
          customerPhone: true,
          staffName: true,
          servicesSnapshot: true,
          durationMinutes: true,
          price: true,
          status: true,
          confirmationMethod: true,
          cancelledReason: true,
          createdAt: true,
        },
      });
      const normalized = rows.map((r) => ({
        ...r,
        services: summarizeServiceNames(r.servicesSnapshot),
        price: Number(r.price),
        createdAt: r.createdAt.toISOString(),
      }));
      payload = normalized;
      csvContent = toCsv(
        [
          "ID",
          "Grup ID",
          "Tarih",
          "Başlangıç",
          "Bitiş",
          "Müşteri",
          "Telefon",
          "Uzman",
          "Hizmetler",
          "Süre (dk)",
          "Fiyat",
          "Durum",
          "Onay Yöntemi",
          "İptal Nedeni",
        ],
        normalized.map((r) => [
          r.id,
          r.groupId,
          r.date,
          r.startTime,
          r.endTime,
          r.customerName,
          r.customerPhone,
          r.staffName,
          r.services,
          r.durationMinutes,
          r.price,
          r.status,
          r.confirmationMethod,
          r.cancelledReason ?? "",
        ])
      );
    } else if (entity === "services") {
      const rows = await db.service.findMany({
        where: { tenantId },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          category: true,
          description: true,
          durationMinutes: true,
          price: true,
          isActive: true,
          createdAt: true,
        },
      });
      const normalized = rows.map((r) => ({
        ...r,
        price: Number(r.price),
        createdAt: r.createdAt.toISOString(),
      }));
      payload = normalized;
      csvContent = toCsv(
        ["ID", "Hizmet Adı", "Kategori", "Açıklama", "Süre (dk)", "Fiyat", "Aktif"],
        normalized.map((r) => [
          r.id,
          r.name,
          r.category,
          r.description,
          r.durationMinutes,
          r.price,
          r.isActive ? "Evet" : "Hayır",
        ])
      );
    } else {
      const rows = await db.transaction.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          groupId: true,
          date: true,
          totalAmount: true,
          paymentMethod: true,
          servicesSnapshot: true,
          createdAt: true,
          customer: { select: { fullName: true } },
          staffShares: { select: { staffName: true, amount: true } },
        },
      });
      const normalized = rows.map((r) => ({
        id: r.id,
        groupId: r.groupId,
        date: r.date,
        customerName: r.customer.fullName,
        services: summarizeServiceNames(r.servicesSnapshot),
        totalAmount: Number(r.totalAmount),
        paymentMethod: r.paymentMethod,
        staffShares: r.staffShares.map((s) => ({
          staffName: s.staffName,
          amount: Number(s.amount),
        })),
        createdAt: r.createdAt.toISOString(),
      }));
      payload = normalized;
      csvContent = toCsv(
        ["ID", "Tarih", "Müşteri", "Hizmetler", "Tutar", "Ödeme Yöntemi", "Uzman Payları"],
        normalized.map((r) => [
          r.id,
          r.date,
          r.customerName,
          r.services,
          r.totalAmount,
          r.paymentMethod,
          r.staffShares.map((s) => `${s.staffName}: ${s.amount}`).join(" | "),
        ])
      );
    }

    await logActivity({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: "data_exported",
      targetType: "export",
      targetId: entity,
      targetLabel: `${entity}.${format}`,
      description: `${entity} verileri ${format.toUpperCase()} formatında dışa aktarıldı.`,
    });

    const filename = `${slug}-${entity}-${dateStamp}.${format}`;
    if (format === "csv") {
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/data-management/export]", err);
    return NextResponse.json(
      { ok: false, error: "Veri dışa aktarılamadı." },
      { status: 500 }
    );
  }
}
