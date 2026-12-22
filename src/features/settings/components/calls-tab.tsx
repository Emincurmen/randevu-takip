"use client";

import Link from "next/link";
import { Lock, MessageCircle, PhoneCall } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui-kit/section-card";

interface CallsTabProps {
  callModuleEnabled: boolean;
}

export function CallsTab({ callModuleEnabled }: CallsTabProps) {
  if (callModuleEnabled) {
    return (
      <SectionCard
        title="Otomatik Arama Modülü Aktif"
        description="Santral ayarlarınız üstteki Telefon Numarası, Arama Senaryoları ve Arama Ayarları sekmelerinden yönetilir."
        icon={PhoneCall}
      >
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/settings?tab=phone">Telefon Numarası</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings?tab=scenarios">Arama Senaryoları</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings?tab=call-settings">Arama Ayarları</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/calls">Aramalar Ekranına Git</Link>
          </Button>
        </div>
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title="Otomatik Arama Modülü"
      description="Bu modül mevcut abonelik paketinizde aktif değil."
      icon={Lock}
    >
      <Alert>
        <MessageCircle className="h-4 w-4" />
        <AlertTitle>Manuel WhatsApp teyit modu aktif</AlertTitle>
        <AlertDescription className="text-xs leading-relaxed">
          Aboneliğinize otomatik telefon araması modülü tanımlanana kadar{" "}
          <strong>Günün Randevuları</strong> ekranından WhatsApp ile manuel teyit
          göndermeye devam edebilirsiniz. Modülü açtırmak için platform yöneticinizle
          iletişime geçin.
        </AlertDescription>
      </Alert>
    </SectionCard>
  );
}
