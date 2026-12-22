"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  PhoneCall,
  Plus,
  Power,
  Receipt,
  Save,
  ScrollText,
  ShieldAlert,
  Users,
} from "lucide-react";
import type {
  BillingCycle,
  BusinessType,
  InvoiceStatus,
  SubscriptionStatus,
  UserRole,
} from "@prisma/client";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  BillingCycleBadge,
  InvoiceStatusBadge,
  SubscriptionStatusBadge,
} from "@/features/admin/components/admin-badges";
import type { PlanOption } from "@/features/admin/components/create-tenant-dialog";
import {
  createInvoiceAction,
  resetTenantUserPasswordAction,
  syncTenantToSantralAction,
  toggleTenantActiveAction,
  toggleTenantUserActiveAction,
  updateInvoiceStatusAction,
  updateTenantAction,
  updateTenantModulesAction,
  updateTenantSubscriptionAction,
} from "@/lib/actions/admin";
import { ACTIVITY_ACTION_LABELS_TR } from "@/lib/audit";
import { ROLE_LABELS_TR } from "@/lib/permissions";
import {
  BUSINESS_TYPE_VALUES,
  computePeriodEndDateKey,
  CURRENCY_OPTIONS,
  INVOICE_PAYMENT_METHODS,
  INVOICE_STATUS_LABELS_TR,
  INVOICE_STATUS_VALUES,
  SUBSCRIPTION_STATUS_LABELS_TR,
  SUBSCRIPTION_STATUS_VALUES,
  TIMEZONE_OPTIONS,
} from "@/lib/schemas/admin";
import { BUSINESS_TYPE_LABELS_TR } from "@/lib/terminology";
import {
  formatCurrency,
  formatDateShort,
  formatDateTimeShort,
  slugify,
} from "@/lib/utils";

export interface TenantDetailData {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  phone: string;
  email: string;
  address: string;
  timezone: string;
  currency: string;
  bookingSiteUrl: string;
  allowedOrigins: string;
  isActive: boolean;
  suspendedReason: string | null;
  createdAt: string;
  usage: {
    activeStaff: number;
    monthlyAppointments: number;
    totalCustomers: number;
  };
  subscription: {
    id: string;
    planId: string;
    planName: string;
    planMaxStaff: number;
    planMaxMonthlyAppointments: number | null;
    billingCycle: BillingCycle;
    status: SubscriptionStatus;
    startsAt: string;
    endsAt: string;
    priceAmount: number;
    autoRenew: boolean;
    callModuleEnabled: boolean;
    publicBookingEnabled: boolean;
    analyticsEnabled: boolean;
    notes: string;
  } | null;
  users: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    role: UserRole;
    isActive: boolean;
    isBookable: boolean;
    lastLoginAt: string | null;
    createdAt: string;
  }[];
  invoices: {
    id: string;
    planName: string;
    billingCycle: BillingCycle;
    amount: number;
    currency: string;
    periodStart: string;
    periodEnd: string;
    status: InvoiceStatus;
    paymentMethod: string;
    notes: string;
    paidAt: string | null;
    createdAt: string;
  }[];
  logs: {
    id: string;
    actorName: string;
    actorRole: string;
    action: string;
    targetLabel: string;
    description: string;
    metadata: unknown;
    createdAt: string;
  }[];
}

interface TenantDetailClientProps {
  tenant: TenantDetailData;
  plans: PlanOption[];
}

