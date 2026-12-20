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
  Type,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useThemeConfig } from "@/components/theme-provider";
import {
  FONT_OPTIONS,
  FONT_SCALE_OPTIONS,
  PALETTE_OPTIONS,
  RADIUS_OPTIONS,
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
  { id: "light", label: "Açık Tema", description: "Ferah gündüz görünümü", icon: Sun },
  { id: "dark", label: "Koyu Tema", description: "Göz yormayan gece modu", icon: Moon },
  {
    id: "system",
    label: "Sistem",
    description: "Cihaz tercihinize uyar",
    icon: Monitor,
  },
];

export function ThemeStudioTab({
  canManageSettings,
  hasUserOverride: initialHasOverride,
}: ThemeStudioTabProps) {
  const { themeConfig, setThemeConfig, replaceThemeConfig } = useThemeConfig();
  const [hasOverride, setHasOverride] = React.useState(initialHasOverride);
  const [savingScope, setSavingScope] = React.useState<"tenant" | "user" | "reset" | null>(
    null
  );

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

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Palette className="h-5 w-5 text-primary" />
                Renk Paleti
              </CardTitle>
              <CardDescription>
                Seçimleriniz anında canlı olarak önizlenir. Kaydettiğinizde kalıcı
                olur.
              </CardDescription>
            </div>
            {hasOverride ? (
              <Badge variant="secondary">Kişisel tercih aktif</Badge>
            ) : (
              <Badge variant="outline">İşletme varsayılanı</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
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
                    "group relative flex flex-col gap-2 rounded-xl border p-4 text-left transition-all hover:border-primary/60",
                    active
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                      : "bg-card"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-6 w-6 rounded-full border shadow-xs"
                        style={{ backgroundColor: option.primarySwatch }}
                      />
                      <span
                        className="h-6 w-6 rounded-full border shadow-xs"
                        style={{ backgroundColor: option.accentSwatch }}
                      />
                    </div>
                    {active ? (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <p className="font-medium">{option.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {option.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Görünüm Modu</CardTitle>
            <CardDescription>
              Açık, koyu veya sistem tercihinize göre otomatik mod.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            {MODE_OPTIONS.map((m) => {
              const Icon = m.icon;
              const active = themeConfig.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setThemeConfig({ mode: m.id })}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-all hover:border-primary/60",
                    active
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                      : "bg-card"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-5 w-5",
                      active ? "text-primary" : "text-muted-foreground"
                    )}
                  />
                  <div>
                    <p className="text-sm font-medium">{m.label}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {m.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Köşe Yuvarlaklığı & Ölçek</CardTitle>
            <CardDescription>
              Kart keskinliğini ve yazı boyutunu ayarlayın.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Yazı Ölçeği</p>
              <div className="grid grid-cols-3 gap-2">
                {FONT_SCALE_OPTIONS.map((opt) => {
                  const active = themeConfig.fontScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setThemeConfig({ fontScale: opt.id as ThemeFontScale })
                      }
                      className={cn(
                        "min-h-11 rounded-lg border px-3 py-2 text-center transition-all hover:border-primary/60",
                        active
                          ? "border-primary bg-primary/5 font-medium text-primary"
                          : "bg-card"
                      )}
                    >
                      <span className="block text-sm">{opt.label}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {opt.value}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Köşe Yumuşaklığı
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
                        "flex min-h-11 flex-col items-center justify-center gap-1 border px-3 py-2 transition-all hover:border-primary/60",
                        active
                          ? "border-primary bg-primary/5 font-medium text-primary"
                          : "bg-card"
                      )}
                      style={{ borderRadius: opt.value }}
                    >
                      <span className="text-sm">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Type className="h-5 w-5 text-primary" />
            Yazı Tipi Ailesi
          </CardTitle>
          <CardDescription>
            Tüm panel tipografisi anında seçtiğiniz yazı tipine geçer.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {FONT_OPTIONS.map((font) => {
            const active = themeConfig.fontFamily === font.id;
            return (
              <button
                key={font.id}
                type="button"
                onClick={() =>
                  setThemeConfig({ fontFamily: font.id as ThemeFont })
                }
                className={cn(
                  "flex flex-col gap-1.5 rounded-xl border p-4 text-left transition-all hover:border-primary/60",
                  active
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "bg-card"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{font.label}</span>
                  {active ? (
                    <Badge variant="default" className="h-5 text-[10px]">
                      Aktif
                    </Badge>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">{font.sample}</p>
                <p className="pt-1 text-base font-medium tracking-tight">
                  Aa Bb Çç Ğğ İı Öö Şş Üü — 1.250 ₺
                </p>
              </button>
            );
          })}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {hasOverride ? (
            <Button
              type="button"
              variant="ghost"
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
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 sm:min-h-9"
            disabled={savingScope !== null}
            onClick={() => void handleSaveUser()}
          >
            {savingScope === "user" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <User className="mr-2 h-4 w-4" />
            )}
            Sadece Kendi Hesabıma Kaydet
          </Button>
          {canManageSettings ? (
            <Button
              type="button"
              className="min-h-11 sm:min-h-9"
              disabled={savingScope !== null}
              onClick={() => void handleSaveTenant()}
            >
              {savingScope === "tenant" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Building2 className="mr-2 h-4 w-4" />
              )}
              İşletme Varsayılanı Olarak Kaydet
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
