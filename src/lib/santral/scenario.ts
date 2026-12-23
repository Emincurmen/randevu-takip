// Pure Santral scenario, types, calculation, validation & formatting module.
// Zero Node.js / DB / env imports so both server and client components can safely import it.

// ---- Santral API v0.7.2 Kayıt Biçimleri (Bölüm 6.1 & 9) ----

export type CallStatus =
  | "queued"
  | "dialing"
  | "in_progress"
  | "completed"
  | "canceled"
  | "expired";

export type Outcome =
  | "key_pressed"
  | "answered"
  | "transferred"
  | "transfer_failed"
  | "no_answer"
  | "busy"
  | "unreachable"
  | "failed";

export type KeyAction = {
  action: "record" | "transfer" | "repeat" | "opt_out";
  label?: string;
  reply?: string;
  to?: string;
};

export type CallRequest = {
  external_id: string;
  to: string;
  message: { text: string };
  expires_at: string;
  scheduled_at?: string;
  keys?: Record<string, KeyAction>;
  contact?: { external_id?: string; name?: string };
  line_id?: string;
  metadata?: Record<string, unknown>;
};

export type Call = {
  id: string;
  external_id: string | null;
  direction: "outbound" | "inbound";
  status: CallStatus;
  outcome: Outcome | null;
  pressed_key: string | null;
  pressed_label: string | null;
  message_finished: boolean;
  to: string | null;
  from: string | null;
  line_id: string | null;
  contact: { external_id: string | null; name: string | null } | null;
  attempts: number;
  /** Aşağıdaki üç alan santral 0.7.3 ile gelir, eski sürümde bulunmaz. */
  trial?: boolean;
  last_outcome?: Outcome | null;
  next_attempt_at?: string | null;
  scheduled_at: string | null;
  expires_at: string | null;
  started_at: string | null;
  answered_at: string | null;
  ended_at: string | null;
  talk_seconds: number;
  transfer: { to: string; answered: boolean; talk_seconds: number } | null;
  billed_seconds: number;
  failure: { code: string; message: string } | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type CallStep = { at: string; type: string; detail: string | null };

export type Inbound =
  | { action: "forward"; to: string }
  | { action: "message"; text: string };

export type LineStatus =
  | "connecting"
  | "connected"
  | "rejected"
  | "no_response"
  | "disabled";

export type Line = {
  id: string;
  label: string | null;
  phone_number: string;
  sip_username: string;
  status: LineStatus;
  status_message: string;
  status_changed_at: string;
  enabled: boolean;
  inbound: Inbound;
  created_at: string;
};

export type Usage = {
  plan: { name: string; period_start: string; period_end: string } | null;
  included_seconds: number;
  topup_seconds: number;
  used_seconds: number;
  remaining_seconds: number;
  state: "active" | "low" | "exhausted" | "expired" | "no_plan";
};

export type Settings = {
  call_interval_seconds: number;
  calling_hours: { days: number[]; start: string; end: string };
  retry: { max_attempts: number; wait_seconds: number };
  agent_number: string | null;
  calls_paused: boolean;
};

export type Subscriber = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  tax_number: string | null;
  status: "active" | "suspended";
  suspended_reason: string | null;
  settings: Settings;
  created_at: string;
};

export type Contact = {
  phone: string;
  external_id: string | null;
  name: string | null;
  calls_count: number;
  last_call_at: string | null;
  last_outcome: Outcome | null;
  last_key: string | null;
  opted_out: boolean;
};

export type Queue = {
  waiting: number;
  next_call_at: string | null;
  estimated_finish_at: string | null;
  blocked_reason: string | null;
  blocked_message: string | null;
};

export type Stats = {
  totals: {
    calls: number;
    answered: number;
    transferred: number;
    billed_seconds: number;
  };
  keys: { key: string; label: string | null; count: number }[];
  outcomes: { outcome: Outcome; count: number }[];
  days?: {
    date: string;
    calls: number;
    answered: number;
    billed_seconds: number;
  }[];
  hours?: {
    hour: number;
    calls: number;
    answered: number;
    billed_seconds: number;
  }[];
};

export type Page<T> = { data: T[]; next_cursor: string | null };

