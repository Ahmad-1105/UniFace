// Built-in "local AI" engine: used when no LLM_API_KEY is set, and as a
// fallback if the LLM call fails. Deterministic, offline, English + Roman Urdu.
import type { CommitmentDTO, ExtractedItem, Tone } from "./types";
import { deadlineTask, describeWhen, detectIntent, detectLang, findItem, FLAVOUR_GIVEN_RE, meetingTopic, parseWhen, type Lang } from "./nlp";
import { formatDay, formatTime, startOfDay } from "./time";

// ---------- extraction ----------

export function extractLocal(text: string, contactName: string, context: string[] = [], now = new Date()): ExtractedItem[] {
  const intent = detectIntent(text);
  const when = parseWhen(text, now);
  const details = text.length > 160 ? `${text.slice(0, 157)}...` : text;

  if (intent === "order") {
    const item = findItem(text, context);
    return [
      {
        type: "order",
        title: item ? `${item.charAt(0).toUpperCase()}${item.slice(1)}` : `Order from ${contactName}`,
        details,
        dueAt: when ? when.date.toISOString() : null,
        allDay: when?.allDay ?? false,
      },
    ];
  }
  // Meetings and deadlines only count when a date or time is actually mentioned.
  if (intent === "meeting" && when) {
    const topic = meetingTopic(text);
    return [
      {
        type: "meeting",
        title: topic ? `Meeting with ${contactName}: ${topic}` : `Meeting with ${contactName}`,
        details,
        dueAt: when.date.toISOString(),
        allDay: when.allDay,
      },
    ];
  }
  if (intent === "deadline" && when) {
    return [
      {
        type: "deadline",
        title: deadlineTask(text) ?? `Deadline from ${contactName}`,
        details,
        dueAt: when.date.toISOString(),
        allDay: when.allDay,
      },
    ];
  }
  return [];
}

// ---------- reply drafting ----------

type DraftInput = {
  messages: { direction: "in" | "out"; text: string }[];
  contactName: string;
  ownerName: string;
  businessName: string;
  tone: Tone;
};

type Core = { full: string; short: string };

function englishCore(intent: string, text: string, context: string[], business: string): Core {
  const when = parseWhen(text);
  const whenText = when ? describeWhen(when, "en") : null;
  const item = findItem(text, context);
  switch (intent) {
    case "thanks":
      return {
        full: "You're very welcome! It means a lot to us. Let us know whenever you need anything else.",
        short: "You're welcome! Anytime.",
      };
    case "meeting": {
      const topic = meetingTopic(text);
      const what = topic ? `to discuss the ${topic}` : "to talk";
      return {
        full: `Thanks for reaching out. I've noted ${whenText ?? "your request"} ${what}. I'll confirm shortly. Is there anything you'd like me to prepare beforehand?`,
        short: `Noted${whenText ? ` for ${whenText}` : ""}. I'll confirm shortly.`,
      };
    }
    case "order": {
      const q = !whenText
        ? "When would you like it ready?"
        : /cake/i.test(item ?? "") && !FLAVOUR_GIVEN_RE.test(text + context.join(" "))
          ? "Do you have a flavour or design in mind?"
          : "Will you pick it up, or should we arrange delivery?";
      return {
        full: `Thank you for your order${item ? ` of ${item}` : ""}${whenText ? ` for ${whenText}` : ""}! I'll check availability and confirm shortly. ${q}`,
        short: `Noted${item ? `: ${item}` : ""}${whenText ? `, ${whenText}` : ""}. I'll confirm shortly. ${q}`,
      };
    }
    case "deadline": {
      const task = deadlineTask(text);
      return {
        full: `Noted, thank you. I'll make sure ${task ? `to ${task.charAt(0).toLowerCase()}${task.slice(1)}` : "this is done"} ${whenText ? `by ${whenText}` : "on time"} and let you know once it's done.`,
        short: `Noted, will do${whenText ? ` by ${whenText}` : ""}.`,
      };
    }
    case "delivery":
      return {
        full: `Thanks for the update! Someone will be here ${whenText ?? "when it arrives"} to receive it.`,
        short: `Thanks, noted${whenText ? ` for ${whenText}` : ""}.`,
      };
    case "price":
      return {
        full: `Thanks for your interest${item ? ` in the ${item}` : ""}! I'll confirm the exact price for you shortly. What date would you need it by?`,
        short: "I'll confirm the exact price shortly. What date do you need it by?",
      };
    case "hours": {
      const day = when ? describeWhen(when, "en") : null;
      return {
        full: `Thanks for asking! I'll confirm our opening hours${day ? ` for ${day}` : ""} and get back to you shortly.`,
        short: "I'll confirm our hours shortly.",
      };
    }
    case "inquiry":
      return {
        full: `Thanks for reaching out! We'd love to help${item ? ` with ${item}` : ""}. Could you share the date, number of people and any flavour preference?`,
        short: "We'd love to help. What date, how many people, and which flavour?",
      };
    case "greeting":
      return {
        full: `Thanks for messaging ${business}. How can I help you today?`,
        short: "How can I help?",
      };
    default:
      return {
        full: "Thanks for your message! Could you share a little more detail so I can help?",
        short: "Could you share a bit more detail?",
      };
  }
}

