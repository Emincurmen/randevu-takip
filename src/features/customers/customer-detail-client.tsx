"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Clock,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Pin,
  Plus,
  ShieldAlert,
  Sparkles,
  Wallet,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { CustomerNoteType } from "@prisma/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { addCustomerNote, toggleCustomerArchive } from "@/lib/actions/customers";
import { buildWhatsappUrl } from "@/lib/phone";
import {
  buildDeterministicAiSummary,
  computeAiProfileScore,
  GENDER_LABELS_TR,
  NOTE_TYPE_LABELS_TR,
} from "@/lib/schemas/customer";
import {
  cn,
  formatCurrency,
  formatDateShort,
  getInitials,
} from "@/lib/utils";
import { ChurnBadge } from "./churn-badge";
import { CustomerAiStudio, type AiProfileValues } from "./customer-ai-studio";
import { CustomerFormDialog } from "./customer-form-dialog";
import { CustomerHistoryTabs } from "./customer-history-tabs";
import type {
  CustomerDetailData,
  CustomerNoteItem,
  CustomersPermissions,
} from "./types";

interface CustomerDetailClientProps {
  customer: CustomerDetailData;
  currency: string;
  customerLabel: string;
  permissions: CustomersPermissions;
}

const NOTE_TYPES: CustomerNoteType[] = [
  "GENERAL",
  "PREFERENCE",
  "WARNING",
  "FOLLOW_UP",
];

const NOTE_CHIP_ACTIVE: Record<CustomerNoteType, string> = {
  GENERAL: "border-primary bg-primary text-primary-foreground",
  PREFERENCE: "border-sky-600 bg-sky-600 text-white",
  WARNING: "border-rose-600 bg-rose-600 text-white",
  FOLLOW_UP: "border-amber-600 bg-amber-600 text-white",
};

