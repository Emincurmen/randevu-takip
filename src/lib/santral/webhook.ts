// Server-only Santral webhook HMAC signature verifier (Bölüm 6.3).
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * rawBody: isteğin JSON'a çevrilmemiş ham gövdesi.
 * header: X-Santral-Signature ("t=<unix>,v1=<64-hex>")
 * nowSeconds: isteğe bağlı deterministik test zamanı
 */
export function isValidWebhook(
  rawBody: string,
  header: string | null,
  secret: string,
  nowSeconds = Date.now() / 1000
): boolean {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? "");
  if (!m || !secret) return false;
  if (Math.abs(nowSeconds - Number(m[1])) > 300) return false;
  const expected = createHmac("sha256", secret)
    .update(`${m[1]}.${rawBody}`)
    .digest();
  return timingSafeEqual(expected, Buffer.from(m[2], "hex"));
}
