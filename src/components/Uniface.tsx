"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { AppState, ChannelId, MessageDTO, Tone } from "@/lib/types";
import AskBar from "./AskBar";
import ConversationList from "./ConversationList";
import SchedulePanel from "./SchedulePanel";
import Sidebar, { type Filter } from "./Sidebar";
import SimulateDialog from "./SimulateDialog";
import Thread, { type ThreadData } from "./Thread";
import { CHANNEL_META, Modal, Spinner, TYPE_META, Toasts, type ToastItem } from "./ui";

const POLL_MS = 8000;

export default function Uniface() {
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadData | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [showSim, setShowSim] = useState(false);
  const [showWipe, setShowWipe] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());

  const knownCommitments = useRef<Set<string> | null>(null);
  const knownLatest = useRef<Map<string, string> | null>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const toast = useCallback((text: string, kind: ToastItem["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const onError = useCallback((m: string) => toast(m, "error"), [toast]);

  const loadThread = useCallback(async (id: string) => {
    const t = await api<ThreadData>(`/api/conversations/${id}`);
    if (selectedRef.current === id) setThread(t);
  }, []);

  /** Fetch app state; announce new commitments and new incoming messages. */
  const refresh = useCallback(
    async (announce = true) => {
      const s = await api<AppState>("/api/state");
      const ids = new Set(s.commitments.map((c) => c.id));
      if (knownCommitments.current && announce) {
        const fresh = s.commitments.filter((c) => !knownCommitments.current!.has(c.id));
        if (fresh.length) {
          setHighlight(new Set(fresh.map((c) => c.id)));
          setTimeout(() => setHighlight(new Set()), 6000);
          setScheduleOpen(true);
          for (const c of fresh) toast(`${TYPE_META[c.type].icon} New ${TYPE_META[c.type].label.toLowerCase()} added to Schedule: ${c.title}`, "success");
        }
      }
      knownCommitments.current = ids;

      const latest = new Map(s.conversations.map((c) => [c.id, c.lastMessageAt]));
      if (knownLatest.current && announce) {
        for (const c of s.conversations) {
          const prev = knownLatest.current.get(c.id);
          if (c.previewDirection === "in" && prev !== c.lastMessageAt) {
            toast(`New ${CHANNEL_META[c.channel].label} message from ${c.contactName}`);
            if (selectedRef.current === c.id) loadThread(c.id).catch(() => {});
          }
        }
      }
      knownLatest.current = latest;
      setState(s);
      setLoadError(null);
      return s;
    },
    [toast, loadThread],
  );

  useEffect(() => {
    refresh(false).catch((e) => setLoadError(e instanceof Error ? e.message : "Could not load"));
  }, [refresh]);

  // Auto-poll: pull new messages from live channels every few seconds while the tab is visible.
  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        await api("/api/sync", { body: {} });
        await refresh();
      } catch {
        // stay quiet during background polling; the Sync button reports errors
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  async function selectConversation(id: string) {
    setSelectedId(id);
    selectedRef.current = id;
    setThreadLoading(true);
    try {
      await loadThread(id);
      setState((s) => (s ? { ...s, conversations: s.conversations.map((c) => (c.id === id ? { ...c, unread: false } : c)) } : s));
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not open conversation");
    } finally {
      setThreadLoading(false);
    }
  }

  async function syncNow() {
    setSyncing(true);
    try {
      const r = await api<{ newMessages: number }>("/api/sync", { body: {} });
      const s = await refresh();
      const errs = s.channels.filter((c) => c.error);
      if (errs.length) errs.forEach((c) => onError(`${c.label}: ${c.error}`));
      else if (!s.channels.some((c) => c.mode === "live")) toast("Synced. All channels are in demo mode (no tokens set).");
      else toast(r.newMessages ? `Synced ${r.newMessages} new message${r.newMessages > 1 ? "s" : ""}` : "Synced. No new messages.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function simulate(body: { channel?: ChannelId; contactName?: string; text?: string } = {}) {
    setSimulating(true);
    try {
      await api("/api/simulate", { body });
      await refresh();
      setShowSim(false);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Simulation failed");
    } finally {
      setSimulating(false);
    }
  }

  async function changeTone(tone: Tone) {
    setState((s) => (s ? { ...s, settings: { ...s.settings, tone } } : s));
    try {
      await api("/api/settings", { method: "PATCH", body: { tone } });
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not save tone");
    }
  }

  async function wipe() {
    setWiping(true);
    try {
      await api("/api/wipe", { body: { confirm: "WIPE" } });
      setSelectedId(null);
      setThread(null);
      knownCommitments.current = null;
      knownLatest.current = null;
      await refresh(false);
      setShowWipe(false);
      toast("All data wiped from this device.", "success");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Wipe failed");
    } finally {
      setWiping(false);
    }
  }

  async function loadDemo() {
    try {
      await api("/api/seed", { body: {} });
      knownCommitments.current = null;
      knownLatest.current = null;
      await refresh(false);
      toast("Demo data loaded.", "success");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not load demo data");
    }
  }

  if (loadError && !state) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 text-center">
        <p className="font-display text-2xl text-brown">Uniface could not start</p>
        <p className="max-w-md text-sm text-ink/60">{loadError}</p>
        <button className="rounded-lg bg-brown px-4 py-2 text-sm text-white" onClick={() => refresh(false).catch((e) => setLoadError(String(e?.message ?? e)))}>
          Try again
        </button>
      </div>
    );
  }
  if (!state) {
    return (
      <div className="flex h-screen items-center justify-center gap-3 text-brown">
        <Spinner /> Loading your inbox...
      </div>
    );
  }

  const visible = state.conversations.filter((c) => filter === "all" || c.channel === filter);
  const liveChannel = thread ? state.channels.find((c) => c.id === thread.channel)?.mode === "live" : false;

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar
        state={state}
        filter={filter}
        onFilter={setFilter}
        syncing={syncing}
        simulating={simulating}
        onSync={syncNow}
        onSimulate={() => simulate()}
        onCustomSimulate={() => setShowSim(true)}
        onWipe={() => setShowWipe(true)}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <AskBar onError={onError} scheduleOpen={scheduleOpen} onToggleSchedule={() => setScheduleOpen((o) => !o)} />

        <div className="flex min-h-0 flex-1">
          <div className="scroll-thin w-80 shrink-0 overflow-y-auto border-r border-brown-light/40 bg-white/70">
            {state.isEmpty ? (
              <div className="flex flex-col items-center gap-3 p-8 text-center">
                <p className="font-display text-xl text-brown">Your inbox is empty</p>
                <p className="text-sm text-ink/60">Connect a channel, simulate a message, or load the demo bakery data.</p>
                <button onClick={loadDemo} className="rounded-lg bg-brown px-4 py-2 text-sm font-medium text-white hover:bg-brown-dark">
                  Load demo data
                </button>
              </div>
            ) : (
              <ConversationList conversations={visible} selectedId={selectedId} tz={state.timezone} onSelect={selectConversation} />
            )}
          </div>

          {thread && selectedId ? (
            <Thread
              thread={thread}
              commitments={state.commitments}
              tone={state.settings.tone}
              tz={state.timezone}
              liveChannel={liveChannel}
              aiLabel={state.ai.label}
              onToneChange={changeTone}
              onError={onError}
              onSent={(m: MessageDTO) => {
                setThread((t) => (t ? { ...t, messages: [...t.messages, m] } : t));
                toast(m.status === "sent" ? `Sent via ${CHANNEL_META[thread.channel].label}` : "Reply saved (demo channel)", "success");
                refresh(false).catch(() => {});
              }}
            />
          ) : (
            <section className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-ink/50">
              {threadLoading ? (
                <Spinner className="text-brown" />
              ) : (
                <>
                  <p className="font-display text-2xl text-brown/80">Every chat, one timeline.</p>
                  <p className="text-sm">Select a conversation to read it and draft a reply with AI.</p>
                </>
              )}
            </section>
          )}

          {scheduleOpen && (
            <SchedulePanel commitments={state.commitments} tz={state.timezone} highlightIds={highlight} onOpen={selectConversation} />
          )}
        </div>
      </main>

      {showSim && <SimulateDialog onClose={() => setShowSim(false)} onSubmit={(v) => simulate(v)} />}

      {showWipe && (
        <Modal title="Wipe all your data?" onClose={() => !wiping && setShowWipe(false)}>
          <p className="text-sm text-ink/70">
            This permanently deletes every conversation, message and schedule item stored on this device, and resets the Telegram sync position. This cannot be undone.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setShowWipe(false)} disabled={wiping} className="rounded-lg px-3 py-2 text-sm text-ink/70 hover:bg-cream">
              Cancel
            </button>
            <button onClick={wipe} disabled={wiping} className="flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60">
              {wiping && <Spinner />} Wipe everything
            </button>
          </div>
        </Modal>
      )}

      <Toasts items={toasts} onClose={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </div>
  );
}
