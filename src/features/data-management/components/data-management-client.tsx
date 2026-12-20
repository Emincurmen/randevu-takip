"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  Download,
  FileJson,
  FileSpreadsheet,
  History,
  Loader2,
  Receipt,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  wipeTenantDataAction,
  type DataWipeCategory,
} from "@/lib/actions/data-management";

export interface DataManagementCounts {
  customers: number;
  customerNotes: number;
  activeAppointments: number;
  pastAppointments: number;
  transactions: number;
  notifications: number;
  services: number;
}

interface DataManagementClientProps {
  initialCounts: DataManagementCounts;
  tenantName: string;
}

const EXPORT_ITEMS = [
  {
    entity: "customers",
    title: "Müşteriler",
    description: "Ad, telefon, ziyaret sayısı, toplam harcama ve etiketler.",
    icon: Users,
  },
  {
    entity: "appointments",
    title: "Randevular",
    description: "Tarih, saat, uzman, hizmetler, durum ve onay bilgileri.",
    icon: CalendarClock,
  },
  {
    entity: "services",
    title: "Hizmet Kataloğu",
    description: "Hizmet adları, kategoriler, süreler ve fiyat listesi.",
    icon: Receipt,
  },
  {
    entity: "transactions",
    title: "İşlemler & Satışlar",
    description: "Tahsilat tutarları, ödeme yöntemleri ve uzman payları.",
    icon: Wallet,
  },
] as const;

