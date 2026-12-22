"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Clock,
  Layers,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Combobox } from "@/components/combobox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  createAppointment,
  createCustomerAndAppointment,
} from "@/lib/actions/appointments";
import {
  createAppointmentSchema,
  newCustomerAppointmentSchema,
  type CreateAppointmentInput,
  type NewCustomerAppointmentInput,
} from "@/lib/schemas/appointment";
import {
  buildLegs,
  type ResolvedServiceInfo,
  type ResolvedStaffInfo,
} from "@/lib/scheduling/leg-planner";
import {
  getDayKeyFromDateKey,
  getTodayDateKey,
  isValidDateKey,
  type SchedulingSettings,
  type WorkingHours,
} from "@/lib/scheduling/working-hours";
import { formatCurrency } from "@/lib/utils";
import { dispatchPendingCount } from "@/features/appointments/lib/pending-count";
import type {
  AppointmentPersonOption,
  AppointmentServiceOption,
} from "@/features/appointments/types";
import type { ScenarioOptionItem } from "@/lib/santral/scenario";

export interface AppointmentFormPrefill {
  date?: string;
  startTime?: string;
  staffId?: string;
  customerId?: string;
  customerMode?: "existing" | "new";
}

export interface AppointmentFormDialogProps {
  customers: AppointmentPersonOption[];
  services: AppointmentServiceOption[];
  staff: AppointmentPersonOption[];
  workingHours: WorkingHours;
  schedulingSettings: SchedulingSettings;
  timezone?: string;
  currency?: string;
  appointmentLabel?: string;
  /** Controlled mode: if omitted, the dialog renders its own trigger button. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  prefill?: AppointmentFormPrefill;
  trigger?: React.ReactNode;
  onSuccess?: (groupId: string) => void;
  /** If restricted to own calendar, locks staff selector to this userId. */
  restrictToStaffId?: string | null;
  callScenarios?: ScenarioOptionItem[];
}

