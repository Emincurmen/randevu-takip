"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { createService, updateService } from "@/lib/actions/services";
import {
  SERVICE_COLOR_PRESETS,
  serviceFormSchema,
} from "@/lib/schemas/service";
import { cn } from "@/lib/utils";
import type { ServiceListItem, ServiceSpecialistSummary } from "./types";

interface ServiceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceLabel: string;
  specialistLabel: string;
  categories: string[];
  specialists: ServiceSpecialistSummary[];
  initialService?: ServiceListItem | null;
  onSuccess: () => void;
}

export function ServiceFormDialog({
  open,
  onOpenChange,
  serviceLabel,
  specialistLabel,
  categories,
  specialists,
  initialService,
  onSuccess,
}: ServiceFormDialogProps) {
  const isEdit = Boolean(initialService);
  const formKey = open ? (initialService?.id ?? "new") : "closed";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `${serviceLabel} Düzenle` : `Yeni ${serviceLabel}`}
          </DialogTitle>
          <DialogDescription>
            Süre, fiyat ve atanmış {specialistLabel.toLocaleLowerCase("tr-TR")}{" "}
            bilgilerini güncelleyebilirsiniz.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <ServiceFormBody
            key={formKey}
            onOpenChange={onOpenChange}
            serviceLabel={serviceLabel}
            specialistLabel={specialistLabel}
            categories={categories}
            specialists={specialists}
            initialService={initialService}
            onSuccess={onSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ServiceFormBody({
  onOpenChange,
  serviceLabel,
  specialistLabel,
  categories,
  specialists,
  initialService,
  onSuccess,
}: Omit<ServiceFormDialogProps, "open">) {
  const isEdit = Boolean(initialService);
  const [isPending, startTransition] = useTransition();

  const [name, setName] = useState(initialService?.name ?? "");
  const [category, setCategory] = useState(
    initialService?.category ?? categories[0] ?? "Genel"
  );
  const [durationStr, setDurationStr] = useState(
    initialService ? String(initialService.durationMinutes) : "45"
  );
  const [priceStr, setPriceStr] = useState(
    initialService ? String(initialService.price) : ""
  );
  const [colorTag, setColorTag] = useState(
    initialService?.colorTag || "#0284c7"
  );
  const [description, setDescription] = useState(
    initialService?.description ?? ""
  );
  const [isActive, setIsActive] = useState(initialService?.isActive ?? true);
  const [specialistIds, setSpecialistIds] = useState<string[]>(
    initialService ? initialService.specialists.map((s) => s.id) : []
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  function toggleSpecialist(id: string) {
    setSpecialistIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const rawPayload = {
      name,
      category,
      durationMinutes: durationStr,
      price: priceStr,
      colorTag,
      description,
      isActive,
      specialistIds,
    };

    const check = serviceFormSchema.safeParse(rawPayload);
    if (!check.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of check.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    startTransition(async () => {
      const res = initialService
        ? await updateService(initialService.id, rawPayload)
        : await createService(rawPayload);

      if (!res.ok) {
        toast.error(res.error);
        setErrors({ form: res.error });
        return;
      }

      toast.success(
        isEdit
          ? `${serviceLabel} güncellendi.`
          : `${serviceLabel} oluşturuldu.`
      );
      onOpenChange(false);
      onSuccess();
    });
  }

  const filteredCategorySuggestions = categories
    .filter(
      (c) =>
        c.toLocaleLowerCase("tr-TR") !== category.trim().toLocaleLowerCase("tr-TR")
    )
    .slice(0, 6);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
          {errors.form ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errors.form}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="svc-name">{serviceLabel} Adı *</Label>
            <Input
              id="svc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn. Cilt Bakımı (Hydrafacial)"
              className="h-11 sm:h-9"
            />
            {errors.name ? (
              <p className="text-xs text-destructive">{errors.name}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="svc-category">Kategori *</Label>
            <Input
              id="svc-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Örn. Cilt Bakımı, Saç, Lazer..."
              className="h-11 sm:h-9"
            />
            {filteredCategorySuggestions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {filteredCategorySuggestions.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors"
                  >
                    {cat}
                  </button>
                ))}
              </div>
            ) : null}
            {errors.category ? (
              <p className="text-xs text-destructive">{errors.category}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="svc-duration">Süre (dakika) *</Label>
              <Input
                id="svc-duration"
                type="number"
                inputMode="numeric"
                min={5}
                max={480}
                value={durationStr}
                onChange={(e) => setDurationStr(e.target.value)}
                placeholder="45"
                className="h-11 sm:h-9 tabular-nums"
              />
              {errors.durationMinutes ? (
                <p className="text-xs text-destructive">
                  {errors.durationMinutes}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="svc-price">Fiyat (₺) *</Label>
              <Input
                id="svc-price"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                placeholder="1500"
                className="h-11 sm:h-9 tabular-nums"
              />
              {errors.price ? (
                <p className="text-xs text-destructive">{errors.price}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Renk Etiketi</Label>
            <div className="flex flex-wrap gap-2">
              {SERVICE_COLOR_PRESETS.map((preset) => {
                const selected = colorTag.toLowerCase() === preset.value.toLowerCase();
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setColorTag(preset.value)}
                    title={preset.label}
                    aria-label={preset.label}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-105",
                      selected ? "border-foreground scale-105" : "border-transparent"
                    )}
                    style={{ backgroundColor: preset.value }}
                  >
                    {selected ? <Check className="h-4 w-4 text-white" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="svc-desc">Açıklama</Label>
            <Textarea
              id="svc-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hizmet içeriği, seans bilgisi veya kısa not..."
              rows={2}
              className="resize-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Atanmış {specialistLabel}lar</Label>
              <span className="text-xs text-muted-foreground">
                {specialistIds.length === 0
                  ? "Tüm personel seçili"
                  : `${specialistIds.length} kişi seçili`}
              </span>
            </div>
            {specialists.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
                Randevu alabilen aktif personel bulunmuyor.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2 max-h-40 overflow-y-auto">
                {specialists.map((sp) => {
                  const checked = specialistIds.includes(sp.id);
                  return (
                    <label
                      key={sp.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted/70"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleSpecialist(sp.id)}
                      />
                      <span className="truncate">{sp.fullName}</span>
                    </label>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Hiçbir seçim yapılmazsa tüm randevu alabilen personel bu hizmeti
              verebilir.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5">
            <div>
              <div className="text-sm font-medium">Aktif Durum</div>
              <div className="text-xs text-muted-foreground">
                Pasif hizmetler yeni randevu ekranında görünmez.
              </div>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
              className="h-11 sm:h-9"
            >
              Vazgeç
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="h-11 sm:h-9"
            >
              {isPending
                ? "Kaydediliyor..."
                : isEdit
                ? "Değişiklikleri Kaydet"
                : `${serviceLabel} Ekle`}
            </Button>
          </DialogFooter>
    </form>
  );
}
