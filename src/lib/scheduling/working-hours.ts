// Pure TypeScript scheduling utilities — ZERO DB or framework imports.
// Safe to import in both Server Components/Actions and Client Components.

export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export const DAY_KEYS: DayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const DAY_LABELS_TR: Record<DayKey, string> = {
  mon: "Pazartesi",
  tue: "Salı",
  wed: "Çarşamba",
  thu: "Perşembe",
  fri: "Cuma",
  sat: "Cumartesi",
  sun: "Pazar",
};

export const DAY_LABELS_SHORT_TR: Record<DayKey, string> = {
  mon: "Pzt",
  tue: "Sal",
  wed: "Çar",
  thu: "Per",
  fri: "Cum",
  sat: "Cmt",
  sun: "Paz",
};

export interface WorkingHoursEntry {
  open: string;
  close: string;
  isOpen: boolean;
}

export type WorkingHours = Record<DayKey, WorkingHoursEntry>;

export const DEFAULT_WORKING_HOURS: WorkingHours = {
  mon: { open: "09:00", close: "19:00", isOpen: true },
  tue: { open: "09:00", close: "19:00", isOpen: true },
  wed: { open: "09:00", close: "19:00", isOpen: true },
  thu: { open: "09:00", close: "19:00", isOpen: true },
  fri: { open: "09:00", close: "19:00", isOpen: true },
  sat: { open: "10:00", close: "17:00", isOpen: true },
  sun: { open: "10:00", close: "17:00", isOpen: false },
};

export interface SchedulingSettings {
  serviceRecoveryMinutes: number;
  schedulingSlotMinutes: number;
  crossStaffTransitionMinutes: number;
}

export const DEFAULT_SCHEDULING_SETTINGS: SchedulingSettings = {
  serviceRecoveryMinutes: 20,
  schedulingSlotMinutes: 30,
  crossStaffTransitionMinutes: 10,
};

const TIME_KEY_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidTimeKey(time: string): boolean {
  return typeof time === "string" && TIME_KEY_REGEX.test(time);
}

/**
 * Strictly validates "YYYY-MM-DD" against the real calendar
 * (rejects "2026-02-31", "2026-99-99", etc.).
 */
export function isValidDateKey(dateKey: string): boolean {
  if (typeof dateKey !== "string") return false;
  const match = DATE_KEY_REGEX.exec(dateKey);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function normalizeWorkingHours(raw: unknown): WorkingHours {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_WORKING_HOURS };
  }
  const obj = raw as Record<string, unknown>;
  const out = {} as WorkingHours;
  for (const day of DAY_KEYS) {
    const entry = obj[day] as Partial<WorkingHoursEntry> | undefined;
    const fallback = DEFAULT_WORKING_HOURS[day];
    if (
      entry &&
      typeof entry === "object" &&
      typeof entry.isOpen === "boolean" &&
      typeof entry.open === "string" &&
      isValidTimeKey(entry.open) &&
      typeof entry.close === "string" &&
      isValidTimeKey(entry.close)
    ) {
      out[day] = {
        open: entry.open,
        close: entry.close,
        isOpen: entry.isOpen,
      };
    } else {
      out[day] = { ...fallback };
    }
  }
  return out;
}

export function roundUpToSlot(minutes: number, slotMinutes: number): number {
  const safeSlot = Math.max(5, slotMinutes);
  return Math.ceil(minutes / safeSlot) * safeSlot;
}

const JS_DAY_TO_KEY: DayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function getDayKeyFromDateKey(dateKey: string): DayKey {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return JS_DAY_TO_KEY[utc.getUTCDay()];
}

