// Timezone helpers. The database stores UTC; "today", "Thursday" etc. are
// always resolved in APP_TIMEZONE (default Asia/Karachi).

export const TZ = process.env.APP_TIMEZONE || "Asia/Karachi";

export type ZonedParts = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0 = Sunday
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function partsInTz(date: Date, tz = TZ): ZonedParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const o: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) o[p.type] = p.value;
  return {
    year: Number(o.year),
    month: Number(o.month),
    day: Number(o.day),
    hour: Number(o.hour) % 24,
    minute: Number(o.minute),
    weekday: WEEKDAYS.indexOf(o.weekday),
  };
}

function tzOffsetMs(date: Date, tz: string): number {
  const p = partsInTz(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const truncated = Math.floor(date.getTime() / 60000) * 60000;
  return asUtc - truncated;
}

/** Build a Date for a wall-clock time in the given timezone. Day overflow is allowed. */
export function zonedDate(year: number, month: number, day: number, hour = 0, minute = 0, tz = TZ): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const offset = tzOffsetMs(new Date(guess), tz);
  return new Date(guess - offset);
}

/** Wall-clock time `offsetDays` from today in TZ. */
export function dayAt(offsetDays: number, hour = 0, minute = 0, now = new Date(), tz = TZ): Date {
  const p = partsInTz(now, tz);
  return zonedDate(p.year, p.month, p.day + offsetDays, hour, minute, tz);
}

export function startOfDay(offsetDays = 0, now = new Date(), tz = TZ): Date {
  return dayAt(offsetDays, 0, 0, now, tz);
}

/** Days from today until the next given weekday (0 if it is today). */
export function daysUntilWeekday(weekday: number, now = new Date(), tz = TZ): number {
  const today = partsInTz(now, tz).weekday;
  return (weekday - today + 7) % 7;
}

export function minutesAgo(n: number, now = new Date()): Date {
  return new Date(now.getTime() - n * 60000);
}

export function formatDay(date: Date, tz = TZ): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(date);
}

export function formatTime(date: Date, tz = TZ): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(date);
}

export function nowDescription(tz = TZ): string {
  const d = new Date();
  const s = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return `${s} (${tz})`;
}
