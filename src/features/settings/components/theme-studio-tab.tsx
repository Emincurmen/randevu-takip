"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Building2,
  Check,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  TrendingUp,
  Type,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useThemeConfig } from "@/components/theme-provider";
import { SectionCard } from "@/components/ui-kit/section-card";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import {
  FONT_OPTIONS,
  FONT_SCALE_OPTIONS,
  PALETTE_OPTIONS,
  RADIUS_OPTIONS,
  type PalettePreviewTokens,
  type ThemeConfig,
  type ThemeFont,
  type ThemeFontScale,
  type ThemeMode,
  type ThemePalette,
  type ThemeRadius,
} from "@/lib/theme";
import {
  resetUserThemeOverrideAction,
  saveTenantThemeAction,
  saveUserThemeOverrideAction,
} from "@/lib/actions/settings";
import { cn } from "@/lib/utils";

interface ThemeStudioTabProps {
  canManageSettings: boolean;
  hasUserOverride: boolean;
}

const MODE_OPTIONS: Array<{
  id: ThemeMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "light", label: "Açık", description: "Ferah gündüz yüzeyi", icon: Sun },
  { id: "dark", label: "Koyu", description: "Özel koyu palet yüzeyi", icon: Moon },
  { id: "system", label: "Sistem", description: "Cihaz tercihine uyar", icon: Monitor },
];

