"use client";

import { useState } from "react";
import { CHANNELS, type ChannelId } from "@/lib/types";
import { CHANNEL_META, Modal, Spinner } from "./ui";

type Props = {
  onClose: () => void;
  onSubmit: (v: { channel: ChannelId; contactName: string; text: string }) => Promise<void>;
};

export default function SimulateDialog({ onClose, onSubmit }: Props) {
  const [channel, setChannel] = useState<ChannelId>("whatsapp");
  const [contactName, setContactName] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = contactName.trim() && text.trim();

  return (
    <Modal title="Simulate an incoming message" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid) return;
          setBusy(true);
          try {
            await onSubmit({ channel, contactName: contactName.trim(), text: text.trim() });
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="flex gap-1">
          {CHANNELS.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setChannel(c)}
              className={`flex-1 rounded-lg border px-2 py-1.5 text-sm ${channel === c ? "border-brown bg-brown text-white" : "border-brown-light/60 text-brown"}`}
            >
              {CHANNEL_META[c].label}
            </button>
          ))}
        </div>
        <input
          value={contactName}
          onChange={(e) => setContactName(e.target.value)}
          placeholder="Customer name, e.g. Maria"
          maxLength={60}
          className="w-full rounded-lg border border-brown-light/60 px-3 py-2 text-sm outline-none focus:border-brown"
        />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='Message, e.g. "Can I order 20 cupcakes for Friday at 5pm?" or "Kal 2 kg cake chahiye"'
          rows={3}
          maxLength={1000}
          className="w-full resize-none rounded-lg border border-brown-light/60 px-3 py-2 text-sm outline-none focus:border-brown"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-ink/70 hover:bg-cream">
            Cancel
          </button>
          <button type="submit" disabled={!valid || busy} className="flex items-center gap-2 rounded-lg bg-brown px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
            {busy && <Spinner />} Send to inbox
          </button>
        </div>
      </form>
    </Modal>
  );
}
