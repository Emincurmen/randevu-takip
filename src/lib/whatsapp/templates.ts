export interface WhatsappTemplate {
  id: string;
  name: string;
  badge: string;
  text: string;
}

export const WHATSAPP_TEMPLATES: WhatsappTemplate[] = [
  {
    id: "polite_confirmation",
    name: "Nazik Teyit (Önerilen)",
    badge: "Popüler",
    text: "Merhaba {musteri}, {isletme} ekibinden ulaşıyoruz. {tarih} tarihinde saat {saat}'teki {hizmetler} randevunuza katılım sağlayabilecek misiniz? Teyit etmek için bu mesaja yanıt vermenizi rica ederiz. İyi günler dileriz.",
  },
  {
    id: "short_check",
    name: "Kısa & Samimi",
    badge: "Hızlı",
    text: "Merhaba {musteri}, saat {saat}'te {hizmetler} için randevunuz bulunmaktadır. Katılım durumunuzu teyit edebilir misiniz? Yanıtınızı bekliyoruz.",
  },
  {
    id: "formal_inquiry",
    name: "Resmi & Kurumsal",
    badge: "Resmi",
    text: "Sayın {musteri}, {tarih} saat {saat}'te planlanan {hizmetler} randevunuza ({uzman}) katılım durumunuzu teyit etmenizi rica ederiz. Saygılarımızla, {isletme}.",
  },
  {
    id: "detailed_info",
    name: "Detaylı Hatırlatma",
    badge: "Detaylı",
    text: "Merhaba {musteri}, {isletme} bünyesinde {tarih} saat {saat}'te uzmanımız {uzman} ile {hizmetler} randevunuz mevcuttur. Değişiklik gerekiyorsa lütfen bize önceden bilgi veriniz.",
  },
];

export interface WhatsappTemplateVariables {
  musteri: string;
  saat: string;
  tarih: string;
  hizmetler: string;
  uzman: string;
  isletme: string;
}

export function getWhatsappTemplateById(
  id: string,
  customTemplate?: string
): string {
  if (id === "custom" && customTemplate?.trim()) {
    return customTemplate.trim();
  }
  const found = WHATSAPP_TEMPLATES.find((t) => t.id === id);
  return found?.text ?? WHATSAPP_TEMPLATES[0].text;
}

export function renderWhatsappTemplate(
  template: string,
  vars: WhatsappTemplateVariables
): string {
  return template
    .replace(/\{musteri\}/g, vars.musteri || "Değerli Müşterimiz")
    .replace(/\{saat\}/g, vars.saat || "")
    .replace(/\{tarih\}/g, vars.tarih || "")
    .replace(/\{hizmetler\}/g, vars.hizmetler || "Hizmet")
    .replace(/\{uzman\}/g, vars.uzman || "Uzmanımız")
    .replace(/\{isletme\}/g, vars.isletme || "");
}