export function CustomerDetailClient({
  customer,
  currency,
  customerLabel,
  permissions,
}: CustomerDetailClientProps) {
  const router = useRouter();
  const [isArchived, setIsArchived] = useState(customer.isArchived);
  const [editOpen, setEditOpen] = useState(false);
  const [notes, setNotes] = useState<CustomerNoteItem[]>(customer.notes);
  const [isMutating, startTransition] = useTransition();

  const [aiProfile, setAiProfile] = useState<AiProfileValues>({
    positiveTraits: customer.positiveTraits,
    negativeTraits: customer.negativeTraits,
    communicationPreference: customer.communicationPreference,
    preferredTimeOfDay: customer.preferredTimeOfDay,
    priceSensitivity: customer.priceSensitivity,
    allergiesOrSensitivities: customer.allergiesOrSensitivities,
    goodTraitsNote: customer.goodTraitsNote,
    badTraitsNote: customer.badTraitsNote,
    tags: customer.tags,
  });

  // Quick note composer state
  const [noteType, setNoteType] = useState<CustomerNoteType>("GENERAL");
  const [noteText, setNoteText] = useState("");
  const [notePinned, setNotePinned] = useState(false);

  const scoreInfo = useMemo(
    () =>
      computeAiProfileScore({
        email: customer.email,
        birthDate: customer.birthDate,
        gender: customer.gender,
        tags: aiProfile.tags,
        positiveTraits: aiProfile.positiveTraits,
        negativeTraits: aiProfile.negativeTraits,
        communicationPreference: aiProfile.communicationPreference,
        preferredTimeOfDay: aiProfile.preferredTimeOfDay,
        priceSensitivity: aiProfile.priceSensitivity,
        allergiesOrSensitivities: aiProfile.allergiesOrSensitivities,
        goodTraitsNote: aiProfile.goodTraitsNote,
        badTraitsNote: aiProfile.badTraitsNote,
        visitCount: customer.visitCount,
        notesCount: notes.length,
      }),
    [customer, aiProfile, notes.length]
  );

  const liveAiSummary = useMemo(
    () =>
      buildDeterministicAiSummary({
        communicationPreference: aiProfile.communicationPreference,
        preferredTimeOfDay: aiProfile.preferredTimeOfDay,
        priceSensitivity: aiProfile.priceSensitivity,
        positiveTraits: aiProfile.positiveTraits,
        negativeTraits: aiProfile.negativeTraits,
        allergiesOrSensitivities: aiProfile.allergiesOrSensitivities,
        avgDaysBetweenVisits: customer.avgDaysBetweenVisits,
        daysSinceLastVisit: customer.daysSinceLastVisit,
        topServiceNames: customer.topServices.map((s) => s.name),
      }),
    [aiProfile, customer.avgDaysBetweenVisits, customer.daysSinceLastVisit, customer.topServices]
  );

  const pinnedWarningNotes = useMemo(
    () => notes.filter((n) => n.isPinned && n.type === "WARNING"),
    [notes]
  );
  const pinnedNotes = useMemo(() => notes.filter((n) => n.isPinned), [notes]);
  const hasCriticalAlert =
    Boolean(aiProfile.allergiesOrSensitivities.trim()) ||
    pinnedWarningNotes.length > 0;

  function handleArchiveToggle() {
    startTransition(async () => {
      const res = await toggleCustomerArchive(customer.id, !isArchived);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setIsArchived(res.isArchived);
      toast.success(
        res.isArchived
          ? `${customer.fullName} arşivlendi.`
          : `${customer.fullName} geri yüklendi.`
      );
    });
  }

  function handleQuickNoteSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = noteText.trim();
    if (text.length < 2) {
      toast.error("Lütfen en az 2 karakterlik bir not yazın.");
      return;
    }
    startTransition(async () => {
      const res = await addCustomerNote(customer.id, {
        type: noteType,
        text,
        isPinned: notePinned,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const next = [res.note, ...notes].sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
      setNotes(next);
      setNoteText("");
      setNotePinned(false);
      setNoteType("GENERAL");
      toast.success("Not eklendi.");
    });
  }

  const ringColor =
    scoreInfo.score >= 75
      ? "text-emerald-600 dark:text-emerald-400"
      : scoreInfo.score >= 45
      ? "text-sky-600 dark:text-sky-400"
      : "text-amber-600 dark:text-amber-400";

  const progressColor =
    scoreInfo.score >= 75
      ? "[&>[data-slot=progress-indicator]]:bg-emerald-500"
      : scoreInfo.score >= 45
      ? "[&>[data-slot=progress-indicator]]:bg-sky-500"
      : "[&>[data-slot=progress-indicator]]:bg-amber-500";

  return (
    <div className="space-y-5">
      {/* Back Link */}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild className="-ml-2 gap-1.5">
          <Link href="/customers">
            <ArrowLeft className="h-4 w-4" />
            Listeye Dön
          </Link>
        </Button>
        {isArchived ? (
          <Badge variant="outline" className="text-muted-foreground">
            Arşivde
          </Badge>
        ) : null}
      </div>

      {/* Prominent Header Card */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center min-w-0">
            <Avatar className="h-16 w-16 shrink-0">
              <AvatarFallback className="bg-primary/10 text-primary text-lg font-semibold">
                {getInitials(customer.fullName)}
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground truncate">
                  {customer.fullName}
                </h1>
                <ChurnBadge risk={customer.churnRisk} />
                {customer.gender !== "UNSPECIFIED" ? (
                  <Badge variant="outline" className="font-normal">
                    {GENDER_LABELS_TR[customer.gender]}
                  </Badge>
                ) : null}
                {customer.birthDate ? (
                  <Badge variant="secondary" className="font-normal tabular-nums">
                    {formatDateShort(customer.birthDate)}
                  </Badge>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  {permissions.canViewPhone ? (
                    <Phone className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  {customer.phoneDisplay}
                </span>

                {customer.email ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5" />
                    {customer.email}
                  </span>
                ) : null}

                {permissions.canViewPhone && customer.phoneWhatsapp ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      className="h-8 gap-1.5 text-xs"
                    >
                      <a href={customer.telHref ?? "#"}>
                        <Phone className="h-3.5 w-3.5" />
                        Ara
                      </a>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      className="h-8 gap-1.5 text-xs border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                    >
                      <a
                        href={buildWhatsappUrl(
                          customer.phoneWhatsapp,
                          `Merhaba ${customer.fullName}, `
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Right side: AI Score + Actions */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3.5 py-2.5 cursor-default">
                  <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                    <svg className="h-12 w-12 -rotate-90" viewBox="0 0 40 40">
                      <circle
                        cx="20"
                        cy="20"
                        r="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        className="text-muted"
                      />
                      <circle
                        cx="20"
                        cy="20"
                        r="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={100.53}
                        strokeDashoffset={100.53 * (1 - scoreInfo.score / 100)}
                        className={cn("transition-all duration-300", ringColor)}
                      />
                    </svg>
                    <span className="absolute text-[11px] font-bold tabular-nums">
                      %{scoreInfo.score}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      AI Profil Skoru
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {scoreInfo.missingChecks.length === 0
                        ? "Tamamen hazır"
                        : `${scoreInfo.missingChecks.length} eksik alan`}
                    </div>
                  </div>
                </div>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                {scoreInfo.missingChecks.length === 0 ? (
                  <p className="text-xs">Tüm AI veri alanları doldurulmuş.</p>
                ) : (
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold">Tamamlamak için eksik:</div>
                    <ul className="list-disc pl-3.5 space-y-0.5">
                      {scoreInfo.missingChecks.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </TooltipContent>
            </Tooltip>

            <div className="flex flex-wrap gap-2">
              {permissions.canCreateAppointment ? (
                <Button asChild className="h-10 gap-1.5 sm:h-9">
                  <Link href={`/appointments?new=1&customerId=${customer.id}`}>
                    <CalendarPlus className="h-4 w-4" />
                    Yeni Randevu
                  </Link>
                </Button>
              ) : null}
              {permissions.canManage ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => setEditOpen(true)}
                    className="h-10 gap-1.5 sm:h-9"
                  >
                    <Pencil className="h-4 w-4" />
                    Düzenle
                  </Button>
                  <Button
                    variant="outline"
                    disabled={isMutating}
                    onClick={handleArchiveToggle}
                    className="h-10 gap-1.5 sm:h-9"
                  >
                    {isArchived ? (
                      <>
                        <ArchiveRestore className="h-4 w-4" />
                        Geri Al
                      </>
                    ) : (
                      <>
                        <Archive className="h-4 w-4" />
                        Arşivle
                      </>
                    )}
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </Card>

      {/* Critical Alert Banner */}
      {hasCriticalAlert ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-rose-900 dark:text-rose-200"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            Önemli Uyarı / Hassasiyet
          </div>
          {aiProfile.allergiesOrSensitivities.trim() ? (
            <p className="text-sm">
              <span className="font-medium">Alerji / Hassasiyet:</span>{" "}
              {aiProfile.allergiesOrSensitivities.trim()}
            </p>
          ) : null}
          {pinnedWarningNotes.map((w) => (
            <p key={w.id} className="text-sm flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{w.text}</span>
            </p>
          ))}
        </div>
      ) : null}

      {/* 4 Compact KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4 gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Toplam Harcama
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Wallet className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="text-xl font-bold tabular-nums tracking-tight">
            {formatCurrency(customer.totalSpent, currency)}
          </div>
        </Card>

        <Card className="p-4 gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Ziyaret Sayısı
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="text-xl font-bold tabular-nums tracking-tight">
            {customer.visitCount}
          </div>
        </Card>

        <Card className="p-4 gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Son Ziyaretten Bu Yana
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold tabular-nums tracking-tight">
              {customer.daysSinceLastVisit !== null
                ? `${customer.daysSinceLastVisit} gün`
                : "—"}
            </span>
            {customer.avgDaysBetweenVisits ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                (ort. {Math.round(customer.avgDaysBetweenVisits)}g)
              </span>
            ) : null}
          </div>
        </Card>

        <Card className="p-4 gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Gelmedi / İptal
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <XCircle className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="text-xl font-bold tabular-nums tracking-tight">
            {customer.noShowCount} / {customer.cancelCount}
          </div>
        </Card>
      </div>

      {/* 2-Column Command Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Column */}
        <div className="space-y-5 lg:col-span-8">
          <CustomerAiStudio
            customerId={customer.id}
            values={aiProfile}
            canEdit={permissions.canEditAiProfile}
            onChange={setAiProfile}
            onSaved={() => {
              router.refresh();
            }}
          />

          <CustomerHistoryTabs
            customerId={customer.id}
            currency={currency}
            initialAppointments={customer.initialAppointments}
            initialTransactions={customer.initialTransactions}
            notes={notes}
            canEditNotes={permissions.canEditAiProfile}
            onNotesChange={setNotes}
          />
        </div>

        {/* Right Sidebar */}
        <div className="space-y-5 lg:col-span-4">
          {/* AI Data Readiness Summary */}
          <Card className="lg:sticky lg:top-20">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-primary" />
                AI Veri Hazırlık Özeti
              </CardTitle>
              <CardDescription>
                Canlı istatistikler ve karakter sinyallerinden üretilen özet
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Doluluk</span>
                  <span className="font-semibold tabular-nums">
                    %{scoreInfo.score}
                  </span>
                </div>
                <Progress
                  value={scoreInfo.score}
                  className={cn("h-2", progressColor)}
                />
              </div>

              <div className="rounded-lg border bg-muted/40 p-3 text-sm leading-relaxed text-foreground">
                {liveAiSummary ||
                  "Karakter özellikleri veya tercihler seçildikçe burada otomatik özet oluşacaktır."}
              </div>

              {customer.topServices.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-muted-foreground">
                    Favori Hizmetler
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {customer.topServices.map((s) => (
                      <Badge key={s.name} variant="secondary" className="text-xs font-normal">
                        {s.name} ({s.count})
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5 border-t pt-3">
                <div className="text-xs font-medium text-muted-foreground">
                  Hazırlık Kontrol Listesi
                </div>
                <ul className="space-y-1.5 text-xs">
                  {scoreInfo.completedChecks.slice(0, 4).map((c) => (
                    <li
                      key={c}
                      className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{c}</span>
                    </li>
                  ))}
                  {scoreInfo.missingChecks.slice(0, 4).map((m) => (
                    <li
                      key={m}
                      className="flex items-center gap-2 text-muted-foreground"
                    >
                      <Circle className="h-3.5 w-3.5 shrink-0" />
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>

          {/* Quick Note Composer + Pinned Notes */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Hızlı Not Ekle</CardTitle>
              <CardDescription>
                Ekibin dikkat etmesi gereken anlık gözlemler
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {permissions.canEditAiProfile ? (
                <form onSubmit={handleQuickNoteSubmit} className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {NOTE_TYPES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setNoteType(t)}
                        className={cn(
                          "min-h-8 rounded-full border px-2.5 text-xs font-medium transition-colors",
                          noteType === t
                            ? NOTE_CHIP_ACTIVE[t]
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {NOTE_TYPE_LABELS_TR[t]}
                      </button>
                    ))}
                  </div>

                  <Textarea
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Örn. Kahveyi şekersiz içer, randevu öncesi mesaj tercih eder..."
                    rows={3}
                    className="resize-none text-sm"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setNotePinned((p) => !p)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                        notePinned
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Pin className="h-3.5 w-3.5" />
                      {notePinned ? "Sabitlenecek" : "Sabitle"}
                    </button>

                    <Button
                      type="submit"
                      size="sm"
                      disabled={isMutating}
                      className="h-9 gap-1"
                    >
                      <Plus className="h-4 w-4" />
                      Not Ekle
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Not eklemek için yetkiniz bulunmuyor.
                </p>
              )}

              {pinnedNotes.length > 0 ? (
                <div className="space-y-2 border-t pt-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Pin className="h-3.5 w-3.5" />
                    Sabitlenmiş Notlar
                  </div>
                  {pinnedNotes.map((pn) => (
                    <div
                      key={pn.id}
                      className={cn(
                        "rounded-lg border p-2.5 text-xs space-y-1",
                        pn.type === "WARNING"
                          ? "border-rose-500/30 bg-rose-500/8"
                          : "bg-muted/40"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                          {NOTE_TYPE_LABELS_TR[pn.type]}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          {pn.authorName}
                        </span>
                      </div>
                      <p className="text-foreground leading-relaxed">{pn.text}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit Dialog */}
      <CustomerFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        customerLabel={customerLabel}
        mode="edit"
        initialValues={{
          id: customer.id,
          fullName: customer.fullName,
          phone: customer.phoneRawForEdit ?? "",
          email: customer.email,
          birthDate: customer.birthDate ?? "",
          gender: customer.gender,
          tags: aiProfile.tags,
        }}
        onSuccess={() => {
          router.refresh();
        }}
      />
    </div>
  );
}
