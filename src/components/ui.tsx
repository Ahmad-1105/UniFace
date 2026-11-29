"use client";

import type { ChannelId, CommitmentType } from "@/lib/types";

export const CHANNEL_META: Record<ChannelId, { label: string; badge: string; dot: string }> = {
  whatsapp: { label: "WhatsApp", badge: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  instagram: { label: "Instagram", badge: "bg-pink-100 text-pink-800", dot: "bg-pink-500" },
  telegram: { label: "Telegram", badge: "bg-sky-100 text-sky-800", dot: "bg-sky-500" },
};

export const TYPE_META: Record<CommitmentType, { label: string; badge: string; icon: string }> = {
  order: { label: "Order", badge: "bg-amber-100 text-amber-900", icon: "🧁" },
  meeting: { label: "Meeting", badge: "bg-indigo-100 text-indigo-900", icon: "🤝" },
  deadline: { label: "Deadline", badge: "bg-rose-100 text-rose-900", icon: "⏰" },
};

export function ChannelBadge({ channel }: { channel: ChannelId }) {
  const m = CHANNEL_META[channel];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${m.badge}`}>{m.label}</span>;
}

export function Avatar({ name, channel, size = "md" }: { name: string; channel: ChannelId; size?: "md" | "lg" }) {
  const dims = size === "lg" ? "h-11 w-11 text-base" : "h-10 w-10 text-sm";
  return (
    <div className={`relative flex shrink-0 items-center justify-center rounded-full bg-brown-light/60 font-semibold text-brown-dark ${dims}`}>
      {name.trim().charAt(0).toUpperCase()}
      <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${CHANNEL_META[channel].dot}`} />
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} aria-hidden />;
}

export type ToastItem = { id: number; text: string; kind: "info" | "error" | "success" };

export function Toasts({ items, onClose }: { items: ToastItem[]; onClose: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`animate-pop pointer-events-auto flex items-start gap-2 rounded-lg px-4 py-3 text-sm shadow-lg ${
            t.kind === "error" ? "bg-rose-700 text-white" : t.kind === "success" ? "bg-brown text-white" : "bg-ink text-white"
          }`}
        >
          <span className="flex-1">{t.text}</span>
          <button className="opacity-70 hover:opacity-100" onClick={() => onClose(t.id)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4" onClick={onClose}>
      <div className="animate-pop w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 font-display text-xl text-brown-dark">{title}</h2>
        {children}
      </div>
    </div>
  );
}
