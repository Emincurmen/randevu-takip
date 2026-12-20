"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Calendar,
  Pin,
  PinOff,
  Receipt,
  StickyNote,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { CustomerNoteType } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import {
  deleteCustomerNote,
  toggleCustomerNotePin,
} from "@/lib/actions/customers";
import type { PaginationMeta } from "@/lib/pagination";
import { NOTE_TYPE_LABELS_TR } from "@/lib/schemas/customer";
import {
  cn,
  formatCurrency,
  formatDateShort,
  formatDateTimeShort,
} from "@/lib/utils";
import type {
  CustomerAppointmentItem,
  CustomerNoteItem,
  CustomerTransactionItem,
} from "./types";

const APPOINTMENT_STATUS_TR: Record<string, string> = {
  PENDING: "Bekliyor",
  CONFIRMED: "Onaylandı",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal",
  NO_SHOW: "Gelmedi",
  RESCHEDULED: "Ertelendi",
};

const APPOINTMENT_STATUS_CLASS: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  CONFIRMED: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
  COMPLETED: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
  CANCELLED: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
  NO_SHOW: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
  RESCHEDULED: "bg-muted text-muted-foreground border-border",
};

const PAYMENT_METHOD_TR: Record<string, string> = {
  CASH: "Nakit",
  CARD: "Kart",
  TRANSFER: "Havale/EFT",
  OTHER: "Diğer",
};

const NOTE_TYPE_CLASS: Record<CustomerNoteType, string> = {
  GENERAL: "bg-slate-500/10 text-slate-700 border-slate-500/25 dark:text-slate-300",
  PREFERENCE: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
  WARNING: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
  FOLLOW_UP: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
};

interface CustomerHistoryTabsProps {
  customerId: string;
  currency: string;
  initialAppointments: {
    items: CustomerAppointmentItem[];
    pagination: PaginationMeta;
  };
  initialTransactions: {
    items: CustomerTransactionItem[];
    pagination: PaginationMeta;
  };
  notes: CustomerNoteItem[];
  canEditNotes: boolean;
  onNotesChange: (next: CustomerNoteItem[]) => void;
}

