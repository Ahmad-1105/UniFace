// WhatsApp Cloud API adapter (Meta). Push-based: messages arrive at
// /api/webhooks/whatsapp. Sending uses the Graph API.
import { isDemoContact, type ChannelAdapter, type IncomingMessage } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

function creds() {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  return token && phoneId ? { token, phoneId } : null;
}

export const whatsapp: ChannelAdapter = {
  id: "whatsapp",
  label: "WhatsApp",
  isLive: () => creds() !== null,
  note: () =>
    creds() ? "Live: receiving via Meta webhook at /api/webhooks/whatsapp" : "Demo mode: add WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID to go live",

  async fetchNewMessages() {
    return []; // webhook-based
  },

  async sendMessage(contactExternalId, text) {
    const c = creds();
    if (!c || isDemoContact(contactExternalId)) return { status: "simulated" };
    const res = await fetch(`${GRAPH}/${c.phoneId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.token}` },
      body: JSON.stringify({ messaging_product: "whatsapp", to: contactExternalId, type: "text", text: { body: text } }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`WhatsApp send failed (${res.status})`);
    const data = (await res.json()) as { messages?: { id: string }[] };
    return { status: "sent", externalId: data.messages?.[0]?.id };
  },
};

type WaWebhook = {
  entry?: {
    changes?: {
      value?: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: { id: string; from: string; timestamp: string; type: string; text?: { body: string } }[];
      };
    }[];
  }[];
};

/** Normalise a WhatsApp Cloud API webhook payload. */
export function parseWhatsAppWebhook(body: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of (body as WaWebhook).entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value;
      for (const m of v?.messages ?? []) {
        if (m.type !== "text" || !m.text?.body) continue;
        const name = v?.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ?? `+${m.from}`;
        out.push({
          channel: "whatsapp",
          contactExternalId: m.from,
          contactName: name,
          text: m.text.body,
          externalId: m.id,
          sentAt: new Date(Number(m.timestamp) * 1000),
        });
      }
    }
  }
  return out;
}
