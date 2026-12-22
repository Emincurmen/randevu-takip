"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  Clock,
  Globe,
  MessageSquare,
  Palette,
  Phone,
  PhoneCall,
  Settings2,
  Workflow,
} from "lucide-react";
import { PageHeader } from "@/components/ui-kit/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GeneralTab } from "./general-tab";
import { HoursEngineTab } from "./hours-engine-tab";
import { ThemeStudioTab } from "./theme-studio-tab";
import { WhatsappTab } from "./whatsapp-tab";
import { CallsTab } from "./calls-tab";
import { PhoneLineTab } from "./phone-line-tab";
import { ScenariosTab } from "./scenarios-tab";
import { CallSettingsTab } from "./call-settings-tab";
import { BookingTab } from "./booking-tab";
import type {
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
  | "phone"
  | "scenarios"
  | "call-settings"
  | "booking";

interface SettingsClientProps {
  canManageSettings: boolean;
  hasUserThemeOverride: boolean;
  tenant: SettingsTenantData | null;
  settings: SettingsEngineData | null;
  licenses: SettingsLicenses;
  fallbackTenantName: string;
}

const VALID_TABS = new Set<SettingsTabKey>([
  "general",
  "hours",
  "theme",
  "whatsapp",
  "calls",
  "phone",
  "scenarios",
  "call-settings",
  "booking",
]);

export function SettingsClient({
  canManageSettings,
  hasUserThemeOverride,
  tenant,
  settings,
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
      <PageHeader
        title="Ayarlar"
        description={
          canManageSettings
            ? "İşletme profili, çalışma saatleri, tema stüdyosu ve entegrasyon ayarlarını yönetin."
            : "Kişisel görünüm ve tema tercihlerinizi özelleştirin."
        }
      />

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
                {licenses.callModuleEnabled ? (
                  <>
                    <TabsTrigger value="phone" className="min-h-9 gap-2 px-3">
                      <Phone className="h-4 w-4" />
                      Telefon Numarası
                    </TabsTrigger>
                    <TabsTrigger value="scenarios" className="min-h-9 gap-2 px-3">
                      <Workflow className="h-4 w-4" />
                      Arama Senaryoları
                    </TabsTrigger>
                    <TabsTrigger value="call-settings" className="min-h-9 gap-2 px-3">
                      <Settings2 className="h-4 w-4" />
                      Arama Ayarları
                    </TabsTrigger>
                  </>
                ) : (
                  <TabsTrigger value="calls" className="min-h-9 gap-2 px-3">
                    <PhoneCall className="h-4 w-4" />
                    Otomatik Arama
                  </TabsTrigger>
                )}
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

        {canManageSettings && tenant && licenses.callModuleEnabled ? (
          <>
            <TabsContent value="phone">
              <PhoneLineTab />
            </TabsContent>
            <TabsContent value="scenarios">
              <ScenariosTab />
            </TabsContent>
            <TabsContent value="call-settings">
              <CallSettingsTab />
            </TabsContent>
          </>
        ) : null}

        {canManageSettings && tenant ? (
          <TabsContent value="calls">
            <CallsTab callModuleEnabled={licenses.callModuleEnabled} />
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
