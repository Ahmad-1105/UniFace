"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner } from "./ui";

const SUGGESTIONS = ["What am I doing today?", "What's the schedule for Thursday?", "Any orders this week?", "Who is waiting for a reply?", "Kal kya hai?"];

export default function AskBar({ onError, scheduleOpen, onToggleSchedule }: { onError: (m: string) => void; scheduleOpen: boolean; onToggleSchedule: () => void }) {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<{ q: string; a: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function ask(question: string) {
    const text = question.trim();
    if (!text) return;
    setLoading(true);
    try {
      const r = await api<{ answer: string }>("/api/ask", { body: { question: text } });
      setAnswer({ q: text, a: r.answer });
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not answer");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="border-b border-brown-light/40 bg-white/70 px-5 py-3">
      <div className="flex items-center gap-3">
        <form
          className="flex flex-1 items-center gap-2 rounded-xl border border-brown-light/60 bg-white px-3 py-2 focus-within:border-brown focus-within:ring-2 focus-within:ring-brown/20"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <span aria-hidden>💬</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder='Ask Uniface... e.g. "What am I doing today?"'
            maxLength={500}
            className="flex-1 bg-transparent text-sm outline-none"
            aria-label="Ask Uniface"
          />
          <button type="submit" disabled={loading || !q.trim()} className="flex items-center gap-2 rounded-lg bg-brown px-3 py-1 text-sm font-medium text-white disabled:opacity-40">
            {loading && <Spinner />} Ask
          </button>
        </form>
        <button
          onClick={onToggleSchedule}
          className={`rounded-lg border px-3 py-2 text-sm font-medium ${scheduleOpen ? "border-brown bg-brown text-white" : "border-brown/30 bg-white text-brown hover:bg-cream"}`}
        >
          📅 Schedule
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => {
              setQ(s);
              ask(s);
            }}
            className="rounded-full bg-cream px-2.5 py-0.5 text-[11px] text-brown hover:bg-brown-light/40"
          >
            {s}
          </button>
        ))}
      </div>
      {answer && (
        <div className="animate-pop relative mt-3 rounded-xl bg-white p-4 text-sm shadow-sm ring-1 ring-brown-light/40">
          <button className="absolute right-3 top-2 text-ink/40 hover:text-ink" onClick={() => setAnswer(null)} aria-label="Close answer">
            ✕
          </button>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-brown/70">{answer.q}</p>
          <p className="whitespace-pre-wrap leading-relaxed">{answer.a}</p>
        </div>
      )}
    </div>
  );
}