export type BatchResult = {
  external_id: string | null;
  result: "created" | "exists" | "error";
  call: Call | null;
  error: { code: string; message: string; details: Record<string, string> } | null;
};

export type SantralEvent = {
  id: string;
  type: string;
  created_at: string;
  subscriber_id: string | null;
  data: {
    call?: Call;
    line?: Line;
    usage?: Usage;
    subscriber?: Subscriber;
    contact?: Contact;
  };
};

// ---- Phone Normalization (Section 6.1) ----

/** "0532 111 22 33", "532...", "+90532...", "444 1 234" -> "+90..." Geçersizse null. */
export function toE164(input: string): string | null {
  const d = input
    .replace(/\D/g, "")
    .replace(/^(00)?90(?=\d{10}$|444\d{4}$)/, "")
    .replace(/^0(?=\d{10}$)/, "");
  return /^(850\d{7}|[2-5]\d{9}|444\d{4})$/.test(d) ? `+90${d}` : null;
}

// ---- Senaryo Türleri (Bölüm 8.5) ----

export type AppAction =
  | "confirm"
  | "cancel"
  | "reschedule"
  | "callback"
  | "note"
  | "transfer"
  | "repeat"
  | "opt_out";

export type KeyRule = {
  action: AppAction;
  label: string;
  reply?: string;
  to?: string;
};

export type Window = { start: string; end: string };

export type Timing =
  | { mode: "days_before"; days: number; window: Window }
  | { mode: "same_day"; window: Window; cutoff: string; prev_window: Window }
  | { mode: "hours_before"; hours: number };

export type Scenario = {
  id: string;
  name: string;
  message: string;
  keys: Record<string, KeyRule>;
  timing: Timing;
  min_lead_minutes: number;
  late: "asap" | "skip";
  on_no_key: "none" | "callback";
  on_unreachable: "none" | "callback";
};

export type ScenarioBody = Omit<Scenario, "id" | "name">;

export type CallingHours = { days: number[]; start: string; end: string };

export const ACTION_LABEL: Record<AppAction, string> = {
  confirm: "Randevuyu onayla",
  cancel: "Randevuyu iptal et",
  reschedule: "Değiştirmek istiyor, geri ara",
  callback: "Geri aranmak istiyor",
  note: "Yalnız kaydet",
  transfer: "Firmaya bağla",
  repeat: "Mesajı tekrarla",
  opt_out: "Bir daha arama",
};

export const DEFAULT_REPLY: Partial<Record<AppAction, string>> = {
  confirm: "Teşekkür ederiz, randevunuz onaylandı. İyi günler.",
  cancel: "Randevunuzu iptal ettik. İyi günler.",
  reschedule: "Sizi en kısa sürede arayacağız. İyi günler.",
  callback: "Sizi en kısa sürede arayacağız. İyi günler.",
  note: "Teşekkür ederiz. İyi günler.",
  opt_out: "Bir daha aranmayacaksınız. İyi günler.",
};

export const DEFAULT_SCENARIO_NAME = "Randevu Hatırlatma";

export const DEFAULT_SCENARIO_BODY: ScenarioBody = {
  message:
    "{firma}'nden arıyoruz. {ad}, randevunuz {ne_zaman} saat {saat}. Gelecekseniz bire, gelemeyecekseniz ikiye, tekrar dinlemek için dokuza basın.",
  keys: {
    "1": { action: "confirm", label: "Gelecek" },
    "2": { action: "cancel", label: "Gelmeyecek" },
    "9": { action: "repeat", label: "Mesajı tekrarla" },
  },
  timing: {
    mode: "same_day",
    window: { start: "09:00", end: "11:00" },
    cutoff: "13:00",
    prev_window: { start: "16:00", end: "18:00" },
  },
  min_lead_minutes: 60,
  late: "asap",
  on_no_key: "none",
  on_unreachable: "callback",
};

// ---------- Saat hesabı. Türkiye'de yaz saati yoktur, saat farkı hep +03:00 ----------
const TR = 3 * 3600e3;
const DAY = 86400e3;
const MIN = 60e3;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const mins = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
const dayOf = (t: number) => Math.floor((t + TR) / DAY) * DAY - TR;
const weekday = (day: number) => new Date(day + TR).getUTCDay() || 7;
const at = (day: number, hhmm: string) => day + mins(hhmm) * MIN;
const minuteOfDay = (t: number) => Math.round((t - dayOf(t)) / MIN);

