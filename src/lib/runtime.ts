// In-memory process state shared across API routes (Next.js may load route
// modules separately, so this lives on globalThis).
import type { ChannelId } from "./types";

type Runtime = {
  channelErrors: Partial<Record<ChannelId, string>>;
  syncInFlight: Promise<unknown> | null;
  simulateIndex: number;
  telegramWebhookCleared: boolean;
  initInFlight: Promise<void> | null;
};

const g = globalThis as unknown as { __uniface?: Runtime };

export const runtime: Runtime = (g.__uniface ??= {
  channelErrors: {},
  syncInFlight: null,
  simulateIndex: 0,
  telegramWebhookCleared: false,
  initInFlight: null,
});
