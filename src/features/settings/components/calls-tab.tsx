"use client";

import * as React from "react";
import { toast } from "sonner";
import type {
  CallDispatchMode,
  CallProvider,
  CallScheduleMode,
} from "@prisma/client";
import {
  Check,
  Copy,
  Info,
  Loader2,
  PhoneCall,
  RefreshCw,
  Save,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  regenerateCallWebhookSecretAction,
  updateCallIntegrationAction,
} from "@/lib/actions/settings";
import type { CallIntegrationData } from "../types";

interface CallsTabProps {
  tenantSlug: string;
  callModuleEnabled: boolean;
  initialData: CallIntegrationData | null;
}

function parseSafeInt(raw: string, fallback: number): number {
  if (raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

export function CallsTab({
  tenantSlug,
  callModuleEnabled,
  initialData,
}: CallsTabProps) {
  const [isPending, startTransition] = React.useTransition();
  const [regenLoading, setRegenLoading] = React.useState(false);
  const [copiedField, setCopiedField] = React.useState<string | null>(null);

  const [isEnabled, setIsEnabled] = React.useState(initialData?.isEnabled ?? false);
  const [provider, setProvider] = React.useState<CallProvider>(
    initialData?.provider ?? "NETGSM_SANTRAL"
  );
  const [netgsmNumber, setNetgsmNumber] = React.useState(
    initialData?.netgsmNumber ?? ""
  );
  const [pbxBaseUrl, setPbxBaseUrl] = React.useState(initialData?.pbxBaseUrl ?? "");
  const [pbxApiKey, setPbxApiKey] = React.useState("");
  const [hasApiKey, setHasApiKey] = React.useState(initialData?.hasApiKey ?? false);
  const [webhookSecret, setWebhookSecret] = React.useState(
    initialData?.pbxWebhookSecret ?? ""
  );
  const [scheduleMode, setScheduleMode] = React.useState<CallScheduleMode>(
    initialData?.scheduleMode ?? "FIXED_DAILY_TIME"
  );
  const [dailyCallTime, setDailyCallTime] = React.useState(
    initialData?.dailyCallTime ?? "18:00"
  );
  const [hoursBeforeRaw, setHoursBeforeRaw] = React.useState(
    String(initialData?.hoursBeforeAppointment ?? 4)
  );
  const [dispatchMode, setDispatchMode] = React.useState<CallDispatchMode>(
    initialData?.dispatchMode ?? "BATCH_ALL"
  );
  const [callsPerMinuteRaw, setCallsPerMinuteRaw] = React.useState(
    String(initialData?.callsPerMinute ?? 2)
  );
  const [maxRetryRaw, setMaxRetryRaw] = React.useState(
    String(initialData?.maxRetryCount ?? 2)
  );
  const [retryIntervalRaw, setRetryIntervalRaw] = React.useState(
    String(initialData?.retryIntervalMinutes ?? 15)
  );
  const [dtmfConfirmKey, setDtmfConfirmKey] = React.useState(
    initialData?.dtmfConfirmKey ?? "1"
  );
  const [dtmfCancelKey, setDtmfCancelKey] = React.useState(
    initialData?.dtmfCancelKey ?? "2"
  );
  const [ivrPromptScript, setIvrPromptScript] = React.useState(
    initialData?.ivrPromptScript ??
      "Merhaba, yarınki randevunuzu onaylamak için 1'e, iptal etmek için 2'ye tuşlayınız."
  );

  const origin = React.useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => ""
  );

  const webhookUrl = `${origin || ""}/api/webhooks/pbx/${tenantSlug}`;

  const copyText = async (value: string, field: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast.success("Panoya kopyalandı.");
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      toast.error("Kopyalanamadı.");
    }
  };

  const handleRegenerateSecret = async () => {
    setRegenLoading(true);
    try {
      const res = await regenerateCallWebhookSecretAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setWebhookSecret(res.data.pbxWebhookSecret);
      toast.success("Yeni webhook gizli anahtarı üretildi.");
    } finally {
      setRegenLoading(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateCallIntegrationAction({
        isEnabled,
        provider,
        netgsmNumber,
        pbxBaseUrl,
        pbxApiKey,
        scheduleMode,
        dailyCallTime,
        hoursBeforeAppointment: parseSafeInt(hoursBeforeRaw, 4),
        dispatchMode,
        callsPerMinute: parseSafeInt(callsPerMinuteRaw, 1),
        maxRetryCount: parseSafeInt(maxRetryRaw, 2),
        retryIntervalMinutes: parseSafeInt(retryIntervalRaw, 15),
        ivrPromptScript,
        dtmfConfirmKey,
        dtmfCancelKey,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (pbxApiKey) {
        setHasApiKey(true);
        setPbxApiKey("");
      }
      toast.success("Santral / NetGSM entegrasyon ayarları kaydedildi.");
    });
  };

  const disabled = !callModuleEnabled;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <PhoneCall className="h-5 w-5 text-primary" />
                Santral / NetGSM Entegrasyonu (Faz 2)
              </CardTitle>
              <CardDescription>
                Otomatik sesli teyit araması altyapısı için sağlayıcı ve arama
                senaryosu yapılandırması.
              </CardDescription>
            </div>
            {callModuleEnabled ? (
              <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                Aktif (Lisanslı)
              </Badge>
            ) : (
              <Badge variant="secondary">
                Pasif (Üst Pakete Geçiş / Admin Aktivasyonu Gerekli)
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {!callModuleEnabled ? (
            <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-50/70 p-4 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-medium">
                  Bu modül mevcut paketinizde etkin değil.
                </p>
                <p className="mt-0.5 text-xs opacity-90">
                  Otomatik sesli arama özelliğini kullanmak için paketinizi
                  yükseltebilir veya sistem yöneticisinden aktivasyon talep
                  edebilirsiniz.
                </p>
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-between rounded-lg border px-4 py-3">
            <div>
              <Label htmlFor="pbx-enabled" className="text-sm font-medium">
                Arama Kuyruğu Entegrasyonunu Etkinleştir
              </Label>
              <p className="text-xs text-muted-foreground">
                Açıldığında randevu teyit kuyruğu yapılandırmanız aktif olur.
              </p>
            </div>
            <Switch
              id="pbx-enabled"
              checked={isEnabled}
              disabled={disabled}
              onCheckedChange={setIsEnabled}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pbx-provider">Santral Sağlayıcısı</Label>
              <Select
                value={provider}
                disabled={disabled}
                onValueChange={(val) => setProvider(val as CallProvider)}
              >
                <SelectTrigger id="pbx-provider" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NETGSM_SANTRAL">NetGSM Santral</SelectItem>
                  <SelectItem value="CUSTOM_SIP">Özel SIP / PBX</SelectItem>
                  <SelectItem value="MOCK">Test / Simülasyon</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pbx-number">NetGSM / Santral Numarası</Label>
              <Input
                id="pbx-number"
                disabled={disabled}
                placeholder="0850 XXX XX XX"
                value={netgsmNumber}
                onChange={(e) => setNetgsmNumber(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pbx-url">Santral API Adresi</Label>
              <Input
                id="pbx-url"
                disabled={disabled}
                placeholder="https://api.netgsm.com.tr/..."
                value={pbxBaseUrl}
                onChange={(e) => setPbxBaseUrl(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pbx-key">
                API Anahtarı{" "}
                {hasApiKey ? (
                  <span className="text-xs font-normal text-emerald-600">
                    (Kayıtlı)
                  </span>
                ) : null}
              </Label>
              <Input
                id="pbx-key"
                type="password"
                disabled={disabled}
                placeholder={
                  hasApiKey ? "Değiştirmek için yeni anahtar girin" : "API Key"
                }
                value={pbxApiKey}
                onChange={(e) => setPbxApiKey(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Webhook Callback URL</Label>
              <div className="flex gap-2">
                <Input readOnly value={webhookUrl} className="font-mono text-xs" />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => void copyText(webhookUrl, "url")}
                  aria-label="Webhook URL kopyala"
                >
                  {copiedField === "url" ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label>Webhook Gizli Anahtarı (Secret)</Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  readOnly
                  value={webhookSecret || "Henüz üretilmedi"}
                  className="min-w-0 flex-1 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={!webhookSecret}
                  onClick={() => void copyText(webhookSecret, "secret")}
                  aria-label="Secret kopyala"
                >
                  {copiedField === "secret" ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={disabled || regenLoading}
                  onClick={() => void handleRegenerateSecret()}
                >
                  {regenLoading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-2 h-4 w-4" />
                  )}
                  Yeni Anahtar Üret
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Arama Zamanlama & IVR Senaryosu</CardTitle>
          <CardDescription>
            Müşterilerin ne zaman ve hangi ritimle aranacağını tanımlayın.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pbx-sched-mode">Zamanlama Modu</Label>
              <Select
                value={scheduleMode}
                disabled={disabled}
                onValueChange={(val) => setScheduleMode(val as CallScheduleMode)}
              >
                <SelectTrigger id="pbx-sched-mode" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FIXED_DAILY_TIME">
                    Her gün sabit saatte
                  </SelectItem>
                  <SelectItem value="HOURS_BEFORE_APPOINTMENT">
                    Randevudan X saat önce
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {scheduleMode === "FIXED_DAILY_TIME" ? (
              <div className="space-y-1.5">
                <Label htmlFor="pbx-daily-time">Günlük Arama Saati</Label>
                <Input
                  id="pbx-daily-time"
                  type="time"
                  disabled={disabled}
                  value={dailyCallTime}
                  onChange={(e) => setDailyCallTime(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="pbx-hours-before">Randevudan Kaç Saat Önce</Label>
                <Input
                  id="pbx-hours-before"
                  type="number"
                  min={1}
                  max={72}
                  disabled={disabled}
                  value={hoursBeforeRaw}
                  onChange={(e) => setHoursBeforeRaw(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="pbx-dispatch">Dağıtım Stratejisi</Label>
              <Select
                value={dispatchMode}
                disabled={disabled}
                onValueChange={(val) => setDispatchMode(val as CallDispatchMode)}
              >
                <SelectTrigger id="pbx-dispatch" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BATCH_ALL">Toplu Gönderim</SelectItem>
                  <SelectItem value="PACED_PER_MINUTE">
                    Dakika Bazlı Kontrollü
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pbx-cpm">Dakikada Maks. Arama</Label>
              <Input
                id="pbx-cpm"
                type="number"
                min={1}
                max={60}
                disabled={disabled || dispatchMode !== "PACED_PER_MINUTE"}
                value={callsPerMinuteRaw}
                onChange={(e) => setCallsPerMinuteRaw(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pbx-retry">Tekrar Deneme Sayısı</Label>
              <Input
                id="pbx-retry"
                type="number"
                min={0}
                max={10}
                disabled={disabled}
                value={maxRetryRaw}
                onChange={(e) => setMaxRetryRaw(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pbx-retry-interval">Denemeler Arası Süre (dk)</Label>
              <Input
                id="pbx-retry-interval"
                type="number"
                min={1}
                max={240}
                disabled={disabled}
                value={retryIntervalRaw}
                onChange={(e) => setRetryIntervalRaw(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pbx-dtmf-confirm">Onay Tuşu (DTMF)</Label>
              <Input
                id="pbx-dtmf-confirm"
                maxLength={1}
                disabled={disabled}
                value={dtmfConfirmKey}
                onChange={(e) => setDtmfConfirmKey(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pbx-dtmf-cancel">İptal Tuşu (DTMF)</Label>
              <Input
                id="pbx-dtmf-cancel"
                maxLength={1}
                disabled={disabled}
                value={dtmfCancelKey}
                onChange={(e) => setDtmfCancelKey(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pbx-script">IVR Sesli Anons Metni</Label>
            <Textarea
              id="pbx-script"
              rows={3}
              disabled={disabled}
              value={ivrPromptScript}
              onChange={(e) => setIvrPromptScript(e.target.value)}
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p>
              Bu yapılandırma Faz 2 entegrasyon kapısı olarak PostgreSQL
              veritabanında (<code className="font-mono">TenantCallIntegration</code>)
              güvenle saklanır ve canlı PBX arama motoru bağlandığında doğrudan
              kullanıma hazır olur.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={disabled || isPending}
          className="min-h-11 sm:min-h-9"
        >
          {isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Santral Ayarlarını Kaydet
        </Button>
      </div>
    </form>
  );
}
