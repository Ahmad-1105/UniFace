import { channelStatuses } from "@/adapters";
import { db } from "./db";
import { llmInfo } from "./llm";
import { ensureInitialized } from "./seed";
import { TZ } from "./time";
import type { AppState, ChannelId, CommitmentDTO, Tone } from "./types";

export async function getAppState(): Promise<AppState> {
  await ensureInitialized();
  const [settings, convos, commitments] = await Promise.all([
    db.settings.findUnique({ where: { id: 1 } }),
    db.conversation.findMany({
      orderBy: { lastMessageAt: "desc" },
      include: { contact: true, messages: { orderBy: { sentAt: "desc" }, take: 1 } },
    }),
    db.commitment.findMany({ orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }] }),
  ]);

  return {
    settings: {
      ownerName: settings?.ownerName ?? "Owner",
      businessName: settings?.businessName ?? "My Business",
      tone: (settings?.tone as Tone) ?? "friendly",
    },
    conversations: convos.map((c) => ({
      id: c.id,
      channel: c.channel as ChannelId,
      contactName: c.contact.name,
      lastMessageAt: c.lastMessageAt.toISOString(),
      unread: c.unread,
      preview: c.messages[0]?.text ?? "",
      previewDirection: (c.messages[0]?.direction as "in" | "out") ?? "in",
    })),
    commitments: commitments.map(
      (c): CommitmentDTO => ({
        id: c.id,
        type: c.type as CommitmentDTO["type"],
        title: c.title,
        details: c.details,
        dueAt: c.dueAt?.toISOString() ?? null,
        allDay: c.allDay,
        contactName: c.contactName,
        channel: c.channel as ChannelId,
        conversationId: c.conversationId,
      }),
    ),
    channels: channelStatuses(),
    ai: llmInfo(),
    timezone: TZ,
    isEmpty: convos.length === 0,
  };
}
