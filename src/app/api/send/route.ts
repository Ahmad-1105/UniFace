import { z } from "zod";
import { getAdapter } from "@/adapters";
import { db } from "@/lib/db";
import { errorMessage, fail, ok, readBody } from "@/lib/http";

const schema = z.object({ conversationId: z.string().min(1).max(64), text: z.string().trim().min(1).max(4000) });

export async function POST(req: Request) {
  const { data, error } = await readBody(req, schema);
  if (error) return error;

  const convo = await db.conversation.findUnique({ where: { id: data.conversationId }, include: { contact: true } });
  if (!convo) return fail("Conversation not found", 404);

  try {
    const result = await getAdapter(convo.channel).sendMessage(convo.contact.externalId, data.text);
    const now = new Date();
    const message = await db.message.create({
      data: {
        conversationId: convo.id,
        direction: "out",
        text: data.text,
        externalId: result.externalId ?? null,
        status: result.status,
        sentAt: now,
        processed: true,
      },
    });
    await db.conversation.update({ where: { id: convo.id }, data: { lastMessageAt: now, unread: false } });
    return ok({ message: { id: message.id, direction: "out", text: message.text, status: message.status, sentAt: message.sentAt.toISOString() } });
  } catch (e) {
    return fail(errorMessage(e), 502);
  }
}
