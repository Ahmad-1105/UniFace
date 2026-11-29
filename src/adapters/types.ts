import type { ChannelId } from "@/lib/types";

/** One normalised incoming message, whatever the source platform. */
export type IncomingMessage = {
  channel: ChannelId;
  contactExternalId: string;
  contactName: string;
  text: string;
  externalId: string | null;
  sentAt: Date;
};

export type SendResult = { status: "sent" | "simulated"; externalId?: string };

export interface ChannelAdapter {
  id: ChannelId;
  label: string;
  /** True when real credentials are configured. */
  isLive(): boolean;
  /** Human-readable note about how this channel receives messages. */
  note(): string;
  /** Pull-based channels return new messages here. Push-based (webhook) channels return []. */
  fetchNewMessages(): Promise<IncomingMessage[]>;
  sendMessage(contactExternalId: string, text: string): Promise<SendResult>;
}

/** Contacts created by seed data or the simulator use "demo-" ids and are never sent to a real API. */
export function isDemoContact(externalId: string): boolean {
  return externalId.startsWith("demo-");
}
