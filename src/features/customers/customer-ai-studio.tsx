"use client";

import { useState, useTransition } from "react";
import {
  Check,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  CommunicationPreference,
  PreferredTimeOfDay,
  PriceSensitivity,
} from "@prisma/client";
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
import { updateCustomerAiProfile } from "@/lib/actions/customers";
import {
  COMMUNICATION_PREF_LABELS_TR,
  NEGATIVE_TRAIT_PRESETS,
  POSITIVE_TRAIT_PRESETS,
  PREFERRED_TIME_LABELS_TR,
  PRICE_SENSITIVITY_LABELS_TR,
} from "@/lib/schemas/customer";
import { cn } from "@/lib/utils";

export interface AiProfileValues {
  positiveTraits: string[];
  negativeTraits: string[];
  communicationPreference: CommunicationPreference;
  preferredTimeOfDay: PreferredTimeOfDay;
  priceSensitivity: PriceSensitivity;
  allergiesOrSensitivities: string;
  goodTraitsNote: string;
  badTraitsNote: string;
  tags: string[];
}

interface CustomerAiStudioProps {
  customerId: string;
  values: AiProfileValues;
  canEdit: boolean;
  onChange: (next: AiProfileValues) => void;
  onSaved: (summary: string) => void;
}

function toggleItem(list: string[], item: string): string[] {
  const key = item.toLocaleLowerCase("tr-TR");
  const exists = list.some((x) => x.toLocaleLowerCase("tr-TR") === key);
  if (exists) {
    return list.filter((x) => x.toLocaleLowerCase("tr-TR") !== key);
  }
  return [...list, item];
}

function appendCustom(list: string[], raw: string): string[] {
  const cleaned = raw.trim().slice(0, 40);
  if (!cleaned) return list;
  const key = cleaned.toLocaleLowerCase("tr-TR");
  if (list.some((x) => x.toLocaleLowerCase("tr-TR") === key)) return list;
  return [...list, cleaned];
}