export const isoTR = (t: number) =>
  new Date(t + TR).toISOString().slice(0, 19) + "+03:00";

export const todayKeyTR = (now = Date.now()) => isoTR(now).slice(0, 10);

const isCallingDay = (day: number, h: CallingHours) =>
  h.days.includes(weekday(day));

function callingDayOnOrBefore(day: number, h: CallingHours): number | null {
  for (let i = 0; i < 7; i++, day -= DAY) {
    if (isCallingDay(day, h)) return day;
  }
  return null;
}

function firstCallable(t: number, h: CallingHours): number | null {
  for (let i = 0, day = dayOf(t); i < 8; i++, day += DAY) {
    if (!isCallingDay(day, h)) continue;
    const s = at(day, h.start);
    const e = at(day, h.end);
    if (t < e) return Math.max(t, s);
  }
  return null;
}

export type Plan =
  | { ok: true; scheduled_at: string; expires_at: string; day: string }
  | { ok: false; reason: string };

/** Randevu için aramanın ne zaman başlayıp en geç ne zamana kadar sürebileceği. */
export function planCall(
  apptAt: Date,
  s: Scenario,
  hours: CallingHours,
  now = Date.now()
): Plan {
  const appt = apptAt.getTime();
  const latest = appt - s.min_lead_minutes * MIN;
  if (latest <= now) return { ok: false, reason: "Randevuya çok az kaldı." };

  const inWindow = (day: number | null, w: Window): [number, number] | null => {
    if (day === null) return null;
    const a = Math.max(mins(w.start), mins(hours.start));
    const b = Math.min(mins(w.end), mins(hours.end));
    if (a >= b) return null;
    return [day + a * MIN, Math.min(day + b * MIN, latest)];
  };

  let r: [number, number] | null = null;
  let windowStart = false;
  const t = s.timing;

  if (t.mode === "days_before") {
    r = inWindow(
      callingDayOnOrBefore(dayOf(appt) - t.days * DAY, hours),
      t.window
    );
    windowStart = true;
  } else if (t.mode === "same_day") {
    const d = dayOf(appt);
    const early = minuteOfDay(appt) < mins(t.cutoff) || !isCallingDay(d, hours);
    r = early
      ? inWindow(callingDayOnOrBefore(d - DAY, hours), t.prev_window)
      : inWindow(d, t.window);
    windowStart = true;
  } else {
    const target = appt - t.hours * 3600e3;
    for (let i = 0, day = dayOf(target); i < 8 && !r; i++, day -= DAY) {
      if (!isCallingDay(day, hours)) continue;
      const a = at(day, hours.start);
      const b = at(day, hours.end);
      if (target >= b) r = [Math.max(a, b - 60 * MIN), latest];
      else if (target >= a) r = [target, latest];
    }
  }

  if (!r) {
    return {
      ok: false,
      reason: "Senaryonun saatleri firmanın arama saatleriyle çakışmıyor.",
    };
  }

  let [start, end] = r;
  if (end - start < 5 * MIN) {
    return {
      ok: false,
      reason: "Randevudan önce arama için yeterli zaman yok.",
    };
  }

  if (now > start) {
    if (now < end - 5 * MIN) {
      start = now;
    } else if (s.late === "skip") {
      return { ok: false, reason: "Arama zamanı geçti." };
    } else {
      const f = firstCallable(now, hours);
      if (f === null || f > latest - 5 * MIN) {
        return {
          ok: false,
          reason: "Randevudan önce arama yapılabilecek saat kalmadı.",
        };
      }
      start = now;
      end = latest;
    }
  } else if (windowStart) {
    start += Math.floor(minuteOfDay(appt) / 10) * 1000;
  }

  return {
    ok: true,
    scheduled_at: isoTR(start),
    expires_at: isoTR(end),
    day: isoTR(start).slice(0, 10),
  };
}