function urduCore(intent: string, text: string, context: string[], business: string): Core {
  const when = parseWhen(text);
  const whenText = when ? describeWhen(when, "ur") : null;
  const item = findItem(text, context);
  switch (intent) {
    case "thanks":
      return {
        full: "Bohat shukriya! Aap ka feedback humare liye bohat maine rakhta hai. Jab bhi kuch chahiye ho, zaroor batayein.",
        short: "Bohat shukriya!",
      };
    case "meeting":
      return {
        full: `Ji zaroor, maine ${whenText ?? "aap ki request"} note kar li hai. Main jald confirm kar deta hoon. Kya kuch pehle se tayyar rakhoon?`,
        short: `Ji, ${whenText ?? ""} note kar liya. Jald confirm karta hoon.`.replace("  ", " "),
      };
    case "order": {
      const q = !whenText
        ? "Aap ko kab tak chahiye?"
        : /cake/i.test(item ?? "") && !FLAVOUR_GIVEN_RE.test(text + context.join(" "))
          ? "Koi flavour ya design pasand hai?"
          : "Pickup karein ge ya delivery chahiye?";
      return {
        full: `Order ka shukriya! ${item ? `${item} ` : ""}${whenText ? `${whenText} ke liye ` : ""}note kar liya hai. Main availability check kar ke jald confirm karta hoon. ${q}`,
        short: `Note kar liya${item ? `: ${item}` : ""}${whenText ? `, ${whenText}` : ""}. Jald confirm karta hoon. ${q}`,
      };
    }
    case "deadline":
      return {
        full: `Ji, note kar liya. ${whenText ? `${whenText} tak` : "Waqt par"} kar doon ga aur confirm kar doon ga.`,
        short: `Ji, ${whenText ? `${whenText} tak` : "waqt par"} ho jayega.`,
      };
    case "delivery":
      return {
        full: `Update ka shukriya! ${whenText ? `${whenText} ` : ""}koi yahan maujood hoga receive karne ke liye.`,
        short: "Shukriya, note kar liya.",
      };
    case "price":
      return {
        full: "Shukriya! Exact price main aap ko thori der mein confirm karta hoon. Aap ko kis date tak chahiye?",
        short: "Price jald confirm karta hoon. Kis date tak chahiye?",
      };
    case "hours":
      return {
        full: "Poochne ka shukriya! Main timings confirm kar ke aap ko jald batata hoon.",
        short: "Timings jald confirm karta hoon.",
      };
    case "inquiry":
      return {
        full: "Ji, hum zaroor madad karein ge! Date, kitne logon ke liye aur flavour bata dein.",
        short: "Ji zaroor! Date, log aur flavour bata dein.",
      };
    case "greeting":
      return {
        full: `${business} se rabta karne ka shukriya. Bataiye, main kya madad kar sakta hoon?`,
        short: "Bataiye, kya madad karoon?",
      };
    default:
      return {
        full: "Message ka shukriya! Thori aur detail bata dein taa ke main madad kar sakoon.",
        short: "Thori detail bata dein?",
      };
  }
}

export function draftLocal(input: DraftInput): string {
  const incoming = input.messages.filter((m) => m.direction === "in");
  const latest = incoming[incoming.length - 1]?.text ?? "";
  const context = incoming.slice(-4, -1).map((m) => m.text);
  const first = input.contactName.split(" ")[0];
  const lang: Lang = detectLang(latest);

  // Use the latest message's intent, but fall back to earlier context ("do you do cakes?" then "for 12 people on Saturday").
  let focus = latest;
  let intent = detectIntent(latest);
  if (intent === "generic" && context.length) {
    focus = context[context.length - 1];
    intent = detectIntent(focus);
  }

  const core = lang === "ur" ? urduCore(intent, focus, context, input.businessName) : englishCore(intent, focus, context, input.businessName);

  if (input.tone === "short") return lang === "ur" ? `${first} ji, ${core.short.charAt(0).toLowerCase()}${core.short.slice(1)}` : `Hi ${first}! ${core.short}`;
  if (input.tone === "formal") {
    return lang === "ur"
      ? `Mohtaram ${first},\n\n${core.full}\n\nShukriya,\n${input.ownerName}, ${input.businessName}`
      : `Dear ${first},\n\n${core.full}\n\nKind regards,\n${input.ownerName}, ${input.businessName}`;
  }
  const greetedWithSalam = /\b(assalam|asalam|salam|aoa)\b/i.test(latest);
  if (lang === "ur") return `${greetedWithSalam ? "Walaikum assalam" : "Assalam o alaikum"} ${first}! ${core.full}`;
  return `${greetedWithSalam ? "Walaikum assalam" : "Hi"} ${first}! ${core.full}`;
}

