// Shared types used by both server and client code.

export const CHANNELS = ["whatsapp", "instagram", "telegram"] as const;
export type ChannelId = (typeof CHANNELS)[number];

export const TONES = ["friendly", "formal", "short"] as const;
export type Tone = (typeof TONES)[number];

export type CommitmentType = "order" | "meeting" | "deadline";

export type ExtractedItem = {
  type: CommitmentType;
  title: string;
  details: string | null;
  dueAt: string | null; // ISO 8601
  allDay?: boolean;
};

export type ChannelStatus = {
  id: ChannelId;
  label: string;
  mode: "live" | "demo";
  note: string;
  error?: string;
};

export type ConversationSummary = {
  id: string;
  channel: ChannelId;
  contactName: string;
  lastMessageAt: string;
  unread: boolean;
  preview: string;
  previewDirection: "in" | "out";
};

export type MessageDTO = {
  id: string;
  direction: "in" | "out";
  text: string;
  status: string;
  sentAt: string;
};

export type CommitmentDTO = {
  id: string;
  type: CommitmentType;
  title: string;
  details: string | null;
  dueAt: string | null;
  allDay: boolean;
  contactName: string;
  channel: ChannelId;
  conversationId: string | null;
};

export type AppState = {
  settings: { ownerName: string; businessName: string; tone: Tone };
  conversations: ConversationSummary[];
  commitments: CommitmentDTO[];
  channels: ChannelStatus[];
  ai: { mode: "local" | "llm"; label: string };
  timezone: string;
  isEmpty: boolean;
};
