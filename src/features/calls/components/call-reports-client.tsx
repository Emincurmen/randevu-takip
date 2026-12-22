"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Loader2, PhoneCall, PhoneForwarded, PieChart } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MetricCard } from "@/components/ui-kit/metric-card";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";
import { OUTCOME_LABELS, todayKeyTR, type Stats } from "@/lib/santral/scenario";

function dateRangeDays(from: string, to: string): string[] {
  const out: string[] = [];
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return out;
  for (let d = new Date(start); d <= end && out.length < 180; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export function CallReportsClient() {
  const [dateFrom, setDateFrom] = React.useState(() =>
    todayKeyTR(Date.now() - 13 * 86_400_000)
  );
  const [dateTo, setDateTo] = React.useState(() => todayKeyTR());
  const [stats, setStats] = React.useState<Stats | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ date_from: dateFrom, date_to: dateTo });
      const res = await fetch(`/api/santral/stats?${p.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Arama bilgisi şu an alınamıyor.");
        return;
      }
      setError(null);
      setStats(data.stats);
    } catch {
      setError("Arama bilgisi şu an alınamıyor.");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  React.useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const setPreset = (days: number) => {
    const end = todayKeyTR();
    const start = todayKeyTR(Date.now() - (days - 1) * 86_400_000);
    setDateFrom(start);
    setDateTo(end);
  };

  const isSingleDay = dateFrom === dateTo;
  const chartData = React.useMemo(() => {
    if (!stats) return [];
    if (isSingleDay) {
      const map = new Map((stats.hours ?? []).map((h) => [h.hour, h]));
      return Array.from({ length: 24 }, (_, hour) => ({
        label: `${String(hour).padStart(2, "0")}:00`,
        Aranan: map.get(hour)?.calls ?? 0,
        Açılan: map.get(hour)?.answered ?? 0,
      }));
    }
    const map = new Map((stats.days ?? []).map((d) => [d.date, d]));
    return dateRangeDays(dateFrom, dateTo).map((date) => ({
      label: date.slice(5),
      Aranan: map.get(date)?.calls ?? 0,
      Açılan: map.get(date)?.answered ?? 0,
    }));
  }, [stats, isSingleDay, dateFrom, dateTo]);

  const answerRate =
    stats && stats.totals.calls > 0
      ? Math.round((stats.totals.answered / stats.totals.calls) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Otomatik Arama"
        title="Tuşlama Raporu"
        description="Seçilen tarih aralığında giden arama sayıları, açılma oranları ve tuş dağılımları."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPreset(1)}>
              Bugün
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPreset(7)}>
              Son 7 Gün
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPreset(30)}>
              Son 30 Gün
            </Button>
            <Input
              type="date"
              className="h-9 w-auto"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <Input
              type="date"
              className="h-9 w-auto"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
        }
      />

      {error ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Rapor hazırlanıyor...
        </div>
      ) : stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard
              label="Toplam Arama"
              value={stats.totals.calls}
              icon={PhoneCall}
              hint="Yalnız giden aramalar dahil"
            />
            <MetricCard
              label="Açılan Arama"
              value={stats.totals.answered}
              icon={PieChart}
              hint={`Yanıt oranı: %${answerRate}`}
            />
            <MetricCard
              label="Temsilciye Aktarılan"
              value={stats.totals.transferred}
              icon={PhoneForwarded}
              hint="Canlı bağlanan görüşmeler"
            />
          </div>

          <SectionCard
            title={isSingleDay ? "Saatlik Arama Dağılımı" : "Günlük Arama Dağılımı"}
            description="Arama olmayan gün ve saatler sıfır olarak gösterilir."
          >
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11 }}
                    className="fill-muted-foreground"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11 }}
                    className="fill-muted-foreground"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      borderColor: "hsl(var(--border))",
                      color: "hsl(var(--popover-foreground))",
                      borderRadius: "8px",
                    }}
                  />
                  <Bar dataKey="Aranan" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Açılan" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <div className="grid gap-5 lg:grid-cols-2">
            <SectionCard
              title="Tuş Kırılımı"
              description="İlgili tuşa basan aramaları görmek için satıra tıklayın."
            >
              {stats.keys.length === 0 ? (
                <p className="text-xs text-muted-foreground">Bu aralıkta tuşlama yok.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tuş</TableHead>
                      <TableHead>Etiket</TableHead>
                      <TableHead className="text-right">Adet</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.keys.map((k) => (
                      <TableRow key={k.key}>
                        <TableCell>
                          <Link
                            href={`/calls?key=${encodeURIComponent(k.key)}&date_from=${dateFrom}&date_to=${dateTo}`}
                            className="inline-flex rounded bg-muted px-2 py-0.5 font-mono text-xs font-semibold hover:bg-primary/15"
                          >
                            {k.key}
                          </Link>
                        </TableCell>
                        <TableCell className="text-sm">{k.label ?? "—"}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {k.count}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </SectionCard>

            <SectionCard title="Sonuç Kırılımı">
              {stats.outcomes.length === 0 ? (
                <p className="text-xs text-muted-foreground">Bu aralıkta sonuç yok.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sonuç</TableHead>
                      <TableHead className="text-right">Adet</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.outcomes.map((o) => (
                      <TableRow key={o.outcome}>
                        <TableCell className="text-sm">
                          {OUTCOME_LABELS[o.outcome] ?? o.outcome}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {o.count}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </SectionCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