export function TenantDetailClient({ tenant, plans }: TenantDetailClientProps) {
  const router = useRouter();

  // Suspend / Reactivate modal
  const [suspendDialogOpen, setSuspendDialogOpen] = React.useState(false);
  const [suspendReason, setSuspendReason] = React.useState(
    tenant.suspendedReason ?? ""
  );
  const [togglingActive, setTogglingActive] = React.useState(false);

  // Business profile state
  const [profileName, setProfileName] = React.useState(tenant.name);
  const [profileSlug, setProfileSlug] = React.useState(tenant.slug);
  const [profileType, setProfileType] = React.useState<BusinessType>(
    tenant.businessType
  );
  const [profilePhone, setProfilePhone] = React.useState(tenant.phone);
  const [profileEmail, setProfileEmail] = React.useState(tenant.email);
  const [profileAddress, setProfileAddress] = React.useState(tenant.address);
  const [profileTimezone, setProfileTimezone] = React.useState(tenant.timezone);
  const [profileCurrency, setProfileCurrency] = React.useState(tenant.currency);
  const [profileBookingUrl, setProfileBookingUrl] = React.useState(
    tenant.bookingSiteUrl
  );
  const [profileOrigins, setProfileOrigins] = React.useState(
    tenant.allowedOrigins
  );
  const [savingProfile, setSavingProfile] = React.useState(false);

  // Subscription editor state
  const defaultPlan = plans[0];
  const [planId, setPlanId] = React.useState(
    tenant.subscription?.planId ?? defaultPlan?.id ?? ""
  );
  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>(
    tenant.subscription?.billingCycle ?? "MONTHLY"
  );
  const [subStatus, setSubStatus] = React.useState<SubscriptionStatus>(
    tenant.subscription?.status ?? "TRIAL"
  );
  const [startsAt, setStartsAt] = React.useState(
    tenant.subscription?.startsAt ?? new Date().toISOString().slice(0, 10)
  );
  const [endsAt, setEndsAt] = React.useState(
    tenant.subscription?.endsAt ??
      computePeriodEndDateKey(new Date().toISOString().slice(0, 10), "MONTHLY")
  );
  const [priceAmount, setPriceAmount] = React.useState(
    String(tenant.subscription?.priceAmount ?? defaultPlan?.monthlyPrice ?? 0)
  );
  const [autoRenew, setAutoRenew] = React.useState(
    tenant.subscription?.autoRenew ?? true
  );
  const [subNotes, setSubNotes] = React.useState(tenant.subscription?.notes ?? "");
  const [savingSub, setSavingSub] = React.useState(false);

  // Module toggles
  const [callModuleEnabled, setCallModuleEnabled] = React.useState(
    tenant.subscription?.callModuleEnabled ?? false
  );
  const [publicBookingEnabled, setPublicBookingEnabled] = React.useState(
    tenant.subscription?.publicBookingEnabled ?? true
  );
  const [analyticsEnabled, setAnalyticsEnabled] = React.useState(
    tenant.subscription?.analyticsEnabled ?? true
  );
  const [savingModules, setSavingModules] = React.useState(false);
  const [syncingSantral, setSyncingSantral] = React.useState(false);

  // Password reset dialog
  const [resetUser, setResetUser] = React.useState<{
    id: string;
    fullName: string;
    email: string;
  } | null>(null);
  const [newPassword, setNewPassword] = React.useState("");
  const [resettingPassword, setResettingPassword] = React.useState(false);

  // Quick invoice dialog
  const [invoiceOpen, setInvoiceOpen] = React.useState(false);
  const [invAmount, setInvAmount] = React.useState(
    String(tenant.subscription?.priceAmount ?? 0)
  );
  const [invCycle, setInvCycle] = React.useState<BillingCycle>(
    tenant.subscription?.billingCycle ?? "MONTHLY"
  );
  const [invStatus, setInvStatus] = React.useState<InvoiceStatus>("PAID");
  const [invStart, setInvStart] = React.useState(
    new Date().toISOString().slice(0, 10)
  );
  const [invEnd, setInvEnd] = React.useState(
    computePeriodEndDateKey(
      new Date().toISOString().slice(0, 10),
      tenant.subscription?.billingCycle ?? "MONTHLY"
    )
  );
  const [invMethod, setInvMethod] = React.useState("Havale / EFT");
  const [invNotes, setInvNotes] = React.useState("");
  const [creatingInvoice, setCreatingInvoice] = React.useState(false);

  // Log metadata dialog
  const [selectedLogMeta, setSelectedLogMeta] = React.useState<{
    title: string;
    metadata: unknown;
  } | null>(null);

  const selectedPlan = React.useMemo(
    () => plans.find((p) => p.id === planId) ?? null,
    [plans, planId]
  );

  const maxStaff = tenant.subscription?.planMaxStaff ?? 1;
  const staffPct = Math.min(100, Math.round((tenant.usage.activeStaff / Math.max(1, maxStaff)) * 100));
  const maxAppt = tenant.subscription?.planMaxMonthlyAppointments ?? null;
  const apptPct = maxAppt
    ? Math.min(100, Math.round((tenant.usage.monthlyAppointments / Math.max(1, maxAppt)) * 100))
    : 0;

  const handleToggleTenantActive = async (targetActive: boolean) => {
    setTogglingActive(true);
    try {
      const res = await toggleTenantActiveAction(
        tenant.id,
        targetActive,
        targetActive ? undefined : suspendReason
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        targetActive
          ? "İşletme yeniden aktifleştirildi."
          : "İşletme askıya alındı ve tüm kullanıcı oturumları sonlandırıldı."
      );
      setSuspendDialogOpen(false);
      router.refresh();
    } catch {
      toast.error("İşlem sırasında bir hata oluştu.");
    } finally {
      setTogglingActive(false);
    }
  };

  const handleSaveModules = async (next: {
    callModuleEnabled: boolean;
    publicBookingEnabled: boolean;
    analyticsEnabled: boolean;
  }) => {
    setCallModuleEnabled(next.callModuleEnabled);
    setPublicBookingEnabled(next.publicBookingEnabled);
    setAnalyticsEnabled(next.analyticsEnabled);
    setSavingModules(true);
    try {
      const res = await updateTenantModulesAction(tenant.id, next);
      if (!res.ok) {
        toast.error(res.error);
        router.refresh();
        return;
      }
      toast.success("Modül izinleri güncellendi.");
      router.refresh();
    } catch {
      toast.error("Modül izinleri güncellenemedi.");
    } finally {
      setSavingModules(false);
    }
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSub(true);
    try {
      const res = await updateTenantSubscriptionAction(tenant.id, {
        planId,
        billingCycle,
        status: subStatus,
        startsAt,
        endsAt,
        priceAmount: Number(priceAmount),
        autoRenew,
        callModuleEnabled,
        publicBookingEnabled,
        analyticsEnabled,
        notes: subNotes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Abonelik ayarları kaydedildi.");
      router.refresh();
    } catch {
      toast.error("Abonelik kaydedilirken bir hata oluştu.");
    } finally {
      setSavingSub(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await updateTenantAction(tenant.id, {
        name: profileName,
        slug: profileSlug,
        businessType: profileType,
        phone: profilePhone,
        email: profileEmail,
        address: profileAddress,
        timezone: profileTimezone,
        currency: profileCurrency,
        bookingSiteUrl: profileBookingUrl,
        allowedOrigins: profileOrigins,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("İşletme bilgileri güncellendi.");
      router.refresh();
    } catch {
      toast.error("İşletme bilgileri kaydedilemedi.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleUser = async (userId: string, nextActive: boolean) => {
    const res = await toggleTenantUserActiveAction(tenant.id, userId, nextActive);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      nextActive
        ? "Kullanıcı aktifleştirildi."
        : "Kullanıcı pasife alındı ve oturumları kapatıldı."
    );
    router.refresh();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setResettingPassword(true);
    try {
      const res = await resetTenantUserPasswordAction(
        tenant.id,
        resetUser.id,
        newPassword
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Şifre sıfırlandı ve aktif oturumlar sonlandırıldı.");
      setResetUser(null);
      setNewPassword("");
      router.refresh();
    } finally {
      setResettingPassword(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInvoice(true);
    try {
      const res = await createInvoiceAction({
        tenantId: tenant.id,
        amount: Number(invAmount),
        billingCycle: invCycle,
        planName: selectedPlan?.name ?? tenant.subscription?.planName ?? "Özel Plan",
        currency: tenant.currency,
        periodStart: invStart,
        periodEnd: invEnd,
        status: invStatus,
        paymentMethod: invMethod,
        notes: invNotes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Fatura kaydı oluşturuldu.");
      setInvoiceOpen(false);
      setInvNotes("");
      router.refresh();
    } finally {
      setCreatingInvoice(false);
    }
  };

  const handleInvoiceStatusChange = async (
    invoiceId: string,
    status: InvoiceStatus
  ) => {
    const res = await updateInvoiceStatusAction(invoiceId, status);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Fatura durumu "${INVOICE_STATUS_LABELS_TR[status]}" olarak güncellendi.`);
    router.refresh();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <Button variant="ghost" size="sm" asChild className="-ml-2 h-8">
            <Link href="/admin/tenants">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              İşletmelere Dön
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {tenant.name}
            </h2>
            {tenant.isActive ? (
              <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Açık
              </Badge>
            ) : (
              <Badge variant="destructive" className="gap-1">
                <ShieldAlert className="h-3 w-3" />
                Askıda / Kapalı
              </Badge>
            )}
            {tenant.subscription ? (
              <>
                <SubscriptionStatusBadge status={tenant.subscription.status} />
                <BillingCycleBadge cycle={tenant.subscription.billingCycle} />
              </>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            /{tenant.slug} • {BUSINESS_TYPE_LABELS_TR[tenant.businessType]} •
            Kayıt: {formatDateShort(tenant.createdAt)}
          </p>
          {!tenant.isActive && tenant.suspendedReason ? (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              Askıya alma nedeni: {tenant.suspendedReason}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setInvoiceOpen(true)}
            disabled={!tenant.subscription}
          >
            <Receipt className="mr-1.5 h-4 w-4" />
            Hızlı Fatura
          </Button>
          <Button
            variant={tenant.isActive ? "destructive" : "default"}
            onClick={() => {
              if (tenant.isActive) {
                setSuspendDialogOpen(true);
              } else {
                void handleToggleTenantActive(true);
              }
            }}
            disabled={togglingActive}
          >
            {togglingActive ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Power className="mr-1.5 h-4 w-4" />
            )}
            {tenant.isActive ? "İşletmeyi Kapat / Askıya Al" : "İşletmeyi Yeniden Aç"}
          </Button>
        </div>
      </div>

      {/* Usage & Module Strip */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Aktif Personel Kullanımı
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold tabular-nums">
                {tenant.usage.activeStaff}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                / {maxStaff} limit (%{staffPct})
              </span>
            </div>
            <Progress value={staffPct} className="h-2" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Bu Ay Randevu Kullanımı
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold tabular-nums">
                {tenant.usage.monthlyAppointments}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {maxAppt ? `/ ${maxAppt} limit (%${apptPct})` : "Sınırsız"}
              </span>
            </div>
            {maxAppt ? (
              <Progress value={apptPct} className="h-2" />
            ) : (
              <p className="text-xs text-muted-foreground">
                Toplam kayıtlı müşteri: {tenant.usage.totalCustomers}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="md:col-span-2 xl:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Modül Anahtarları
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <PhoneCall className="h-3.5 w-3.5 text-muted-foreground" />
                Arama Modülü
              </span>
              <Switch
                disabled={savingModules || !tenant.subscription}
                checked={callModuleEnabled}
                onCheckedChange={(checked) =>
                  void handleSaveModules({
                    callModuleEnabled: checked,
                    publicBookingEnabled,
                    analyticsEnabled,
                  })
                }
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Online Randevu</span>
              <Switch
                disabled={savingModules || !tenant.subscription}
                checked={publicBookingEnabled}
                onCheckedChange={(checked) =>
                  void handleSaveModules({
                    callModuleEnabled,
                    publicBookingEnabled: checked,
                    analyticsEnabled,
                  })
                }
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Analitik Modülü</span>
              <Switch
                disabled={savingModules || !tenant.subscription}
                checked={analyticsEnabled}
                onCheckedChange={(checked) =>
                  void handleSaveModules({
                    callModuleEnabled,
                    publicBookingEnabled,
                    analyticsEnabled: checked,
                  })
                }
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Otomatik arama modülü açık olduğunda işletme Ayarlar üzerinden
              kendi NetGSM numarasını bağlayabilir ve senaryolarını yönetebilir.
            </p>
            {callModuleEnabled ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                disabled={syncingSantral}
                onClick={async () => {
                  setSyncingSantral(true);
                  try {
                    const res = await syncTenantToSantralAction(tenant.id);
                    if (!res.ok) {
                      toast.error(res.error);
                    } else if (res.data.synced) {
                      toast.success(res.data.message);
                    } else {
                      toast.info(res.data.message);
                    }
                  } finally {
                    setSyncingSantral(false);
                  }
                }}
              >
                {syncingSantral ? "Eşitleniyor..." : "Santral ile Eşitle"}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="subscription" className="space-y-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="subscription">Abonelik & Profil</TabsTrigger>
          <TabsTrigger value="users" className="gap-1.5">
            <Users className="h-3.5 w-3.5" />
            Kullanıcılar ({tenant.users.length})
          </TabsTrigger>
          <TabsTrigger value="invoices" className="gap-1.5">
            <Receipt className="h-3.5 w-3.5" />
            Faturalar ({tenant.invoices.length})
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-1.5">
            <ScrollText className="h-3.5 w-3.5" />
            Loglar ({tenant.logs.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="subscription" className="grid gap-4 lg:grid-cols-2">
          {/* Subscription Editor */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Abonelik & Döngü Yönetimi</CardTitle>
              <CardDescription>
                Paket, fatura döngüsü, durum ve dönem tarihlerini güncelleyin.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveSubscription} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="detail-plan">Plan</Label>
                    <Select
                      value={planId}
                      onValueChange={(nextId) => {
                        setPlanId(nextId);
                        const p = plans.find((x) => x.id === nextId);
                        if (p) {
                          setPriceAmount(
                            String(
                              billingCycle === "YEARLY"
                                ? p.yearlyPrice
                                : p.monthlyPrice
                            )
                          );
                        }
                      }}
                    >
                      <SelectTrigger id="detail-plan" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {plans.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="detail-cycle">Döngü</Label>
                    <Select
                      value={billingCycle}
                      onValueChange={(next) => {
                        const c = next as BillingCycle;
                        setBillingCycle(c);
                        if (selectedPlan) {
                          setPriceAmount(
                            String(
                              c === "YEARLY"
                                ? selectedPlan.yearlyPrice
                                : selectedPlan.monthlyPrice
                            )
                          );
                        }
                        setEndsAt(computePeriodEndDateKey(startsAt, c));
                      }}
                    >
                      <SelectTrigger id="detail-cycle" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MONTHLY">Aylık</SelectItem>
                        <SelectItem value="YEARLY">Yıllık</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="detail-status">Abonelik Durumu</Label>
                    <Select
                      value={subStatus}
                      onValueChange={(v) => setSubStatus(v as SubscriptionStatus)}
                    >
                      <SelectTrigger id="detail-status" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SUBSCRIPTION_STATUS_VALUES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {SUBSCRIPTION_STATUS_LABELS_TR[st]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="detail-price">
                      Tutar ({tenant.currency})
                    </Label>
                    <Input
                      id="detail-price"
                      type="number"
                      min={0}
                      value={priceAmount}
                      onChange={(e) => setPriceAmount(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="detail-start">Başlangıç</Label>
                    <Input
                      id="detail-start"
                      type="date"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="detail-end">Bitiş</Label>
                    <Input
                      id="detail-end"
                      type="date"
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5">
                  <Label htmlFor="detail-renew" className="cursor-pointer text-sm">
                    Otomatik Yenileme
                  </Label>
                  <Switch
                    id="detail-renew"
                    checked={autoRenew}
                    onCheckedChange={setAutoRenew}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="detail-notes">Notlar</Label>
                  <Textarea
                    id="detail-notes"
                    rows={3}
                    value={subNotes}
                    onChange={(e) => setSubNotes(e.target.value)}
                  />
                </div>

                <Button type="submit" disabled={savingSub} className="w-full sm:w-auto">
                  {savingSub ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-1.5 h-4 w-4" />
                  )}
                  Aboneliği Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Business Info Editor */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">İşletme Profili</CardTitle>
              <CardDescription>
                Temel iletişim, saat dilimi ve CORS origin bilgileri.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-name">İşletme Adı</Label>
                    <Input
                      id="p-name"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-slug">Slug</Label>
                    <Input
                      id="p-slug"
                      value={profileSlug}
                      onChange={(e) => setProfileSlug(slugify(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-type">İşletme Türü</Label>
                    <Select
                      value={profileType}
                      onValueChange={(v) => setProfileType(v as BusinessType)}
                    >
                      <SelectTrigger id="p-type" className="w-full">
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
                    <Label htmlFor="p-phone">Telefon</Label>
                    <Input
                      id="p-phone"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="p-email">E-posta</Label>
                    <Input
                      id="p-email"
                      type="email"
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="p-addr">Adres</Label>
                    <Textarea
                      id="p-addr"
                      rows={2}
                      value={profileAddress}
                      onChange={(e) => setProfileAddress(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-tz">Saat Dilimi</Label>
                    <Select
                      value={profileTimezone}
                      onValueChange={setProfileTimezone}
                    >
                      <SelectTrigger id="p-tz" className="w-full">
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
                    <Label htmlFor="p-cur">Para Birimi</Label>
                    <Select
                      value={profileCurrency}
                      onValueChange={setProfileCurrency}
                    >
                      <SelectTrigger id="p-cur" className="w-full">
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
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="p-site">Web Randevu URL</Label>
                    <Input
                      id="p-site"
                      placeholder="https://isletme.com"
                      value={profileBookingUrl}
                      onChange={(e) => setProfileBookingUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="p-origins">İzinli Originler (virgülle)</Label>
                    <Input
                      id="p-origins"
                      placeholder="https://isletme.com, https://www.isletme.com"
                      value={profileOrigins}
                      onChange={(e) => setProfileOrigins(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={savingProfile}
                  className="w-full sm:w-auto"
                >
                  {savingProfile ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-1.5 h-4 w-4" />
                  )}
                  Profili Güncelle
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">İşletme Kullanıcıları</CardTitle>
              <CardDescription>
                Kullanıcıyı pasife almak veya şifresini sıfırlamak aktif oturumları
                anında sonlandırır.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ad Soyad</TableHead>
                      <TableHead>E-posta / Telefon</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead>Son Giriş</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead className="text-right">İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tenant.users.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-8 text-center text-sm text-muted-foreground"
                        >
                          Bu işletmede henüz kullanıcı yok.
                        </TableCell>
                      </TableRow>
                    ) : (
                      tenant.users.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="font-medium">
                            {u.fullName}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            <div>{u.email}</div>
                            {u.phone ? <div>{u.phone}</div> : null}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {ROLE_LABELS_TR[u.role]}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {formatDateTimeShort(u.lastLoginAt)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={u.isActive}
                                onCheckedChange={(checked) =>
                                  void handleToggleUser(u.id, checked)
                                }
                              />
                              <span className="text-xs">
                                {u.isActive ? "Aktif" : "Pasif"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setResetUser({
                                  id: u.id,
                                  fullName: u.fullName,
                                  email: u.email,
                                });
                                setNewPassword("");
                              }}
                            >
                              <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                              Şifre Sıfırla
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="invoices">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">İşletme Faturaları</CardTitle>
                <CardDescription>
                  Bu işletmeye ait B2B abonelik faturaları ve ödeme kayıtları.
                </CardDescription>
              </div>
              <Button
                size="sm"
                onClick={() => setInvoiceOpen(true)}
                disabled={!tenant.subscription}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Manuel Fatura
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plan / Dönem</TableHead>
                      <TableHead>Tutar</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead>Ödeme Yöntemi</TableHead>
                      <TableHead>Tarih</TableHead>
                      <TableHead className="text-right">Durum Değiştir</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tenant.invoices.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-8 text-center text-sm text-muted-foreground"
                        >
                          Henüz fatura kaydı bulunmuyor.
                        </TableCell>
                      </TableRow>
                    ) : (
                      tenant.invoices.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium">{inv.planName}</span>
                              <span className="text-xs text-muted-foreground tabular-nums">
                                {formatDateShort(inv.periodStart)} –{" "}
                                {formatDateShort(inv.periodEnd)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="font-medium tabular-nums">
                            {formatCurrency(inv.amount, inv.currency)}
                          </TableCell>
                          <TableCell>
                            <InvoiceStatusBadge status={inv.status} />
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {inv.paymentMethod || "—"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {formatDateShort(inv.paidAt ?? inv.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Select
                              value={inv.status}
                              onValueChange={(v) =>
                                void handleInvoiceStatusChange(
                                  inv.id,
                                  v as InvoiceStatus
                                )
                              }
                            >
                              <SelectTrigger className="ml-auto h-8 w-[140px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {INVOICE_STATUS_VALUES.map((st) => (
                                  <SelectItem key={st} value={st}>
                                    {INVOICE_STATUS_LABELS_TR[st]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Son Aktivite Logları</CardTitle>
              <CardDescription>
                Bu işletmeye ait son 50 denetim ve işlem kaydı.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tarih</TableHead>
                      <TableHead>İşlem</TableHead>
                      <TableHead>Aktör</TableHead>
                      <TableHead>Açıklama</TableHead>
                      <TableHead className="text-right">Detay</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tenant.logs.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-8 text-center text-sm text-muted-foreground"
                        >
                          Bu işletme için henüz log kaydı yok.
                        </TableCell>
                      </TableRow>
                    ) : (
                      tenant.logs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                            {formatDateTimeShort(log.createdAt)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="whitespace-nowrap">
                              {ACTIVITY_ACTION_LABELS_TR[log.action] ?? log.action}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="font-medium">{log.actorName}</div>
                            <div className="text-muted-foreground">
                              {log.actorRole}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-md text-xs">
                            <div className="font-medium">{log.targetLabel}</div>
                            <div className="text-muted-foreground">
                              {log.description}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            {log.metadata ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setSelectedLogMeta({
                                    title: `${ACTIVITY_ACTION_LABELS_TR[log.action] ?? log.action} — ${log.targetLabel}`,
                                    metadata: log.metadata,
                                  })
                                }
                              >
                                JSON
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Suspend Confirm Dialog */}
      <AlertDialog open={suspendDialogOpen} onOpenChange={setSuspendDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>İşletmeyi Askıya Al</AlertDialogTitle>
            <AlertDialogDescription>
              Bu işlem <strong>{tenant.name}</strong> işletmesini kapatır ve tüm
              aktif kullanıcı oturumlarını <strong>anında sonlandırır</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5 py-2">
            <Label htmlFor="suspend-reason">Askıya Alma Nedeni (opsiyonel)</Label>
            <Textarea
              id="suspend-reason"
              rows={2}
              placeholder="Örn: Ödeme gecikmesi, işletme talebi..."
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={togglingActive}>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleToggleTenantActive(false);
              }}
              disabled={togglingActive}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {togglingActive ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : null}
              Askıya Al ve Oturumları Kapat
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={Boolean(resetUser)}
        onOpenChange={(open) => {
          if (!open) setResetUser(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kullanıcı Şifresini Sıfırla</DialogTitle>
            <DialogDescription>
              {resetUser?.fullName} ({resetUser?.email}) için yeni şifre belirleyin.
              Mevcut oturumları anında kapatılır.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-user-pw">Yeni Şifre</Label>
              <Input
                id="new-user-pw"
                type="password"
                placeholder="En az 8 karakter"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetUser(null)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={resettingPassword}>
                {resettingPassword ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : null}
                Şifreyi Güncelle
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick Invoice Dialog */}
      <Dialog open={invoiceOpen} onOpenChange={setInvoiceOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Manuel Fatura Oluştur</DialogTitle>
            <DialogDescription>
              {tenant.name} için yeni B2B abonelik faturası veya ödeme kaydı ekleyin.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateInvoice} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="qi-amount">Tutar ({tenant.currency})</Label>
                <Input
                  id="qi-amount"
                  type="number"
                  min={1}
                  value={invAmount}
                  onChange={(e) => setInvAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qi-cycle">Döngü</Label>
                <Select
                  value={invCycle}
                  onValueChange={(v) => {
                    const c = v as BillingCycle;
                    setInvCycle(c);
                    setInvEnd(computePeriodEndDateKey(invStart, c));
                  }}
                >
                  <SelectTrigger id="qi-cycle" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MONTHLY">Aylık</SelectItem>
                    <SelectItem value="YEARLY">Yıllık</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qi-start">Dönem Başlangıcı</Label>
                <Input
                  id="qi-start"
                  type="date"
                  value={invStart}
                  onChange={(e) => {
                    setInvStart(e.target.value);
                    setInvEnd(computePeriodEndDateKey(e.target.value, invCycle));
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qi-end">Dönem Bitişi</Label>
                <Input
                  id="qi-end"
                  type="date"
                  value={invEnd}
                  onChange={(e) => setInvEnd(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qi-status">Durum</Label>
                <Select
                  value={invStatus}
                  onValueChange={(v) => setInvStatus(v as InvoiceStatus)}
                >
                  <SelectTrigger id="qi-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVOICE_STATUS_VALUES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {INVOICE_STATUS_LABELS_TR[st]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qi-method">Ödeme Yöntemi</Label>
                <Select value={invMethod} onValueChange={setInvMethod}>
                  <SelectTrigger id="qi-method" className="w-full">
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
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qi-notes">Notlar</Label>
              <Textarea
                id="qi-notes"
                rows={2}
                value={invNotes}
                onChange={(e) => setInvNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setInvoiceOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={creatingInvoice}>
                {creatingInvoice ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : null}
                Fatura Kaydet
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Log Metadata Dialog */}
      <Dialog
        open={Boolean(selectedLogMeta)}
        onOpenChange={(open) => {
          if (!open) setSelectedLogMeta(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">Log Detay Verisi</DialogTitle>
            <DialogDescription>{selectedLogMeta?.title}</DialogDescription>
          </DialogHeader>
          <pre className="max-h-[360px] overflow-auto rounded-lg border bg-muted p-3 font-mono text-xs">
            {JSON.stringify(selectedLogMeta?.metadata ?? {}, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}
