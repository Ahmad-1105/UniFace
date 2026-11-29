// All AI features. Uses the configured LLM when a key is set, otherwise (or on
// any LLM failure) the built-in local engine, so the app always works.
import { z } from "zod";
import { db } from "./db";
import { complete, llmEnabledFor } from "./llm";
import { answerLocal, draftLocal, extractLocal } from "./local-ai";
import { nowDescription, TZ } from "./time";
import type { CommitmentDTO, ChannelId, ExtractedItem, Tone } from "./types";

// ---------- draft ----------

export type DraftResult = { text: string; source: "llm" | "local"; note?: string };

export async function draftReply(conversationId: string, toneOverride?: Tone): Promise<DraftResult> {
  const convo = await db.conversation.findUnique({
    where: { id: conversationId },
    include: { contact: true, messages: { orderBy: { sentAt: "desc" }, take: 10 } },
  });
  if (!convo) throw new Error("Conversation not found");
  const settings = await db.settings.findUnique({ where: { id: 1 } });
  const ownerName = settings?.ownerName ?? "Owner";
  const businessName = settings?.businessName ?? "My Business";
  const tone = toneOverride ?? ((settings?.tone as Tone) || "friendly");
  const messages = convo.messages.reverse().map((m) => ({ direction: m.direction as "in" | "out", text: m.text }));

  const local = (note?: string): DraftResult => ({
    text: draftLocal({ messages, contactName: convo.contact.name, ownerName, businessName, tone }),
    source: "local",
    note,
  });
  if (!llmEnabledFor("draft")) return local();

  const system =
    `You write replies on behalf of ${ownerName}, who runs ${businessName}. Write as ${ownerName} in the first person ("I" / "we"). ` +
    `Never mention ${ownerName} in the third person. ` +
    `Reply to the customer's most recent message(s) in a ${tone} tone and address what they actually asked. ` +
    `Be concise (under 80 words). Never invent or promise prices, stock, availability, opening hours, or which products the business offers: ` +
    `say you will confirm instead. If information is missing, ask the customer one clear question. ` +
    `Reply in the same language as the customer: English, or Roman Urdu (Urdu written in Latin letters) if they wrote in Roman Urdu. Output only the message text.`;
  const transcript = messages.map((m) => `${m.direction === "in" ? convo.contact.name : ownerName}: ${m.text}`).join("\n");
  const user = `Current time: ${nowDescription()}\n\nConversation:\n${transcript}`;
  let lastError = "AI unavailable";
  // Free-tier models often return a brief 503 "high demand"; retry once before falling back.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const out = (await complete({ system, user })).trim();
      if (out) return { text: out, source: "llm" };
      lastError = "AI returned an empty reply";
    } catch (e) {
      lastError = e instanceof Error ? e.message : "AI unavailable";
      if (!/\b(503|500)\b/.test(lastError)) break; // don't retry quota/auth errors or timeouts
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return local(lastError);
}

// ---------- extraction ----------

const itemsSchema = z.object({
  items: z.array(
    z.object({
      type: z.enum(["order", "meeting", "deadline"]),
      title: z.string().min(1).max(120),
      details: z.string().max(500).nullable().optional(),
      dueAt: z.string().datetime({ offset: true }).nullable().optional(),
      allDay: z.boolean().optional(),
    }),
  ),
});

function parseJson(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(cleaned);
}

