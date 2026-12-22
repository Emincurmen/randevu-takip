"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PauseCircle,
  PlayCircle,
  Save,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SectionCard } from "@/components/ui-kit/section-card";
import {
  DAY_OPTIONS_TR,
  formatPhoneTR,
  windowCapacity,
  type Settings,
} from "@/lib/santral/scenario";

export function CallSettingsTab() {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [settings, setSettings] = React.useState<Settings | null>(null);
  const [agentInput, setAgentInput] = React.useState("");
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/santral/settings", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Arama bilgisi şu an alınamıyor.");
        return;
      }
      setError(null);
      setSettings(data.subscriber.settings);
      setAgentInput(
        data.subscriber.settings.agent_number
          ? formatPhoneTR(data.subscriber.settings.agent_number)
          : ""
      );
      setStatusMessage(
        data.subscriber.status === "suspended"
          ? "İşletmeniz şu an askıya alınmış olduğu için yeni arama çıkışı durdurulmuştur."
          : null
      );
    } catch {
      setError("Arama bilgisi şu an alınamıyor.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const toggleDay = (day: number) => {
    if (!settings) return;
    const exists = settings.calling_hours.days.includes(day);
    const nextDays = exists
      ? settings.calling_hours.days.filter((d) => d !== day)
      : [...settings.calling_hours.days, day].sort((a, b) => a - b);
    if (nextDays.length === 0) return;
    setSettings({
      ...settings,
      calling_hours: { ...settings.calling_hours, days: nextDays },
    });
  };

  const handleSave = async (overridePaused?: boolean) => {
    if (!settings) return;
    setSaving(true);
    try {
      const payload =
        overridePaused !== undefined
          ? { calls_paused: overridePaused }
          : {
              call_interval_seconds: Number(settings.call_interval_seconds),
              calling_hours: settings.calling_hours,
              retry: {
                max_attempts: Number(settings.retry.max_attempts),
                wait_seconds: Number(settings.retry.wait_seconds),
              },
              agent_number: agentInput.trim() || null,
              calls_paused: settings.calls_paused,
            };

      const res = await fetch("/api/santral/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Ayarlar kaydedilemedi.");
        return;
      }
      setSettings(data.subscriber.settings);
      setAgentInput(
        data.subscriber.settings.agent_number
          ? formatPhoneTR(data.subscriber.settings.agent_number)
          : ""
      );

      if (overridePaused !== undefined) {
        toast.success(
          overridePaused
            ? "Otomatik aramalar duraklatıldı."
            : "Otomatik aramalar yeniden başlatıldı."
        );
      } else {
        toast.success(
          data.replannedCount > 0
            ? `Ayarlar kaydedildi. Gelecekteki ${data.replannedCount} randevu yeniden planlandı.`
            : "Arama ayarları kaydedildi."
        );
      }
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Arama ayarları yükleniyor...
      </div>
    );
  }

  if (error || !settings) {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Bağlantı uyarısı</AlertTitle>
        <AlertDescription>{error ?? "Arama bilgisi şu an alınamıyor."}</AlertDescription>
      </Alert>
    );
  }

  const perHour = Math.max(
    1,
    Math.floor(3600 / Math.max(1, settings.call_interval_seconds))
  );
  const fullDayCap = windowCapacity(
    { start: settings.calling_hours.start, end: settings.calling_hours.end },
    settings.calling_hours,
    settings.call_interval_seconds
  );

  return (
    <div className="space-y-6">
      {statusMessage ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{statusMessage}</AlertDescription>
        </Alert>
      ) : null}

      <SectionCard
        title="Arama Çıkış Durumu"
        description="Gerekli durumlarda otomatik aramaları tek tıkla duraklatıp yeniden başlatabilirsiniz."
        icon={settings.calls_paused ? PauseCircle : PlayCircle}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Switch
              checked={!settings.calls_paused}
              disabled={saving}
              onCheckedChange={(active) => void handleSave(!active)}
            />
            <div>
              <p className="text-sm font-medium text-foreground">
                {settings.calls_paused ? "Aramalar durduruldu" : "Aramalar aktif"}
              </p>
              <p className="text-xs text-muted-foreground">
                {settings.calls_paused
                  ? "Yeni aramalar sırada bekler; açtığınızda kaldığı yerden devam eder."
                  : "Planlanan randevu aramaları belirlediğiniz saat ve hızda yapılır."}
              </p>
            </div>
          </div>
          <Button
            variant={settings.calls_paused ? "default" : "outline"}
            size="sm"
            disabled={saving}
            onClick={() => void handleSave(!settings.calls_paused)}
          >
            {settings.calls_paused ? "Aramaları Aç" : "Aramaları Durdur"}
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="Arama Saatleri, Hız ve Yeniden Deneme"
        description="Bu kurallar santral üzerinde uygulanır. Değişiklik sonrası gelecekteki randevular yeniden planlanır."
        icon={Settings2}
      >
        <div className="space-y-6">
          <div className="space-y-2.5">
            <Label>Arama yapılacak günler (Türkiye saati)</Label>
            <div className="flex flex-wrap gap-2">
              {DAY_OPTIONS_TR.map((d) => {
                const checked = settings.calling_hours.days.includes(d.day);
                return (
                  <label
                    key={d.day}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-muted/40"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleDay(d.day)}
                    />
                    <span>{d.short}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="call-start">Başlangıç saati</Label>
              <Input
                id="call-start"
                type="time"
                value={settings.calling_hours.start}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    calling_hours: {
                      ...settings.calling_hours,
                      start: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="call-end">Bitiş saati</Label>
              <Input
                id="call-end"
                type="time"
                value={settings.calling_hours.end}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    calling_hours: {
                      ...settings.calling_hours,
                      end: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="call-interval">İki arama arası süre (sn)</Label>
              <Input
                id="call-interval"
                type="number"
                min={1}
                max={86400}
                value={settings.call_interval_seconds}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    call_interval_seconds: Math.max(1, Number(e.target.value) || 300),
                  })
                }
              />
              <p className="text-[11px] text-muted-foreground">
                Saatte ~{perHour} arama · Günde en çok ~{fullDayCap} arama
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="agent-number">Temsilci telefonu (isteğe bağlı)</Label>
              <Input
                id="agent-number"
                placeholder="0532 000 00 10"
                value={agentInput}
                onChange={(e) => setAgentInput(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                Aktarma tuşunda numara verilmezse bu hat aranır.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="retry-max">Ulaşılamazsa toplam deneme sayısı (1–5)</Label>
              <Input
                id="retry-max"
                type="number"
                min={1}
                max={5}
                value={settings.retry.max_attempts}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    retry: {
                      ...settings.retry,
                      max_attempts: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="retry-wait">Denemeler arası bekleme (dakika)</Label>
              <Input
                id="retry-wait"
                type="number"
                min={5}
                max={1440}
                value={Math.round(settings.retry.wait_seconds / 60)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    retry: {
                      ...settings.retry,
                      wait_seconds: Math.min(
                        86400,
                        Math.max(300, (Number(e.target.value) || 60) * 60)
                      ),
                    },
                  })
                }
              />
              <p className="text-[11px] text-muted-foreground">
                En az 5 dakika, en çok 24 saat.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Kaydedildiğinde gelecekteki bekleyen randevular otomatik yeniden planlanır.
            </div>
            <Button disabled={saving} onClick={() => void handleSave()} className="gap-2">
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Ayarları Kaydet
            </Button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