export function CustomerHistoryTabs({
  customerId,
  currency,
  initialAppointments,
  initialTransactions,
  notes,
  canEditNotes,
  onNotesChange,
}: CustomerHistoryTabsProps) {
  const [apptItems, setApptItems] = useState(initialAppointments.items);
  const [apptMeta, setApptMeta] = useState(initialAppointments.pagination);
  const [apptScope, setApptScope] = useState<"all" | "upcoming" | "past">("all");
  const [apptLoading, setApptLoading] = useState(false);

  const [txItems, setTxItems] = useState(initialTransactions.items);
  const [txMeta, setTxMeta] = useState(initialTransactions.pagination);
  const [txLoading, setTxLoading] = useState(false);

  const [isMutating, startTransition] = useTransition();

  async function loadAppointments(nextPage: number, nextLimit: number, nextScope: "all" | "upcoming" | "past") {
    setApptLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
        scope: nextScope,
      });
      const res = await fetch(
        `/api/customers/${customerId}/appointments?${qs.toString()}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok: boolean;
        items?: CustomerAppointmentItem[];
        pagination?: PaginationMeta;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.items || !data.pagination) {
        toast.error(data.error ?? "Randevular yüklenemedi.");
        return;
      }
      setApptItems(data.items);
      setApptMeta(data.pagination);
    } catch {
      toast.error("Randevular yüklenirken hata oluştu.");
    } finally {
      setApptLoading(false);
    }
  }

  async function loadTransactions(nextPage: number, nextLimit: number) {
    setTxLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      const res = await fetch(
        `/api/customers/${customerId}/transactions?${qs.toString()}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok: boolean;
        items?: CustomerTransactionItem[];
        pagination?: PaginationMeta;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.items || !data.pagination) {
        toast.error(data.error ?? "İşlemler yüklenemedi.");
        return;
      }
      setTxItems(data.items);
      setTxMeta(data.pagination);
    } catch {
      toast.error("İşlemler yüklenirken hata oluştu.");
    } finally {
      setTxLoading(false);
    }
  }

  function handlePinToggle(noteId: string) {
    startTransition(async () => {
      const res = await toggleCustomerNotePin(customerId, noteId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const updated = notes
        .map((n) => (n.id === noteId ? { ...n, isPinned: res.isPinned } : n))
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        });
      onNotesChange(updated);
      toast.success(res.isPinned ? "Not sabitlendi." : "Sabitleme kaldırıldı.");
    });
  }

  function handleDeleteNote(noteId: string) {
    startTransition(async () => {
      const res = await deleteCustomerNote(customerId, noteId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onNotesChange(notes.filter((n) => n.id !== noteId));
      toast.success("Not silindi.");
    });
  }

  return (
    <Card className="gap-0 py-0 overflow-hidden">
      <Tabs defaultValue="appointments" className="w-full">
        <div className="flex flex-col gap-3 border-b px-4 pt-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="w-full sm:w-auto grid grid-cols-3 sm:flex">
            <TabsTrigger value="appointments" className="gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Randevular
              <span className="ml-0.5 text-[11px] opacity-70 tabular-nums">
                ({apptMeta.total})
              </span>
            </TabsTrigger>
            <TabsTrigger value="transactions" className="gap-1.5">
              <Receipt className="h-3.5 w-3.5" />
              İşlemler
              <span className="ml-0.5 text-[11px] opacity-70 tabular-nums">
                ({txMeta.total})
              </span>
            </TabsTrigger>
            <TabsTrigger value="notes" className="gap-1.5">
              <StickyNote className="h-3.5 w-3.5" />
              Notlar
              <span className="ml-0.5 text-[11px] opacity-70 tabular-nums">
                ({notes.length})
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Appointments Tab */}
        <TabsContent value="appointments" className="m-0">
          <div className="flex flex-wrap items-center gap-1.5 border-b bg-muted/30 px-4 py-2.5">
            {(
              [
                { value: "all", label: "Tümü" },
                { value: "upcoming", label: "Yaklaşan" },
                { value: "past", label: "Geçmiş" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setApptScope(opt.value);
                  void loadAppointments(1, apptMeta.limit, opt.value);
                }}
                className={cn(
                  "min-h-8 rounded-full border px-3 text-xs font-medium transition-colors",
                  apptScope === opt.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {apptItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Calendar}
                title="Randevu kaydı bulunamadı"
                description="Seçili filtreye uygun randevu bulunmuyor."
              />
            </div>
          ) : (
            <div className={cn("divide-y", apptLoading && "opacity-60")}>
              {apptItems.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium text-foreground tabular-nums">
                        {formatDateShort(a.date)} · {a.startTime}–{a.endTime}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[11px] font-medium",
                          APPOINTMENT_STATUS_CLASS[a.status] ?? ""
                        )}
                      >
                        {APPOINTMENT_STATUS_TR[a.status] ?? a.status}
                      </Badge>
                    </div>
                    <div className="text-sm font-medium text-foreground">
                      {a.servicesLabel}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {a.staffName} · {a.durationMinutes} dk
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-1">
                    <span className="font-semibold tabular-nums text-sm">
                      {formatCurrency(a.price, currency)}
                    </span>
                    <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
                      <Link href={`/appointments?date=${a.date}`}>Takvimde Gör</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <DataTablePagination
            meta={apptMeta}
            itemLabel="randevu"
            pageSizeOptions={[5, 10, 20]}
            onPageChange={(next) => void loadAppointments(next, apptMeta.limit, apptScope)}
            onLimitChange={(next) => void loadAppointments(1, next, apptScope)}
          />
        </TabsContent>

        {/* Transactions Tab */}
        <TabsContent value="transactions" className="m-0">
          {txItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Receipt}
                title="İşlem kaydı bulunamadı"
                description="Tamamlanan randevular otomatik olarak burada listelenir."
              />
            </div>
          ) : (
            <div className={cn("divide-y", txLoading && "opacity-60")}>
              {txItems.map((tx) => (
                <div key={tx.id} className="px-4 py-3.5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {formatDateShort(tx.date)}
                        </span>
                        <Badge variant="secondary" className="text-[11px] font-normal">
                          {PAYMENT_METHOD_TR[tx.paymentMethod] ?? tx.paymentMethod}
                        </Badge>
                      </div>
                      <div className="text-sm font-medium text-foreground">
                        {tx.servicesLabel}
                      </div>
                    </div>
                    <span className="font-semibold tabular-nums text-sm">
                      {formatCurrency(tx.totalAmount, currency)}
                    </span>
                  </div>

                  {tx.staffShares.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {tx.staffShares.map((share) => (
                        <Badge
                          key={share.id}
                          variant="outline"
                          className="text-[11px] font-normal tabular-nums"
                        >
                          {share.staffName}: {formatCurrency(share.amount, currency)}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          <DataTablePagination
            meta={txMeta}
            itemLabel="işlem"
            pageSizeOptions={[5, 10, 20]}
            onPageChange={(next) => void loadTransactions(next, txMeta.limit)}
            onLimitChange={(next) => void loadTransactions(1, next)}
          />
        </TabsContent>

        {/* Notes Tab */}
        <TabsContent value="notes" className="m-0">
          {notes.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={StickyNote}
                title="Henüz not eklenmemiş"
                description="Sağ paneldeki hızlı not alanından ilk notu ekleyebilirsiniz."
              />
            </div>
          ) : (
            <div className="divide-y">
              {notes.map((note) => (
                <div
                  key={note.id}
                  className={cn(
                    "px-4 py-3.5 space-y-2",
                    note.isPinned && "bg-muted/30"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={cn("text-[11px] font-medium", NOTE_TYPE_CLASS[note.type])}
                      >
                        {NOTE_TYPE_LABELS_TR[note.type]}
                      </Badge>
                      {note.isPinned ? (
                        <Badge variant="secondary" className="gap-1 text-[11px]">
                          <Pin className="h-3 w-3" />
                          Sabit
                        </Badge>
                      ) : null}
                      <span className="text-xs text-muted-foreground">
                        {note.authorName} · {formatDateTimeShort(note.createdAt)}
                      </span>
                    </div>

                    {canEditNotes ? (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={isMutating}
                          onClick={() => handlePinToggle(note.id)}
                          aria-label={note.isPinned ? "Sabitlemeyi kaldır" : "Sabitle"}
                        >
                          {note.isPinned ? (
                            <PinOff className="h-3.5 w-3.5" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={isMutating}
                          onClick={() => handleDeleteNote(note.id)}
                          className="text-muted-foreground hover:text-destructive"
                          aria-label="Notu sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap">
                    {note.text}
                  </p>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </Card>
  );
}
