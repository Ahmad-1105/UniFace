// Telegram Bot API adapter. Pull-based via getUpdates, so no public URL is needed.
import { db } from "@/lib/db";
import { runtime } from "@/lib/runtime";
import { isDemoContact, type ChannelAdapter, type IncomingMessage } from "./types";

const API = "https://api.telegram.org";

function token(): string | null {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || null;
}

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string; error_code?: number };
  if (!data.ok) {
    if (data.error_code === 401) throw new Error("Telegram token is invalid");
    if (data.error_code === 409) throw new Error("Telegram bot is being polled elsewhere or has a webhook set");
    throw new Error(`Telegram ${method} failed${data.error_code ? ` (${data.error_code})` : ""}`);
  }
  return data.result as T;
}

type TgUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    date: number;
    text?: string;
    caption?: string;
    chat: { id: number; first_name?: string; last_name?: string; username?: string; title?: string };
    from?: { first_name?: string; last_name?: string; username?: string; is_bot?: boolean };
  };
};

export const telegram: ChannelAdapter = {
  id: "telegram",
  label: "Telegram",
  isLive: () => token() !== null,
  note: () => (token() ? "Live: polling the Telegram Bot API every few seconds" : "Demo mode: add TELEGRAM_BOT_TOKEN to .env to go live"),

  async fetchNewMessages() {
    if (!token()) return [];
    if (!runtime.telegramWebhookCleared) {
      // getUpdates does not work while a webhook is set.
      await call("deleteWebhook", { drop_pending_updates: false });
      runtime.telegramWebhookCleared = true;
    }
    const settings = await db.settings.findUnique({ where: { id: 1 } });
    const offset = settings?.telegramOffset ?? 0;
    const updates = await call<TgUpdate[]>("getUpdates", { offset, timeout: 0, allowed_updates: ["message"] });
    if (!updates.length) return [];

    const out: IncomingMessage[] = [];
    for (const u of updates) {
      const m = u.message;
      const text = m?.text ?? m?.caption;
      if (!m || !text || m.from?.is_bot) continue;
      const name =
        m.chat.title ||
        [m.chat.first_name ?? m.from?.first_name, m.chat.last_name ?? m.from?.last_name].filter(Boolean).join(" ") ||
        m.chat.username ||
        "Telegram user";
      out.push({
        channel: "telegram",
        contactExternalId: String(m.chat.id),
        contactName: name,
        text,
        externalId: String(m.message_id),
        sentAt: new Date(m.date * 1000),
      });
    }
    const nextOffset = Math.max(...updates.map((u) => u.update_id)) + 1;
    await db.settings.upsert({ where: { id: 1 }, update: { telegramOffset: nextOffset }, create: { id: 1, telegramOffset: nextOffset } });
    return out;
  },

  async sendMessage(contactExternalId, text) {
    if (!token() || isDemoContact(contactExternalId)) return { status: "simulated" };
    const r = await call<{ message_id: number }>("sendMessage", { chat_id: contactExternalId, text });
    return { status: "sent", externalId: String(r.message_id) };
  },
};
