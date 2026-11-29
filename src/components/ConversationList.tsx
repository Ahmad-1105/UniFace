"use client";

import { fmtListTime } from "@/lib/client";
import type { ConversationSummary } from "@/lib/types";
import { Avatar, ChannelBadge } from "./ui";

type Props = {
  conversations: ConversationSummary[];
  selectedId: string | null;
  tz: string;
  onSelect: (id: string) => void;
};

export default function ConversationList({ conversations, selectedId, tz, onSelect }: Props) {
  if (!conversations.length) {
    return <div className="p-6 text-center text-sm text-ink/50">No conversations on this channel yet.</div>;
  }
  return (
    <ul className="divide-y divide-brown-light/20">
      {conversations.map((c) => {
        const active = c.id === selectedId;
        return (
          <li key={c.id}>
            <button
              onClick={() => onSelect(c.id)}
              className={`flex w-full gap-3 px-4 py-3 text-left transition ${active ? "bg-brown-light/30" : "hover:bg-cream"}`}
            >
              <Avatar name={c.contactName} channel={c.channel} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`truncate text-sm ${c.unread ? "font-semibold" : "font-medium"}`}>{c.contactName}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-ink/50">{fmtListTime(c.lastMessageAt, tz)}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  <p className={`flex-1 truncate text-xs ${c.unread ? "text-ink" : "text-ink/55"}`}>
                    {c.previewDirection === "out" && <span className="text-brown">You: </span>}
                    {c.preview}
                  </p>
                  {c.unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brown" aria-label="Unread" />}
                </div>
                <div className="mt-1">
                  <ChannelBadge channel={c.channel} />
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
