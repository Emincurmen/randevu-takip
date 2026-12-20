export { cn } from "cn";

export function formatCurrency(amount: number | string, currency = "TRY"): string {
  const num = typeof amount === "string" ? Number(amount) : amount;
  const safe = Number.isFinite(num) ? num : 0;
  try {
    return new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency,
      minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${safe.toLocaleString("tr-TR")} ${currency}`;
  }
}

export function formatTurkishDate(dateIso: string): string {
  if (!dateIso) return "—";
  try {
    const normalized = dateIso.length === 10 ? `${dateIso}T00:00:00` : dateIso;
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return dateIso;
    return date.toLocaleDateString("tr-TR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      weekday: "long",
    });
  } catch {
    return dateIso;
  }
}

export function formatDateShort(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  try {
    const date =
      iso instanceof Date
        ? iso
        : new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
    if (Number.isNaN(date.getTime())) return String(iso);
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const yyyy = date.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  } catch {
    return String(iso);
  }
}

export function formatDateTimeShort(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  try {
    const date = iso instanceof Date ? iso : new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso);
    return date.toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Istanbul",
    });
  } catch {
    return String(iso);
  }
}

export interface ServiceNameItem {
  serviceName?: string;
  name?: string;
}

export function summarizeServiceNames(services: ServiceNameItem[] | unknown): string {
  if (!Array.isArray(services) || services.length === 0) return "Hizmet belirtilmedi";
  const names = services
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const obj = item as ServiceNameItem;
        return (obj.serviceName ?? obj.name ?? "").trim();
      }
      return "";
    })
    .filter(Boolean);
  return names.length > 0 ? names.join(", ") : "Hizmet belirtilmedi";
}

export function getInitials(name: string): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase("tr-TR");
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toLocaleUpperCase("tr-TR");
}

export function slugify(input: string): string {
  return input
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
