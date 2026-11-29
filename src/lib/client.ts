// Browser-side helpers: API calls and date formatting in the app timezone.

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function dayKey(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function fmtTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** Days between today and the given date in tz (0 = today, 1 = tomorrow, -1 = yesterday). */
export function dayDiff(iso: string, tz: string): number {
  const a = new Date(`${dayKey(new Date(), tz)}T00:00:00Z`).getTime();
  const b = new Date(`${dayKey(new Date(iso), tz)}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export function fmtListTime(iso: string, tz: string): string {
  const diff = dayDiff(iso, tz);
  if (diff === 0) return fmtTime(iso, tz);
  if (diff === -1) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short" }).format(new Date(iso));
}

export function fmtDayHeading(iso: string, tz: string): string {
  const diff = dayDiff(iso, tz);
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "short" }).format(new Date(iso));
  if (diff === 0) return `Today · ${date}`;
  if (diff === 1) return `Tomorrow · ${date}`;
  if (diff === -1) return `Yesterday · ${date}`;
  return date;
}

export function dayKeyOf(iso: string, tz: string): string {
  return dayKey(new Date(iso), tz);
}