/** Pencerede aranabilecek en çok kişi. interval: santraldeki settings.call_interval_seconds */
export function windowCapacity(
  w: Window,
  hours: CallingHours,
  intervalSeconds: number
): number {
  if (intervalSeconds <= 0) return 0;
  const a = Math.max(mins(w.start), mins(hours.start));
  const b = Math.min(mins(w.end), mins(hours.end));
  return a >= b ? 0 : Math.floor(((b - a) * 60) / intervalSeconds) + 1;
}

// ---------- Metin ----------
const ONES = [
  "",
  "bir",
  "iki",
  "üç",
  "dört",
  "beş",
  "altı",
  "yedi",
  "sekiz",
  "dokuz",
];
const TENS = ["", "on", "yirmi", "otuz", "kırk", "elli"];
const MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];
const DAYS = [
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
  "Pazar",
];

const words = (n: number) =>
  n === 0 ? "sıfır" : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();

/** 2026-12-22T14:30+03:00 -> { tarih: "yirmi iki Aralık Salı", saat: "on dört otuz" } */
export function sayDate(t: Date) {
  const d = new Date(t.getTime() + TR);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  return {
    tarih: `${words(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${DAYS[(d.getUTCDay() + 6) % 7]}`,
    saat:
      m === 0
        ? words(h)
        : m < 10
          ? `${words(h)} sıfır ${words(m)}`
          : `${words(h)} ${words(m)}`,
  };
}

/** Arandığı güne göre: "bugün", "yarın" ya da tarih */
export function sayWhen(appt: Date, callAt: number): string {
  const diff = Math.round((dayOf(appt.getTime()) - dayOf(callAt)) / DAY);
  return diff === 0 ? "bugün" : diff === 1 ? "yarın" : sayDate(appt).tarih;
}

export const VARIABLES = ["firma", "ad", "tarih", "saat", "ne_zaman"] as const;

export const VARIABLE_LABELS: Record<(typeof VARIABLES)[number], string> = {
  firma: "Firma adı",
  ad: "Müşteri adı",
  tarih: "Tarih (yazıyla)",
  saat: "Saat (yazıyla)",
  ne_zaman: "Bugün / yarın / tarih",
};

/** {değişken} yerine değerini koyar. Bilinmeyen ya da boş değişken varsa metin gönderilmez. */
export function fillMessage(
  template: string,
  vars: Record<string, string | null | undefined>
): { text: string } | { error: string } {
  const bad: string[] = [];
  const text = template
    .replace(/\{([a-z_]+)\}/g, (_, k: string) => {
      const v = vars[k]?.trim();
      if (!v) {
        bad.push(k);
        return "";
      }
      return v;
    })
    .replace(/\s+/g, " ")
    .trim();
  if (bad.length) {
    return {
      error: `Boş ya da bilinmeyen değişken: ${[...new Set(bad)].map((x) => `{${x}}`).join(", ")}`,
    };
  }
  if (!text) return { error: "Okunacak metin boş." };
  if (text.length > 600) return { error: "Metin 600 karakteri geçiyor." };
  return { text };
}