export function getDayKey(date: Date): DayKey {
  return JS_DAY_TO_KEY[date.getDay()];
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Formats minutes strictly within [0, 1439] as "HH:mm".
 * Does NOT silently wrap past midnight — callers must validate `<= 1440`.
 */
export function minutesToTimeStrict(minutes: number): string | null {
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) return null;
  if (minutes === 1440) return "24:00";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function minutesToTime(minutes: number): string {
  const clamped = Math.min(Math.max(0, Math.round(minutes)), 1439);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function addMinutesToTime(time: string, minutes: number): string {
  return minutesToTime(timeToMinutes(time) + minutes);
}

/**
 * Validates that [startTime, endTime) falls completely within open working hours
 * on the given day — strictly forbids midnight wraparound (endTime <= startTime).
 */
export function isRangeWithinWorkingHours(
  dayKey: DayKey,
  startTime: string,
  endTime: string,
  workingHours: WorkingHours
): boolean {
  const entry = workingHours[dayKey];
  if (!entry || !entry.isOpen) return false;
  if (!isValidTimeKey(startTime) || !isValidTimeKey(endTime)) return false;
  if (!isValidTimeKey(entry.open) || !isValidTimeKey(entry.close)) return false;
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (end <= start) return false;
  const open = timeToMinutes(entry.open);
  const close = timeToMinutes(entry.close);
  if (close <= open) return false;
  return start >= open && end <= close;
}

export function isWithinWorkingHours(
  dayKey: DayKey,
  time: string,
  workingHours: WorkingHours
): boolean {
  const entry = workingHours[dayKey];
  if (!entry || !entry.isOpen) return false;
  if (!isValidTimeKey(time) || !isValidTimeKey(entry.open) || !isValidTimeKey(entry.close)) {
    return false;
  }
  const minutes = timeToMinutes(time);
  return minutes >= timeToMinutes(entry.open) && minutes < timeToMinutes(entry.close);
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(timezone = "Europe/Istanbul"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    return toDateKey(new Date());
  }
}

export function getNowTimeKey(timezone = "Europe/Istanbul"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const h = parts.find((p) => p.type === "hour")?.value ?? "00";
    const m = parts.find((p) => p.type === "minute")?.value ?? "00";
    const normalizedHour = h === "24" ? "00" : h;
    return `${normalizedHour}:${m}`;
  } catch {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  }
}

export function getNowDateTimeInTimezone(timezone = "Europe/Istanbul"): {
  dateKey: string;
  timeKey: string;
  totalMinutes: number;
} {
  const dateKey = getTodayDateKey(timezone);
  const timeKey = getNowTimeKey(timezone);
  return {
    dateKey,
    timeKey,
    totalMinutes: timeToMinutes(timeKey),
  };
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysBetweenDateKeys(fromDateKey: string, toDateKeyValue: string): number {
  const [y1, m1, d1] = fromDateKey.split("-").map(Number);
  const [y2, m2, d2] = toDateKeyValue.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

/** Monday-start week key (Turkish calendar convention). */
export function getWeekStartKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const day = utc.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDaysToDateKey(dateKey, diff);
}

/** Returns the Monday starting the calendar grid containing `monthKey` ("YYYY-MM" or "YYYY-MM-DD"). */
export function getMonthGridStartKey(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const firstKey = `${y}-${String(m).padStart(2, "0")}-01`;
  return getWeekStartKey(firstKey);
}

export function getVisibleTimeRange(
  workingHours: WorkingHours
): { startMinutes: number; endMinutes: number } {
  const openDays = DAY_KEYS.map((day) => workingHours[day]).filter((d) => d.isOpen);

  if (openDays.length === 0) {
    return { startMinutes: timeToMinutes("09:00"), endMinutes: timeToMinutes("19:00") };
  }

  const earliestOpen = Math.min(...openDays.map((d) => timeToMinutes(d.open)));
  const latestClose = Math.max(...openDays.map((d) => timeToMinutes(d.close)));

  return {
    startMinutes: Math.max(0, Math.floor(earliestOpen / 60) * 60 - 60),
    endMinutes: Math.min(24 * 60, Math.ceil(latestClose / 60) * 60 + 60),
  };
}