export function AppointmentFormDialog({
  customers,
  services,
  staff,
  workingHours,
  schedulingSettings,
  timezone = "Europe/Istanbul",
  currency = "TRY",
  appointmentLabel = "Randevu",
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  prefill,
  trigger,
  onSuccess,
  restrictToStaffId = null,
  callScenarios = [],
}: AppointmentFormDialogProps) {
  const isControlled = controlledOpen !== undefined;
  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = isControlled ? controlledOpen : internalOpen;

  const [customerMode, setCustomerMode] = React.useState<"existing" | "new">("existing");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const today = getTodayDateKey(timezone);
  const defaultStaffId = restrictToStaffId || (staff.length === 1 ? staff[0].id : "");

  const existingForm = useForm<CreateAppointmentInput>({
    resolver: zodResolver(createAppointmentSchema),
    defaultValues: {
      customerId: prefill?.customerId ?? "",
      steps: [{ serviceId: "", staffId: prefill?.staffId ?? defaultStaffId }],
      date: prefill?.date ?? today,
      startTime: prefill?.startTime ?? "10:00",
      notes: "",
    },
  });

  const existingArray = useFieldArray({
    control: existingForm.control,
    name: "steps",
  });

  const newForm = useForm<NewCustomerAppointmentInput>({
    resolver: zodResolver(newCustomerAppointmentSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      steps: [{ serviceId: "", staffId: prefill?.staffId ?? defaultStaffId }],
      date: prefill?.date ?? today,
      startTime: prefill?.startTime ?? "10:00",
      notes: "",
    },
  });

  const newArray = useFieldArray({
    control: newForm.control,
    name: "steps",
  });

  // Sync prefill values whenever dialog opens
  React.useEffect(() => {
    if (!open) return;
    const nextDate =
      prefill?.date && isValidDateKey(prefill.date) && prefill.date >= today
        ? prefill.date
        : today;
    const nextTime = prefill?.startTime || "10:00";
    const nextStaff = restrictToStaffId || prefill?.staffId || defaultStaffId;

    setCustomerMode(prefill?.customerMode ?? "existing");
    existingForm.reset({
      customerId: prefill?.customerId ?? "",
      steps: [{ serviceId: "", staffId: nextStaff }],
      date: nextDate,
      startTime: nextTime,
      notes: "",
    });
    newForm.reset({
      fullName: "",
      phone: "",
      email: "",
      steps: [{ serviceId: "", staffId: nextStaff }],
      date: nextDate,
      startTime: nextTime,
      notes: "",
    });
  }, [open, prefill, today, defaultStaffId, restrictToStaffId, existingForm, newForm]);

  function setOpen(next: boolean) {
    if (isControlled) {
      controlledOnOpenChange?.(next);
    } else {
      setInternalOpen(next);
    }
  }

  const serviceMap = React.useMemo(() => {
    const map = new Map<string, ResolvedServiceInfo>();
    for (const s of services) {
      map.set(s.id, {
        id: s.id,
        name: s.name,
        durationMinutes: s.durationMinutes,
        price: s.price,
        isActive: true,
        specialistIds: s.specialistIds,
      });
    }
    return map;
  }, [services]);

  const staffMap = React.useMemo(() => {
    const map = new Map<string, ResolvedStaffInfo>();
    for (const s of staff) {
      map.set(s.id, { id: s.id, name: s.label, isActive: true });
    }
    return map;
  }, [staff]);

  const customerOptions = React.useMemo(
    () =>
      customers.map((c) => ({
        value: c.id,
        label: c.label,
        description: c.description,
      })),
    [customers]
  );

  const serviceOptions = React.useMemo(
    () =>
      services.map((s) => ({
        value: s.id,
        label: s.name,
        description: `${s.durationMinutes} dk · ${formatCurrency(s.price, currency)}`,
        keywords: [s.category],
      })),
    [services, currency]
  );

  function staffOptionsForStep(serviceId: string) {
    const filteredStaff = restrictToStaffId
      ? staff.filter((s) => s.id === restrictToStaffId)
      : staff;
    const service = services.find((s) => s.id === serviceId);
    if (!service || service.specialistIds.length === 0) {
      return filteredStaff.map((s) => ({ value: s.id, label: s.label }));
    }
    return filteredStaff
      .filter((s) => service.specialistIds.includes(s.id))
      .map((s) => ({ value: s.id, label: s.label }));
  }

  const existingSteps = existingForm.watch("steps");
  const existingDate = existingForm.watch("date");
  const existingStartTime = existingForm.watch("startTime");

  const newSteps = newForm.watch("steps");
  const newDate = newForm.watch("date");
  const newStartTime = newForm.watch("startTime");

  const existingPreview = React.useMemo(() => {
    const validSteps = existingSteps.filter((s) => s.serviceId && s.staffId);
    if (validSteps.length === 0 || !existingStartTime) return null;
    return buildLegs({
      steps: validSteps,
      startTime: existingStartTime,
      services: serviceMap,
      staff: staffMap,
      settings: schedulingSettings,
    });
  }, [existingSteps, existingStartTime, serviceMap, staffMap, schedulingSettings]);

  const newPreview = React.useMemo(() => {
    const validSteps = newSteps.filter((s) => s.serviceId && s.staffId);
    if (validSteps.length === 0 || !newStartTime) return null;
    return buildLegs({
      steps: validSteps,
      startTime: newStartTime,
      services: serviceMap,
      staff: staffMap,
      settings: schedulingSettings,
    });
  }, [newSteps, newStartTime, serviceMap, staffMap, schedulingSettings]);

  function getDayHoursHint(dateValue: string) {
    if (!dateValue || !isValidDateKey(dateValue)) return null;
    const entry = workingHours[getDayKeyFromDateKey(dateValue)];
    if (!entry) return null;
    return entry.isOpen
      ? { open: true, text: `Çalışma saatleri: ${entry.open} – ${entry.close}` }
      : { open: false, text: "İşletme bu gün kapalı." };
  }

  async function onExistingSubmit(values: CreateAppointmentInput) {
    setIsSubmitting(true);
    try {
      const result = await createAppointment(values);
      if (!result.ok) {
        toast.error(result.error ?? "Randevu oluşturulamadı.");
        return;
      }
      dispatchPendingCount(result.pendingCount);
      toast.success(`${appointmentLabel} onay bekliyor olarak oluşturuldu.`);
      if (result.callSchedule && !result.callSchedule.planned) {
        toast.info(`Aranmayacak: ${result.callSchedule.reason}`);
      }
      setOpen(false);
      if (result.groupId) onSuccess?.(result.groupId);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function onNewSubmit(values: NewCustomerAppointmentInput) {
    setIsSubmitting(true);
    try {
      const result = await createCustomerAndAppointment(values);
      if (!result.ok) {
        toast.error(result.error ?? "Randevu oluşturulamadı.");
        return;
      }
      dispatchPendingCount(result.pendingCount);
      toast.success(`Yeni müşteri ve ${appointmentLabel.toLocaleLowerCase("tr-TR")} oluşturuldu.`);
      if (result.callSchedule && !result.callSchedule.planned) {
        toast.info(`Aranmayacak: ${result.callSchedule.reason}`);
      }
      setOpen(false);
      if (result.groupId) onSuccess?.(result.groupId);
    } finally {
      setIsSubmitting(false);
    }
  }

  const renderPreview = (
    preview: ReturnType<typeof buildLegs> | null
  ) => {
    if (!preview) return null;
    if (!preview.ok) {
      return (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{preview.error}</span>
        </div>
      );
    }
    const totalPrice = preview.legs.reduce((sum, l) => sum + l.price, 0);
    return (
      <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-medium text-foreground">
            <Layers className="h-3.5 w-3.5 text-primary" />
            Plan Özeti ({preview.legs.length} aşama)
          </span>
          <span className="font-semibold text-foreground tabular-nums">
            {formatCurrency(totalPrice, currency)}
          </span>
        </div>
        <div className="space-y-1.5">
          {preview.legs.map((leg) => (
            <div
              key={leg.legIndex}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-2.5 py-1.5 text-xs border"
            >
              <div className="min-w-0">
                <span className="font-semibold tabular-nums">
                  {leg.startTime}–{leg.endTime}
                </span>
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="font-medium">{leg.staffName}</span>
                <p className="truncate text-[11px] text-muted-foreground">
                  {leg.services.map((s) => s.serviceName).join(", ")}
                </p>
              </div>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {leg.durationMinutes} dk
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const existingHours = getDayHoursHint(existingDate);
  const newHours = getDayHoursHint(newDate);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled ? (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button size="sm" className="min-h-9 gap-1.5">
              <Plus className="h-4 w-4" />
              Yeni {appointmentLabel}
            </Button>
          )}
        </DialogTrigger>
      ) : null}

      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Yeni {appointmentLabel} Oluştur</DialogTitle>
          <DialogDescription>
            Tüm yeni randevular onay bekliyor durumunda kaydedilir; çakışma ve
            çalışma saati kontrolü otomatik yapılır.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={customerMode}
          onValueChange={(v) => setCustomerMode(v as "existing" | "new")}
          className="mt-1"
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="existing" className="gap-1.5">
              <UserCheck className="h-3.5 w-3.5" />
              Kayıtlı Müşteri
            </TabsTrigger>
            <TabsTrigger value="new" className="gap-1.5">
              <UserPlus className="h-3.5 w-3.5" />
              Yeni Müşteri
            </TabsTrigger>
          </TabsList>

          {/* Existing Customer Tab */}
          <TabsContent value="existing" className="mt-4">
            <form
              onSubmit={existingForm.handleSubmit(onExistingSubmit)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label>Müşteri</Label>
                <Controller
                  control={existingForm.control}
                  name="customerId"
                  render={({ field }) => (
                    <Combobox
                      options={customerOptions}
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder="Müşteri seçiniz..."
                      searchPlaceholder="İsim veya telefon ara..."
                      emptyText="Müşteri bulunamadı."
                    />
                  )}
                />
                {existingForm.formState.errors.customerId ? (
                  <p className="text-xs text-destructive">
                    {existingForm.formState.errors.customerId.message}
                  </p>
                ) : null}
              </div>

              {/* Date & Start Time */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ex-date">Tarih</Label>
                  <Input
                    id="ex-date"
                    type="date"
                    min={today}
                    {...existingForm.register("date")}
                  />
                  {existingForm.formState.errors.date ? (
                    <p className="text-xs text-destructive">
                      {existingForm.formState.errors.date.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ex-time">Başlangıç Saati</Label>
                  <Input
                    id="ex-time"
                    type="time"
                    {...existingForm.register("startTime")}
                  />
                  {existingForm.formState.errors.startTime ? (
                    <p className="text-xs text-destructive">
                      {existingForm.formState.errors.startTime.message}
                    </p>
                  ) : null}
                </div>
              </div>

              {existingHours ? (
                <p
                  className={
                    existingHours.open
                      ? "flex items-center gap-1.5 text-xs text-muted-foreground"
                      : "flex items-center gap-1.5 text-xs text-destructive"
                  }
                >
                  <Clock className="h-3.5 w-3.5" />
                  {existingHours.text}
                </p>
              ) : null}

              {/* Service Steps Builder */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label>Hizmetler ve Uzmanlar</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      existingArray.append({
                        serviceId: "",
                        staffId: defaultStaffId,
                      })
                    }
                    disabled={existingArray.fields.length >= 10}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Adım Ekle
                  </Button>
                </div>

                {existingArray.fields.map((fieldItem, idx) => {
                  const selectedServiceId = existingSteps[idx]?.serviceId ?? "";
                  return (
                    <div
                      key={fieldItem.id}
                      className="grid grid-cols-1 gap-2 rounded-lg border bg-card p-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-center"
                    >
                      <Controller
                        control={existingForm.control}
                        name={`steps.${idx}.serviceId`}
                        render={({ field }) => (
                          <Combobox
                            options={serviceOptions}
                            value={field.value}
                            onValueChange={(val) => {
                              field.onChange(val);
                              const allowed = staffOptionsForStep(val);
                              const currentStaff = existingForm.getValues(
                                `steps.${idx}.staffId`
                              );
                              if (
                                allowed.length === 1 &&
                                currentStaff !== allowed[0].value
                              ) {
                                existingForm.setValue(
                                  `steps.${idx}.staffId`,
                                  allowed[0].value
                                );
                              } else if (
                                currentStaff &&
                                !allowed.some((a) => a.value === currentStaff)
                              ) {
                                existingForm.setValue(`steps.${idx}.staffId`, "");
                              }
                            }}
                            placeholder="Hizmet seçiniz..."
                            searchPlaceholder="Hizmet ara..."
                          />
                        )}
                      />

                      <Controller
                        control={existingForm.control}
                        name={`steps.${idx}.staffId`}
                        render={({ field }) => (
                          <Combobox
                            options={staffOptionsForStep(selectedServiceId)}
                            value={field.value}
                            onValueChange={field.onChange}
                            placeholder="Uzman seçiniz..."
                            searchPlaceholder="Uzman ara..."
                            disabled={Boolean(restrictToStaffId)}
                          />
                        )}
                      />

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:text-destructive justify-self-end"
                        disabled={existingArray.fields.length === 1}
                        onClick={() => existingArray.remove(idx)}
                        aria-label="Adımı sil"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
                {existingForm.formState.errors.steps ? (
                  <p className="text-xs text-destructive">
                    Lütfen her adım için hizmet ve uzman seçin.
                  </p>
                ) : null}
              </div>

              {renderPreview(existingPreview)}

              {callScenarios.length > 0 ? (
                <div className="space-y-1.5">
                  <Label>Arama Senaryosu</Label>
                  <Controller
                    control={existingForm.control}
                    name="callScenarioId"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? "default"}
                        onValueChange={(v) => field.onChange(v === "default" ? null : v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Varsayılan senaryo" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="default">Varsayılan senaryo</SelectItem>
                          {callScenarios.map((sc) => (
                            <SelectItem key={sc.id} value={sc.id}>
                              {sc.name}
                              {sc.isDefault ? " (Varsayılan)" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="ex-notes">Not (Opsiyonel)</Label>
                <Textarea
                  id="ex-notes"
                  rows={2}
                  placeholder="Müşteri talebi veya operasyonel not..."
                  {...existingForm.register("notes")}
                />
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (existingPreview !== null && !existingPreview.ok) ||
                    existingHours?.open === false
                  }
                >
                  {isSubmitting ? "Kaydediliyor..." : `${appointmentLabel} Oluştur`}
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>

          {/* New Customer + Appointment Tab */}
          <TabsContent value="new" className="mt-4">
            <form
              onSubmit={newForm.handleSubmit(onNewSubmit)}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="new-name">Ad Soyad</Label>
                  <Input
                    id="new-name"
                    placeholder="Örn. Ayşe Yılmaz"
                    {...newForm.register("fullName")}
                  />
                  {newForm.formState.errors.fullName ? (
                    <p className="text-xs text-destructive">
                      {newForm.formState.errors.fullName.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-phone">Telefon</Label>
                  <Input
                    id="new-phone"
                    placeholder="0532 123 45 67"
                    {...newForm.register("phone")}
                  />
                  {newForm.formState.errors.phone ? (
                    <p className="text-xs text-destructive">
                      {newForm.formState.errors.phone.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-email">E-posta (Opsiyonel)</Label>
                <Input
                  id="new-email"
                  type="email"
                  placeholder="ayse@ornek.com"
                  {...newForm.register("email")}
                />
                {newForm.formState.errors.email ? (
                  <p className="text-xs text-destructive">
                    {newForm.formState.errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="new-date">Tarih</Label>
                  <Input
                    id="new-date"
                    type="date"
                    min={today}
                    {...newForm.register("date")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-time">Başlangıç Saati</Label>
                  <Input
                    id="new-time"
                    type="time"
                    {...newForm.register("startTime")}
                  />
                </div>
              </div>

              {newHours ? (
                <p
                  className={
                    newHours.open
                      ? "flex items-center gap-1.5 text-xs text-muted-foreground"
                      : "flex items-center gap-1.5 text-xs text-destructive"
                  }
                >
                  <Clock className="h-3.5 w-3.5" />
                  {newHours.text}
                </p>
              ) : null}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label>Hizmetler ve Uzmanlar</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      newArray.append({ serviceId: "", staffId: defaultStaffId })
                    }
                    disabled={newArray.fields.length >= 10}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Adım Ekle
                  </Button>
                </div>

                {newArray.fields.map((fieldItem, idx) => {
                  const selectedServiceId = newSteps[idx]?.serviceId ?? "";
                  return (
                    <div
                      key={fieldItem.id}
                      className="grid grid-cols-1 gap-2 rounded-lg border bg-card p-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-center"
                    >
                      <Controller
                        control={newForm.control}
                        name={`steps.${idx}.serviceId`}
                        render={({ field }) => (
                          <Combobox
                            options={serviceOptions}
                            value={field.value}
                            onValueChange={(val) => {
                              field.onChange(val);
                              const allowed = staffOptionsForStep(val);
                              const currentStaff = newForm.getValues(
                                `steps.${idx}.staffId`
                              );
                              if (
                                allowed.length === 1 &&
                                currentStaff !== allowed[0].value
                              ) {
                                newForm.setValue(
                                  `steps.${idx}.staffId`,
                                  allowed[0].value
                                );
                              } else if (
                                currentStaff &&
                                !allowed.some((a) => a.value === currentStaff)
                              ) {
                                newForm.setValue(`steps.${idx}.staffId`, "");
                              }
                            }}
                            placeholder="Hizmet seçiniz..."
                            searchPlaceholder="Hizmet ara..."
                          />
                        )}
                      />

                      <Controller
                        control={newForm.control}
                        name={`steps.${idx}.staffId`}
                        render={({ field }) => (
                          <Combobox
                            options={staffOptionsForStep(selectedServiceId)}
                            value={field.value}
                            onValueChange={field.onChange}
                            placeholder="Uzman seçiniz..."
                            searchPlaceholder="Uzman ara..."
                            disabled={Boolean(restrictToStaffId)}
                          />
                        )}
                      />

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:text-destructive justify-self-end"
                        disabled={newArray.fields.length === 1}
                        onClick={() => newArray.remove(idx)}
                        aria-label="Adımı sil"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
                {newForm.formState.errors.steps ? (
                  <p className="text-xs text-destructive">
                    Lütfen her adım için hizmet ve uzman seçin.
                  </p>
                ) : null}
              </div>

              {renderPreview(newPreview)}

              {callScenarios.length > 0 ? (
                <div className="space-y-1.5">
                  <Label>Arama Senaryosu</Label>
                  <Controller
                    control={newForm.control}
                    name="callScenarioId"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? "default"}
                        onValueChange={(v) => field.onChange(v === "default" ? null : v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Varsayılan senaryo" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="default">Varsayılan senaryo</SelectItem>
                          {callScenarios.map((sc) => (
                            <SelectItem key={sc.id} value={sc.id}>
                              {sc.name}
                              {sc.isDefault ? " (Varsayılan)" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="new-notes">Not (Opsiyonel)</Label>
                <Textarea
                  id="new-notes"
                  rows={2}
                  placeholder="Müşteri talebi veya operasyonel not..."
                  {...newForm.register("notes")}
                />
              </div>

              <p className="text-[11px] text-muted-foreground">
                Saat doluysa veya çalışma saatleri dışındaysa müşteri kaydı
                oluşturulmaz (tek işlemde doğrulanır).
              </p>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (newPreview !== null && !newPreview.ok) ||
                    newHours?.open === false
                  }
                >
                  {isSubmitting
                    ? "Kaydediliyor..."
                    : `Müşteri Ekle ve ${appointmentLabel} Oluştur`}
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