export function DataManagementClient({
  initialCounts,
  tenantName,
}: DataManagementClientProps) {
  const [counts, setCounts] = React.useState<DataManagementCounts>(initialCounts);
  const [selected, setSelected] = React.useState<DataWipeCategory[]>([]);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [step, setStep] = React.useState<1 | 2>(1);
  const [confirmText, setConfirmText] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const toggleCategory = (cat: DataWipeCategory) => {
    setSelected((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const wipeCategories: Array<{
    key: DataWipeCategory;
    label: string;
    description: string;
    countLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: "customers",
      label: "Müşteriler & Notlar",
      description:
        "Tüm müşteri kartları, notları ve bağlı randevu/satış kayıtları silinir.",
      countLabel: `${counts.customers} müşteri · ${counts.customerNotes} not`,
      icon: Users,
    },
    {
      key: "active_appointments",
      label: "Aktif Randevular",
      description: "Bugün ve ileri tarihli bekleyen / onaylı randevular.",
      countLabel: `${counts.activeAppointments} kayıt`,
      icon: CalendarClock,
    },
    {
      key: "past_appointments",
      label: "Geçmiş Randevular",
      description: "Tamamlanan, iptal edilen veya gelmedi işaretli randevular.",
      countLabel: `${counts.pastAppointments} kayıt`,
      icon: History,
    },
    {
      key: "transactions",
      label: "İşlemler / Satışlar",
      description: "Tüm kasa hareketleri ve uzman pay kayıtları.",
      countLabel: `${counts.transactions} işlem`,
      icon: Wallet,
    },
    {
      key: "notifications",
      label: "Bildirimler",
      description: "Tüm okunmuş ve okunmamış sistem bildirimleri.",
      countLabel: `${counts.notifications} bildirim`,
      icon: Bell,
    },
  ];

  const isConfirmedMatch = (() => {
    const t = confirmText.trim();
    return (
      t.toLocaleLowerCase("tr-TR") === "sil" ||
      t.toLocaleLowerCase("en-US") === "sil"
    );
  })();

  const handleOpenWipe = () => {
    if (selected.length === 0) {
      toast.error("Lütfen temizlemek istediğiniz en az bir veri grubunu seçin.");
      return;
    }
    setStep(1);
    setConfirmText("");
    setConfirmOpen(true);
  };

  const handleExecuteWipe = () => {
    startTransition(async () => {
      const res = await wipeTenantDataAction({
        categories: selected,
        confirmationText: confirmText,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setCounts((prev) => ({
        ...prev,
        ...(selected.includes("customers")
          ? {
              customers: 0,
              customerNotes: 0,
              activeAppointments: 0,
              pastAppointments: 0,
              transactions: 0,
            }
          : {}),
        ...(selected.includes("active_appointments")
          ? { activeAppointments: 0 }
          : {}),
        ...(selected.includes("past_appointments")
          ? { pastAppointments: 0 }
          : {}),
        ...(selected.includes("transactions") ? { transactions: 0 } : {}),
        ...(selected.includes("notifications") ? { notifications: 0 } : {}),
      }));
      setSelected([]);
      setConfirmOpen(false);
      setConfirmText("");
      toast.success("Seçili işletme verileri güvenle temizlendi.");
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Veri Yönetimi</h1>
        <p className="text-sm text-muted-foreground">
          {tenantName} hesabına ait verileri dışa aktarın veya kontrollü olarak
          temizleyin.
        </p>
      </div>

      {/* Single Source of Truth reminder link to /staff */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium">
                Çalışan Hesapları ve Yetki Yönetimi
              </p>
              <p className="text-xs text-muted-foreground">
                Tüm çalışan ekleme, düzenleme, yetki ve silme işlemleri tek
                merkezde yönetilir.
              </p>
            </div>
          </div>
          <Button variant="outline" asChild className="min-h-10 sm:min-h-9">
            <Link href="/staff">
              Çalışanlar & Yetkiler
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Export Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Download className="h-5 w-5 text-primary" />
            Veri Dışa Aktarma (Yedekleme)
          </CardTitle>
          <CardDescription>
            Yalnızca işletmenize ait kayıtları Excel uyumlu CSV veya JSON
            formatında indirin.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {EXPORT_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.entity}
                className="flex flex-col justify-between gap-4 rounded-xl border p-4"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-medium">{item.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <a
                      href={`/api/data-management/export?entity=${item.entity}&format=csv`}
                    >
                      <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                      CSV İndir
                    </a>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <a
                      href={`/api/data-management/export?entity=${item.entity}&format=json`}
                    >
                      <FileJson className="mr-1.5 h-3.5 w-3.5" />
                      JSON İndir
                    </a>
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="border-destructive/40">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg text-destructive">
                <AlertTriangle className="h-5 w-5" />
                Tehlikeli Bölge — Toplu Veri Temizleme
              </CardTitle>
              <CardDescription>
                Silinen kayıtlar geri alınamaz. Denetim logları (ActivityLog) ve
                abonelik faturaları güvenlik gereği hiçbir zaman silinmez.
              </CardDescription>
            </div>
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Denetim & Faturalar Korumalı
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="divide-y rounded-lg border">
            {wipeCategories.map((cat) => {
              const Icon = cat.icon;
              const checked = selected.includes(cat.key);
              return (
                <label
                  key={cat.key}
                  className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-muted/40"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleCategory(cat.key)}
                    className="mt-1"
                  />
                  <div className="flex flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        {cat.label}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {cat.description}
                      </p>
                    </div>
                    <Badge
                      variant="secondary"
                      className="mt-1 w-fit tabular-nums sm:mt-0"
                    >
                      {cat.countLabel}
                    </Badge>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="destructive"
              disabled={selected.length === 0}
              onClick={handleOpenWipe}
              className="min-h-11 sm:min-h-9"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Seçili Verileri Temizle ({selected.length})
            </Button>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {step === 1
                ? "Bu işlem geri alınamaz"
                : "Son Onay — 'sil' yazınız"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {step === 1
                ? `${selected.length} veri kategorisindeki tüm kayıtlar ${tenantName} işletmesinden kalıcı olarak silinecek. Önce dışa aktarım yedeği almanız önerilir.`
                : 'İşlemi kesin olarak onaylamak için aşağıdaki kutuya "sil" yazınız.'}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {step === 2 ? (
            <div className="space-y-2 py-2">
              <Label htmlFor="wipe-confirm-input">Onay Metni</Label>
              <Input
                id="wipe-confirm-input"
                autoFocus
                placeholder="sil"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
            </div>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Vazgeç</AlertDialogCancel>
            {step === 1 ? (
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  setStep(2);
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Devam Et
              </AlertDialogAction>
            ) : (
              <AlertDialogAction
                disabled={!isConfirmedMatch || isPending}
                onClick={(e) => {
                  e.preventDefault();
                  handleExecuteWipe();
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                Kalıcı Olarak Temizle
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
