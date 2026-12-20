"use client";

import * as React from "react";
import { toast } from "sonner";
import { Check, Loader2, MessageSquare, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  WHATSAPP_TEMPLATES,
  renderWhatsappTemplate,
} from "@/lib/whatsapp/templates";
import { updateWhatsappSettingsAction } from "@/lib/actions/settings";
import { cn } from "@/lib/utils";
import type { SettingsEngineData } from "../types";

interface WhatsappTabProps {
  settings: SettingsEngineData;
  tenantName: string;
}

const PLACEHOLDERS = [
  { key: "{musteri}", label: "Müşteri Adı" },
  { key: "{saat}", label: "Saat" },
  { key: "{tarih}", label: "Tarih" },
  { key: "{hizmetler}", label: "Hizmetler" },
  { key: "{uzman}", label: "Uzman" },
  { key: "{isletme}", label: "İşletme Adı" },
];

export function WhatsappTab({ settings, tenantName }: WhatsappTabProps) {
  const [isPending, startTransition] = React.useTransition();
  const [selectedId, setSelectedId] = React.useState(
    settings.whatsappDefaultTemplateId || "polite_confirmation"
  );
  const [customText, setCustomText] = React.useState(
    settings.whatsappCustomTemplate || ""
  );
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const activeTemplate =
    selectedId === "custom"
      ? customText || WHATSAPP_TEMPLATES[0].text
      : WHATSAPP_TEMPLATES.find((t) => t.id === selectedId)?.text ??
        WHATSAPP_TEMPLATES[0].text;

  const previewText = renderWhatsappTemplate(activeTemplate, {
    musteri: "Ayşe Demir",
    saat: "14:30",
    tarih: "25.12.2026",
    hizmetler: "Cilt Bakımı, Kaş Tasarımı",
    uzman: "Selin Yılmaz",
    isletme: tenantName || "İşletmeniz",
  });

  const insertPlaceholder = (token: string) => {
    setSelectedId("custom");
    const el = textareaRef.current;
    if (!el) {
      setCustomText((prev) => `${prev}${prev ? " " : ""}${token}`);
      return;
    }
    const start = el.selectionStart ?? customText.length;
    const end = el.selectionEnd ?? customText.length;
    const next = `${customText.slice(0, start)}${token}${customText.slice(end)}`;
    setCustomText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateWhatsappSettingsAction({
        whatsappDefaultTemplateId: selectedId,
        whatsappCustomTemplate: customText,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("WhatsApp mesaj şablonu kaydedildi.");
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MessageSquare className="h-5 w-5 text-primary" />
                Varsayılan Hatırlatma Şablonu
              </CardTitle>
              <CardDescription>
                Hazır şablonlardan birini seçin veya kendi özel mesajınızı
                oluşturun.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {WHATSAPP_TEMPLATES.map((tpl) => {
                const active = selectedId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedId(tpl.id)}
                    className={cn(
                      "w-full rounded-xl border p-3.5 text-left transition-all hover:border-primary/60",
                      active
                        ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                        : "bg-card"
                    )}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{tpl.name}</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {tpl.badge}
                        </Badge>
                      </div>
                      {active ? <Check className="h-4 w-4 text-primary" /> : null}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {tpl.text}
                    </p>
                  </button>
                );
              })}

              <div
                className={cn(
                  "rounded-xl border p-4 transition-all",
                  selectedId === "custom"
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "bg-card"
                )}
              >
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSelectedId("custom")}
                    className="flex items-center gap-2 text-sm font-medium"
                  >
                    Özel Şablon Kullan
                    <Badge variant="outline" className="text-[10px]">
                      Özelleştirilebilir
                    </Badge>
                  </button>
                  {selectedId === "custom" ? (
                    <Check className="h-4 w-4 text-primary" />
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="wa-custom-text" className="text-xs text-muted-foreground">
                    Değişken eklemek için etiketlere tıklayın:
                  </Label>
                  <div className="flex flex-wrap gap-1.5">
                    {PLACEHOLDERS.map((p) => (
                      <Button
                        key={p.key}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 font-mono text-xs"
                        onClick={() => insertPlaceholder(p.key)}
                        title={p.label}
                      >
                        {p.key}
                      </Button>
                    ))}
                  </div>
                  <Textarea
                    id="wa-custom-text"
                    ref={textareaRef}
                    rows={4}
                    value={customText}
                    onFocus={() => setSelectedId("custom")}
                    onChange={(e) => {
                      setSelectedId("custom");
                      setCustomText(e.target.value);
                    }}
                    placeholder="Örn. Merhaba {musteri}, {tarih} saat {saat}'te {hizmetler} randevunuzu hatırlatmak isteriz."
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card className="sticky top-20">
            <CardHeader>
              <CardTitle className="text-base">Canlı Mesaj Önizlemesi</CardTitle>
              <CardDescription>
                Müşterinin WhatsApp ekranında görünecek örnek çıktı.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border bg-emerald-50/70 p-4 dark:bg-emerald-950/30">
                <div className="rounded-lg rounded-tl-none bg-background p-3.5 text-sm leading-relaxed shadow-xs">
                  {previewText}
                  <div className="mt-2 text-right text-[11px] text-muted-foreground">
                    14:30 ✓✓
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Önizlemede örnek veriler kullanılmıştır (Ayşe Demir · Selin
                Yılmaz · {tenantName}).
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending} className="min-h-11 sm:min-h-9">
          {isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          WhatsApp Ayarlarını Kaydet
        </Button>
      </div>
    </form>
  );
}
