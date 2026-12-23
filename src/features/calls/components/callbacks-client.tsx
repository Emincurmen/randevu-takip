"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Loader2, PhoneMissed, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import { useLiveEvents } from "@/hooks/use-live-events";
import { formatDateTimeTR } from "@/lib/santral/scenario";
import { CallDetailSheet } from "./call-detail-sheet";

type CallbackItem = {
  id: string;
  callId: string | null;
  customerId: string | null;
  customerName: string;
  phone: string;
  appointmentDate: string | null;
  appointmentTime: string | null;
  result: string | null;
  resultText: string | null;
  handledAt: string | null;
  createdAt: string;
};

export function CallbacksClient() {
  const [filter, setFilter] = React.useState<"pending" | "handled">("pending");
  const [items, setItems] = React.useState<CallbackItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [handlingId, setHandlingId] = React.useState<string | null>(null);
  const [selectedCallId, setSelectedCallId] = React.useState<string | null>(null);

  const load = React.useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/santral/callbacks?filter=${filter}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (!silent) toast.error(data.error ?? "Liste yüklenemedi.");
        return;
      }
      setItems(data.items ?? []);
      window.dispatchEvent(
        new CustomEvent("rt:callbacks-count", { detail: data.pendingCount ?? 0 })
      );
    } catch {
      if (!silent) toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  React.useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  useLiveEvents(["calls"], () => void load(true));

  const handleMarkDone = async (jobId: string) => {
    setHandlingId(jobId);
    try {
      const res = await fetch(
        `/api/santral/callbacks/${encodeURIComponent(jobId)}/handle`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Güncellenemedi.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== jobId));
      window.dispatchEvent(
        new CustomEvent("rt:callbacks-count", { detail: data.pendingCount ?? 0 })
      );
      toast.success("Arandı olarak işaretlendi.");
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setHandlingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Otomatik Arama"
        title="Geri Aranacaklar"
        description="Geri aranmak isteyen, randevu değiştirmek isteyen, temsilciye bağlanamayan ve ulaşılamayan müşteriler."
        actions={
          <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            Yenile
          </Button>
        }
      />

      <SectionCard
        title={filter === "pending" ? "Bekleyen Geri Aramalar" : "Tamamlanan Geri Aramalar"}
        icon={PhoneMissed}
        action={
          <Tabs value={filter} onValueChange={(v) => setFilter(v as "pending" | "handled")}>
            <TabsList className="h-8">
              <TabsTrigger value="pending" className="text-xs px-3">
                Bekleyenler
              </TabsTrigger>
              <TabsTrigger value="handled" className="text-xs px-3">
                Arananlar
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
      >
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Yükleniyor...
          </div>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {filter === "pending"
              ? "Şu anda geri aranmayı bekleyen kişi bulunmuyor."
              : "Henüz arandı olarak işaretlenmiş kayıt yok."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kişi</TableHead>
                  <TableHead>Telefon</TableHead>
                  <TableHead>Randevu</TableHead>
                  <TableHead>Neden</TableHead>
                  <TableHead>Tarih</TableHead>
                  <TableHead className="text-right">İşlem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      {item.customerId ? (
                        <Link
                          href={`/customers/${item.customerId}`}
                          className="hover:text-primary hover:underline"
                        >
                          {item.customerName}
                        </Link>
                      ) : (
                        item.customerName
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {item.phone}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {item.appointmentDate
                        ? `${item.appointmentDate} ${item.appointmentTime ?? ""}`
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        tone={item.result === "reschedule" ? "info" : "warning"}
                      >
                        {item.resultText ?? item.result ?? "Geri ara"}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatDateTimeTR(item.handledAt ?? item.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {item.callId ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => setSelectedCallId(item.callId)}
                          >
                            Detay
                          </Button>
                        ) : null}
                        {filter === "pending" ? (
                          <Button
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            disabled={handlingId === item.id}
                            onClick={() => void handleMarkDone(item.id)}
                          >
                            {handlingId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            Arandı
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      <CallDetailSheet callId={selectedCallId} onClose={() => setSelectedCallId(null)} />
    </div>
  );
}
