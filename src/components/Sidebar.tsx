"use client";

import type { AppState, ChannelId } from "@/lib/types";
import { CHANNEL_META, Spinner } from "./ui";

export type Filter = "all" | ChannelId;

type Props = {
  state: AppState;
  filter: Filter;
  onFilter: (f: Filter) => void;
  syncing: boolean;
  simulating: boolean;
  onSync: () => void;
  onSimulate: () => void;
  onCustomSimulate: () => void;
  onWipe: () => void;
};

export default function Sidebar({ state, filter, onFilter, syncing, simulating, onSync, onSimulate, onCustomSimulate, onWipe }: Props) {
  const unread = (f: Filter) => state.conversations.filter((c) => c.unread && (f === "all" || c.channel === f)).length;
  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "All chats" },
    ...state.channels.map((c) => ({ id: c.id as Filter, label: c.label })),
  ];

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-brown-light/40 bg-white/60">
      <div className="px-5 pb-4 pt-5">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-brown">Uniface</h1>
        <p className="text-xs text-brown/70">Every chat, one timeline.</p>
        <p className="mt-2 truncate text-xs font-medium text-ink/70">{state.settings.businessName}</p>
      </div>

      <nav className="px-3">
        {filters.map((f) => {
          const n = unread(f.id);
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              onClick={() => onFilter(f.id)}
              className={`mb-0.5 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${
                active ? "bg-brown text-white" : "text-ink hover:bg-brown-light/30"
              }`}
            >
              {f.id !== "all" && <span className={`h-2 w-2 rounded-full ${CHANNEL_META[f.id].dot}`} />}
              <span className="flex-1 text-left">{f.label}</span>
              {n > 0 && (
                <span className={`rounded-full px-2 text-xs font-semibold ${active ? "bg-white/25" : "bg-brown text-white"}`}>{n}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-4 space-y-2 px-4">
        <button
          onClick={onSync}
          disabled={syncing}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-brown/30 bg-white px-3 py-2 text-sm font-medium text-brown hover:bg-cream disabled:opacity-60"
        >
          {syncing ? <Spinner /> : "⟳"} Sync now
        </button>
        <div className="flex gap-1">
          <button
            onClick={onSimulate}
            disabled={simulating}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brown px-3 py-2 text-sm font-medium text-white hover:bg-brown-dark disabled:opacity-60"
          >
            {simulating ? <Spinner /> : "＋"} Simulate message
          </button>
          <button
            onClick={onCustomSimulate}
            title="Write a custom simulated message"
            className="rounded-lg bg-brown px-3 py-2 text-sm text-white hover:bg-brown-dark"
            aria-label="Custom simulated message"
          >
            ✎
          </button>
        </div>
      </div>

      <div className="mt-5 px-5">
        <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-brown/60">Channels</h2>
        <ul className="space-y-1.5">
          {state.channels.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-xs" title={c.error ?? c.note}>
              <span className={`h-2 w-2 rounded-full ${CHANNEL_META[c.id].dot}`} />
              <span className="flex-1">{c.label}</span>
              {c.error ? (
                <span className="rounded bg-rose-100 px-1.5 py-0.5 font-medium text-rose-800">Error</span>
              ) : c.mode === "live" ? (
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-800">Live</span>
              ) : (
                <span className="rounded bg-brown-light/30 px-1.5 py-0.5 font-medium text-brown">Demo</span>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-ink/50">AI: {state.ai.label}</p>
      </div>

      <div className="mt-auto space-y-3 p-4">
        <div className="rounded-xl bg-cream p-3 text-[11px] leading-relaxed text-ink/70">
          <p className="mb-1 font-semibold text-brown">🔒 Your data stays on this device</p>
          Messages are stored in a local SQLite file. Only orders, meetings and deadlines are extracted into your Schedule.
          {state.ai.mode === "llm"
            ? " Message text is sent to your configured AI provider only for the AI features you enabled (for example drafting replies)."
            : " AI runs locally: nothing is sent to any AI service."}
        </div>
        <button onClick={onWipe} className="w-full rounded-lg px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50">
          🗑 Wipe all my data
        </button>
      </div>
    </aside>
  );
}
