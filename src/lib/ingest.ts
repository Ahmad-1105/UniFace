// Stores normalised incoming messages from any adapter, then extracts commitments.
import { adapters, setChannelError } from "@/adapters";
import type { IncomingMessage } from "@/adapters/types";
import { processPendingMessages } from "./ai";
import { db } from "./db";
import { runtime } from "./runtime";

export async function ingest(items: IncomingMessage[]): Promise<number> {
  let created = 0;
  for (const m of items) {
    const contact = await db.contact.upsert({
      where: { channel_externalId: { channel: m.channel, externalId: m.contactExternalId } },
      update: {},
      create: { name: m.contactName, channel: m.channel, externalId: m.contactExternalId },
    });
    let convo = await db.conversation.findFirst({ where: { contactId: contact.id } });
    if (!convo) {
      convo = await db.conversation.create({ data: { contactId: contact.id, channel: m.channel, lastMessageAt: m.sentAt } });
    }
    if (m.externalId) {
      const dup = await db.message.findFirst({ where: { conversationId: convo.id, externalId: m.externalId } });
      if (dup) continue;
    }
    await db.message.create({
      data: { conversationId: convo.id, direction: "in", text: m.text, externalId: m.externalId, sentAt: m.sentAt, status: "received" },
    });
    await db.conversation.update({
      where: { id: convo.id },
      data: { unread: true, lastMessageAt: m.sentAt > convo.lastMessageAt ? m.sentAt : convo.lastMessageAt },
    });
    created++;
  }
  if (created) await processPendingMessages();
  return created;
}

export type SyncResult = { newMessages: number };

/** Pull from every live pull-based adapter. Concurrent calls share one run. */
export function runSync(): Promise<SyncResult> {
  if (runtime.syncInFlight) return runtime.syncInFlight as Promise<SyncResult>;
  const run = (async () => {
    let newMessages = 0;
    for (const a of Object.values(adapters)) {
      if (!a.isLive()) continue;
      try {
        newMessages += await ingest(await a.fetchNewMessages());
        setChannelError(a.id, null);
      } catch (e) {
        setChannelError(a.id, e instanceof Error ? e.message : "Sync failed");
      }
    }
    await processPendingMessages();
    return { newMessages };
  })().finally(() => {
    runtime.syncInFlight = null;
  });
  runtime.syncInFlight = run;
  return run;
}
