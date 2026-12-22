// Server-only Santral API v0.7.2 client (Bölüm 6.1).
// NEVER import this file from any "use client" component.

import type {
  BatchResult,
  Call,
  CallRequest,
  CallStep,
  Contact,
  Inbound,
  KeyAction,
  Line,
  Page,
  Queue,
  SantralEvent,
  Settings,
  Stats,
  Subscriber,
  Usage,
} from "./scenario";

export { toE164 } from "./scenario";

function getApiUrl(): string {
  return (process.env.SANTRAL_API_URL ?? "").trim().replace(/\/+$/, "");
}

function getApiKey(): string {
  return (process.env.SANTRAL_API_KEY ?? "").trim();
}

export function isSantralConfigured(): boolean {
  return Boolean(getApiUrl() && getApiKey());
}

export class SantralError extends Error {
  status: number;
  code: string;
  details: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, string> = {}
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Geçici sorun: aynı istek biraz sonra yeniden gönderilebilir. */
  get retryable(): boolean {
    return this.status === 429 || this.status >= 500;
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  attempt = 1
): Promise<T> {
  const api = getApiUrl();
  const key = getApiKey();
  if (!api || !key) {
    throw new SantralError(
      503,
      "UNAVAILABLE",
      "Santral bağlantısı henüz yapılandırılmamış."
    );
  }

  let res: Response;
  try {
    res = await fetch(`${api}/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch {
    throw new SantralError(
      503,
      "UNAVAILABLE",
      "Santrale şu an ulaşılamıyor. Birazdan yeniden dene."
    );
  }

  // Rate limit retry with Retry-After + jitter (Section 6.1)
  const wait = Number(res.headers.get("retry-after"));
  if (res.status === 429 && wait > 0 && attempt < 5) {
    await new Promise((r) => setTimeout(r, wait * 1000 + Math.random() * 500));
    return request<T>(method, path, body, attempt + 1);
  }

  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as {
    error?: { code?: string; message?: string; details?: Record<string, string> };
  } | null;

  if (!res.ok) {
    const e = data?.error;
    throw new SantralError(
      res.status,
      e?.code ?? "INTERNAL",
      e?.message ?? "Santralde bir sorun oldu.",
      e?.details
    );
  }

  return data as T;
}

type Query = Record<string, string | number | undefined>;
const qs = (q: Query = {}) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v !== undefined && v !== "") p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
};
const enc = encodeURIComponent;

export const santralMe = () =>
  request<{ app: string; mode: "test" | "live" }>("GET", "/me");

export const listEvents = (after?: string | null, limit = 200) =>
  request<Page<SantralEvent>>(
    "GET",
    `/events${qs({ after: after ?? undefined, limit })}`
  );

/** firmId OTURUMDAKİ firmadan gelir. Tarayıcıdan gelen değer buraya verilmez. */
export function santral(firmId: string) {
  const s = `/subscribers/${enc(firmId)}`;
  return {
    // Firma
    get: () => request<Subscriber>("GET", s),
    save: (b: {
      name: string;
      email?: string;
      phone?: string;
      tax_number?: string;
    }) => request<Subscriber>("PUT", s, b),
    remove: () => request<void>("DELETE", s),
    suspend: (reason: string) =>
      request<Subscriber>("POST", `${s}/suspend`, { reason }),
    resume: () => request<Subscriber>("POST", `${s}/resume`),
    saveSettings: (b: Partial<Settings>) =>
      request<Subscriber>("PATCH", `${s}/settings`, b),

    // Technical backend plan sync (Santral blocks calls with no_plan without this).
    // Minute/topup UI is intentionally omitted per product requirements.
    savePlan: (b: {
      name: string;
      period_start: string;
      period_end: string;
      included_seconds: number;
      max_lines?: number;
      max_concurrent_calls?: number;
    }) => request<Usage>("PUT", `${s}/plan`, b),

    // Numara
    lines: () => request<Page<Line>>("GET", `${s}/lines`),
    line: (id: string) => request<Line>("GET", `${s}/lines/${enc(id)}`),
    addLine: (b: {
      label?: string;
      phone_number: string;
      sip_username: string;
      sip_password: string;
      inbound: Inbound;
    }) => request<Line>("POST", `${s}/lines`, b),
    updateLine: (
      id: string,
      b: { label?: string | null; inbound?: Inbound; enabled?: boolean }
    ) => request<Line>("PATCH", `${s}/lines/${enc(id)}`, b),
    updateLineCredentials: (
      id: string,
      b: { sip_username: string; sip_password: string }
    ) => request<Line>("PUT", `${s}/lines/${enc(id)}/credentials`, b),
    removeLine: (id: string) =>
      request<void>("DELETE", `${s}/lines/${enc(id)}`),
    testCall: (
      lineId: string,
      to: string,
      scenario?: { message: { text: string }; keys?: Record<string, KeyAction> }
    ) =>
      request<Call>("POST", `${s}/lines/${enc(lineId)}/test-call`, {
        to,
        ...scenario,
      }),

    // Arama
    createCall: (b: CallRequest) => request<Call>("POST", `${s}/calls`, b),
    createCalls: (calls: CallRequest[]) =>
      request<{ results: BatchResult[] }>("POST", `${s}/calls/batch`, { calls }),
    calls: (q?: Query) => request<Page<Call>>("GET", `${s}/calls${qs(q)}`),
    call: (id: string) =>
      request<Call & { events: CallStep[] }>("GET", `${s}/calls/${enc(id)}`),
    cancelCall: (id: string) =>
      request<Call>("POST", `${s}/calls/${enc(id)}/cancel`),
    hangupCall: (id: string) =>
      request<Call>("POST", `${s}/calls/${enc(id)}/hangup`),
    queue: () => request<Queue>("GET", `${s}/queue`),
    stats: (q?: { date_from?: string; date_to?: string; line_id?: string }) =>
      request<Stats>("GET", `${s}/stats${qs(q)}`),

    // Kişiler
    contacts: (q?: { phone?: string; q?: string; limit?: number }) =>
      request<Page<Contact>>("GET", `${s}/contacts${qs(q)}`),
    removeContact: (phone: string) =>
      request<void>("DELETE", `${s}/contacts/${enc(phone)}`),
    blocklist: () => request<Page<Contact>>("GET", `${s}/blocklist`),
    block: (phone: string) =>
      request<Contact>("PUT", `${s}/blocklist/${enc(phone)}`),
    unblock: (phone: string) =>
      request<void>("DELETE", `${s}/blocklist/${enc(phone)}`),
  };
}

// ---- Per-Firm Server TTL Cache (Section 11: respect shared 20 req/s rate limit) ----

const globalForCache = globalThis as unknown as {
  __santralFirmCache?: Map<string, { expiresAt: number; value: unknown }>;
};

const firmCache =
  globalForCache.__santralFirmCache ??
  new Map<string, { expiresAt: number; value: unknown }>();
globalForCache.__santralFirmCache = firmCache;

export async function cachedForFirm<T>(
  firmId: string,
  scopeKey: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const key = `${firmId}:${scopeKey}`;
  const now = Date.now();
  const hit = firmCache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value as T;
  }
  const value = await loader();
  firmCache.set(key, { expiresAt: now + ttlMs, value });

  // Simple bounded cleanup
  if (firmCache.size > 500) {
    for (const [k, v] of firmCache.entries()) {
      if (v.expiresAt <= now) firmCache.delete(k);
    }
  }
  return value;
}

export function invalidateFirmCache(firmId: string, prefix?: string): void {
  const target = prefix ? `${firmId}:${prefix}` : `${firmId}:`;
  for (const key of firmCache.keys()) {
    if (key.startsWith(target)) {
      firmCache.delete(key);
    }
  }
}