export async function extractCommitments(text: string, contactName: string, context: string[] = []): Promise<ExtractedItem[]> {
  if (!llmEnabledFor("extract")) return extractLocal(text, contactName, context);

  const system =
    `You extract business commitments from a customer message for a small business owner. Output JSON only: ` +
    `{"items":[{"type":"order"|"meeting"|"deadline","title":string,"details":string|null,"dueAt":ISO8601 with offset|null,"allDay":boolean}]}. ` +
    `Current time: ${nowDescription()}. Resolve relative dates ("tomorrow", "Thursday", "kal") in ${TZ}. ` +
    `If a day is given without a time, set allDay true and use 00:00 local time. ` +
    `Return {"items":[]} if the message contains no order, meeting or deadline. Do not guess. Messages may be English or Roman Urdu.`;
  const user = `Contact: ${contactName}\nEarlier messages: ${context.join(" | ") || "none"}\nMessage: ${text}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const parsed = itemsSchema.safeParse(parseJson(await complete({ system, user, json: true })));
      if (parsed.success) {
        return parsed.data.items.map((i) => ({
          type: i.type,
          title: i.title,
          details: i.details ?? null,
          dueAt: i.dueAt ? new Date(i.dueAt).toISOString() : null,
          allDay: i.allDay ?? false,
        }));
      }
    } catch {
      // retry once, then fall back
    }
  }
  return extractLocal(text, contactName, context);
}

/** Extract commitments for every unprocessed incoming message. Safe to call repeatedly. */
export async function processPendingMessages(): Promise<number> {
  const pending = await db.message.findMany({
    where: { processed: false, direction: "in" },
    include: { conversation: { include: { contact: true } } },
    orderBy: { sentAt: "asc" },
    take: 25,
  });
  let created = 0;
  for (const m of pending) {
    const earlier = await db.message.findMany({
      where: { conversationId: m.conversationId, direction: "in", sentAt: { lt: m.sentAt } },
      orderBy: { sentAt: "desc" },
      take: 3,
    });
    const items = await extractCommitments(m.text, m.conversation.contact.name, earlier.reverse().map((e) => e.text));
    await db.$transaction(async (tx) => {
      for (const item of items) {
        const exists = await tx.commitment.findFirst({ where: { sourceMessageId: m.id, title: item.title } });
        if (exists) continue;
        await tx.commitment.create({
          data: {
            type: item.type,
            title: item.title,
            details: item.details,
            dueAt: item.dueAt ? new Date(item.dueAt) : null,
            allDay: item.allDay ?? false,
            contactName: m.conversation.contact.name,
            channel: m.conversation.channel,
            conversationId: m.conversationId,
            sourceMessageId: m.id,
          },
        });
        created++;
      }
      await tx.message.update({ where: { id: m.id }, data: { processed: true } });
    });
  }
  return created;
}

// ---------- Ask Uniface ----------

export async function answerQuestion(question: string): Promise<string> {
  const commitments = await db.commitment.findMany({ orderBy: { dueAt: "asc" } });
  const dtos: CommitmentDTO[] = commitments.map((c) => ({
    id: c.id,
    type: c.type as CommitmentDTO["type"],
    title: c.title,
    details: c.details,
    dueAt: c.dueAt?.toISOString() ?? null,
    allDay: c.allDay,
    contactName: c.contactName,
    channel: c.channel as ChannelId,
    conversationId: c.conversationId,
  }));
  const unreadConvos = await db.conversation.findMany({
    where: { unread: true },
    include: { contact: true, messages: { orderBy: { sentAt: "desc" }, take: 1 } },
  });
  const unread = unreadConvos.map((c) => ({ contactName: c.contact.name, channel: c.channel, preview: (c.messages[0]?.text ?? "").slice(0, 60) }));

  const local = () => answerLocal(question, dtos, unread);
  if (!llmEnabledFor("ask")) return local();

  const recent = await db.message.findMany({
    orderBy: { sentAt: "desc" },
    take: 30,
    include: { conversation: { include: { contact: true } } },
  });
  const data = [
    "COMMITMENTS:",
    ...dtos.map((c) => `- [${c.type}] ${c.title} | due: ${c.dueAt ?? "none"}${c.allDay ? " (all day)" : ""} | ${c.contactName} via ${c.channel}`),
    "RECENT MESSAGES (newest first):",
    ...recent.map((m) => `- ${m.sentAt.toISOString()} ${m.direction === "in" ? "from" : "to"} ${m.conversation.contact.name} (${m.conversation.channel}): ${m.text}`),
    "UNREAD CONVERSATIONS:",
    ...unread.map((u) => `- ${u.contactName} (${u.channel})`),
  ].join("\n");
  const system =
    `Answer the owner's question using only the data below. If the answer is not in the data, say so. Be brief and list items with times, shown in ${TZ} local time. ` +
    `Answer in the same language as the question (English or Roman Urdu). Current time: ${nowDescription()}.`;
  try {
    const out = (await complete({ system, user: `${data}\n\nQUESTION: ${question}` })).trim();
    return out || local();
  } catch {
    return local();
  }
}
