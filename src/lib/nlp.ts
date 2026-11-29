// Small rule-based language helpers used by the local AI engine.
// Handles English and Roman Urdu. Deterministic, offline, no API key.
import { dayAt, daysUntilWeekday, formatTime, partsInTz, zonedDate, TZ } from "./time";

export type Lang = "en" | "ur";

const UR_WORDS = new Set([
  "hai", "hain", "kya", "kal", "aaj", "aj", "chahiye", "chahye", "chaiye", "mujhe", "aap", "ap", "apka", "apki",
  "ho", "jayega", "jaye", "kar", "karna", "karein", "ke", "ki", "ka", "ko", "nahi", "nai", "bhai", "shukriya",
  "baje", "bje", "tak", "mein", "kitne", "kitna", "wala", "wali", "acha", "theek", "salam", "assalam", "bohat",
  "bhi", "sakte", "milte", "dein", "thay", "tha", "hum", "hamein", "parson", "subah", "shaam", "sham", "raat",
]);

export function detectLang(text: string): Lang {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const hits = words.filter((w) => UR_WORDS.has(w)).length;
  return hits >= 2 || (words.length <= 4 && hits >= 1) ? "ur" : "en";
}

// ---------- dates and times ----------

const EN_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const EN_DAYS_TITLE = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const UR_DAYS_TITLE = ["Itwaar", "Peer", "Mangal", "Budh", "Jumeraat", "Juma", "Hafta"];
const UR_DAY_PATTERNS: [RegExp, number][] = [
  [/\b(itwar|itwaar)\b/, 0],
  [/\b(peer|pir|somwar)\b/, 1],
  [/\bmangal\b/, 2],
  [/\b(budh|budhwar)\b/, 3],
  [/\b(jumeraat|jumerat|jumerat)\b/, 4],
  [/\b(juma|jumma)\b/, 5],
  [/\b(haftay ko|hafte ko|sanichar)\b/, 6],
];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export type When = {
  date: Date;
  allDay: boolean;
  offsetDays: number;
};

function parseTime(t: string): { hour: number; minute: number } | null {
  let m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/);
  if (m) {
    const h = Number(m[1]);
    if (h < 1 || h > 12) return null;
    const pm = m[3].startsWith("p");
    return { hour: (h % 12) + (pm ? 12 : 0), minute: Number(m[2] ?? 0) };
  }
  m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(baje|bje)\b/);
  if (m) {
    let h = Number(m[1]);
    if (h < 1 || h > 12) return null;
    if (/\b(shaam|sham|raat)\b/.test(t) && h < 12) h += 12;
    else if (/\b(dopehar|dopahar)\b/.test(t) && h < 6) h += 12;
    else if (!/\b(subah|subha)\b/.test(t) && h <= 7) h += 12;
    return { hour: h, minute: Number(m[2] ?? 0) };
  }
  if (/\bnoon\b/.test(t)) return { hour: 12, minute: 0 };
  return null;
}

