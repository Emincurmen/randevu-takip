"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { BusinessType } from "@prisma/client";
import { Building2, Loader2, Save, Sparkles } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  BUSINESS_TYPE_LABELS_TR,
  BUSINESS_TYPE_PRESETS,
} from "@/lib/terminology";
import {
  CURRENCY_OPTIONS,
  TIMEZONE_OPTIONS,
  generalSettingsSchema,
  type GeneralSettingsInput,
} from "@/lib/schemas/settings";
import { updateGeneralSettingsAction } from "@/lib/actions/settings";
import type { SettingsTenantData } from "../types";

interface GeneralTabProps {
  tenant: SettingsTenantData;
  onTenantNameChange?: (name: string) => void;
}

export function GeneralTab({ tenant, onTenantNameChange }: GeneralTabProps) {
  const [isPending, startTransition] = React.useTransition();

  const form = useForm<GeneralSettingsInput>({
    resolver: zodResolver(generalSettingsSchema) as never,
    defaultValues: {
      name: tenant.name,
      phone: tenant.phone,
      email: tenant.email,
      address: tenant.address,
      timezone: tenant.timezone || "Europe/Istanbul",
      currency:
        tenant.currency === "EUR" || tenant.currency === "USD"
          ? tenant.currency
          : "TRY",
      businessType: tenant.businessType,
      terminology: tenant.terminology,
    },
  });

  const terminology = form.watch("terminology");
  const businessType = form.watch("businessType");

  const handleSectorChange = (nextType: BusinessType) => {
    form.setValue("businessType", nextType, { shouldDirty: true });
    const preset = BUSINESS_TYPE_PRESETS[nextType];
    if (preset) {
      form.setValue("terminology", { ...preset }, { shouldDirty: true });
    }
  };

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const res = await updateGeneralSettingsAction(values);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onTenantNameChange?.(values.name);
      toast.success("Genel işletme ve sektör ayarları kaydedildi.");
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="h-5 w-5 text-primary" />
            İşletme Bilgileri
          </CardTitle>
          <CardDescription>
            Temel iletişim, zaman dilimi ve para birimi tercihleriniz.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="gen-name">İşletme Adı</Label>
            <Input id="gen-name" {...form.register("name")} />
            {form.formState.errors.name?.message ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.name.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gen-phone">Telefon</Label>
            <Input
              id="gen-phone"
              placeholder="0212 XXX XX XX"
              {...form.register("phone")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gen-email">E-posta</Label>
            <Input
              id="gen-email"
              type="email"
              placeholder="iletisim@isletme.com"
              {...form.register("email")}
            />
            {form.formState.errors.email?.message ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="gen-address">Adres</Label>
            <Textarea
              id="gen-address"
              rows={2}
              placeholder="Açık işletme adresi"
              {...form.register("address")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gen-tz">Zaman Dilimi</Label>
            <Select
              value={form.watch("timezone")}
              onValueChange={(val) =>
                form.setValue("timezone", val, { shouldDirty: true })
              }
            >
              <SelectTrigger id="gen-tz" className="w-full">
                <SelectValue placeholder="Zaman dilimi seçin" />
              </SelectTrigger>
              <SelectContent>
                {TIMEZONE_OPTIONS.map((tz) => (
                  <SelectItem key={tz.value} value={tz.value}>
                    {tz.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gen-currency">Para Birimi</Label>
            <Select
              value={form.watch("currency")}
              onValueChange={(val) =>
                form.setValue("currency", val as "TRY" | "EUR" | "USD", {
                  shouldDirty: true,
                })
              }
            >
              <SelectTrigger id="gen-currency" className="w-full">
                <SelectValue placeholder="Para birimi seçin" />
              </SelectTrigger>
              <SelectContent>
                {CURRENCY_OPTIONS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="h-5 w-5 text-primary" />
            Sektör Tipi & Terminoloji
          </CardTitle>
          <CardDescription>
            Sektör seçtiğinizde panel genelinde kullanılan kavramlar otomatik
            doldurulur. Dilerseniz her terimi özelleştirebilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5 sm:max-w-sm">
            <Label htmlFor="gen-sector">Sektör Şablonu</Label>
            <Select
              value={businessType}
              onValueChange={(val) => handleSectorChange(val as BusinessType)}
            >
              <SelectTrigger id="gen-sector" className="w-full">
                <SelectValue placeholder="Sektör seçin" />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(BUSINESS_TYPE_LABELS_TR) as BusinessType[]).map(
                  (key) => (
                    <SelectItem key={key} value={key}>
                      {BUSINESS_TYPE_LABELS_TR[key]}
                    </SelectItem>
                  )
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="term-business">İşletme Terimi</Label>
              <Input
                id="term-business"
                {...form.register("terminology.businessLabel")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="term-specialist">Uzman Terimi</Label>
              <Input
                id="term-specialist"
                {...form.register("terminology.specialistLabel")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="term-customer">Müşteri Terimi</Label>
              <Input
                id="term-customer"
                {...form.register("terminology.customerLabel")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="term-service">Hizmet Terimi</Label>
              <Input
                id="term-service"
                {...form.register("terminology.serviceLabel")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="term-appointment">Randevu Terimi</Label>
              <Input
                id="term-appointment"
                {...form.register("terminology.appointmentLabel")}
              />
            </div>
          </div>

          <div className="rounded-lg border bg-muted/30 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
              Canlı Terminoloji Önizlemesi
              <Badge variant="outline" className="text-[10px]">
                {BUSINESS_TYPE_LABELS_TR[businessType]}
              </Badge>
            </div>
            <p className="text-sm leading-relaxed">
              &ldquo;
              <span className="font-semibold">{form.watch("name") || "İşletmeniz"}</span>{" "}
              ({terminology.businessLabel}) bünyesinde{" "}
              <span className="font-semibold text-primary">
                {terminology.specialistLabel}
              </span>{" "}
              seçimiyle yeni bir{" "}
              <span className="font-semibold text-primary">
                {terminology.serviceLabel}
              </span>{" "}
              için{" "}
              <span className="font-semibold text-primary">
                {terminology.customerLabel}
              </span>{" "}
              adına{" "}
              <span className="font-semibold text-primary">
                {terminology.appointmentLabel}
              </span>{" "}
              oluşturuldu.&rdquo;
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
          Genel Ayarları Kaydet
        </Button>
      </div>
    </form>
  );
}
