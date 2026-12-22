import { NextResponse, type NextRequest } from "next/server";
import { cachedForFirm, santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import {
  CALL_STATUS_LABELS,
  formatDateTimeTR,
  formatDurationTR,
  formatPhoneTR,
  OUTCOME_LABELS,
  type Call,
} from "@/lib/santral/scenario";

export const runtime = "nodejs";

function csvCell(val: string | number | null | undefined): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  const auth = await requireSantralTenant([
    "appointments_view_all",
    "appointments_confirm",
    "analytics_view",
    "settings_manage",
    "customers_view",
  ]);
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  const query: Record<string, string | number | undefined> = {
    date_from: sp.get("date_from") ?? undefined,
    date_to: sp.get("date_to") ?? undefined,
    status: sp.get("status") ?? undefined,
    outcome: sp.get("outcome") ?? undefined,
    key: sp.get("key") ?? undefined,
    phone: sp.get("phone") ?? undefined,
    q: sp.get("q") ?? undefined,
    contact_id: sp.get("contact_id") ?? undefined,
    line_id: sp.get("line_id") ?? undefined,
    direction: sp.get("direction") ?? undefined,
    limit: sp.get("limit") ? Math.min(200, Number(sp.get("limit")) || 50) : 50,
    cursor: sp.get("cursor") ?? undefined,
  };

  try {
    const s = santral(auth.firmId);

    if (sp.get("format") === "csv") {
      const all: Call[] = [];
      let cursor: string | undefined = undefined;
      for (let page = 0; page < 10; page++) {
        const res = await s.calls({ ...query, limit: 200, cursor });
        all.push(...res.data);
        if (!res.next_cursor) break;
        cursor = res.next_cursor;
      }

      const header = [
        "Tarih",
        "Yön",
        "Kişi",
        "Telefon",
        "Durum",
        "Sonuç",
        "Tuş",
        "Tuş Etiketi",
        "Süre",
        "Deneme",
      ];
      const lines = [header.join(",")];
      for (const c of all) {
        lines.push(
          [
            csvCell(formatDateTimeTR(c.started_at ?? c.created_at)),
            csvCell(c.direction === "inbound" ? "Gelen" : "Giden"),
            csvCell(c.contact?.name ?? "—"),
            csvCell(formatPhoneTR(c.direction === "inbound" ? c.from : c.to)),
            csvCell(CALL_STATUS_LABELS[c.status] ?? c.status),
            csvCell(c.outcome ? (OUTCOME_LABELS[c.outcome] ?? c.outcome) : "—"),
            csvCell(c.pressed_key ?? ""),
            csvCell(c.pressed_label ?? ""),
            csvCell(formatDurationTR(c.talk_seconds)),
            csvCell(c.attempts),
          ].join(",")
        );
      }

      const csv = "\uFEFF" + lines.join("\n");
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="aramalar.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    if (query.status === "live") {
      const data = await cachedForFirm(auth.firmId, "calls:live", 5_000, () =>
        s.calls(query)
      );
      return NextResponse.json({ ok: true, ...data });
    }

    const data = await s.calls(query);
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
