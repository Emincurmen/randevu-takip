"use client";

import * as React from "react";
import { toast } from "sonner";
import { Bot, Clock, Loader2, Save, Sliders } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import {
  DAY_KEYS,
  DAY_LABELS_TR,
  isValidTimeKey,
  timeToMinutes,
  type DayKey,
  type WorkingHours,
} from "@/lib/scheduling/working-hours";
import { updateHoursEngineSettingsAction } from "@/lib/actions/settings";
import type { SettingsEngineData } from "../types";

interface HoursEngineTabProps {
  settings: SettingsEngineData;
}

function parseSafeInt(raw: string, fallback: number): number {
  if (raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

export function HoursEngineTab({ settings }: HoursEngineTabProps) {
  const [isPending, startTransition] = React.useTransition();
  const [workingHours, setWorkingHours] = React.useState<WorkingHours>(
    settings.workingHours
  );
  const [recoveryRaw, setRecoveryRaw] = React.useState(
    String(settings.serviceRecoveryMinutes)
  );
  const [slotRaw, setSlotRaw] = React.useState(
    String(settings.schedulingSlotMinutes)
  );
  const [crossStaffRaw, setCrossStaffRaw] = React.useState(
    String(settings.crossStaffTransitionMinutes)
  );
  const [autoCompleteEnabled, setAutoCompleteEnabled] = React.useState(
    settings.autoCompleteEnabled
  );
  const [graceRaw, setGraceRaw] = React.useState(
    String(settings.autoCompleteGraceMinutes)
  );

  const updateDay = (
    day: DayKey,
    patch: Partial<{ open: string; close: string; isOpen: boolean }>
  ) => {
    setWorkingHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], ...patch },
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    for (const day of DAY_KEYS) {
      const entry = workingHours[day];
      if (!isValidTimeKey(entry.open) || !isValidTimeKey(entry.close)) {
        toast.error(`${DAY_LABELS_TR[day]} için geçerli saat formatı giriniz (SS:dd).`);
        return;
      }
      if (entry.isOpen && timeToMinutes(entry.open) >= timeToMinutes(entry.close)) {
        toast.error(`${DAY_LABELS_TR[day]} açılış saati kapanıştan önce olmalıdır.`);
        return;
      }
    }

    const payload = {
      workingHours,
      serviceRecoveryMinutes: parseSafeInt(recoveryRaw, 0),
      schedulingSlotMinutes: parseSafeInt(slotRaw, 30),
      crossStaffTransitionMinutes: parseSafeInt(crossStaffRaw, 0),
      autoCompleteEnabled,
      autoCompleteGraceMinutes: parseSafeInt(graceRaw, 0),
    };

    startTransition(async () => {
      const res = await updateHoursEngineSettingsAction(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setRecoveryRaw(String(payload.serviceRecoveryMinutes));
      setSlotRaw(String(payload.schedulingSlotMinutes));
      setCrossStaffRaw(String(payload.crossStaffTransitionMinutes));
      setGraceRaw(String(payload.autoCompleteGraceMinutes));
      toast.success("Çalışma saatleri ve motor ayarları kaydedildi.");
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Clock className="h-5 w-5 text-primary" />
            Haftalık Çalışma Saatleri
          </CardTitle>
          <CardDescription>
            Randevu takvimi ve online randevu uygunluk motoru bu saatlere göre
            hesaplama yapar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {DAY_KEYS.map((day) => {
            const entry = workingHours[day];
            const invalidRange =
              entry.isOpen &&
              isValidTimeKey(entry.open) &&
              isValidTimeKey(entry.close) &&
              timeToMinutes(entry.open) >= timeToMinutes(entry.close);
            return (
              <div
                key={day}
                className="flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center justify-between gap-4 sm:w-44">
                  <span className="text-sm font-medium">{DAY_LABELS_TR[day]}</span>
                  <Switch
                    checked={entry.isOpen}
                    onCheckedChange={(checked) => updateDay(day, { isOpen: checked })}
                    aria-label={`${DAY_LABELS_TR[day]} açık`}
                  />
                </div>

                {entry.isOpen ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="time"
                      value={entry.open}
                      onChange={(e) => updateDay(day, { open: e.target.value })}
                      className="w-32 tabular-nums"
                      aria-label={`${DAY_LABELS_TR[day]} açılış saati`}
                    />
                    <span className="text-sm text-muted-foreground">—</span>
                    <Input
                      type="time"
                      value={entry.close}
                      onChange={(e) => updateDay(day, { close: e.target.value })}
                      className="w-32 tabular-nums"
                      aria-label={`${DAY_LABELS_TR[day]} kapanış saati`}
                    />
                    {invalidRange ? (
                      <span className="text-xs text-destructive">
                        Açılış &lt; kapanış olmalı
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">Kapalı</span>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sliders className="h-5 w-5 text-primary" />
            Planlama Motoru Parametreleri
          </CardTitle>
          <CardDescription>
            Çoklu uzman ve hizmet arası hazırlık sürelerini belirleyin.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="eng-recovery">Hizmet Hazırlık / Toparlanma (dk)</Label>
            <Input
              id="eng-recovery"
              type="number"
              min={0}
              max={180}
              value={recoveryRaw}
              onChange={(e) => setRecoveryRaw(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Randevu bittikten sonra eklenen tampon süre.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="eng-slot">Takvim Slot Aralığı (dk)</Label>
            <Input
              id="eng-slot"
              type="number"
              min={5}
              max={120}
              step={5}
              value={slotRaw}
              onChange={(e) => setSlotRaw(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Online ve panel saat dilimi adımı (örn. 15, 30 dk).
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="eng-cross">Uzman Geçiş Süresi (dk)</Label>
            <Input
              id="eng-cross"
              type="number"
              min={0}
              max={120}
              value={crossStaffRaw}
              onChange={(e) => setCrossStaffRaw(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Farklı uzmanlı çoklu randevular arası geçiş payı.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Bot className="h-5 w-5 text-primary" />
            Otomatik Tamamlama Motoru
          </CardTitle>
          <CardDescription>
            Bitiş saati ve tolerans süresi geçen aktif randevular otomatik olarak{" "}
            <span className="font-medium text-foreground">Tamamlandı</span>{" "}
            işaretlenir. Sağ üstteki bildirim merkezinden her biri için tek tıkla{" "}
            <span className="font-medium text-foreground">Tamam</span>,{" "}
            <span className="font-medium text-foreground">Gelmedi</span> veya{" "}
            <span className="font-medium text-foreground">İptal</span> aksiyonu
            alabilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border px-4 py-3">
            <div>
              <Label htmlFor="auto-complete-toggle" className="text-sm font-medium">
                Otomatik Tamamlama Aktif
              </Label>
              <p className="text-xs text-muted-foreground">
                Kapatılırsa randevular yalnızca manuel olarak tamamlanır.
              </p>
            </div>
            <Switch
              id="auto-complete-toggle"
              checked={autoCompleteEnabled}
              onCheckedChange={setAutoCompleteEnabled}
            />
          </div>

          <div className="space-y-1.5 sm:max-w-xs">
            <Label htmlFor="auto-complete-grace">Tolerans Süresi (dakika)</Label>
            <Input
              id="auto-complete-grace"
              type="number"
              min={0}
              max={720}
              disabled={!autoCompleteEnabled}
              value={graceRaw}
              onChange={(e) => setGraceRaw(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              0–720 dk arası. Varsayılan 0 dk (bitiş saati dolduğu anda çalışır).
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
          Saat & Motor Ayarlarını Kaydet
        </Button>
      </div>
    </form>
  );
}
