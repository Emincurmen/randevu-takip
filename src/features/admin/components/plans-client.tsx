"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Edit3,
  Layers,
  Loader2,
  PhoneCall,
  Plus,
  Trash2,
  X,
} from "lucide-react";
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
  CardFooter,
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  createPlanAction,
  deletePlanAction,
  togglePlanActiveAction,
  updatePlanAction,
} from "@/lib/actions/admin";
import {
  calculateYearlySavingsPercent,
  planSchema,
} from "@/lib/schemas/admin";
import { formatCurrency } from "@/lib/utils";

export interface PlanListItem {
  id: string;
  code: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxStaff: number;
  maxMonthlyAppointments: number | null;
  includesCallModule: boolean;
  includesPublicBooking: boolean;
  includesAnalytics: boolean;
  isActive: boolean;
  sortOrder: number;
  subscriptionCount: number;
}

interface PlansClientProps {
  plans: PlanListItem[];
}

export function PlansClient({ plans }: PlansClientProps) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingPlan, setEditingPlan] = React.useState<PlanListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<PlanListItem | null>(
    null
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  // Form state
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [monthlyPrice, setMonthlyPrice] = React.useState("0");
  const [yearlyPrice, setYearlyPrice] = React.useState("0");
  const [maxStaff, setMaxStaff] = React.useState("5");
  const [maxMonthlyAppointments, setMaxMonthlyAppointments] = React.useState("");
  const [includesCallModule, setIncludesCallModule] = React.useState(false);
  const [includesPublicBooking, setIncludesPublicBooking] = React.useState(true);
  const [includesAnalytics, setIncludesAnalytics] = React.useState(true);
  const [isActive, setIsActive] = React.useState(true);
  const [sortOrder, setSortOrder] = React.useState("0");
  const [formError, setFormError] = React.useState<string | null>(null);

  const openCreate = () => {
    setEditingPlan(null);
    setCode("");
    setName("");
    setDescription("");
    setMonthlyPrice("990");
    setYearlyPrice("9900");
    setMaxStaff("5");
    setMaxMonthlyAppointments("1000");
    setIncludesCallModule(false);
    setIncludesPublicBooking(true);
    setIncludesAnalytics(true);
    setIsActive(true);
    setSortOrder(String(plans.length + 1));
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (plan: PlanListItem) => {
    setEditingPlan(plan);
    setCode(plan.code);
    setName(plan.name);
    setDescription(plan.description);
    setMonthlyPrice(String(plan.monthlyPrice));
    setYearlyPrice(String(plan.yearlyPrice));
    setMaxStaff(String(plan.maxStaff));
    setMaxMonthlyAppointments(
      plan.maxMonthlyAppointments === null
        ? ""
        : String(plan.maxMonthlyAppointments)
    );
    setIncludesCallModule(plan.includesCallModule);
    setIncludesPublicBooking(plan.includesPublicBooking);
    setIncludesAnalytics(plan.includesAnalytics);
    setIsActive(plan.isActive);
    setSortOrder(String(plan.sortOrder));
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = planSchema.safeParse({
      code: code.trim().toLowerCase(),
      name: name.trim(),
      description: description.trim(),
      monthlyPrice: Number(monthlyPrice),
      yearlyPrice: Number(yearlyPrice),
      maxStaff: Number(maxStaff),
      maxMonthlyAppointments:
        maxMonthlyAppointments.trim() === ""
          ? null
          : Number(maxMonthlyAppointments),
      includesCallModule,
      includesPublicBooking,
      includesAnalytics,
      isActive,
      sortOrder: Number(sortOrder),
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Form verileri geçersiz.");
      return;
    }

    setSubmitting(true);
    try {
      const res = editingPlan
        ? await updatePlanAction(editingPlan.id, parsed.data)
        : await createPlanAction(parsed.data);
      if (!res.ok) {
        setFormError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(
        editingPlan ? "Abonelik planı güncellendi." : "Yeni plan oluşturuldu."
      );
      setDialogOpen(false);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (plan: PlanListItem, next: boolean) => {
    const res = await togglePlanActiveAction(plan.id, next);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(next ? "Plan aktifleştirildi." : "Plan pasife alındı.");
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deletePlanAction(deleteTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Plan silindi.");
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Abonelik Planları
          </h2>
          <p className="text-sm text-muted-foreground">
            İşletmelere sunulan paketleri, fiyatlandırmayı ve limitleri yönetin.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          Yeni Plan Oluştur
        </Button>
      </div>

      {plans.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Layers className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="font-medium">Henüz tanımlı plan bulunmuyor</p>
            <Button onClick={openCreate} className="mt-4">
              İlk Planı Oluştur
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => {
            const savingsPct = calculateYearlySavingsPercent(
              plan.monthlyPrice,
              plan.yearlyPrice
            );
            return (
              <Card
                key={plan.id}
                className={plan.isActive ? "" : "opacity-75"}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-lg">{plan.name}</CardTitle>
                        {!plan.isActive ? (
                          <Badge variant="secondary">Pasif</Badge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                        {plan.code} • Sıra: {plan.sortOrder}
                      </p>
                    </div>
                    <Switch
                      checked={plan.isActive}
                      onCheckedChange={(checked) =>
                        void handleToggleActive(plan, checked)
                      }
                      aria-label={`${plan.name} aktiflik`}
                    />
                  </div>
                  {plan.description ? (
                    <CardDescription className="pt-1">
                      {plan.description}
                    </CardDescription>
                  ) : null}
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="rounded-lg border bg-muted/35 p-3">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-muted-foreground">Aylık</span>
                      <span className="text-xl font-bold tabular-nums">
                        {formatCurrency(plan.monthlyPrice)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between border-t pt-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-muted-foreground">
                          Yıllık
                        </span>
                        {savingsPct > 0 ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0 text-[10px] text-emerald-700 dark:text-emerald-300"
                          >
                            %{savingsPct} tasarruf
                          </Badge>
                        ) : null}
                      </div>
                      <span className="text-sm font-semibold tabular-nums">
                        {formatCurrency(plan.yearlyPrice)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Personel Limiti</span>
                      <span className="font-medium tabular-nums">
                        {plan.maxStaff} kişi
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Aylık Randevu</span>
                      <span className="font-medium tabular-nums">
                        {plan.maxMonthlyAppointments === null
                          ? "Sınırsız"
                          : `${plan.maxMonthlyAppointments} / ay`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Aktif Abonelik</span>
                      <Badge variant="secondary" className="tabular-nums">
                        {plan.subscriptionCount} işletme
                      </Badge>
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t pt-3 text-xs">
                    <div className="flex items-center gap-2">
                      {plan.includesCallModule ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <X className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                      <PhoneCall className="h-3 w-3 text-muted-foreground" />
                      <span>Otomatik Sesli Arama Modülü</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {plan.includesPublicBooking ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <X className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                      <span>Online Randevu Alma Sayfası</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {plan.includesAnalytics ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <X className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                      <span>Gelişmiş Gelir & Analitik Raporları</span>
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="flex justify-between gap-2 border-t pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEdit(plan)}
                  >
                    <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                    Düzenle
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={plan.subscriptionCount > 0}
                    title={
                      plan.subscriptionCount > 0
                        ? "Bağlı abonelikler olduğu için silinemez"
                        : "Planı sil"
                    }
                    onClick={() => setDeleteTarget(plan)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Sil
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? "Planı Düzenle" : "Yeni Abonelik Planı"}
            </DialogTitle>
            <DialogDescription>
              Fiyat, limit ve varsayılan modül izinlerini tanımlayın.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {formError ? (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pl-name">Plan Adı *</Label>
                <Input
                  id="pl-name"
                  placeholder="Profesyonel"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-code">Plan Kodu *</Label>
                <Input
                  id="pl-code"
                  placeholder="pro"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toLowerCase())}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pl-desc">Açıklama</Label>
                <Textarea
                  id="pl-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-monthly">Aylık Fiyat (TRY) *</Label>
                <Input
                  id="pl-monthly"
                  type="number"
                  min={0}
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-yearly">Yıllık Fiyat (TRY) *</Label>
                <Input
                  id="pl-yearly"
                  type="number"
                  min={0}
                  value={yearlyPrice}
                  onChange={(e) => setYearlyPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-staff">Maks. Personel *</Label>
                <Input
                  id="pl-staff"
                  type="number"
                  min={1}
                  value={maxStaff}
                  onChange={(e) => setMaxStaff(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-appt">
                  Aylık Randevu Limiti (boş = sınırsız)
                </Label>
                <Input
                  id="pl-appt"
                  type="number"
                  min={1}
                  placeholder="Sınırsız"
                  value={maxMonthlyAppointments}
                  onChange={(e) => setMaxMonthlyAppointments(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-sort">Sıralama</Label>
                <Input
                  id="pl-sort"
                  type="number"
                  min={0}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>
              <div className="flex items-end pb-2">
                <div className="flex w-full items-center justify-between rounded-lg border px-3 py-2">
                  <Label htmlFor="pl-active" className="cursor-pointer text-sm">
                    Aktif Plan
                  </Label>
                  <Switch
                    id="pl-active"
                    checked={isActive}
                    onCheckedChange={setIsActive}
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-3">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="pl-call" className="cursor-pointer text-xs">
                  Arama Modülü
                </Label>
                <Switch
                  id="pl-call"
                  checked={includesCallModule}
                  onCheckedChange={setIncludesCallModule}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="pl-booking" className="cursor-pointer text-xs">
                  Online Randevu
                </Label>
                <Switch
                  id="pl-booking"
                  checked={includesPublicBooking}
                  onCheckedChange={setIncludesPublicBooking}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="pl-analytics" className="cursor-pointer text-xs">
                  Analitik
                </Label>
                <Switch
                  id="pl-analytics"
                  checked={includesAnalytics}
                  onCheckedChange={setIncludesAnalytics}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : null}
                {editingPlan ? "Değişiklikleri Kaydet" : "Planı Oluştur"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Safe Delete Confirm Dialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Planı Sil</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{deleteTarget?.name}</strong> planı kalıcı olarak
              silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : null}
              Evet, Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
