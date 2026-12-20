"use client";

import * as React from "react";
import { toast } from "sonner";
import { Check, Copy, Globe, Loader2, Save } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { updateBookingSettingsAction } from "@/lib/actions/settings";
import type { SettingsTenantData } from "../types";

interface BookingTabProps {
  tenant: SettingsTenantData;
  publicBookingEnabled: boolean;
}

export function BookingTab({ tenant, publicBookingEnabled }: BookingTabProps) {
  const [isPending, startTransition] = React.useTransition();
  const [bookingSiteUrl, setBookingSiteUrl] = React.useState(
    tenant.bookingSiteUrl
  );
  const [allowedOrigins, setAllowedOrigins] = React.useState(
    tenant.allowedOrigins
  );
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const origin = React.useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => ""
  );

  const endpoints = [
    {
      key: "catalog",
      method: "GET",
      label: "Hizmet & Uzman Kataloğu",
      url: `${origin}/api/public/${tenant.slug}/catalog`,
    },
    {
      key: "availability",
      method: "GET",
      label: "Müsaitlik Sorgulama",
      url: `${origin}/api/public/${tenant.slug}/availability`,
    },
    {
      key: "appointments",
      method: "POST",
      label: "Randevu Talebi Oluşturma",
      url: `${origin}/api/public/${tenant.slug}/appointments`,
    },
  ];

  const handleCopy = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      toast.success("Endpoint adresi kopyalandı.");
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast.error("Kopyalanamadı.");
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateBookingSettingsAction({
        bookingSiteUrl,
        allowedOrigins,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Online randevu API ayarları kaydedildi.");
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Globe className="h-5 w-5 text-primary" />
                Online Randevu API & Web Entegrasyonu
              </CardTitle>
              <CardDescription>
                Kendi web sitenizden veya mobil uygulamanızdan işletmenize özel
                randevu akışını bağlayın.
              </CardDescription>
            </div>
            {publicBookingEnabled ? (
              <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                Aktif (Lisanslı)
              </Badge>
            ) : (
              <Badge variant="secondary">Paketinizde Pasif</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3">
            <Label>Genel API Uç Noktaları ({tenant.slug})</Label>
            <div className="space-y-2.5">
              {endpoints.map((ep) => (
                <div
                  key={ep.key}
                  className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-2 sm:w-56">
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {ep.method}
                    </Badge>
                    <span className="text-xs font-medium">{ep.label}</span>
                  </div>
                  <div className="flex flex-1 items-center gap-2">
                    <Input
                      readOnly
                      value={ep.url}
                      className="h-8 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={() => void handleCopy(ep.url, ep.key)}
                      aria-label={`${ep.label} kopyala`}
                    >
                      {copiedKey === ep.key ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="booking-site-url">Web Sitesi Randevu Sayfası URL</Label>
            <Input
              id="booking-site-url"
              placeholder="https://isletmeniz.com/randevu"
              value={bookingSiteUrl}
              onChange={(e) => setBookingSiteUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="booking-origins">İzin Verilen Kaynaklar (CORS Origins)</Label>
            <Textarea
              id="booking-origins"
              rows={3}
              placeholder="https://isletmeniz.com, https://www.isletmeniz.com"
              value={allowedOrigins}
              onChange={(e) => setAllowedOrigins(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Virgülle ayrılmış domain adresleri giriniz. Boş bırakılırsa yalnızca
              varsayılan güvenlik kuralları uygulanır.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending} className="min-h-11 sm:min-h-9">
          {isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          API Ayarlarını Kaydet
        </Button>
      </div>
    </form>
  );
}
