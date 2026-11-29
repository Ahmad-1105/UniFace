// Instagram Messaging API adapter (Meta). Push-based: messages arrive at
// /api/webhooks/instagram. Sending uses the Graph API Send API.
import { isDemoContact, type ChannelAdapter, type IncomingMessage } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

function token(): string | null {
  return process.env.INSTAGRAM_TOKEN?.trim() || null;
}

export const instagram: ChannelAdapter = {
  id: "instagram",
  label: "Instagram",
  isLive: () => token() !== null,
  note: () => (token() ? "Live: receiving via Meta webhook at /api/webhooks/instagram" : "Demo mode: add INSTAGRAM_TOKEN to go live"),

  async fetchNewMessages() {
    return []; // webhook-based
  },

  async sendMessage(contactExternalId, text) {
    const t = token();
    if (!t || isDemoContact(contactExternalId)) return { status: "simulated" };
    const res = await fetch(`${GRAPH}/me/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
      body: JSON.stringify({ recipient: { id: contactExternalId }, message: { text } }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Instagram send failed (${res.status})`);
    const data = (await res.json()) as { message_id?: string };
    return { status: "sent", externalId: data.message_id };
  },
};

type IgWebhook = {
  entry?: {
    messaging?: { sender: { id: string }; timestamp: number; message?: { mid: string; text?: string; is_echo?: boolean } }[];
  }[];
};

/** Normalise an Instagram messaging webhook payload. */
export function parseInstagramWebhook(body: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of (body as IgWebhook).entry ?? []) {
    for (const ev of entry.messaging ?? []) {
      if (!ev.message?.text || ev.message.is_echo) continue;
      out.push({
        channel: "instagram",
        contactExternalId: ev.sender.id,
        contactName: `Instagram user ${ev.sender.id.slice(-4)}`,
        text: ev.message.text,
        externalId: ev.message.mid,
        sentAt: new Date(ev.timestamp),
      });
    }
  }
  return out;
}