// ---------- Denetim ----------
/** Kaydetmeden önce çağrılır. Boş nesne: senaryo geçerli. */
export function validateScenario(
  s: Scenario,
  hours: CallingHours,
  agentNumber: string | null
): Record<string, string> {
  const e: Record<string, string> = {};
  if (!s.name?.trim()) e.name = "Senaryoya bir ad ver.";

  const unknown = [...s.message.matchAll(/\{([^}]*)\}/g)]
    .map((m) => m[1])
    .filter((v) => !(VARIABLES as readonly string[]).includes(v));

  if (!s.message.trim()) {
    e.message = "Okunacak metni yaz.";
  } else if (unknown.length) {
    e.message = `Tanınmayan değişken: ${unknown.map((v) => `{${v}}`).join(", ")}`;
  } else if (s.message.length > 520) {
    e.message =
      "Metin çok uzun. Değişkenler dolunca 600 karakteri geçebilir.";
  } else if (!s.message.slice(0, 80).includes("{firma}")) {
    e.message =
      "Metin, ilk cümlesinde {firma} ile arayanın kim olduğunu söylemeli.";
  }

  for (const [k, r] of Object.entries(s.keys)) {
    const f = `keys.${k}`;
    if (!/^\d$/.test(k)) e[f] = "Tuş 0 ile 9 arasında olmalı.";
    else if (!(r.action in ACTION_LABEL)) e[f] = "Tuşun görevini seç.";
    else if (r.action !== "repeat" && !r.label?.trim())
      e[f] = "Tuşa raporda görünecek bir ad ver.";
    else if ((r.label?.length ?? 0) > 100)
      e[f] = "Tuşun adı en çok 100 karakter olur.";
    else if ((r.reply?.length ?? 0) > 300)
      e[f] = "Tuşa basınca okunacak cevap en çok 300 karakter olur.";
    else if (r.action === "transfer" && !r.to && !agentNumber)
      e[f] =
        "Bağlanacak telefonu yaz ya da Ayarlar > Arama Ayarları'ndan temsilci numarası gir.";
    else if (
      !s.message.toLocaleLowerCase("tr-TR").includes(k === "0" ? "sıfır" : ONES[Number(k)]) &&
      !s.message.includes(k)
    )
      e[f] = `Metin ${k} tuşundan söz etmiyor. Kişi neye basacağını bilmeli.`;
  }

  const t = s.timing;
  const w = (x: Window, f: string) => {
    if (!HHMM.test(x.start) || !HHMM.test(x.end) || x.start >= x.end) {
      e[f] = "Başlangıç saati bitişten önce olmalı.";
    } else if (
      Math.max(mins(x.start), mins(hours.start)) >=
      Math.min(mins(x.end), mins(hours.end))
    ) {
      e[f] =
        `Bu saatler arama saatlerinin (${hours.start}–${hours.end}) dışında.`;
    }
  };

  if (t.mode === "days_before") {
    if (!Number.isInteger(t.days) || t.days < 1 || t.days > 30) {
      e["timing.days"] = "1 ile 30 gün arası seç.";
    }
    w(t.window, "timing.window");
  } else if (t.mode === "same_day") {
    w(t.window, "timing.window");
    w(t.prev_window, "timing.prev_window");
    if (!HHMM.test(t.cutoff)) {
      e["timing.cutoff"] = "Saati SS:DD biçiminde yaz.";
    } else if (
      HHMM.test(t.window.start) &&
      mins(t.window.start) + s.min_lead_minutes >= mins(t.cutoff)
    ) {
      e["timing.cutoff"] =
        "Aynı gün aranacak ilk randevu, arama başladıktan sonra olmalı.";
    }
  } else if (!Number.isInteger(t.hours) || t.hours < 1 || t.hours > 72) {
    e["timing.hours"] = "1 ile 72 saat arası seç.";
  }

  if (
    !Number.isInteger(s.min_lead_minutes) ||
    s.min_lead_minutes < 0 ||
    s.min_lead_minutes > 1440
  ) {
    e.min_lead_minutes = "0 ile 1440 dakika arası seç.";
  }

  return e;
}

// ---------- Santrale giden istek ve gelen sonuç ----------
const SANTRAL_ACTION: Record<AppAction, KeyAction["action"]> = {
  confirm: "record",
  cancel: "record",
  reschedule: "record",
  callback: "record",
  note: "record",
  transfer: "transfer",
  repeat: "repeat",
  opt_out: "opt_out",
};

export function santralKeys(
  keys: Scenario["keys"]
): Record<string, KeyAction> {
  const out: Record<string, KeyAction> = {};
  for (const [k, r] of Object.entries(keys)) {
    const a = SANTRAL_ACTION[r.action];
    out[k] =
      a === "repeat"
        ? { action: a }
        : a === "transfer"
          ? { action: a, label: r.label, ...(r.to ? { to: r.to } : {}) }
          : {
              action: a,
              label: r.label,
              reply: r.reply?.trim() || DEFAULT_REPLY[r.action],
            };
  }
  return out;
}

export type ScenarioAppointment = {
  id: string;
  at: Date;
  phone: string;
  name: string | null;
  contactId?: string;
};

