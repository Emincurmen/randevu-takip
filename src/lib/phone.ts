/**
 * Canonical Turkish & international phone helpers.
 * Stored canonical format: "905321234567" (digits only, Turkey 12-digit starting with 90).
 */
export function normalizePhone(raw: string): string {
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    digits = "90" + digits.slice(1);
  } else if (!digits.startsWith("90") && digits.length === 10 && digits.startsWith("5")) {
    digits = "90" + digits;
  } else if (digits.length === 10 && !digits.startsWith("0")) {
    digits = "90" + digits;
  }
  return digits;
}

export function isValidPhone(raw: string): boolean {
  const normalized = normalizePhone(raw);
  if (!normalized) return false;
  if (normalized.startsWith("905")) {
    return normalized.length === 12;
  }
  if (normalized.startsWith("90")) {
    return normalized.length === 12;
  }
  return normalized.length >= 10 && normalized.length <= 15;
}

export function formatDisplayPhone(phone: string): string {
  if (!phone) return "Belirtilmemiş";
  const normalized = normalizePhone(phone);
  if (normalized.length === 12 && normalized.startsWith("90")) {
    const local = normalized.slice(2);
    return `0${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6, 8)} ${local.slice(8, 10)}`;
  }
  return phone;
}

export function maskPhone(phone: string): string {
  if (!phone) return "—";
  const normalized = normalizePhone(phone);
  if (normalized.length === 12 && normalized.startsWith("90")) {
    const local = normalized.slice(2);
    return `0${local.slice(0, 3)} *** ** ${local.slice(8, 10)}`;
  }
  if (normalized.length >= 6) {
    return `${normalized.slice(0, 3)}***${normalized.slice(-2)}`;
  }
  return "***";
}

export function buildWhatsappUrl(phone: string, text: string): string {
  const clean = normalizePhone(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}