function SegmentedRow<T extends string>({
  options,
  labels,
  value,
  disabled,
  onSelect,
}: {
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  disabled: boolean;
  onSelect: (val: T) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-muted/60 p-1 sm:grid-cols-4">
      {options.map((opt) => {
        const active = value === opt;
        return (
          <button
            key={opt}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(opt)}
            className={cn(
              "min-h-9 rounded-md px-2.5 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60",
              active
                ? "bg-background text-foreground shadow-sm ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {labels[opt]}
          </button>
        );
      })}
    </div>
  );
}

export function CustomerAiStudio({
  customerId,
  values,
  canEdit,
  onChange,
  onSaved,
}: CustomerAiStudioProps) {
  const [isPending, startTransition] = useTransition();
  const [isDirty, setIsDirty] = useState(false);
  const [customPositive, setCustomPositive] = useState("");
  const [customNegative, setCustomNegative] = useState("");
  const [customTag, setCustomTag] = useState("");

  function patch(partial: Partial<AiProfileValues>) {
    onChange({ ...values, ...partial });
    setIsDirty(true);
  }

  function handleSave() {
    if (!canEdit) return;
    startTransition(async () => {
      const res = await updateCustomerAiProfile(customerId, values);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setIsDirty(false);
      onSaved(res.aiProfileSummary);
      toast.success("Karakter ve tercih profili kaydedildi.");
    });
  }

  const customPositiveOnly = values.positiveTraits.filter(
    (t) =>
      !POSITIVE_TRAIT_PRESETS.some(
        (p) => p.toLocaleLowerCase("tr-TR") === t.toLocaleLowerCase("tr-TR")
      )
  );
  const customNegativeOnly = values.negativeTraits.filter(
    (t) =>
      !NEGATIVE_TRAIT_PRESETS.some(
        (p) => p.toLocaleLowerCase("tr-TR") === t.toLocaleLowerCase("tr-TR")
      )
  );

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-muted/60 text-foreground">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            Karakter & Tercih Stüdyosu
          </CardTitle>
          <CardDescription>
            Tek tıkla etiket seçerek ekip hafızasını ve gelecekteki yapay zeka
            satış asistanını besleyin.
          </CardDescription>
        </div>

        {canEdit ? (
          <Button
            type="button"
            onClick={handleSave}
            disabled={isPending || !isDirty}
            className="h-10 gap-2 self-start sm:h-9 sm:self-auto"
          >
            {isPending ? (
              "Kaydediliyor..."
            ) : (
              <>
                <Save className="h-4 w-4" />
                {isDirty ? "Profili Kaydet" : "Kaydedildi"}
              </>
            )}
          </Button>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-6 pt-5">
        {/* Positive Traits */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Olumlu Özellikler</Label>
            <span className="text-xs text-muted-foreground tabular-nums">
              {values.positiveTraits.length} seçili
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {POSITIVE_TRAIT_PRESETS.map((trait) => {
              const active = values.positiveTraits.some(
                (t) => t.toLocaleLowerCase("tr-TR") === trait.toLocaleLowerCase("tr-TR")
              );
              return (
                <button
                  key={trait}
                  type="button"
                  disabled={!canEdit}
                  onClick={() =>
                    patch({ positiveTraits: toggleItem(values.positiveTraits, trait) })
                  }
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all disabled:opacity-60 sm:min-h-8",
                    active
                      ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                      : "border-border bg-background text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"
                  )}
                >
                  {active ? <Check className="h-3.5 w-3.5" /> : null}
                  {trait}
                </button>
              );
            })}
            {customPositiveOnly.map((trait) => (
              <Badge
                key={trait}
                variant="outline"
                className="min-h-9 gap-1 rounded-full border-emerald-500/40 bg-emerald-500/12 px-3 text-xs font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 sm:min-h-8"
              >
                <Check className="h-3.5 w-3.5" />
                {trait}
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() =>
                      patch({ positiveTraits: toggleItem(values.positiveTraits, trait) })
                    }
                    className="ml-0.5 rounded-full p-0.5 hover:bg-foreground/10"
                    aria-label={`${trait} kaldır`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </Badge>
            ))}
          </div>
          {canEdit ? (
            <div className="flex gap-2 pt-0.5 max-w-md">
              <Input
                value={customPositive}
                onChange={(e) => setCustomPositive(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    patch({
                      positiveTraits: appendCustom(values.positiveTraits, customPositive),
                    });
                    setCustomPositive("");
                  }
                }}
                placeholder="Özel olumlu özellik ekle..."
                className="h-9 text-sm"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => {
                  patch({
                    positiveTraits: appendCustom(values.positiveTraits, customPositive),
                  });
                  setCustomPositive("");
                }}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Ekle
              </Button>
            </div>
          ) : null}
        </div>

        {/* Negative / Watchout Traits */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Dikkat Edilmesi Gerekenler</Label>
            <span className="text-xs text-muted-foreground tabular-nums">
              {values.negativeTraits.length} seçili
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {NEGATIVE_TRAIT_PRESETS.map((trait) => {
              const active = values.negativeTraits.some(
                (t) => t.toLocaleLowerCase("tr-TR") === trait.toLocaleLowerCase("tr-TR")
              );
              return (
                <button
                  key={trait}
                  type="button"
                  disabled={!canEdit}
                  onClick={() =>
                    patch({ negativeTraits: toggleItem(values.negativeTraits, trait) })
                  }
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all disabled:opacity-60 sm:min-h-8",
                    active
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                      : "border-border bg-background text-muted-foreground hover:border-amber-500/30 hover:text-foreground"
                  )}
                >
                  {active ? <Check className="h-3.5 w-3.5" /> : null}
                  {trait}
                </button>
              );
            })}
            {customNegativeOnly.map((trait) => (
              <Badge
                key={trait}
                variant="outline"
                className="min-h-9 gap-1 rounded-full border-amber-500/40 bg-amber-500/15 px-3 text-xs font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 sm:min-h-8"
              >
                <Check className="h-3.5 w-3.5" />
                {trait}
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() =>
                      patch({ negativeTraits: toggleItem(values.negativeTraits, trait) })
                    }
                    className="ml-0.5 rounded-full p-0.5 hover:bg-foreground/10"
                    aria-label={`${trait} kaldır`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </Badge>
            ))}
          </div>
          {canEdit ? (
            <div className="flex gap-2 pt-0.5 max-w-md">
              <Input
                value={customNegative}
                onChange={(e) => setCustomNegative(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    patch({
                      negativeTraits: appendCustom(values.negativeTraits, customNegative),
                    });
                    setCustomNegative("");
                  }
                }}
                placeholder="Özel dikkat notu ekle..."
                className="h-9 text-sm"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => {
                  patch({
                    negativeTraits: appendCustom(values.negativeTraits, customNegative),
                  });
                  setCustomNegative("");
                }}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Ekle
              </Button>
            </div>
          ) : null}
        </div>

        {/* Segmented Quick Selectors */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              İletişim Tercihi
            </Label>
            <SegmentedRow<CommunicationPreference>
              options={["WHATSAPP", "PHONE", "SMS", "ANY"]}
              labels={COMMUNICATION_PREF_LABELS_TR}
              value={values.communicationPreference}
              disabled={!canEdit}
              onSelect={(v) => patch({ communicationPreference: v })}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Tercih Edilen Zaman
            </Label>
            <SegmentedRow<PreferredTimeOfDay>
              options={["MORNING", "AFTERNOON", "EVENING", "ANY"]}
              labels={PREFERRED_TIME_LABELS_TR}
              value={values.preferredTimeOfDay}
              disabled={!canEdit}
              onSelect={(v) => patch({ preferredTimeOfDay: v })}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Fiyat Hassasiyeti
            </Label>
            <SegmentedRow<PriceSensitivity>
              options={["LOW", "MEDIUM", "HIGH", "UNKNOWN"]}
              labels={PRICE_SENSITIVITY_LABELS_TR}
              value={values.priceSensitivity}
              disabled={!canEdit}
              onSelect={(v) => patch({ priceSensitivity: v })}
            />
          </div>
        </div>

        {/* Allergies / Sensitivities */}
        <div className="space-y-1.5">
          <Label
            htmlFor="ai-allergies"
            className="flex items-center gap-1.5 text-sm font-medium text-rose-700 dark:text-rose-400"
          >
            <ShieldAlert className="h-4 w-4" />
            Alerji / Hassasiyetler
          </Label>
          <Textarea
            id="ai-allergies"
            value={values.allergiesOrSensitivities}
            disabled={!canEdit}
            onChange={(e) => patch({ allergiesOrSensitivities: e.target.value })}
            placeholder="Örn. Lateks alerjisi, parfümlü ürünlere hassasiyet, şeker/tansiyon..."
            rows={2}
            className="resize-none border-rose-500/25 focus-visible:border-rose-500/50"
          />
        </div>

        {/* Good & Bad Observations */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ai-good-note">İyi Huy / Gözlem Notu</Label>
            <Textarea
              id="ai-good-note"
              value={values.goodTraitsNote}
              disabled={!canEdit}
              onChange={(e) => patch({ goodTraitsNote: e.target.value })}
              placeholder="İletişim tarzı, memnun kaldığı detaylar, içecek tercihi..."
              rows={3}
              className="resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-bad-note">Dikkat Notu</Label>
            <Textarea
              id="ai-bad-note"
              value={values.badTraitsNote}
              disabled={!canEdit}
              onChange={(e) => patch({ badTraitsNote: e.target.value })}
              placeholder="Kaçınılması gereken konular, hassas noktalar, özel beklentiler..."
              rows={3}
              className="resize-none"
            />
          </div>
        </div>

        {/* Custom Tags */}
        <div className="space-y-2">
          <Label className="flex items-center gap-1.5 text-sm font-medium">
            <Tag className="h-4 w-4 text-muted-foreground" />
            Özel Etiketler
          </Label>
          <div className="flex flex-wrap items-center gap-1.5">
            {values.tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="gap-1 pr-1 font-normal">
                {tag}
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => patch({ tags: toggleItem(values.tags, tag) })}
                    className="rounded-full p-0.5 hover:bg-foreground/10"
                    aria-label={`${tag} etiketini kaldır`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </Badge>
            ))}
            {values.tags.length === 0 ? (
              <span className="text-xs text-muted-foreground">Henüz etiket yok.</span>
            ) : null}
          </div>
          {canEdit ? (
            <div className="flex gap-2 max-w-md">
              <Input
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    patch({ tags: appendCustom(values.tags, customTag) });
                    setCustomTag("");
                  }
                }}
                placeholder="Etiket ekle (ör. VIP, Gelin Paketi)..."
                className="h-9 text-sm"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => {
                  patch({ tags: appendCustom(values.tags, customTag) });
                  setCustomTag("");
                }}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Ekle
              </Button>
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
