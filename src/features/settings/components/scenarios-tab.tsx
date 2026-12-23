"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PhoneCall,
  Plus,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/components/ui-kit/section-card";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import { cn } from "@/lib/utils";
import {
  ACTION_LABEL,
  CALL_STATUS_LABELS,
  DEFAULT_REPLY,
  DEFAULT_SCENARIO_BODY,
  fillMessage,
  formatTimeRangeTR,
  OUTCOME_LABELS,
  sayDate,
  sayWhen,
  validateScenario,
  VARIABLE_LABELS,
  VARIABLES,
  windowCapacity,
  type AppAction,
  type Call,
  type CallingHours,
  type KeyRule,
  type Plan,
  type Scenario,
  type Timing,
} from "@/lib/santral/scenario";

type ScenarioRow = Scenario & { isDefault: boolean; updatedAt: string };

type PreviewResponse = {
  validationErrors: Record<string, string>;
  previews: {
    groupId: string;
    customerName: string;
    date: string;
    time: string;
    plan: Plan;
    message: string;
  }[];
  capacityWarnings: {
    day: string;
    count: number;
    capacity: number;
    windowLabel: string;
  }[];
};

const ALL_ACTIONS = Object.keys(ACTION_LABEL) as AppAction[];
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function ScenariosTab() {
  const [loading, setLoading] = React.useState(true);
  const [scenarios, setScenarios] = React.useState<ScenarioRow[]>([]);
  const [firmName, setFirmName] = React.useState("İşletmeniz");
  const [callingHours, setCallingHours] = React.useState<CallingHours>({
    days: [1, 2, 3, 4, 5, 6],
    start: "09:00",
    end: "19:00",
  });
  const [callIntervalSeconds, setCallIntervalSeconds] = React.useState(300);
  const [agentNumber, setAgentNumber] = React.useState<string | null>(null);
  const [hasConnectedLine, setHasConnectedLine] = React.useState(false);

  const [selectedId, setSelectedId] = React.useState<string | "new" | null>(null);
  const [draft, setDraft] = React.useState<ScenarioRow | null>(null);
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [saving, setSaving] = React.useState(false);
  const [preview, setPreview] = React.useState<PreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = React.useState(false);

  // Test call modal state
  const [testOpen, setTestOpen] = React.useState(false);
  const [testPhone, setTestPhone] = React.useState("");
  const [testSubmitting, setTestSubmitting] = React.useState(false);
  const [testCall, setTestCall] = React.useState<Call | null>(null);

  const messageRef = React.useRef<HTMLTextAreaElement | null>(null);

  const fetchScenarios = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/santral/scenarios", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Senaryolar yüklenemedi.");
        return;
      }
      setScenarios(data.scenarios);
      setFirmName(data.firmName);
      setCallingHours(data.callingHours);
      setCallIntervalSeconds(data.callIntervalSeconds);
      setAgentNumber(data.agentNumber);
      setHasConnectedLine(Boolean(data.hasConnectedLine));

      if (data.scenarios.length > 0) {
        setSelectedId((prev) => {
          const exists = data.scenarios.find((s: ScenarioRow) => s.id === prev);
          const pick = exists ?? data.scenarios[0];
          setDraft(structuredClone(pick));
          return pick.id;
        });
      }
    } catch {
      toast.error("Senaryolar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => void fetchScenarios(), 0);
    return () => clearTimeout(timer);
  }, [fetchScenarios]);

  // Poll test call result every second
  React.useEffect(() => {
    if (!testCall) return;
    if (["completed", "canceled", "expired"].includes(testCall.status)) return;
    const timer = setInterval(() => {
      void fetch(`/api/santral/calls/${encodeURIComponent(testCall.id)}`, {
        cache: "no-store",
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.ok && data.call) setTestCall(data.call);
        })
        .catch(() => {});
    }, 1000);
    return () => clearInterval(timer);
  }, [testCall]);

  // Load server preview when entering step 3
  const loadPreview = React.useCallback(async (sc: ScenarioRow) => {
    setPreviewLoading(true);
    try {
      const res = await fetch("/api/santral/scenarios/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sc),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setPreview(data);
      }
    } catch {
      // silent
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (step === 3 && draft) {
      const timer = setTimeout(() => void loadPreview(draft), 250);
      return () => clearTimeout(timer);
    }
  }, [step, draft, loadPreview]);

  const selectScenario = (sc: ScenarioRow) => {
    setSelectedId(sc.id);
    setDraft(structuredClone(sc));
    setStep(1);
    setPreview(null);
  };

  const startNewScenario = () => {
    const fresh: ScenarioRow = {
      id: "new",
      name: "Yeni Senaryo",
      isDefault: false,
      updatedAt: new Date().toISOString(),
      ...structuredClone(DEFAULT_SCENARIO_BODY),
    };
    setSelectedId("new");
    setDraft(fresh);
    setStep(1);
    setPreview(null);
  };

  const insertVariable = (variable: string) => {
    if (!draft) return;
    const token = `{${variable}}`;
    const el = messageRef.current;
    if (!el) {
      setDraft({ ...draft, message: `${draft.message} ${token}`.trim() });
      return;
    }
    const start = el.selectionStart ?? draft.message.length;
    const end = el.selectionEnd ?? start;
    const next = draft.message.slice(0, start) + token + draft.message.slice(end);
    setDraft({ ...draft, message: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const updateKey = (digit: string, patch: Partial<KeyRule>) => {
    if (!draft) return;
    setDraft({
      ...draft,
      keys: {
        ...draft.keys,
        [digit]: { ...draft.keys[digit], ...patch },
      },
    });
  };

  const addKey = () => {
    if (!draft) return;
    const unused = DIGITS.find((d) => !(d in draft.keys));
    if (!unused) {
      toast.info("Tüm tuşlar (0–9) zaten eklenmiş.");
      return;
    }
    setDraft({
      ...draft,
      keys: {
        ...draft.keys,
        [unused]: { action: "note", label: "Not" },
      },
    });
  };

  const removeKey = (digit: string) => {
    if (!draft) return;
    const next = { ...draft.keys };
    delete next[digit];
    setDraft({ ...draft, keys: next });
  };

  const changeKeyDigit = (oldDigit: string, newDigit: string) => {
    if (!draft || oldDigit === newDigit || newDigit in draft.keys) return;
    const next: Record<string, KeyRule> = {};
    for (const [k, v] of Object.entries(draft.keys)) {
      next[k === oldDigit ? newDigit : k] = v;
    }
    setDraft({ ...draft, keys: next });
  };

  const setTimingMode = (mode: Timing["mode"]) => {
    if (!draft) return;
    if (mode === "days_before") {
      setDraft({
        ...draft,
        timing: { mode: "days_before", days: 1, window: { start: "10:00", end: "17:00" } },
      });
    } else if (mode === "same_day") {
      setDraft({
        ...draft,
        timing: {
          mode: "same_day",
          window: { start: "09:00", end: "11:00" },
          cutoff: "13:00",
          prev_window: { start: "16:00", end: "18:00" },
        },
      });
    } else {
      setDraft({ ...draft, timing: { mode: "hours_before", hours: 2 } });
    }
  };

  const validationErrors = React.useMemo(
    () => (draft ? validateScenario(draft, callingHours, agentNumber) : {}),
    [draft, callingHours, agentNumber]
  );

  const [sampleBaseNow] = React.useState(() => Date.now());
  const samplePreview = React.useMemo(() => {
    if (!draft) return { text: "" };
    const sampleDate = new Date(sampleBaseNow + 86_400_000);
    sampleDate.setUTCHours(11, 30, 0, 0);
    const { tarih, saat } = sayDate(sampleDate);
    return fillMessage(draft.message, {
      firma: firmName,
      ad: "Ayşe Yılmaz",
      tarih,
      saat,
      ne_zaman: sayWhen(sampleDate, sampleBaseNow),
    });
  }, [draft, firmName, sampleBaseNow]);

  const handleSave = async () => {
    if (!draft) return;
    if (Object.keys(validationErrors).length > 0) {
      toast.error(Object.values(validationErrors)[0]);
      return;
    }
    setSaving(true);
    try {
      const isNew = selectedId === "new";
      const url = isNew
        ? "/api/santral/scenarios"
        : `/api/santral/scenarios/${encodeURIComponent(draft.id)}`;
      const res = await fetch(url, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Senaryo kaydedilemedi.");
        return;
      }
      toast.success(
        `Senaryo kaydedildi. Gelecekteki ${data.replannedCount ?? 0} randevu yeni senaryoya göre planlandı.`
      );
      await fetchScenarios();
      if (data.scenario?.id) {
        setSelectedId(data.scenario.id);
        setDraft(structuredClone(data.scenario));
      }
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/santral/scenarios/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Senaryo silinemedi.");
        return;
      }
      toast.success("Senaryo silindi.");
      setSelectedId(null);
      await fetchScenarios();
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    }
  };

  const handleTestCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setTestSubmitting(true);
    setTestCall(null);
    try {
      const res = await fetch("/api/santral/scenarios/test-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testPhone.trim(), scenario: draft }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Deneme araması başlatılamadı.");
        return;
      }
      setTestCall(data.call);
      toast.success("Deneme araması başlatıldı. Randevular etkilenmez.");
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setTestSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Arama senaryoları yükleniyor...
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left list */}
      <div className="space-y-3 lg:col-span-4">
        <SectionCard
          title="Senaryolar"
          description="Her randevuda varsayılan veya seçili senaryo kullanılır."
          action={
            <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={startNewScenario}>
              <Plus className="h-3.5 w-3.5" />
              Yeni
            </Button>
          }
          bodyClassName="p-2"
        >
          <div className="space-y-1">
            {scenarios.map((sc) => {
              const active = selectedId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => selectScenario(sc)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                    active
                      ? "bg-primary/10 text-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{sc.name}</div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {Object.keys(sc.keys).length} tuş ·{" "}
                      {sc.timing.mode === "same_day"
                        ? "Aynı gün"
                        : sc.timing.mode === "days_before"
                          ? `${sc.timing.days} gün önce`
                          : `${sc.timing.hours} saat kala`}
                    </div>
                  </div>
                  {sc.isDefault ? (
                    <StatusBadge tone="info" className="shrink-0">
                      <Star className="mr-1 inline h-3 w-3" />
                      Varsayılan
                    </StatusBadge>
                  ) : null}
                </button>
              );
            })}
          </div>
        </SectionCard>
      </div>

      {/* Right 3-step editor */}
      <div className="space-y-4 lg:col-span-8">
        {draft ? (
          <SectionCard
            title={selectedId === "new" ? "Yeni Senaryo" : draft.name}
            description={`Firma arama saatleri: ${callingHours.start}–${callingHours.end}`}
            action={
              <div className="flex items-center gap-2">
                {!draft.isDefault && selectedId !== "new" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-destructive hover:text-destructive"
                    onClick={() => void handleDelete(draft.id)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Sil
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5"
                  onClick={() => {
                    setTestCall(null);
                    setTestOpen(true);
                  }}
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  Kendi Telefonumda Dene
                </Button>
              </div>
            }
          >
            <div className="space-y-6">
              {/* Name & Default */}
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="sc-name">Senaryo adı</Label>
                  <Input
                    id="sc-name"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                  {validationErrors.name ? (
                    <p className="text-xs text-destructive">{validationErrors.name}</p>
                  ) : null}
                </div>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant={draft.isDefault ? "secondary" : "outline"}
                    size="sm"
                    className="h-9 w-full gap-1.5"
                    onClick={() => setDraft({ ...draft, isDefault: true })}
                    disabled={draft.isDefault}
                  >
                    <Star className="h-3.5 w-3.5" />
                    {draft.isDefault ? "Varsayılan senaryo" : "Varsayılan yap"}
                  </Button>
                </div>
              </div>

              {/* 3-Step Switcher */}
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/30 p-1">
                {[
                  { num: 1 as const, label: "1. Okunacak Metin" },
                  { num: 2 as const, label: "2. Tuşlar" },
                  { num: 3 as const, label: "3. Zamanlama" },
                ].map((s) => (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setStep(s.num)}
                    className={cn(
                      "rounded-md px-3 py-2 text-xs font-medium transition-colors sm:text-sm",
                      step === s.num
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Step 1: Message */}
              {step === 1 ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="sc-message">Okunacak metin</Label>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {draft.message.length} / 520 karakter
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {VARIABLES.map((v) => (
                        <Button
                          key={v}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={() => insertVariable(v)}
                          title={VARIABLE_LABELS[v]}
                        >
                          <span className="font-mono">{`{${v}}`}</span>
                        </Button>
                      ))}
                    </div>
                    <Textarea
                      ref={messageRef}
                      id="sc-message"
                      rows={4}
                      value={draft.message}
                      onChange={(e) => setDraft({ ...draft, message: e.target.value })}
                    />
                    {validationErrors.message ? (
                      <p className="text-xs text-destructive">{validationErrors.message}</p>
                    ) : null}
                  </div>

                  <div className="rounded-lg border border-border/80 bg-muted/25 p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium text-foreground">
                      <span>Örnek önizleme</span>
                      {"text" in samplePreview ? (
                        <span className="text-muted-foreground tabular-nums">
                          {samplePreview.text.length} / 600 karakter
                        </span>
                      ) : null}
                    </div>
                    <p
                      className={cn(
                        "text-sm leading-relaxed",
                        "error" in samplePreview
                          ? "text-destructive"
                          : "text-muted-foreground"
                      )}
                    >
                      {"text" in samplePreview ? samplePreview.text : samplePreview.error}
                    </p>
                  </div>

                  <Alert>
                    <AlertDescription className="space-y-1 text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">Metin kuralları</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        <li>Metin ilk 80 karakterde <code>{`{firma}`}</code> ile başlamalıdır.</li>
                        <li>Reklam, indirim veya ürün teklifi eklemeyin (tanıtım izni gerektirir).</li>
                        <li>Sağlık detayı, borç tutarı, kimlik veya kart numarası okumayın.</li>
                        <li>30 saniyeyi (~70 kelime) geçmeyen kısa ve net bir metin kullanın.</li>
                      </ul>
                    </AlertDescription>
                  </Alert>
                </div>
              ) : null}

              {/* Step 2: Keys */}
              {step === 2 ? (
                <div className="space-y-4">
                  <div className="space-y-3">
                    {Object.entries(draft.keys)
                      .sort(([a], [b]) => Number(a) - Number(b))
                      .map(([digit, rule]) => (
                        <div
                          key={digit}
                          className="grid gap-3 rounded-lg border border-border/80 bg-muted/15 p-3 sm:grid-cols-12"
                        >
                          <div className="space-y-1 sm:col-span-2">
                            <Label className="text-xs">Tuş</Label>
                            <Select
                              value={digit}
                              onValueChange={(v) => changeKeyDigit(digit, v)}
                            >
                              <SelectTrigger className="h-9">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {DIGITS.map((d) => (
                                  <SelectItem
                                    key={d}
                                    value={d}
                                    disabled={d !== digit && d in draft.keys}
                                  >
                                    {d}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1 sm:col-span-4">
                            <Label className="text-xs">Görev</Label>
                            <Select
                              value={rule.action}
                              onValueChange={(v) =>
                                updateKey(digit, { action: v as AppAction })
                              }
                            >
                              <SelectTrigger className="h-9">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ALL_ACTIONS.map((a) => (
                                  <SelectItem key={a} value={a}>
                                    {ACTION_LABEL[a]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1 sm:col-span-5">
                            <Label className="text-xs">Raporda görünecek ad</Label>
                            <Input
                              className="h-9"
                              value={rule.label}
                              placeholder="Örn: Gelecek"
                              disabled={rule.action === "repeat"}
                              onChange={(e) =>
                                updateKey(digit, { label: e.target.value })
                              }
                            />
                          </div>

                          <div className="flex items-end justify-end sm:col-span-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-muted-foreground hover:text-destructive"
                              onClick={() => removeKey(digit)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>

                          {rule.action === "transfer" ? (
                            <div className="space-y-1 sm:col-span-6">
                              <Label className="text-xs">
                                Bağlanacak numara (boşsa temsilci numarası)
                              </Label>
                              <Input
                                className="h-9"
                                placeholder="0532 000 00 10"
                                value={rule.to ?? ""}
                                onChange={(e) => updateKey(digit, { to: e.target.value })}
                              />
                            </div>
                          ) : rule.action !== "repeat" ? (
                            <div className="space-y-1 sm:col-span-12">
                              <Label className="text-xs">
                                Tuşa basınca okunacak cevap (boş bırakılabilir)
                              </Label>
                              <Input
                                className="h-9"
                                placeholder={DEFAULT_REPLY[rule.action] ?? ""}
                                value={rule.reply ?? ""}
                                onChange={(e) =>
                                  updateKey(digit, { reply: e.target.value })
                                }
                              />
                            </div>
                          ) : null}

                          {validationErrors[`keys.${digit}`] ? (
                            <p className="text-xs text-destructive sm:col-span-12">
                              {validationErrors[`keys.${digit}`]}
                            </p>
                          ) : null}
                        </div>
                      ))}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={addKey}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tuş Ekle
                    </Button>
                  </div>

                  <div className="grid gap-4 border-t border-border/60 pt-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Açıp tuşa basmazsa</Label>
                      <Select
                        value={draft.on_no_key}
                        onValueChange={(v) =>
                          setDraft({ ...draft, on_no_key: v as "none" | "callback" })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Hiçbir şey yapma</SelectItem>
                          <SelectItem value="callback">Geri aranacaklara ekle</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Ulaşılamazsa (açmadı / meşgul / zamanı geçti)</Label>
                      <Select
                        value={draft.on_unreachable}
                        onValueChange={(v) =>
                          setDraft({
                            ...draft,
                            on_unreachable: v as "none" | "callback",
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="callback">Geri aranacaklara ekle</SelectItem>
                          <SelectItem value="none">Hiçbir şey yapma</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Step 3: Timing */}
              {step === 3 ? (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <Label>Ne zaman aranacak?</Label>
                    <Select
                      value={draft.timing.mode}
                      onValueChange={(v) => setTimingMode(v as Timing["mode"])}
                    >
                      <SelectTrigger className="max-w-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="same_day">Aynı gün, saat aralığında</SelectItem>
                        <SelectItem value="days_before">Belirli gün önce, saat aralığında</SelectItem>
                        <SelectItem value="hours_before">Randevuya belirli saat kala</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {draft.timing.mode === "days_before" ? (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label>Kaç gün önce (1–30)</Label>
                        <Input
                          type="number"
                          min={1}
                          max={30}
                          value={draft.timing.days}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              timing: {
                                ...draft.timing,
                                mode: "days_before",
                                days: Math.max(1, Number(e.target.value) || 1),
                                window:
                                  draft.timing.mode === "days_before"
                                    ? draft.timing.window
                                    : { start: "10:00", end: "17:00" },
                              },
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Başlangıç</Label>
                        <Input
                          type="time"
                          value={draft.timing.window.start}
                          onChange={(e) =>
                            draft.timing.mode === "days_before" &&
                            setDraft({
                              ...draft,
                              timing: {
                                ...draft.timing,
                                window: { ...draft.timing.window, start: e.target.value },
                              },
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Bitiş</Label>
                        <Input
                          type="time"
                          value={draft.timing.window.end}
                          onChange={(e) =>
                            draft.timing.mode === "days_before" &&
                            setDraft({
                              ...draft,
                              timing: {
                                ...draft.timing,
                                window: { ...draft.timing.window, end: e.target.value },
                              },
                            })
                          }
                        />
                      </div>
                      <p className="text-xs text-muted-foreground sm:col-span-3">
                        Bu aralıkta en çok{" "}
                        <strong>
                          {windowCapacity(
                            draft.timing.window,
                            callingHours,
                            callIntervalSeconds
                          )}
                        </strong>{" "}
                        kişi aranabilir.
                      </p>
                    </div>
                  ) : null}

                  {draft.timing.mode === "same_day" ? (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                      <div className="space-y-1.5">
                        <Label>Aynı gün başlangıç</Label>
                        <Input
                          type="time"
                          value={draft.timing.window.start}
                          onChange={(e) =>
                            draft.timing.mode === "same_day" &&
                            setDraft({
                              ...draft,
                              timing: {
                                ...draft.timing,
                                window: { ...draft.timing.window, start: e.target.value },
                              },
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Aynı gün bitiş</Label>
                        <Input
                          type="time"
                          value={draft.timing.window.end}
                          onChange={(e) =>
                            draft.timing.mode === "same_day" &&
                            setDraft({
                              ...draft,
                              timing: {
                                ...draft.timing,
                                window: { ...draft.timing.window, end: e.target.value },
                              },
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Öğle sınırı</Label>
                        <Input
                          type="time"
                          value={draft.timing.cutoff}
                          onChange={(e) =>
                            draft.timing.mode === "same_day" &&
                            setDraft({
                              ...draft,
                              timing: { ...draft.timing, cutoff: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Önceki gün baş.</Label>
                        <Input
                          type="time"
                          value={draft.timing.prev_window.start}
                          onChange={(e) =>
                            draft.timing.mode === "same_day" &&
                            setDraft({
                              ...draft,
                              timing: {
                                ...draft.timing,
                                prev_window: {
                                  ...draft.timing.prev_window,
                                  start: e.target.value,
                                },
                              },
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Önceki gün bitiş</Label>
                        <Input
                          type="time"
                          value={draft.timing.prev_window.end}
                          onChange={(e) =>
                            draft.timing.mode === "same_day" &&
                            setDraft({
                              ...draft,
                              timing: {
                                ...draft.timing,
                                prev_window: {
                                  ...draft.timing.prev_window,
                                  end: e.target.value,
                                },
                              },
                            })
                          }
                        />
                      </div>
                    </div>
                  ) : null}

                  {draft.timing.mode === "hours_before" ? (
                    <div className="max-w-xs space-y-1.5">
                      <Label>Randevudan kaç saat önce (1–72)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={72}
                        value={draft.timing.hours}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            timing: {
                              mode: "hours_before",
                              hours: Math.max(1, Number(e.target.value) || 2),
                            },
                          })
                        }
                      />
                    </div>
                  ) : null}

                  {Object.entries(validationErrors)
                    .filter(([k]) => k.startsWith("timing") || k === "min_lead_minutes")
                    .map(([k, msg]) => (
                      <p key={k} className="text-xs text-destructive">
                        {msg}
                      </p>
                    ))}

                  <div className="grid gap-4 border-t border-border/60 pt-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Randevuya en az kaç dk kala arama biter</Label>
                      <Input
                        type="number"
                        min={0}
                        max={1440}
                        value={draft.min_lead_minutes}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            min_lead_minutes: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Aranacak zaman geçtiyse</Label>
                      <Select
                        value={draft.late}
                        onValueChange={(v) =>
                          setDraft({ ...draft, late: v as "asap" | "skip" })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="asap">İlk fırsatta ara</SelectItem>
                          <SelectItem value="skip">Hiç arama</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Capacity warnings */}
                  {preview?.capacityWarnings.length ? (
                    <Alert>
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <AlertTitle>Sığma uyarısı</AlertTitle>
                      <AlertDescription className="space-y-1 text-xs">
                        {preview.capacityWarnings.map((w) => (
                          <p key={w.day}>
                            {w.day} tarihinde <strong>{w.count}</strong> randevu var,{" "}
                            {w.windowLabel} arasında en çok <strong>{w.capacity}</strong>{" "}
                            kişi aranabilir. Aralığı uzatın ya da arama hızını artırın.
                          </p>
                        ))}
                      </AlertDescription>
                    </Alert>
                  ) : null}

                  {/* Next 5 upcoming appointment preview */}
                  <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-foreground">
                        Gelecekteki ilk 5 randevu önizlemesi
                      </span>
                      {previewLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                      ) : null}
                    </div>
                    {preview && preview.previews.length > 0 ? (
                      <div className="divide-y divide-border/60">
                        {preview.previews.map((p) => (
                          <div key={p.groupId} className="py-2 text-xs space-y-0.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-foreground">
                                {p.customerName} — {p.date} {p.time}
                              </span>
                              <span className="text-muted-foreground">
                                {p.plan.ok
                                  ? formatTimeRangeTR(
                                      p.plan.scheduled_at,
                                      p.plan.expires_at
                                    )
                                  : `Aranmayacak: ${p.plan.reason}`}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Önizlenecek gelecekte bekleyen randevu bulunamadı.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Footer save */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
                <div className="text-xs text-destructive">
                  {Object.keys(validationErrors).length > 0
                    ? Object.values(validationErrors)[0]
                    : null}
                </div>
                <div className="flex items-center gap-2">
                  {step > 1 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setStep((prev) => (prev - 1) as 1 | 2 | 3)}
                    >
                      Geri
                    </Button>
                  ) : null}
                  {step < 3 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setStep((prev) => (prev + 1) as 1 | 2 | 3)}
                    >
                      İleri
                    </Button>
                  ) : null}
                  <Button
                    disabled={saving || Object.keys(validationErrors).length > 0}
                    onClick={() => void handleSave()}
                    className="gap-2"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Senaryoyu Kaydet
                  </Button>
                </div>
              </div>
            </div>
          </SectionCard>
        ) : null}
      </div>

      {/* Scenario test call modal */}
      <Dialog open={testOpen} onOpenChange={setTestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kendi Telefonumda Dene</DialogTitle>
            <DialogDescription>
              Senaryo kaydedilmeden örnek bir randevuyla doldurulup numaranızı arar.
              Hiçbir randevu kaydı değişmez. Günde en çok 5 deneme yapılabilir.
            </DialogDescription>
          </DialogHeader>
          {!hasConnectedLine ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Deneme araması için önce Ayarlar &gt; Telefon Numarası sekmesinden bağlı bir numara ekleyin.
              </AlertDescription>
            </Alert>
          ) : null}
          <form onSubmit={handleTestCall} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sc-test-phone">Telefon numaranız</Label>
              <Input
                id="sc-test-phone"
                required
                placeholder="0532 111 22 33"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
              />
            </div>

            {testCall ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    Durum: {CALL_STATUS_LABELS[testCall.status] ?? testCall.status}
                  </span>
                  {["completed", "canceled", "expired"].includes(testCall.status) ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                </div>
                {testCall.outcome ? (
                  <p className="text-xs text-muted-foreground">
                    Sonuç: {OUTCOME_LABELS[testCall.outcome] ?? testCall.outcome}
                    {testCall.pressed_key
                      ? ` · Tuş: ${testCall.pressed_key}${testCall.pressed_label ? ` (${testCall.pressed_label})` : ""}`
                      : ""}
                  </p>
                ) : null}
                {testCall.failure ? (
                  <p className="text-xs text-destructive">{testCall.failure.message}</p>
                ) : null}
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTestOpen(false)}>
                Kapat
              </Button>
              <Button type="submit" disabled={testSubmitting || !hasConnectedLine}>
                {testSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Şimdi Dene
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
