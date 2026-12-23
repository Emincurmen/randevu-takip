"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/components/ui-kit/section-card";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import {
  CALL_STATUS_LABELS,
  formatPhoneTR,
  LINE_STATUS_META,
  OUTCOME_LABELS,
  type Call,
  type Line,
} from "@/lib/santral/scenario";

export function PhoneLineTab() {
  const [lines, setLines] = React.useState<Line[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Add line form state
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [label, setLabel] = React.useState("");
  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [sipUsername, setSipUsername] = React.useState("");
  const [sipPassword, setSipPassword] = React.useState("");
  const [inboundAction, setInboundAction] = React.useState<"forward" | "message">("forward");
  const [inboundTarget, setInboundTarget] = React.useState("");
  const [inboundMessage, setInboundMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  // Credentials dialog
  const [credLine, setCredLine] = React.useState<Line | null>(null);
  const [credUser, setCredUser] = React.useState("");
  const [credPass, setCredPass] = React.useState("");
  const [savingCred, setSavingCred] = React.useState(false);

  // Test call dialog
  const [testLine, setTestLine] = React.useState<Line | null>(null);
  const [testTo, setTestTo] = React.useState("");
  const [testSubmitting, setTestSubmitting] = React.useState(false);
  const [testCall, setTestCall] = React.useState<Call | null>(null);

  // Delete confirm dialog
  const [deleteLine, setDeleteLine] = React.useState<Line | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const fetchLines = React.useCallback(async () => {
    try {
      const res = await fetch("/api/santral/lines", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLoadError(data.error ?? "Arama bilgisi şu an alınamıyor.");
        return;
      }
      setLoadError(null);
      setLines(data.data ?? []);
    } catch {
      setLoadError("Arama bilgisi şu an alınamıyor.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => void fetchLines(), 0);
    return () => clearTimeout(timer);
  }, [fetchLines]);

  // 2s polling while any line is in "connecting" state (Section 4.1)
  React.useEffect(() => {
    const connectingLines = lines.filter((l) => l.status === "connecting");
    if (connectingLines.length === 0) return;

    const timer = setInterval(() => {
      for (const l of connectingLines) {
        void fetch(`/api/santral/lines/${encodeURIComponent(l.id)}`, {
          cache: "no-store",
        })
          .then((r) => r.json())
          .then((data) => {
            if (data.ok && data.line) {
              setLines((prev) =>
                prev.map((item) => (item.id === data.line.id ? data.line : item))
              );
            }
          })
          .catch(() => {});
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [lines]);

  // 1s polling for active test call (Section 9.3)
  React.useEffect(() => {
    if (!testCall) return;
    if (["completed", "canceled", "expired"].includes(testCall.status)) return;

    const timer = setInterval(() => {
      void fetch(`/api/santral/calls/${encodeURIComponent(testCall.id)}`, {
        cache: "no-store",
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.ok && data.call) {
            setTestCall(data.call);
          }
        })
        .catch(() => {});
    }, 1000);

    return () => clearInterval(timer);
  }, [testCall]);

  const handleAddLine = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const inbound =
        inboundAction === "forward"
          ? { action: "forward" as const, to: inboundTarget }
          : { action: "message" as const, text: inboundMessage };

      const res = await fetch("/api/santral/lines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim() || undefined,
          phone_number: phoneNumber.trim(),
          sip_username: sipUsername.trim(),
          sip_password: sipPassword,
          inbound,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Numara bağlanamadı.");
        return;
      }
      setSipPassword("");
      setShowAddForm(false);
      setLabel("");
      setPhoneNumber("");
      setSipUsername("");
      setInboundTarget("");
      setInboundMessage("");
      toast.success("Numara bağlantısı başlatıldı. Durum kontrol ediliyor...");
      await fetchLines();
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEnabled = async (line: Line, enabled: boolean) => {
    try {
      const res = await fetch(`/api/santral/lines/${encodeURIComponent(line.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Durum güncellenemedi.");
        return;
      }
      setLines((prev) => prev.map((l) => (l.id === line.id ? data.line : l)));
      toast.success(enabled ? "Numara etkinleştirildi." : "Numara kapatıldı.");
    } catch {
      toast.error("Bağlantı hatası.");
    }
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credLine) return;
    setSavingCred(true);
    try {
      const res = await fetch(
        `/api/santral/lines/${encodeURIComponent(credLine.id)}/credentials`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sip_username: credUser.trim(),
            sip_password: credPass,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "SIP bilgileri güncellenemedi.");
        return;
      }
      setCredPass("");
      setCredLine(null);
      setLines((prev) => prev.map((l) => (l.id === data.line.id ? data.line : l)));
      toast.success("SIP bilgileri güncellendi, yeniden bağlanıyor...");
    } catch {
      toast.error("Bağlantı hatası.");
    } finally {
      setSavingCred(false);
    }
  };

  const handleDeleteLine = async () => {
    if (!deleteLine) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/santral/lines/${encodeURIComponent(deleteLine.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Numara kaldırılamadı.");
        return;
      }
      setLines((prev) => prev.filter((l) => l.id !== deleteLine.id));
      setDeleteLine(null);
      toast.success("Numara santralden kaldırıldı.");
    } catch {
      toast.error("Bağlantı hatası.");
    } finally {
      setDeleting(false);
    }
  };

  const handleStartTestCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testLine) return;
    setTestSubmitting(true);
    setTestCall(null);
    try {
      const res = await fetch(
        `/api/santral/lines/${encodeURIComponent(testLine.id)}/test-call`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ to: testTo.trim() }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Deneme araması başlatılamadı.");
        return;
      }
      setTestCall(data.call);
      toast.success("Deneme araması başlatıldı.");
    } catch {
      toast.error("Bağlantı hatası.");
    } finally {
      setTestSubmitting(false);
    }
  };

  const showForm = showAddForm || (!loading && !loadError && lines.length === 0);

  return (
    <div className="space-y-6">
      {loadError ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Bağlantı uyarısı</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button variant="outline" size="sm" onClick={() => void fetchLines()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Yenile
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <SectionCard
        title="Bağlı Telefon Numaraları"
        description="Aramaların çıkacağı NetGSM numaranızı buradan bağlayın ve yönetin. SIP şifresi hiçbir zaman veritabanına kaydedilmez."
        icon={Phone}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchLines()}
              className="h-8 gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Yenile
            </Button>
            {!showForm ? (
              <Button size="sm" className="h-8 gap-1.5" onClick={() => setShowAddForm(true)}>
                <Plus className="h-3.5 w-3.5" />
                Numara Bağla
              </Button>
            ) : null}
          </div>
        }
      >
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Numara bilgileri yükleniyor...
          </div>
        ) : lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Henüz bağlı bir NetGSM numarası yok. Aşağıdaki form ile ilk numaranızı bağlayabilirsiniz.
          </p>
        ) : (
          <div className="space-y-3">
            {lines.map((line) => {
              const meta = LINE_STATUS_META[line.status];
              return (
                <div
                  key={line.id}
                  className="flex flex-col gap-4 rounded-xl border border-border/80 bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                        {formatPhoneTR(line.phone_number)}
                      </span>
                      {line.label ? (
                        <span className="text-xs text-muted-foreground">· {line.label}</span>
                      ) : null}
                      <StatusBadge tone={meta.tone}>
                        {line.status === "connecting" ? (
                          <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />
                        ) : null}
                        {meta.label}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      SIP Kullanıcı: <span className="font-mono">{line.sip_username}</span> ·{" "}
                      Gelen arama:{" "}
                      {line.inbound.action === "forward"
                        ? `${formatPhoneTR(line.inbound.to)} numarasına yönlendir`
                        : `"${line.inbound.text.slice(0, 60)}${line.inbound.text.length > 60 ? "…" : ""}" okunur`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {line.status_message || meta.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2 pr-2">
                      <Switch
                        checked={line.enabled}
                        onCheckedChange={(checked) => void handleToggleEnabled(line, checked)}
                        aria-label="Numara durumu"
                      />
                    </div>
                    {line.status === "connected" && line.enabled ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5"
                        onClick={() => {
                          setTestLine(line);
                          setTestCall(null);
                          setTestTo("");
                        }}
                      >
                        <PhoneCall className="h-3.5 w-3.5" />
                        Deneme Araması
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5"
                      onClick={() => {
                        setCredLine(line);
                        setCredUser(line.sip_username);
                        setCredPass("");
                      }}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      SIP Bilgileri
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleteLine(line)}
                      aria-label="Numarayı kaldır"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {showForm ? (
        <SectionCard
          title="Yeni NetGSM Numarası Bağla"
          description="Bilgiler doğrudan santrale iletilir; şifre uygulamamızda tutulmaz."
        >
          <form onSubmit={handleAddLine} className="space-y-5">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Numaran bağlanınca bu numaraya gelen aramaları da santral karşılar.
              </AlertDescription>
            </Alert>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="line-label">Ad (İsteğe bağlı)</Label>
                <Input
                  id="line-label"
                  placeholder="Örn: Merkez şube"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="line-phone">Telefon numarası *</Label>
                <Input
                  id="line-phone"
                  required
                  placeholder="0850 000 00 01"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="line-sip-user">SIP kullanıcı adı *</Label>
                <Input
                  id="line-sip-user"
                  required
                  placeholder="8500000001"
                  value={sipUsername}
                  onChange={(e) => setSipUsername(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  Netgsm&apos;de Ses Hizmeti &gt; Ayarlar &gt; SIP Bilgileri ekranında yazar.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="line-sip-pass">SIP şifresi *</Label>
                <Input
                  id="line-sip-pass"
                  type="password"
                  required
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={sipPassword}
                  onChange={(e) => setSipPassword(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  Şifre kaydedilmez ve geri gösterilmez.
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-4">
              <div className="space-y-1.5">
                <Label>Numaranı geri arayan kime bağlansın? *</Label>
                <Select
                  value={inboundAction}
                  onValueChange={(v) => setInboundAction(v as "forward" | "message")}
                >
                  <SelectTrigger className="max-w-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="forward">Başka numaraya yönlendir</SelectItem>
                    <SelectItem value="message">Sesli metin okuyup kapat</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {inboundAction === "forward" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="line-inbound-to">Yönlendirilecek numara *</Label>
                  <Input
                    id="line-inbound-to"
                    required
                    placeholder="0532 000 00 10"
                    value={inboundTarget}
                    onChange={(e) => setInboundTarget(e.target.value)}
                    className="max-w-sm"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Santralde kayıtlı kendi numaranız olamaz.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="line-inbound-msg">Okunacak mesaj *</Label>
                  <Textarea
                    id="line-inbound-msg"
                    required
                    rows={3}
                    maxLength={600}
                    placeholder="İşletmemiz şu an mesai dışındadır. Lütfen daha sonra tekrar arayın."
                    value={inboundMessage}
                    onChange={(e) => setInboundMessage(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" disabled={submitting} className="gap-2">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Numarayı Bağla
              </Button>
              {lines.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddForm(false)}
                >
                  Vazgeç
                </Button>
              ) : null}
            </div>
          </form>
        </SectionCard>
      ) : null}

      {/* Update SIP credentials dialog */}
      <Dialog open={Boolean(credLine)} onOpenChange={(o) => !o && setCredLine(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>SIP Bilgilerini Güncelle</DialogTitle>
            <DialogDescription>
              {credLine ? formatPhoneTR(credLine.phone_number) : ""} hattının yeni
              SIP kullanıcı adı ve şifresini girin. Şifre kaydedilmez.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCredentials} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cred-user">SIP kullanıcı adı</Label>
              <Input
                id="cred-user"
                required
                value={credUser}
                onChange={(e) => setCredUser(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cred-pass">Yeni SIP şifresi</Label>
              <Input
                id="cred-pass"
                type="password"
                required
                autoComplete="new-password"
                value={credPass}
                onChange={(e) => setCredPass(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCredLine(null)}>
                Vazgeç
              </Button>
              <Button type="submit" disabled={savingCred}>
                {savingCred ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Güncelle ve Yeniden Bağlan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Test call dialog */}
      <Dialog open={Boolean(testLine)} onOpenChange={(o) => !o && setTestLine(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deneme Araması</DialogTitle>
            <DialogDescription>
              {testLine ? formatPhoneTR(testLine.phone_number) : ""} hattından sabit
              bir deneme araması başlatır. Günde en çok 5 deneme yapılabilir.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleStartTestCall} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="test-to">Aranacak telefon</Label>
              <Input
                id="test-to"
                required
                placeholder="0532 111 22 33"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
              />
            </div>

            {testCall ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    Durum: {CALL_STATUS_LABELS[testCall.status] ?? testCall.status}
                  </span>
                  {["completed", "canceled", "expired"].includes(testCall.status) ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                </div>
                {testCall.outcome ? (
                  <p className="text-xs text-muted-foreground">
                    Sonuç: {OUTCOME_LABELS[testCall.outcome] ?? testCall.outcome}
                    {testCall.pressed_key ? ` (Tuş: ${testCall.pressed_key})` : ""}
                  </p>
                ) : null}
                {testCall.failure ? (
                  <p className="text-xs text-destructive">{testCall.failure.message}</p>
                ) : null}
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTestLine(null)}>
                Kapat
              </Button>
              <Button type="submit" disabled={testSubmitting}>
                {testSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Aramayı Başlat
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog open={Boolean(deleteLine)} onOpenChange={(o) => !o && setDeleteLine(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Numarayı Kaldır</DialogTitle>
            <DialogDescription>
              {deleteLine ? formatPhoneTR(deleteLine.phone_number) : ""} numarasını
              santralden kaldırmak istediğinize emin misiniz?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteLine(null)}>
              Vazgeç
            </Button>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleDeleteLine()}
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Kaldır
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