function parseDayOffset(t: string, now: Date, tz: string): number | null {
  if (/\b(day after tomorrow|parson|parso)\b/.test(t)) return 2;
  if (/\b(tomorrow|tmrw|tmr|kal)\b/.test(t)) return 1;
  if (/\b(today|tonight|aaj|aj)\b/.test(t)) return 0;
  for (let i = 0; i < 7; i++) {
    if (new RegExp(`\\b${EN_DAYS[i]}s?\\b`).test(t)) return daysUntilWeekday(i, now, tz);
  }
  for (const [re, wd] of UR_DAY_PATTERNS) if (re.test(t)) return daysUntilWeekday(wd, now, tz);
  if (/\bweekend\b/.test(t)) return daysUntilWeekday(6, now, tz);

  // "5th December", "5 dec", "December 5"
  const monthRe = MONTHS.join("|");
  let m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthRe})[a-z]*\\b`));
  let day: number | null = null;
  let month: number | null = null;
  if (m) {
    day = Number(m[1]);
    month = MONTHS.indexOf(m[2]) + 1;
  } else {
    m = t.match(new RegExp(`\\b(${monthRe})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`));
    if (m) {
      month = MONTHS.indexOf(m[1]) + 1;
      day = Number(m[2]);
    }
  }
  if (day && month && day <= 31) {
    const p = partsInTz(now, tz);
    let target = zonedDate(p.year, month, day, 0, 0, tz);
    const today = zonedDate(p.year, p.month, p.day, 0, 0, tz);
    if (target < today) target = zonedDate(p.year + 1, month, day, 0, 0, tz);
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }
  return null;
}

/** Resolve the date/time mentioned in a message, or null if none. Never guesses a date that isn't there. */
export function parseWhen(text: string, now = new Date(), tz = TZ): When | null {
  const t = text.toLowerCase();
  let offset = parseDayOffset(t, now, tz);
  const time = parseTime(t);
  if (offset === null && !time) return null;
  if (offset === null && time) {
    const p = partsInTz(now, tz);
    const passed = time.hour * 60 + time.minute <= p.hour * 60 + p.minute;
    offset = passed ? 1 : 0;
  }
  const off = offset ?? 0;
  if (time) return { date: dayAt(off, time.hour, time.minute, now, tz), allDay: false, offsetDays: off };
  return { date: dayAt(off, 0, 0, now, tz), allDay: true, offsetDays: off };
}

export function describeWhen(w: When, lang: Lang, tz = TZ): string {
  const wd = partsInTz(w.date, tz).weekday;
  let day: string;
  if (lang === "ur") day = w.offsetDays === 0 ? "aaj" : w.offsetDays === 1 ? "kal" : UR_DAYS_TITLE[wd];
  else day = w.offsetDays === 0 ? "today" : w.offsetDays === 1 ? "tomorrow" : w.offsetDays < 7 ? EN_DAYS_TITLE[wd] : new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "long" }).format(w.date);
  if (w.allDay) return day;
  return lang === "ur" ? `${day} ${formatTime(w.date, tz)}` : `${day} at ${formatTime(w.date, tz)}`;
}

// ---------- items, intents, titles ----------

const PRODUCTS =
  "cakes?|cupcakes?|croissants?|cookies?|brownies?|breads?|loaf|loaves|donuts?|doughnuts?|muffins?|pastries|pastry|pies?|tarts?|buns?|rolls?|flour|macarons?|cheesecakes?|sandwich(?:es)?|biscuits?|rusks?|pizzas?|puffs?|patties|samosas?|naan|sugar|butter";
const FLAVOURS =
  "chocolate|vanilla|red velvet|strawberry|caramel|lemon|coffee|almond|pineapple|black forest|butterscotch|birthday|wedding|fresh|plain|fruit|carrot|banana";

export const FLAVOUR_GIVEN_RE = /\b(chocolate|vanilla|red velvet|strawberry|caramel|lemon|coffee|black forest|pineapple|butterscotch|carrot|banana)\b/i;
const QTY = "\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half";
const UNITS = "dozen|kg|kgs|kilo|kilos|pound|pounds|lb|lbs|pcs|pieces|boxes|box|trays?|packs?|bags?";

const directItemRe = new RegExp(`\\b(${QTY})\\s*(${UNITS})?\\s*(?:of\\s+)?((?:(?:${FLAVOURS})\\s+){0,2}(?:${PRODUCTS}))\\b`, "i");
const qtyUnitRe = new RegExp(`\\b(${QTY})\\s*(${UNITS})\\b`, "i");
const productRe = new RegExp(`\\b((?:(?:${FLAVOURS})\\s+){0,2})(${PRODUCTS})\\b`, "i");
const flavourRe = new RegExp(`\\b(${FLAVOURS})\\b`, "i");
const peopleRe = /\bfor (\d+) (people|persons|guests|log|afraad)\b/i;

function singular(word: string): string {
  if (/pastries$/i.test(word)) return word.replace(/pastries$/i, "pastry");
  if (/ies$/i.test(word)) return word.replace(/ies$/i, "y");
  if (/(ches|shes)$/i.test(word)) return word.replace(/es$/i, "");
  return word.replace(/s$/i, "");
}

/** Best-effort item description, e.g. "2 dozen cupcakes" or "chocolate cake for 12 people". */
export function findItem(text: string, context: string[] = []): string | null {
  const t = text.toLowerCase();
  const people = t.match(peopleRe);
  const suffix = people ? ` for ${people[1]} people` : "";
  const direct = t.match(directItemRe);
  if (direct) {
    const qty = direct[1];
    const unit = direct[2];
    const item = direct[3];
    if (/^(a|an|one)$/.test(qty) && !unit) return `${singular(item)}${suffix}`;
    return `${[qty, unit, item].filter(Boolean).join(" ")}${suffix}`;
  }
  const qu = t.match(qtyUnitRe);
  const product = t.match(productRe) ?? context.map((c) => c.toLowerCase().match(productRe)).find(Boolean) ?? null;
  const flavour = t.match(flavourRe)?.[1];
  if (!product && !qu) return suffix ? `order${suffix}` : null;
  const productWord = product ? product[2] : "";
  const productAdj = product ? product[1].trim() : "";
  const adj = [flavour, productAdj].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" ");
  const qtyText = qu ? `${qu[1]} ${qu[2]}` : "";
  const noun = qu ? productWord : singular(productWord);
  const out = [qtyText, adj, noun].filter(Boolean).join(" ").trim();
  return out ? `${out}${suffix}` : null;
}

const ORDER_RE = /\b(order|need|want|get|book|reserve|buy|deliver|chahiye|chahye|chaiye|bhej|bhejna|bhejein|banwana|bana dein)\b/;
const MEET_RE = /\b(meet|meet up|discuss|call|catch up|milte|milna|mil sakte|mulaqat|appointment)\b/;
const DEADLINE_RE = /\b(invoice|payment|pay|deadline|due|submit|confirm|bill|clear|dues|renew)\b/;
const THANKS_RE = /\b(thank|thanks|thank you|shukriya|jazakallah|jazak)\b/;
const PRICE_RE = /\b(price|prices|cost|how much|rate|rates|kitne ka|kitne ki|kitna|qeemat)\b/;
const HOURS_RE = /\b(hours|open|opening|close|closing|timing|timings|khulta|khulti|band)\b/;
const INQUIRY_RE = /\b(do you (do|make|have|sell|deliver)|available|banate|milta|milti)\b/;
const GREETING_RE = /^\s*(hi|hello|hey|salam|assalam|aoa|asalam)\b/;

const DELIVERY_RE = /\b(drop|dropping|rider|arrive|arriving|on the way|dispatch|dispatched|aa raha|pohanch)\b/;

export type Intent = "thanks" | "meeting" | "order" | "deadline" | "delivery" | "price" | "hours" | "inquiry" | "greeting" | "generic";

export function detectIntent(text: string): Intent {
  const t = text.toLowerCase();
  const hasQtyUnit = qtyUnitRe.test(t) || directItemRe.test(t);
  if (THANKS_RE.test(t) && !ORDER_RE.test(t) && !MEET_RE.test(t)) return "thanks";
  if (MEET_RE.test(t) && !hasQtyUnit) return "meeting";
  if (ORDER_RE.test(t) && (hasQtyUnit || productRe.test(t) || peopleRe.test(t) || /\border\b/.test(t))) return "order";
  if (PRICE_RE.test(t)) return "price";
  if (DEADLINE_RE.test(t)) return "deadline";
  if (DELIVERY_RE.test(t)) return "delivery";
  if (HOURS_RE.test(t)) return "hours";
  if (INQUIRY_RE.test(t)) return "inquiry";
  if (GREETING_RE.test(t)) return "greeting";
  return "generic";
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function meetingTopic(text: string): string | null {
  const m = text
    .toLowerCase()
    .match(/\b(?:discuss|about|regarding)\s+(?:the\s+|a\s+|an\s+|our\s+)?([a-z0-9 '\-]{3,50}?)(?=\?|\.|,|!|$|\s+on\s|\s+at\s|\s+tomorrow|\s+today)/);
  return m ? m[1].trim() : null;
}

export function deadlineTask(text: string): string | null {
  const t = text.toLowerCase();
  let m = t.match(/\b(confirm|pay|send|submit|clear|renew)\s+(?:the\s+|our\s+|my\s+)?([a-z0-9 '\-]{3,50}?)\s+(?:by|before|on|until|till|tak)\b/);
  if (m) return cap(`${m[1]} ${m[2].trim()}`);
  m = t.match(/\b([a-z0-9 '\-]{3,40}?)\s+(?:is\s+)?due\b/);
  if (m) return cap(m[1].replace(/^(reminder:?|the|your|our)\s+/, "").trim());
  return null;
}
