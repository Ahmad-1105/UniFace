"use client";

import { useEffect, useRef, useState } from "react";
import { api, fmtDayHeading, fmtTime, dayKeyOf, dayDiff } from "@/lib/client";
import { TONES, type ChannelId, type CommitmentDTO, type MessageDTO, type Tone } from "@/lib/types";
import { Avatar, CHANNEL_META, ChannelBadge, Spinner, TYPE_META } from "./ui";

export type ThreadData = {
  id: string;
  channel: ChannelId;
  contactName: string;
  isDemoContact: boolean;
  messages: MessageDTO[];
};

type Props = {
  thread: ThreadData;
  commitments: CommitmentDTO[];
  tone: Tone;
  tz: string;
  liveChannel: boolean;
  aiLabel: string;
  onToneChange: (t: Tone) => void;
  onSent: (m: MessageDTO) => void;
  onError: (msg: string) => void;
};

function statusLabel(m: MessageDTO, channel: ChannelId): string {
  if (m.status === "sent") return `Sent via ${CHANNEL_META[channel].label}`;
  if (m.status === "simulated") return "Simulated (demo)";
  return "";
}

function whenLabel(c: CommitmentDTO, tz: string): string {
  if (!c.dueAt) return "No date";
  const d = dayDiff(c.dueAt, tz);
  const day = d === 0 ? "Today" : d === 1 ? "Tomorrow" : new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(new Date(c.dueAt));
  return c.allDay ? day : `${day}, ${fmtTime(c.dueAt, tz)}`;
}

export default function Thread({ thread, commitments, tone, tz, liveChannel, aiLabel, onToneChange, onSent, onError }: Props) {
  const [draft, setDraft] = useState("");
  const [draftSource, setDraftSource] = useState<{ source: "llm" | "local"; note: string | null } | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Reset the draft when switching conversations.
  // Effects must return nothing (or a cleanup fn), so use block bodies.
  // Note: newer Chrome versions return a Promise from scrollIntoView().
  useEffect(() => {
    setDraft("");
    setDraftSource(null);
  }, [thread.id]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [thread.id, thread.messages.length]);

  async function generate() {
    setDrafting(true);
    try {
      const r = await api<{ draft: string; source: "llm" | "local"; note: string | null }>("/api/draft", { body: { conversationId: thread.id, tone } });
      setDraft(r.draft);
      setDraftSource({ source: r.source, note: r.note });
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not draft a reply");
    } finally {
      setDrafting(false);
    }
  }

  async function send() {
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    try {
      const r = await api<{ message: MessageDTO }>("/api/send", { body: { conversationId: thread.id, text } });
      setDraft("");
      setDraftSource(null);
      onSent(r.message);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not send");
    } finally {
      setSending(false);
    }
  }

  const mine = commitments.filter((c) => c.conversationId === thread.id);
  const willSimulate = thread.isDemoContact || !liveChannel;

  let lastDay = "";
  return (
    <section className="flex min-w-0 flex-1 flex-col bg-white/40">
      <header className="flex items-center gap-3 border-b border-brown-light/40 bg-white/70 px-5 py-3">
        <Avatar name={thread.contactName} channel={thread.channel} size="lg" />
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{thread.contactName}</h2>
          <div className="flex items-center gap-2">
            <ChannelBadge channel={thread.channel} />
            {willSimulate && <span className="text-[11px] text-ink/50">Demo contact · replies are simulated</span>}
          </div>
        </div>
      </header>

      <div className="scroll-thin flex-1 space-y-2 overflow-y-auto px-6 py-4">
        {thread.messages.map((m) => {
          const key = dayKeyOf(m.sentAt, tz);
          const heading = key !== lastDay ? fmtDayHeading(m.sentAt, tz) : null;
          lastDay = key;
          const out = m.direction === "out";
          return (
            <div key={m.id}>
              {heading && <div className="my-3 text-center text-[11px] font-medium uppercase tracking-wide text-ink/40">{heading}</div>}
              <div className={`flex ${out ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[75%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm shadow-sm ${
                    out ? "rounded-br-sm bg-brown text-white" : "rounded-bl-sm bg-white text-ink"
                  }`}
                >
                  {m.text}
                  <div className={`mt-1 text-right text-[10px] ${out ? "text-white/70" : "text-ink/40"}`}>
                    {fmtTime(m.sentAt, tz)}
                    {out && statusLabel(m, thread.channel) ? ` · ${statusLabel(m, thread.channel)}` : ""}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-brown-light/40 bg-white/80 px-5 py-3">
        {mine.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {mine.map((c) => (
              <span key={c.id} className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${TYPE_META[c.type].badge}`}>
                {TYPE_META[c.type].icon} {c.title} · {whenLabel(c, tz)}
              </span>
            ))}
          </div>
        )}
        <div className="mb-2 flex items-center gap-2">
          <button
            onClick={generate}
            disabled={drafting}
            className="flex items-center gap-2 rounded-lg bg-brown px-3 py-1.5 text-sm font-medium text-white hover:bg-brown-dark disabled:opacity-60"
          >
            {drafting ? <Spinner /> : "✨"} {drafting ? "Drafting..." : "Generate reply"}
          </button>
          {draftSource && draft && (
            <span
              title={draftSource.note ?? undefined}
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                draftSource.source === "llm" ? "bg-violet-100 text-violet-800" : draftSource.note ? "bg-amber-100 text-amber-900" : "bg-brown-light/30 text-brown"
              }`}
            >
              {draftSource.source === "llm" ? `Written by ${aiLabel}` : draftSource.note ? "Local engine (AI unavailable, retry)" : "Local engine"}
            </span>
          )}
          <div className="ml-auto flex rounded-lg border border-brown-light/60 p-0.5 text-xs" role="radiogroup" aria-label="Reply tone">
            {TONES.map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={tone === t}
                onClick={() => onToneChange(t)}
                className={`rounded-md px-2.5 py-1 capitalize ${tone === t ? "bg-brown text-white" : "text-brown hover:bg-cream"}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
          }}
          placeholder="Write a reply, or click Generate reply. Nothing is sent until you press Send."
          rows={3}
          maxLength={4000}
          className="w-full resize-none rounded-xl border border-brown-light/60 bg-white px-3 py-2 text-sm outline-none focus:border-brown focus:ring-2 focus:ring-brown/20"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[11px] text-ink/45">
            {willSimulate ? "Demo: reply is saved to the thread" : `Will send via ${CHANNEL_META[thread.channel].label}`} · Ctrl+Enter to send
          </span>
          <button
            onClick={send}
            disabled={!draft.trim() || sending}
            className="flex items-center gap-2 rounded-lg bg-ink px-4 py-1.5 text-sm font-medium text-white hover:bg-brown-dark disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending && <Spinner />} Send
          </button>
        </div>
      </div>
    </section>
  );
}