/** Senaryodan santrale gidecek arama. */
export function buildCall(
  s: Scenario,
  appt: ScenarioAppointment,
  firmName: string,
  plan: Extract<Plan, { ok: true }>,
  refType = "randevu"
): CallRequest | { error: string } {
  const callAt = Date.parse(plan.scheduled_at);
  const { tarih, saat } = sayDate(appt.at);
  const m = fillMessage(s.message, {
    firma: firmName,
    ad: appt.name,
    tarih,
    saat,
    ne_zaman: sayWhen(appt.at, callAt),
  });
  if ("error" in m) return m;
  const stamp = isoTR(appt.at.getTime()).slice(0, 16).replace(/\D/g, "");
  return {
    external_id: `${refType}-${appt.id}-${stamp}`,
    to: appt.phone,
    contact: { external_id: appt.contactId, name: appt.name ?? undefined },
    message: { text: m.text },
    keys: santralKeys(s.keys),
    scheduled_at: plan.scheduled_at,
    expires_at: plan.expires_at,
    metadata: {
      scenario_id: s.id,
      actions: Object.fromEntries(
        Object.entries(s.keys).map(([k, r]) => [k, r.action])
      ),
      on_no_key: s.on_no_key,
      on_unreachable: s.on_unreachable,
    },
  };
}

export type Result = {
  action: Exclude<AppAction, "repeat" | "transfer"> | "transferred" | "none";
  text: string;
};

/** Biten aramanın iş sonucunu çıkarır. Yalnız status completed, canceled ya da expired olunca çağrılır. */
export function callResult(call: Call): Result {
  const md = (call.metadata ?? {}) as {
    actions?: Record<string, AppAction>;
    on_no_key?: string;
    on_unreachable?: string;
  };
  const unreachable = (text: string): Result =>
    md.on_unreachable === "callback"
      ? { action: "callback", text }
      : { action: "none", text };
  if (call.status === "canceled")
    return { action: "none", text: "Arama iptal edildi" };
  if (call.status === "expired")
    return unreachable("Aranamadı, zamanı geçti");
  const a = call.pressed_key ? md.actions?.[call.pressed_key] : undefined;
  if (call.outcome === "transferred")
    return { action: "transferred", text: "Firmayla görüştü" };
  if (call.outcome === "transfer_failed")
    return { action: "callback", text: "Firmaya bağlanmak istedi, ulaşamadı" };
  if (a && a !== "repeat" && a !== "transfer")
    return { action: a, text: call.pressed_label ?? ACTION_LABEL[a] };
  if (call.outcome === "answered" || call.outcome === "key_pressed") {
    return md.on_no_key === "callback"
      ? { action: "callback", text: "Açtı, tuşa basmadı" }
      : { action: "none", text: "Açtı, tuşa basmadı" };
  }
  const t =
    {
      no_answer: "Açmadı",
      busy: "Meşgul",
      unreachable: "Ulaşılamadı",
      failed: call.failure?.message ?? "Arama yapılamadı",
    }[call.outcome ?? "failed"] ?? "Ulaşılamadı";
  return unreachable(t);
}

// ---------- UI Biçimlendirme & Etiket Yardımcıları (Bölüm 9.5 & 11) ----------

export function formatPhoneTR(phone: string | null | undefined): string {
  if (!phone) return "—";
  const e164 = toE164(phone);
  if (e164 && e164.startsWith("+90") && e164.length === 13) {
    const local = e164.slice(3);
    if (local.startsWith("444")) {
      return `${local.slice(0, 3)} ${local.slice(3, 4)} ${local.slice(4)}`;
    }
    return `0${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6, 8)} ${local.slice(8, 10)}`;
  }
  return phone;
}

