"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  Clock,
  Globe,
  MessageSquare,
  Palette,
  PhoneCall,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GeneralTab } from "./general-tab";
import { HoursEngineTab } from "./hours-engine-tab";
import { ThemeStudioTab } from "./theme-studio-tab";
import { WhatsappTab } from "./whatsapp-tab";
import { CallsTab } from "./calls-tab";
import { BookingTab } from "./booking-tab";
import type {
  CallIntegrationData,
  SettingsEngineData,
  SettingsLicenses,
  SettingsTenantData,
} from "../types";

type SettingsTabKey =
  | "general"
  | "hours"
  | "theme"
  | "whatsapp"
  | "calls"
  | "booking";

interface SettingsClientProps {
  canManageSettings: boolean;
  hasUserThemeOverride: boolean;
  tenant: SettingsTenantData | null;
  settings: SettingsEngineData | null;
  callIntegration: CallIntegrationData | null;
  licenses: SettingsLicenses;
  fallbackTenantName: string;
}

const VALID_TABS = new Set<SettingsTabKey>([
  "general",
  "hours",
  "theme",
  "whatsapp",
  "calls",
  "booking",
]);

export function SettingsClient({
  canManageSettings,
  hasUserThemeOverride,
  tenant,
  settings,
  callIntegration,
  licenses,
  fallbackTenantName,
}: SettingsClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("tab") as SettingsTabKey | null;

  const defaultTab: SettingsTabKey = canManageSettings
    ? initialParam && VALID_TABS.has(initialParam)
      ? initialParam
      : "general"
    : "theme";

  const [activeTab, setActiveTab] = React.useState<SettingsTabKey>(defaultTab);
  const [liveTenantName, setLiveTenantName] = React.useState(
    tenant?.name ?? fallbackTenantName
  );

  const handleTabChange = (next: string) => {
    const tab = next as SettingsTabKey;
    if (!canManageSettings && tab !== "theme") return;
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`/settings?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ayarlar</h1>
        <p className="text-sm text-muted-foreground">
          {canManageSettings
            ? "İşletme profili, çalışma saatleri, tema stüdyosu ve entegrasyon ayarlarını yönetin."
            : "Kişisel görünüm ve tema tercihlerinizi özelleştirin."}
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className="inline-flex h-auto min-w-max flex-nowrap gap-1 p-1">
            {canManageSettings ? (
              <>
                <TabsTrigger value="general" className="min-h-9 gap-2 px-3">
                  <Building2 className="h-4 w-4" />
                  Genel & Sektör
                </TabsTrigger>
                <TabsTrigger value="hours" className="min-h-9 gap-2 px-3">
                  <Clock className="h-4 w-4" />
                  Çalışma Saatleri & Motor
                </TabsTrigger>
              </>
            ) : null}
            <TabsTrigger value="theme" className="min-h-9 gap-2 px-3">
              <Palette className="h-4 w-4" />
              Görünüm & Tema
            </TabsTrigger>
            {canManageSettings ? (
              <>
                <TabsTrigger value="whatsapp" className="min-h-9 gap-2 px-3">
                  <MessageSquare className="h-4 w-4" />
                  WhatsApp Şablonları
                </TabsTrigger>
                <TabsTrigger value="calls" className="min-h-9 gap-2 px-3">
                  <PhoneCall className="h-4 w-4" />
                  Santral / NetGSM
                </TabsTrigger>
                <TabsTrigger value="booking" className="min-h-9 gap-2 px-3">
                  <Globe className="h-4 w-4" />
                  Online Randevu API
                </TabsTrigger>
              </>
            ) : null}
          </TabsList>
        </div>

        {canManageSettings && tenant ? (
          <TabsContent value="general">
            <GeneralTab
              tenant={tenant}
              onTenantNameChange={setLiveTenantName}
            />
          </TabsContent>
        ) : null}

        {canManageSettings && settings ? (
          <TabsContent value="hours">
            <HoursEngineTab settings={settings} />
          </TabsContent>
        ) : null}

        <TabsContent value="theme">
          <ThemeStudioTab
            canManageSettings={canManageSettings}
            hasUserOverride={hasUserThemeOverride}
          />
        </TabsContent>

        {canManageSettings && settings ? (
          <TabsContent value="whatsapp">
            <WhatsappTab settings={settings} tenantName={liveTenantName} />
          </TabsContent>
        ) : null}

        {canManageSettings && tenant ? (
          <TabsContent value="calls">
            <CallsTab
              tenantSlug={tenant.slug}
              callModuleEnabled={licenses.callModuleEnabled}
              initialData={callIntegration}
            />
          </TabsContent>
        ) : null}

        {canManageSettings && tenant ? (
          <TabsContent value="booking">
            <BookingTab
              tenant={tenant}
              publicBookingEnabled={licenses.publicBookingEnabled}
            />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
