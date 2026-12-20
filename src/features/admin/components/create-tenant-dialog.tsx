"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CreditCard,
  Loader2,
  Plus,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import type { BillingCycle, BusinessType } from "@prisma/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { createTenantAction } from "@/lib/actions/admin";
import {
  BUSINESS_TYPE_VALUES,
  computePeriodEndDateKey,
  createTenantSchema,
  CURRENCY_OPTIONS,
  INVOICE_PAYMENT_METHODS,
  TIMEZONE_OPTIONS,
} from "@/lib/schemas/admin";
import { BUSINESS_TYPE_LABELS_TR } from "@/lib/terminology";
import { cn, formatCurrency, slugify } from "@/lib/utils";

export interface PlanOption {
  id: string;
  code: string;
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxStaff: number;
  maxMonthlyAppointments: number | null;
  includesCallModule: boolean;
  includesPublicBooking: boolean;
  includesAnalytics: boolean;
  isActive: boolean;
}

interface CreateTenantDialogProps {
  plans: PlanOption[];
  onCreated?: () => void;
}

const STEPS = [
  { id: 1, title: "İşletme Bilgileri", icon: Building2 },
  { id: 2, title: "Abonelik & Modüller", icon: CreditCard },
  { id: 3, title: "İlk Yönetici", icon: UserPlus },
] as const;

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function CreateTenantDialog({
  plans,
  onCreated,
}: CreateTenantDialogProps) {
  const router = useRouter();
  const activePlans = React.useMemo(
    () => plans.filter((p) => p.isActive),
    [plans]
  );
  const defaultPlan = activePlans[0] ?? plans[0] ?? null;

  const [open, setOpen] = React.useState(false);
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = React.useState(false);
  const [slugTouched, setSlugTouched] = React.useState(false);

  // Step 1 state
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [businessType, setBusinessType] =
    React.useState<BusinessType>("BEAUTY_SALON");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [timezone, setTimezone] = React.useState("Europe/Istanbul");
  const [currency, setCurrency] = React.useState("TRY");

  // Step 2 state
  const [planId, setPlanId] = React.useState(defaultPlan?.id ?? "");
  const [billingCycle, setBillingCycle] =
    React.useState<BillingCycle>("MONTHLY");
  const [subscriptionStatus, setSubscriptionStatus] = React.useState<
    "ACTIVE" | "TRIAL"
  >("TRIAL");
  const [startsAt, setStartsAt] = React.useState(getTodayIso);
  const [endsAt, setEndsAt] = React.useState(() =>
    computePeriodEndDateKey(getTodayIso(), "MONTHLY")
  );
  const [priceAmount, setPriceAmount] = React.useState(
    String(defaultPlan?.monthlyPrice ?? 0)
  );
  const [autoRenew, setAutoRenew] = React.useState(true);
  const [callModuleEnabled, setCallModuleEnabled] = React.useState(
    defaultPlan?.includesCallModule ?? false
  );
  const [publicBookingEnabled, setPublicBookingEnabled] = React.useState(
    defaultPlan?.includesPublicBooking ?? true
  );
  const [analyticsEnabled, setAnalyticsEnabled] = React.useState(
    defaultPlan?.includesAnalytics ?? true
  );
  const [subscriptionNotes, setSubscriptionNotes] = React.useState("");
  const [initialInvoiceMode, setInitialInvoiceMode] = React.useState<
    "NONE" | "PAID" | "PENDING"
  >("NONE");
  const [initialInvoicePaymentMethod, setInitialInvoicePaymentMethod] =
    React.useState("Havale / EFT");

  // Step 3 state
  const [adminFullName, setAdminFullName] = React.useState("");
  const [adminEmail, setAdminEmail] = React.useState("");
  const [adminPhone, setAdminPhone] = React.useState("");
  const [adminPassword, setAdminPassword] = React.useState("");

  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const selectedPlan = React.useMemo(
    () => plans.find((p) => p.id === planId) ?? null,
    [plans, planId]
  );

  const resetForm = () => {
    const today = getTodayIso();
    setStep(1);
    setSlugTouched(false);
    setErrorMsg(null);
    setName("");
    setSlug("");
    setBusinessType("BEAUTY_SALON");
    setPhone("");
    setEmail("");
    setAddress("");
    setTimezone("Europe/Istanbul");
    setCurrency("TRY");
    setPlanId(defaultPlan?.id ?? "");
    setBillingCycle("MONTHLY");
    setSubscriptionStatus("TRIAL");
    setStartsAt(today);
    setEndsAt(computePeriodEndDateKey(today, "MONTHLY"));
    setPriceAmount(String(defaultPlan?.monthlyPrice ?? 0));
    setAutoRenew(true);
    setCallModuleEnabled(defaultPlan?.includesCallModule ?? false);
    setPublicBookingEnabled(defaultPlan?.includesPublicBooking ?? true);
    setAnalyticsEnabled(defaultPlan?.includesAnalytics ?? true);
    setSubscriptionNotes("");
    setInitialInvoiceMode("NONE");
    setInitialInvoicePaymentMethod("Havale / EFT");
    setAdminFullName("");
    setAdminEmail("");
    setAdminPhone("");
    setAdminPassword("");
  };

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const plan = plans.find((p) => p.id === nextPlanId);
    if (plan) {
      setPriceAmount(
        String(billingCycle === "YEARLY" ? plan.yearlyPrice : plan.monthlyPrice)
      );
      setCallModuleEnabled(plan.includesCallModule);
      setPublicBookingEnabled(plan.includesPublicBooking);
      setAnalyticsEnabled(plan.includesAnalytics);
    }
  };

  const handleCycleChange = (nextCycle: BillingCycle) => {
    setBillingCycle(nextCycle);
    if (selectedPlan) {
      setPriceAmount(
        String(
          nextCycle === "YEARLY"
            ? selectedPlan.yearlyPrice
            : selectedPlan.monthlyPrice
        )
      );
    }
    setEndsAt(computePeriodEndDateKey(startsAt, nextCycle));
  };

  const handleStartsAtChange = (nextStart: string) => {
    setStartsAt(nextStart);
    if (nextStart) {
      setEndsAt(computePeriodEndDateKey(nextStart, billingCycle));
    }
  };

  const validateStep = (current: 1 | 2 | 3): boolean => {
    setErrorMsg(null);
    if (current === 1) {
      if (name.trim().length < 2) {
        setErrorMsg("İşletme adı en az 2 karakter olmalıdır.");
        return false;
      }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
        setErrorMsg("Geçerli bir slug girin (küçük harf, rakam ve tire).");
        return false;
      }
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setErrorMsg("Geçerli bir işletme e-posta adresi girin.");
        return false;
      }
      return true;
    }
    if (current === 2) {
      if (!planId) {
        setErrorMsg("Lütfen bir abonelik planı seçin.");
        return false;
      }
      if (!startsAt || !endsAt || endsAt <= startsAt) {
        setErrorMsg("Bitiş tarihi başlangıç tarihinden sonra olmalıdır.");
        return false;
      }
      if (Number.isNaN(Number(priceAmount)) || Number(priceAmount) < 0) {
        setErrorMsg("Geçerli bir abonelik tutarı girin.");
        return false;
      }
      return true;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((prev) => (prev === 1 ? 2 : 3));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      handleNext();
      return;
    }

    setErrorMsg(null);
    const payload = {
      name: name.trim(),
      slug: slug.trim(),
      businessType,
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      timezone,
      currency,
      planId,
      billingCycle,
      subscriptionStatus,
      startsAt,
      endsAt,
      priceAmount: Number(priceAmount),
      autoRenew,
      callModuleEnabled,
      publicBookingEnabled,
      analyticsEnabled,
      subscriptionNotes: subscriptionNotes.trim(),
      initialInvoiceMode,
      initialInvoicePaymentMethod,
      adminFullName: adminFullName.trim(),
      adminEmail: adminEmail.trim().toLowerCase(),
      adminPhone: adminPhone.trim(),
      adminPassword,
    };

    const parsed = createTenantSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Lütfen tüm zorunlu alanları doldurun."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await createTenantAction(parsed.data);
      if (!res.ok) {
        setErrorMsg(res.error);
        toast.error(res.error);
        return;
      }
      toast.success("İşletme ve ilk yönetici hesabı başarıyla oluşturuldu.");
      setOpen(false);
      resetForm();
      onCreated?.();
      router.push(`/admin/tenants/${res.data.tenantId}`);
      router.refresh();
    } catch {
      toast.error("İşletme oluşturulurken beklenmeyen bir hata oluştu.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) resetForm();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-1.5 h-4 w-4" />
          Yeni İşletme Oluştur
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Yeni İşletme Oluştur</DialogTitle>
          <DialogDescription>
            İşletme profili, abonelik planı, ilk fatura ve yönetici hesabı tek
            işlemde atomik olarak oluşturulur.
          </DialogDescription>
        </DialogHeader>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2 py-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step) setStep(s.id as 1 | 2 | 3);
                }}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : done
                      ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300"
                      : "border-border bg-muted/40 text-muted-foreground"
                )}
              >
                <div
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                    active
                      ? "bg-primary text-primary-foreground"
                      : done
                        ? "bg-emerald-600 text-white"
                        : "bg-muted text-muted-foreground"
                  )}
                >
                  {done ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" />
                  )}
                </div>
                <span className="hidden truncate font-medium sm:inline">
                  {s.title}
                </span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorMsg}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tenant-name">İşletme Adı *</Label>
                <Input
                  id="tenant-name"
                  placeholder="Örn: Aura Güzellik Merkezi"
                  value={name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setName(val);
                    if (!slugTouched) setSlug(slugify(val));
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tenant-slug">Slug (Benzersiz Kod) *</Label>
                <Input
                  id="tenant-slug"
                  placeholder="aura-guzellik"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugify(e.target.value));
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tenant-type">İşletme Türü</Label>
                <Select
                  value={businessType}
                  onValueChange={(v) => setBusinessType(v as BusinessType)}
                >
                  <SelectTrigger id="tenant-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUSINESS_TYPE_VALUES.map((bt) => (
                      <SelectItem key={bt} value={bt}>
                        {BUSINESS_TYPE_LABELS_TR[bt]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tenant-phone">Telefon</Label>
                <Input
                  id="tenant-phone"
                  placeholder="0532 000 00 00"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tenant-email">İşletme E-posta</Label>
                <Input
                  id="tenant-email"
                  type="email"
                  placeholder="iletisim@isletme.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tenant-address">Adres</Label>
                <Textarea
                  id="tenant-address"
                  rows={2}
                  placeholder="İlçe / İl ve açık adres"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tenant-timezone">Saat Dilimi</Label>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger id="tenant-timezone" className="w-full">
                    <SelectValue />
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
                <Label htmlFor="tenant-currency">Para Birimi</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger id="tenant-currency" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCY_OPTIONS.map((cur) => (
                      <SelectItem key={cur.value} value={cur.value}>
                        {cur.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sub-plan">Abonelik Planı *</Label>
                  <Select value={planId} onValueChange={handlePlanChange}>
                    <SelectTrigger id="sub-plan" className="w-full">
                      <SelectValue placeholder="Plan seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {plans.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} ({formatCurrency(p.monthlyPrice)}/ay)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sub-cycle">Fatura Döngüsü</Label>
                  <Select
                    value={billingCycle}
                    onValueChange={(v) => handleCycleChange(v as BillingCycle)}
                  >
                    <SelectTrigger id="sub-cycle" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MONTHLY">Aylık</SelectItem>
                      <SelectItem value="YEARLY">Yıllık</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sub-status">Başlangıç Durumu</Label>
                  <Select
                    value={subscriptionStatus}
                    onValueChange={(v) =>
                      setSubscriptionStatus(v as "ACTIVE" | "TRIAL")
                    }
                  >
                    <SelectTrigger id="sub-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRIAL">Deneme (TRIAL)</SelectItem>
                      <SelectItem value="ACTIVE">Aktif (ACTIVE)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sub-price">Abonelik Tutarı ({currency}) *</Label>
                  <Input
                    id="sub-price"
                    type="number"
                    min={0}
                    value={priceAmount}
                    onChange={(e) => setPriceAmount(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sub-start">Başlangıç Tarihi *</Label>
                  <Input
                    id="sub-start"
                    type="date"
                    value={startsAt}
                    onChange={(e) => handleStartsAtChange(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sub-end">Bitiş Tarihi *</Label>
                  <Input
                    id="sub-end"
                    type="date"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="mod-call" className="cursor-pointer text-sm">
                    Sesli Arama Modülü
                  </Label>
                  <Switch
                    id="mod-call"
                    checked={callModuleEnabled}
                    onCheckedChange={setCallModuleEnabled}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="mod-booking" className="cursor-pointer text-sm">
                    Online Randevu Sayfası
                  </Label>
                  <Switch
                    id="mod-booking"
                    checked={publicBookingEnabled}
                    onCheckedChange={setPublicBookingEnabled}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="mod-analytics" className="cursor-pointer text-sm">
                    Gelişmiş Analitik
                  </Label>
                  <Switch
                    id="mod-analytics"
                    checked={analyticsEnabled}
                    onCheckedChange={setAnalyticsEnabled}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="mod-renew" className="cursor-pointer text-sm">
                    Otomatik Yenileme
                  </Label>
                  <Switch
                    id="mod-renew"
                    checked={autoRenew}
                    onCheckedChange={setAutoRenew}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="init-invoice">İlk Dönem Faturası</Label>
                  <Select
                    value={initialInvoiceMode}
                    onValueChange={(v) =>
                      setInitialInvoiceMode(v as "NONE" | "PAID" | "PENDING")
                    }
                  >
                    <SelectTrigger id="init-invoice" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Fatura oluşturma</SelectItem>
                      <SelectItem value="PENDING">
                        Bekleyen fatura (PENDING)
                      </SelectItem>
                      <SelectItem value="PAID">
                        Tahsil edildi (PAID)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {initialInvoiceMode === "PAID" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="init-method">Ödeme Yöntemi</Label>
                    <Select
                      value={initialInvoicePaymentMethod}
                      onValueChange={setInitialInvoicePaymentMethod}
                    >
                      <SelectTrigger id="init-method" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INVOICE_PAYMENT_METHODS.map((m) => (
                          <SelectItem key={m.value} value={m.value}>
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-notes">Abonelik Notları</Label>
                <Textarea
                  id="sub-notes"
                  rows={2}
                  placeholder="İsteğe bağlı indirim veya özel anlaşma notları"
                  value={subscriptionNotes}
                  onChange={(e) => setSubscriptionNotes(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="admin-name">Yönetici Ad Soyad *</Label>
                <Input
                  id="admin-name"
                  placeholder="Örn: Selin Yılmaz"
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-email">Giriş E-posta Adresi *</Label>
                <Input
                  id="admin-email"
                  type="email"
                  placeholder="yonetici@isletme.com"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-phone">Telefon</Label>
                <Input
                  id="admin-phone"
                  placeholder="0532 000 00 00"
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="admin-password">Başlangıç Şifresi *</Label>
                <Input
                  id="admin-password"
                  type="password"
                  placeholder="En az 8 karakter"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                />
              </div>

              <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground sm:col-span-2">
                <p className="font-medium text-foreground">Oluşturulacak özet</p>
                <p className="mt-1">
                  <strong>{name || "—"}</strong> ({slug || "—"}) •{" "}
                  {selectedPlan?.name ?? "—"} (
                  {billingCycle === "YEARLY" ? "Yıllık" : "Aylık"} •{" "}
                  {formatCurrency(Number(priceAmount) || 0, currency)}) •{" "}
                  {initialInvoiceMode === "NONE"
                    ? "İlk fatura yok"
                    : initialInvoiceMode === "PAID"
                      ? "İlk fatura PAID"
                      : "İlk fatura PENDING"}
                </p>
              </div>
            </div>
          ) : null}

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <div>
              {step > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
                  disabled={submitting}
                >
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Geri
                </Button>
              ) : null}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
                disabled={submitting}
              >
                Vazgeç
              </Button>
              {step < 3 ? (
                <Button type="button" onClick={handleNext}>
                  İleri
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              ) : (
                <Button type="submit" disabled={submitting}>
                  {submitting ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : null}
                  İşletmeyi Oluştur
                </Button>
              )}
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
