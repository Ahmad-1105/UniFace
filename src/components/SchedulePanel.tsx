"use client";

import { dayDiff, dayKeyOf, fmtDayHeading, fmtTime } from "@/lib/client";
import type { CommitmentDTO } from "@/lib/types";
import { CHANNEL_META, TYPE_META } from "./ui";

type Props = {
  commitments: CommitmentDTO[];
  tz: string;
  highlightIds: Set<string>;
  onOpen: (conversationId: string) => void;
};

export default function SchedulePanel({ commitments, tz, highlightIds, onOpen }: Props) {
  const upcoming = commitments.filter((c) => !c.dueAt || dayDiff(c.dueAt, tz) >= 0);
  const past = commitments.filter((c) => c.dueAt && dayDiff(c.dueAt, tz) < 0);

  const groups = new Map<string, { heading: string; items: CommitmentDTO[] }>();
  for (const c of upcoming) {
    const key = c.dueAt ? dayKeyOf(c.dueAt, tz) : "zzzz-nodate";
    if (!groups.has(key)) groups.set(key, { heading: c.dueAt ? fmtDayHeading(c.dueAt, tz) : "No date yet", items: [] });
    groups.get(key)!.items.push(c);
  }
  const sorted = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [, g] of sorted) g.items.sort((a, b) => Number(b.allDay) - Number(a.allDay) || (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));

  return (
    <aside className="scroll-thin flex w-80 shrink-0 flex-col overflow-y-auto border-l border-brown-light/40 bg-white/60">
      <div className="sticky top-0 z-10 border-b border-brown-light/30 bg-white/90 px-5 py-3 backdrop-blur">
        <h2 className="font-display text-lg text-brown-dark">Schedule</h2>
        <p className="text-[11px] text-ink/50">Orders, meetings and deadlines found in your chats</p>
      </div>
      {!upcoming.length && <p className="p-6 text-center text-sm text-ink/50">Nothing scheduled yet. New orders and meetings will appear here automatically.</p>}
      <div className="space-y-4 p-4">
        {sorted.map(([key, g]) => (
          <div key={key}>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-brown/70">{g.heading}</h3>
            <ul className="space-y-1.5">
              {g.items.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => c.conversationId && onOpen(c.conversationId)}
                    className={`w-full rounded-xl bg-white p-3 text-left shadow-sm ring-1 transition hover:ring-brown/40 ${
                      highlightIds.has(c.id) ? "animate-pop ring-2 ring-amber-400" : "ring-brown-light/30"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${TYPE_META[c.type].badge}`}>
                        {TYPE_META[c.type].icon} {TYPE_META[c.type].label}
                      </span>
                      <span className="ml-auto text-[11px] font-medium text-ink/60">{!c.dueAt ? "" : c.allDay ? "All day" : fmtTime(c.dueAt, tz)}</span>
                    </div>
                    <p className="mt-1 text-sm font-medium leading-snug">{c.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink/55">
                      <span className={`h-1.5 w-1.5 rounded-full ${CHANNEL_META[c.channel].dot}`} />
                      {c.contactName} · {CHANNEL_META[c.channel].label}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {past.length > 0 && <p className="text-center text-[11px] text-ink/40">{past.length} past item{past.length > 1 ? "s" : ""} hidden</p>}
      </div>
    </aside>
  );
}