function MiniWorkspacePreview({
  tokens,
  label,
}: {
  tokens: PalettePreviewTokens;
  label: string;
}) {
  return (
    <div
      className="relative flex h-16 flex-1 overflow-hidden p-1.5"
      style={{ backgroundColor: tokens.bg }}
    >
      {/* Mini sidebar */}
      <div
        className="flex w-5 shrink-0 flex-col gap-1 rounded-[4px] p-1"
        style={{
          backgroundColor: tokens.sidebar,
          border: `1px solid ${tokens.border}`,
        }}
      >
        <div
          className="h-1.5 w-full rounded-[2px]"
          style={{ backgroundColor: tokens.primary }}
        />
        <div
          className="h-1 w-full rounded-[1px] opacity-30"
          style={{ backgroundColor: tokens.text }}
        />
        <div
          className="h-1 w-2/3 rounded-[1px] opacity-20"
          style={{ backgroundColor: tokens.text }}
        />
      </div>

      {/* Mini main content */}
      <div className="ml-1.5 flex min-w-0 flex-1 flex-col gap-1">
        <div
          className="flex flex-1 flex-col justify-between rounded-[4px] p-1.5"
          style={{
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.border}`,
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <div
              className="h-1.5 w-8 rounded-[2px]"
              style={{ backgroundColor: tokens.text, opacity: 0.75 }}
            />
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: tokens.accent }}
            />
          </div>
          <div className="flex items-center gap-1">
            <div
              className="h-2.5 flex-1 rounded-[2px]"
              style={{ backgroundColor: tokens.primary }}
            />
            <div
              className="h-2.5 w-4 rounded-[2px]"
              style={{
                backgroundColor: tokens.accent,
                opacity: 0.85,
              }}
            />
          </div>
        </div>
        <span
          className="text-[9px] font-medium leading-none tracking-wide uppercase opacity-65"
          style={{ color: tokens.text }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

export function ThemeStudioTab({
  canManageSettings,
  hasUserOverride: initialHasOverride,
}: ThemeStudioTabProps) {
  const { themeConfig, setThemeConfig, replaceThemeConfig } = useThemeConfig();
  const [hasOverride, setHasOverride] = React.useState(initialHasOverride);
  const [savingScope, setSavingScope] = React.useState<
    "tenant" | "user" | "reset" | null
  >(null);

  const handleSaveTenant = async () => {
    setSavingScope("tenant");
    try {
      const res = await saveTenantThemeAction(themeConfig);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Tema tüm işletme için varsayılan olarak kaydedildi.");
    } finally {
      setSavingScope(null);
    }
  };

  const handleSaveUser = async () => {
    setSavingScope("user");
    try {
      const res = await saveUserThemeOverrideAction(themeConfig);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setHasOverride(true);
      toast.success("Kişisel tema tercihiniz kaydedildi.");
    } finally {
      setSavingScope(null);
    }
  };

  const handleResetUser = async () => {
    setSavingScope("reset");
    try {
      const res = await resetUserThemeOverrideAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      replaceThemeConfig(res.data.themeConfig as ThemeConfig);
      setHasOverride(false);
      toast.success("İşletme varsayılan temasına dönüldü.");
    } finally {
      setSavingScope(null);
    }
  };

  const activePalette =
    PALETTE_OPTIONS.find((p) => p.id === themeConfig.palette) ??
    PALETTE_OPTIONS[0];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left: Controls */}
        <div className="space-y-6 xl:col-span-8">
          <SectionCard
            title="Renk Paleti"
            description="Her paletin kendine özel tasarlanmış açık ve koyu mod yüzey tonları bulunur. Seçimleriniz anında önizlenir."
            icon={Palette}
            action={
              <StatusBadge tone={hasOverride ? "info" : "neutral"}>
                {hasOverride ? "Kişisel tercih aktif" : "İşletme varsayılanı"}
              </StatusBadge>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {PALETTE_OPTIONS.map((option) => {
                const active = themeConfig.palette === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() =>
                      setThemeConfig({ palette: option.id as ThemePalette })
                    }
                    className={cn(
                      "group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-primary bg-accent/25 ring-2 ring-primary/20"
                        : "border-border bg-card hover:border-foreground/25"
                    )}
                  >
                    {/* Split Light / Dark Mini Dashboard Preview */}
                    <div className="flex w-full divide-x divide-border/80 border-b border-border/70">
                      <MiniWorkspacePreview
                        tokens={option.lightPreview}
                        label="Açık"
                      />
                      <MiniWorkspacePreview
                        tokens={option.darkPreview}
                        label="Koyu"
                      />
                    </div>

                    <div className="flex items-start justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold leading-tight text-foreground">
                          {option.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {option.tagline}
                        </p>
                      </div>
                      {active ? (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-3 w-3" />
                        </span>
                      ) : (
                        <span className="flex h-5 shrink-0 items-center gap-1 pt-0.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/15"
                            style={{ backgroundColor: option.lightPreview.primary }}
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/15"
                            style={{ backgroundColor: option.darkPreview.primary }}
                          />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </SectionCard>

          <div className="grid gap-6 md:grid-cols-2">
            <SectionCard
              title="Görünüm Modu"
              description="Seçtiğiniz paletin açık veya koyu mod yüzeyine anında geçin."
            >
              <div className="grid grid-cols-3 gap-2">
                {MODE_OPTIONS.map((m) => {
                  const Icon = m.icon;
                  const active = themeConfig.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setThemeConfig({ mode: m.id })}
                      className={cn(
                        "flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "border-primary bg-accent/30 text-foreground ring-2 ring-primary/15"
                          : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4",
                          active ? "text-primary" : "text-muted-foreground"
                        )}
                      />
                      <div>
                        <p className="text-xs font-semibold text-foreground">
                          {m.label}
                        </p>
                        <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                          {m.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </SectionCard>

            <SectionCard
              title="Ölçek & Köşe Yumuşaklığı"
              description="Panel yazı boyutunu ve bileşen köşe yarıçapını belirleyin."
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Yazı Ölçeği
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {FONT_SCALE_OPTIONS.map((opt) => {
                      const active = themeConfig.fontScale === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setThemeConfig({
                              fontScale: opt.id as ThemeFontScale,
                            })
                          }
                          className={cn(
                            "rounded-lg border px-2.5 py-2 text-center transition-all",
                            active
                              ? "border-primary bg-accent/30 font-medium text-foreground ring-1 ring-primary/20"
                              : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                          )}
                        >
                          <span className="block text-xs font-medium">
                            {opt.label}
                          </span>
                          <span className="block text-[10px] tabular-nums text-muted-foreground">
                            {opt.value}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Köşe Yarıçapı
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {RADIUS_OPTIONS.map((opt) => {
                      const active = themeConfig.radius === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setThemeConfig({ radius: opt.id as ThemeRadius })
                          }
                          className={cn(
                            "flex items-center justify-center border px-2.5 py-2.5 text-xs font-medium transition-all",
                            active
                              ? "border-primary bg-accent/30 text-foreground ring-1 ring-primary/20"
                              : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                          )}
                          style={{ borderRadius: opt.value }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </SectionCard>
          </div>

          <SectionCard
            title="Yazı Tipi Ailesi"
            description="Tüm başlıklar, tablolar ve rakamlar seçili fonta anında uyum sağlar."
            icon={Type}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {FONT_OPTIONS.map((font) => {
                const active = themeConfig.fontFamily === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() =>
                      setThemeConfig({ fontFamily: font.id as ThemeFont })
                    }
                    style={{ fontFamily: font.cssVar }}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-xl border p-4 text-left transition-all",
                      active
                        ? "border-primary bg-accent/25 ring-2 ring-primary/15"
                        : "border-border bg-card hover:border-foreground/25"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {font.label}
                      </span>
                      {active ? (
                        <StatusBadge tone="info" dot={false}>
                          Aktif
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">{font.sample}</p>
                    <p className="pt-1 text-base font-medium tracking-tight text-foreground tabular-nums">
                      Aa Bb Çç Ğğ İı Şş Üü — 12.450 ₺
                    </p>
                  </button>
                );
              })}
            </div>
          </SectionCard>
        </div>

        {/* Right: Sticky Live Interactive Preview */}
        <div className="xl:col-span-4">
          <div className="xl:sticky xl:top-20">
            <SectionCard
              title="Canlı Önizleme"
              description={`${activePalette.label} · ${activePalette.tagline}`}
              bodyClassName="space-y-4 bg-muted/30"
            >
              {/* Sample KPI Card */}
              <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Haftalık Kazanç
                  </span>
                  <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
                <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                  48.250 ₺
                </p>
                <div className="flex items-center gap-2">
                  <StatusBadge tone="success">+%14,2</StatusBadge>
                  <span className="text-[11px] text-muted-foreground">
                    Geçen haftaya göre
                  </span>
                </div>
              </div>

              {/* Sample Badges */}
              <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Durum Rozetleri
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge tone="success">Onaylandı</StatusBadge>
                  <StatusBadge tone="warning">Bekliyor</StatusBadge>
                  <StatusBadge tone="info">WA Gönderildi</StatusBadge>
                  <StatusBadge tone="danger">İptal</StatusBadge>
                  <StatusBadge tone="neutral">Arşiv</StatusBadge>
                </div>
              </div>

              {/* Sample Form + Buttons */}
              <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Hızlı Arama & Form
                  </p>
                  <Input
                    readOnly
                    value="Ayşe Demir — 14:30"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm">
                    Birincil İşlem
                  </Button>
                  <Button type="button" variant="outline" size="sm">
                    İkincil
                  </Button>
                  <Button type="button" variant="secondary" size="sm">
                    Yumuşak
                  </Button>
                </div>
              </div>

              {/* Mini Chart Bar Swatch */}
              <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Grafik Renk Skalası
                </p>
                <div className="flex items-end gap-2 h-14">
                  <div className="h-[55%] flex-1 rounded-t-sm bg-chart-1" />
                  <div className="h-[80%] flex-1 rounded-t-sm bg-chart-2" />
                  <div className="h-[45%] flex-1 rounded-t-sm bg-chart-3" />
                  <div className="h-[95%] flex-1 rounded-t-sm bg-chart-4" />
                  <div className="h-[65%] flex-1 rounded-t-sm bg-chart-5" />
                </div>
              </div>
            </SectionCard>
          </div>
        </div>
      </div>

      {/* Action Footer Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {hasOverride ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={savingScope !== null}
              onClick={() => void handleResetUser()}
            >
              {savingScope === "reset" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-2 h-4 w-4" />
              )}
              İşletme Varsayılanına Dön
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">
              Değişiklikleri kalıcı yapmak için kaydedin.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="outline"
            disabled={savingScope !== null}
            onClick={() => void handleSaveUser()}
          >
            {savingScope === "user" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <User className="mr-2 h-4 w-4" />
            )}
            Kendi Hesabıma Kaydet
          </Button>
          {canManageSettings ? (
            <Button
              type="button"
              disabled={savingScope !== null}
              onClick={() => void handleSaveTenant()}
            >
              {savingScope === "tenant" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Building2 className="mr-2 h-4 w-4" />
              )}
              İşletme Varsayılanı Yap
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