export function formatDurationTR(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(seconds ?? 0));
  if (s < 60) return `${s} sn`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${m} dk` : `${m} dk ${rem} sn`;
}

export function formatDateTimeTR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** Yalnız saat: 14:15, istenirse saniyesiyle 14:15:03 */
export function formatTimeTR(
  iso: string | null | undefined,
  withSeconds = false
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" as const } : {}),
  }).format(d);
}

/** Aramanın kiminle yapıldığı. Deneme araması randevuya ait değildir, ayrı adlandırılır. */
export function callTitle(call: Call): string {
  return call.contact?.name || (call.trial ? "Deneme araması" : "Kişi");
}

export function formatTimeRangeTR(
  startIso: string | null | undefined,
  endIso?: string | null | undefined
): string {
  if (!startIso) return "—";
  const dStart = new Date(startIso);
  if (Number.isNaN(dStart.getTime())) return startIso;
  const datePart = new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "numeric",
    month: "long",
    weekday: "long",
  }).format(dStart);
  const timeFmt = new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
  });
  if (!endIso) return `${datePart} ${timeFmt.format(dStart)}`;
  const dEnd = new Date(endIso);
  if (Number.isNaN(dEnd.getTime())) return `${datePart} ${timeFmt.format(dStart)}`;
  return `${datePart} ${timeFmt.format(dStart)}–${timeFmt.format(dEnd)}`;
}

export const CALL_STATUS_LABELS: Record<CallStatus, string> = {
  queued: "Sırada",
  dialing: "Aranıyor",
  in_progress: "Konuşuyor",
  completed: "Tamamlandı",
  canceled: "İptal edildi",
  expired: "Süresi geçti",
};

export const OUTCOME_LABELS: Record<Outcome, string> = {
  key_pressed: "Tuşa bastı",
  answered: "Açtı, tuşa basmadı",
  transferred: "Temsilciyle görüştü",
  transfer_failed: "Temsilci açmadı",
  no_answer: "Açmadı",
  busy: "Meşgul",
  unreachable: "Ulaşılamadı",
  failed: "Arama yapılamadı",
};

export const CALL_STEP_LABELS: Record<string, string> = {
  queued: "Sıraya alındı",
  dialing: "Arama başlatıldı",
  ringing: "Telefon çalıyor",
  answered: "Telefon açıldı",
  message_started: "Mesaj okunmaya başladı",
  message_failed: "Mesaj okunamadı",
  key_pressed: "Tuşa basıldı",
  transfer_started: "Temsilciye bağlanıyor",
  transfer_answered: "Temsilci açtı",
  audio_lost: "Ses kesildi",
  ended: "Arama sonlandı",
};

export const LINE_STATUS_META: Record<
  LineStatus,
  {
    label: string;
    description: string;
    tone: "success" | "warning" | "danger" | "info" | "neutral";
  }
> = {
  connecting: {
    label: "Bağlanıyor",
    description: "Yanıt vermeyen hat yaklaşık 40 saniyede anlaşılır.",
    tone: "info",
  },
  connected: {
    label: "Bağlandı",
    description: "Numara aktif ve aramaya hazır. Deneme araması yapabilirsiniz.",
    tone: "success",
  },
  rejected: {
    label: "Reddedildi",
    description: "Netgsm bu SIP bilgilerini kabul etmedi. Bilgileri güncelleyin.",
    tone: "danger",
  },
  no_response: {
    label: "Yanıt gelmiyor",
    description: "Netgsm'den yanıt gelmiyor, santral otomatik yeniden deniyor.",
    tone: "warning",
  },
  disabled: {
    label: "Kapalı",
    description: "Numara geçici olarak devre dışı.",
    tone: "neutral",
  },
};

export const DAY_OPTIONS_TR = [
  { day: 1, short: "Pzt", label: "Pazartesi" },
  { day: 2, short: "Sal", label: "Salı" },
  { day: 3, short: "Çar", label: "Çarşamba" },
  { day: 4, short: "Per", label: "Perşembe" },
  { day: 5, short: "Cum", label: "Cuma" },
  { day: 6, short: "Cmt", label: "Cumartesi" },
  { day: 7, short: "Paz", label: "Pazar" },
] as const;

export type AppointmentCallJobSummary = {
  id: string;
  status: string;
  callId: string | null;
  callStatus: string | null;
  outcome: string | null;
  pressedKey: string | null;
  result: string | null;
  resultText: string | null;
  scheduledAt: string | null;
  expiresAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
};

/** Santrale gönderilmiş aramanın şu anki durumu. */
export function sentCallLabel(job: AppointmentCallJobSummary): string {
  if (job.callStatus === "dialing") return "Şu an aranıyor";
  if (job.callStatus === "in_progress") return "Şu an konuşuyor";
  return job.resultText ?? "Santralde sırada";
}

export type ScenarioOptionItem = {
  id: string;
  name: string;
  isDefault: boolean;
};
