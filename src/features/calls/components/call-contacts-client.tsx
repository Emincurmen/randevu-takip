"use client";

import * as React from "react";
import {
  AlertTriangle,
  Ban,
  BookUser,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import {
  CALL_STATUS_LABELS,
  formatDateTimeTR,
  formatPhoneTR,
  OUTCOME_LABELS,
  type Call,
  type Contact,
} from "@/lib/santral/scenario";

export function CallContactsClient() {
  const [contacts, setContacts] = React.useState<Contact[]>([]);
  const [blocklist, setBlocklist] = React.useState<Contact[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");
  const [newBlockPhone, setNewBlockPhone] = React.useState("");
  const [addingBlock, setAddingBlock] = React.useState(false);

  // Person call history sheet
  const [historyContact, setHistoryContact] = React.useState<Contact | null>(null);
  const [historyCalls, setHistoryCalls] = React.useState<Call[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);

  // KVKK delete confirmation
  const [kvkkContact, setKvkkContact] = React.useState<Contact | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      const trimmed = query.trim();
      if (trimmed) {
        if (/^\+?[\d\s()-]{3,}$/.test(trimmed)) p.set("phone", trimmed);
        else p.set("q", trimmed);
      }

      const [cRes, bRes] = await Promise.all([
        fetch(`/api/santral/contacts?${p.toString()}`, { cache: "no-store" }),
        fetch("/api/santral/blocklist", { cache: "no-store" }),
      ]);
      const [cData, bData] = await Promise.all([cRes.json(), bRes.json()]);
      if (!cRes.ok || !cData.ok) {
        setError(cData.error ?? "Arama bilgisi şu an alınamıyor.");
        return;
      }
      setError(null);
      setContacts(cData.data ?? []);
      setBlocklist(bRes.ok && bData.ok ? (bData.data ?? []) : []);
    } catch {
      setError("Arama bilgisi şu an alınamıyor.");
    } finally {
      setLoading(false);
    }
  }, [query]);

  React.useEffect(() => {
    const timer = setTimeout(() => void loadAll(), 200);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const openHistory = async (contact: Contact) => {
    setHistoryContact(contact);
    setHistoryLoading(true);
    try {
      const res = await fetch(
        `/api/santral/calls?phone=${encodeURIComponent(contact.phone)}&limit=50`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setHistoryCalls(res.ok && data.ok ? (data.data ?? []) : []);
    } catch {
      setHistoryCalls([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleBlock = async (phone: string) => {
    try {
      const res = await fetch(
        `/api/santral/blocklist/${encodeURIComponent(phone)}`,
        { method: "PUT" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Listeye eklenemedi.");
        return;
      }
      toast.success("Numara aranmayacaklar listesine eklendi.");
      await loadAll();
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    }
  };

  const handleUnblock = async (phone: string) => {
    try {
      const res = await fetch(
        `/api/santral/blocklist/${encodeURIComponent(phone)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Listeden çıkarılamadı.");
        return;
      }
      toast.success("Numara aranmayacaklar listesinden çıkarıldı.");
      await loadAll();
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    }
  };

  const handleAddBlockForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockPhone.trim()) return;
    setAddingBlock(true);
    try {
      await handleBlock(newBlockPhone.trim());
      setNewBlockPhone("");
    } finally {
      setAddingBlock(false);
    }
  };

  const handleKvkkDelete = async () => {
    if (!kvkkContact) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/santral/contacts/${encodeURIComponent(kvkkContact.phone)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Silme işlemi başarısız.");
        return;
      }
      toast.success("Kişinin santral arama verileri silindi.");
      setKvkkContact(null);
      await loadAll();
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Otomatik Arama"
        title="Arama Kişileri & Aranmayacaklar"
        description="Santraldeki kişi arama özetleri, aranmayacaklar listesi ve KVKK veri silme işlemleri."
      />

      {error ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="contacts" className="space-y-4">
        <TabsList>
          <TabsTrigger value="contacts">Aranan Kişiler</TabsTrigger>
          <TabsTrigger value="blocklist">
            Aranmayacaklar ({blocklist.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="contacts">
          <SectionCard
            title="Aranan Kişiler"
            icon={BookUser}
            action={
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="h-9 pl-8"
                  placeholder="Ad veya telefon ara..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            }
          >
            {loading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Yükleniyor...
              </div>
            ) : contacts.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Kayıt bulunamadı.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kişi</TableHead>
                      <TableHead>Telefon</TableHead>
                      <TableHead className="text-right">Arama</TableHead>
                      <TableHead>Son Arama</TableHead>
                      <TableHead>Son Sonuç</TableHead>
                      <TableHead className="text-right">İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contacts.map((c) => (
                      <TableRow key={c.phone}>
                        <TableCell className="font-medium">
                          {c.name ?? "—"}
                          {c.opted_out ? (
                            <StatusBadge tone="danger" className="ml-2">
                              Aranmayacak
                            </StatusBadge>
                          ) : null}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {formatPhoneTR(c.phone)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {c.calls_count}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTimeTR(c.last_call_at)}
                        </TableCell>
                        <TableCell className="text-xs">
                          {c.last_outcome
                            ? (OUTCOME_LABELS[c.last_outcome] ?? c.last_outcome)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs"
                              onClick={() => void openHistory(c)}
                            >
                              Geçmiş
                            </Button>
                            {c.opted_out ? (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs"
                                onClick={() => void handleUnblock(c.phone)}
                              >
                                Engeli Kaldır
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1 text-xs"
                                onClick={() => void handleBlock(c.phone)}
                              >
                                <Ban className="h-3.5 w-3.5" />
                                Engelle
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              title="KVKK Verilerini Sil"
                              onClick={() => setKvkkContact(c)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="blocklist">
          <SectionCard
            title="Aranmayacaklar Listesi"
            description="Bu listedeki numaralar otomatik arama ile aranmaz; bekleyen aramaları iptal edilir."
            icon={Ban}
          >
            <form onSubmit={handleAddBlockForm} className="mb-4 flex flex-wrap gap-2">
              <Input
                className="max-w-xs"
                placeholder="0532 111 22 33"
                value={newBlockPhone}
                onChange={(e) => setNewBlockPhone(e.target.value)}
              />
              <Button type="submit" size="sm" disabled={addingBlock} className="gap-1.5">
                {addingBlock ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Listeye Ekle
              </Button>
            </form>

            {blocklist.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Aranmayacaklar listesi boş.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kişi</TableHead>
                    <TableHead>Telefon</TableHead>
                    <TableHead className="text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {blocklist.map((b) => (
                    <TableRow key={b.phone}>
                      <TableCell className="font-medium">{b.name ?? "—"}</TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {formatPhoneTR(b.phone)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => void handleUnblock(b.phone)}
                        >
                          Listeden Çıkar
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Contact call history sheet */}
      <Sheet open={Boolean(historyContact)} onOpenChange={(o) => !o && setHistoryContact(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{historyContact?.name ?? "Kişi Arama Geçmişi"}</SheetTitle>
            <SheetDescription>
              {historyContact ? formatPhoneTR(historyContact.phone) : ""}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-5 space-y-2 px-1">
            {historyLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Yükleniyor...
              </div>
            ) : historyCalls.length === 0 ? (
              <p className="text-xs text-muted-foreground">Arama kaydı bulunamadı.</p>
            ) : (
              historyCalls.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-border/70 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {formatDateTimeTR(c.started_at ?? c.created_at)}
                    </span>
                    <span className="text-muted-foreground">
                      {CALL_STATUS_LABELS[c.status] ?? c.status}
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    {c.outcome ? (OUTCOME_LABELS[c.outcome] ?? c.outcome) : "—"}
                    {c.pressed_key ? ` · Tuş ${c.pressed_key}` : ""}
                  </div>
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* KVKK delete modal */}
      <Dialog open={Boolean(kvkkContact)} onOpenChange={(o) => !o && setKvkkContact(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>KVKK Veri Silme Onayı</DialogTitle>
            <DialogDescription>
              {kvkkContact ? formatPhoneTR(kvkkContact.phone) : ""} numarasına ait ad,
              telefon ve mesaj bilgileri santralden silinecek ve bekleyen aramaları iptal
              edilecektir. Bu işlem geri alınamaz.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setKvkkContact(null)}>
              Vazgeç
            </Button>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleKvkkDelete()}
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Kalıcı Olarak Sil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
