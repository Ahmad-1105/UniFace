import { runtime } from "@/lib/runtime";
import type { ChannelId, ChannelStatus } from "@/lib/types";
import { instagram } from "./instagram";
import { telegram } from "./telegram";
import type { ChannelAdapter } from "./types";
import { whatsapp } from "./whatsapp";

export const adapters: Record<ChannelId, ChannelAdapter> = { whatsapp, instagram, telegram };

export function getAdapter(id: string): ChannelAdapter {
  const a = adapters[id as ChannelId];
  if (!a) throw new Error(`Unknown channel: ${id}`);
  return a;
}

const lastErrors = runtime.channelErrors;

export function setChannelError(id: ChannelId, error: string | null) {
  if (error) lastErrors[id] = error;
  else delete lastErrors[id];
}

export function channelStatuses(): ChannelStatus[] {
  return Object.values(adapters).map((a) => ({
    id: a.id,
    label: a.label,
    mode: a.isLive() ? "live" : "demo",
    note: a.note(),
    error: lastErrors[a.id],
  }));
}