// ---------- Ask Uniface ----------

const CHANNEL_LABEL: Record<string, string> = { whatsapp: "WhatsApp", instagram: "Instagram", telegram: "Telegram" };
const TYPE_LABEL: Record<string, string> = { order: "Order", meeting: "Meeting", deadline: "Deadline" };

type UnreadInfo = { contactName: string; channel: string; preview: string };

export function answerLocal(question: string, commitments: CommitmentDTO[], unread: UnreadInfo[], now = new Date()): string {
  const q = question.toLowerCase();
  const lang = detectLang(question);

  if (/\b(unread|reply|replied|respond|waiting|jawab|pending messages|who messaged)\b/.test(q)) {
    if (!unread.length) return lang === "ur" ? "Koi unread message nahi. Sab ka jawab ho chuka hai." : "No unread messages. You're all caught up.";
    const head = lang === "ur" ? `${unread.length} log jawab ka intezar kar rahe hain:` : `${unread.length} conversation${unread.length > 1 ? "s" : ""} waiting for a reply:`;
    return [head, ...unread.map((u) => `• ${u.contactName} (${CHANNEL_LABEL[u.channel] ?? u.channel}): "${u.preview}"`)].join("\n");
  }

  // Date range
  let from = startOfDay(0, now);
  let to: Date | null = null;
  let label = lang === "ur" ? "Aane wale dinon mein" : "Coming up";
  const when = parseWhen(q.replace(/\b(what|whats|what's)\b/g, ""), now);
  if (/\b(this week|week|hafte|haftay)\b/.test(q) && !/\b(haftay ko|hafte ko)\b/.test(q)) {
    to = startOfDay(7, now);
    label = lang === "ur" ? "Is hafte" : "This week";
  } else if (when) {
    from = startOfDay(when.offsetDays, now);
    to = startOfDay(when.offsetDays + 1, now);
    const d = describeWhen({ ...when, allDay: true }, lang);
    label = `${d.charAt(0).toUpperCase()}${d.slice(1)} (${formatDay(from)})`;
  }

  let type: string | null = null;
  if (/\b(orders?|deliver|deliveries)\b/.test(q)) type = "order";
  else if (/\b(meetings?|mulaqat|calls?)\b/.test(q)) type = "meeting";
  else if (/\b(deadlines?|due|invoices?|payments?|bills?)\b/.test(q)) type = "deadline";

  const items = commitments
    .filter((c) => c.dueAt && new Date(c.dueAt) >= from && (!to || new Date(c.dueAt) < to))
    .filter((c) => !type || c.type === type)
    .sort((a, b) => new Date(a.dueAt!).getTime() - new Date(b.dueAt!).getTime());
  const undated = to ? [] : commitments.filter((c) => !c.dueAt && (!type || c.type === type));

  const what = type ? `${TYPE_LABEL[type].toLowerCase()}s` : lang === "ur" ? "kaam" : "items";
  if (!items.length && !undated.length) {
    return lang === "ur" ? `${label} koi ${what} nahi hain.` : `${label}: nothing scheduled${type ? ` (no ${what})` : ""}.`;
  }

  const multiDay = !to || to.getTime() - from.getTime() > 86400000;
  const line = (c: CommitmentDTO) => {
    const d = c.dueAt ? new Date(c.dueAt) : null;
    const time = !d ? "No date" : c.allDay ? (multiDay ? `${formatDay(d)}, all day` : "All day") : multiDay ? `${formatDay(d)}, ${formatTime(d)}` : formatTime(d);
    const prefix = c.title.toLowerCase().startsWith(c.type) ? "" : `${TYPE_LABEL[c.type]}: `;
    return `• ${time} · ${prefix}${c.title} (${c.contactName}, ${CHANNEL_LABEL[c.channel] ?? c.channel})`;
  };
  const total = items.length + undated.length;
  const head = lang === "ur" ? `${label} aap ke ${total} ${what} hain:` : `${label} you have ${total} ${total === 1 ? what.replace(/s$/, "") : what}:`;
  return [head, ...items.map(line), ...undated.map(line)].join("\n");
}
