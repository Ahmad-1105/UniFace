import { db } from "@/lib/db";
import { fail, ok } from "@/lib/http";
import type { MessageDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

// Returns the thread and marks it as read.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const convo = await db.conversation.findUnique({
    where: { id },
    include: { contact: true, messages: { orderBy: { sentAt: "asc" } } },
  });
  if (!convo) return fail("Conversation not found", 404);
  if (convo.unread) await db.conversation.update({ where: { id }, data: { unread: false } });

  const messages: MessageDTO[] = convo.messages.map((m) => ({
    id: m.id,
    direction: m.direction as "in" | "out",
    text: m.text,
    status: m.status,
    sentAt: m.sentAt.toISOString(),
  }));
  return ok({
    id: convo.id,
    channel: convo.channel,
    contactName: convo.contact.name,
    isDemoContact: convo.contact.externalId.startsWith("demo-"),
    messages,
  });
}
