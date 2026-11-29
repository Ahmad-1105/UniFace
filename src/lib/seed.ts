// Demo data for Crumb & Co Bakery. Dates are relative to "now", and commitments
// are precomputed so the Schedule is populated even with no AI configured.
import { db } from "./db";
import { parseWhen } from "./nlp";
import { runtime } from "./runtime";
import { minutesAgo } from "./time";
import type { ChannelId, CommitmentType } from "./types";

type SeedMsg = { dir: "in" | "out"; text: string; minsAgo: number };
type SeedCommitment = { type: CommitmentType; title: string; fromMsg: number };
type SeedContact = {
  name: string;
  channel: ChannelId;
  id: string;
  unread: boolean;
  messages: SeedMsg[];
  commitments?: SeedCommitment[];
};

const CONTACTS: SeedContact[] = [
  {
    name: "John",
    channel: "whatsapp",
    id: "demo-john",
    unread: true,
    messages: [
      { dir: "in", text: "Hi, do you do custom birthday cakes?", minsAgo: 42 },
      { dir: "in", text: "I need a chocolate one for 12 people on Saturday", minsAgo: 40 },
    ],
    commitments: [{ type: "order", title: "Chocolate birthday cake for 12 people", fromMsg: 1 }],
  },
  {
    name: "Ayesha Malik",
    channel: "whatsapp",
    id: "demo-ayesha",
    unread: true,
    messages: [{ dir: "in", text: "Assalam o alaikum! Aaj shaam 6 baje tak 2 kg chocolate cake chahiye, ho jayega?", minsAgo: 25 }],
    commitments: [{ type: "order", title: "2 kg chocolate cake", fromMsg: 0 }],
  },
  {
    name: "Sara Khan",
    channel: "instagram",
    id: "demo-sara",
    unread: true,
    messages: [{ dir: "in", text: "Loved the croissants! Can I order 3 dozen for an office meeting on Thursday at 10am?", minsAgo: 95 }],
    commitments: [{ type: "order", title: "3 dozen croissants", fromMsg: 0 }],
  },
  {
    name: "Hina",
    channel: "whatsapp",
    id: "demo-hina",
    unread: true,
    messages: [{ dir: "in", text: "Can we meet tomorrow at 4pm to discuss the wedding order?", minsAgo: 180 }],
    commitments: [{ type: "meeting", title: "Meeting with Hina: wedding order", fromMsg: 0 }],
  },
  {
    name: "Bilal Traders",
    channel: "telegram",
    id: "demo-bilal",
    unread: true,
    messages: [
      { dir: "in", text: "Please confirm the bulk flour invoice by Wednesday", minsAgo: 300 },
      { dir: "in", text: "Our rider will drop the flour sacks today at 2pm", minsAgo: 290 },
    ],
    commitments: [
      { type: "deadline", title: "Confirm bulk flour invoice", fromMsg: 0 },
      { type: "deadline", title: "Receive flour delivery", fromMsg: 1 },
    ],
  },
  {
    name: "Usman",
    channel: "instagram",
    id: "demo-usman",
    unread: false,
    messages: [{ dir: "in", text: "What are your opening hours on Sundays?", minsAgo: 26 * 60 }],
  },
];

async function seedInner() {
  const now = new Date();
  await db.settings.upsert({
    where: { id: 1 },
    update: { ownerName: "Ahmad", businessName: "Crumb & Co Bakery" },
    create: { id: 1, ownerName: "Ahmad", businessName: "Crumb & Co Bakery" },
  });
  if ((await db.contact.count()) > 0) return;

  for (const c of CONTACTS) {
    const sentTimes = c.messages.map((m) => minutesAgo(m.minsAgo, now));
    const contact = await db.contact.create({ data: { name: c.name, channel: c.channel, externalId: c.id } });
    const convo = await db.conversation.create({
      data: { contactId: contact.id, channel: c.channel, unread: c.unread, lastMessageAt: sentTimes[sentTimes.length - 1] },
    });
    const ids: string[] = [];
    for (let i = 0; i < c.messages.length; i++) {
      const m = c.messages[i];
      const msg = await db.message.create({
        data: {
          conversationId: convo.id,
          direction: m.dir,
          text: m.text,
          sentAt: sentTimes[i],
          status: m.dir === "in" ? "received" : "simulated",
          processed: true,
        },
      });
      ids.push(msg.id);
    }
    for (const k of c.commitments ?? []) {
      // Resolve the date from the source message text itself, so it always matches what the customer wrote.
      const when = parseWhen(c.messages[k.fromMsg].text, now);
      await db.commitment.create({
        data: {
          type: k.type,
          title: k.title,
          details: c.messages[k.fromMsg].text,
          dueAt: when?.date ?? null,
          allDay: when?.allDay ?? false,
          contactName: c.name,
          channel: c.channel,
          conversationId: convo.id,
          sourceMessageId: ids[k.fromMsg],
        },
      });
    }
  }
}

/** Load demo data. Safe under concurrent calls. */
export function seedDemo(): Promise<void> {
  if (!runtime.initInFlight) {
    runtime.initInFlight = seedInner().finally(() => {
      runtime.initInFlight = null;
    });
  }
  return runtime.initInFlight;
}

/** First run only: seed if the app has never been initialised. After a wipe, stays empty. */
export async function ensureInitialized(): Promise<void> {
  if (runtime.initInFlight) return runtime.initInFlight;
  const settings = await db.settings.findUnique({ where: { id: 1 } });
  if (!settings) await seedDemo();
}

// ---------- simulator ----------

const SIM_POOL: { name: string; channel: ChannelId; id: string; text: string }[] = [
  { name: "Zara Ahmed", channel: "instagram", id: "demo-zara", text: "Can I get 2 dozen cupcakes by Friday?" },
  { name: "Ali Raza", channel: "whatsapp", id: "demo-ali", text: "Bhai kal subah 10 baje tak 3 dozen biscuits chahiye, ho jayega?" },
  { name: "Fatima Events", channel: "telegram", id: "demo-fatima", text: "Could we have a call on Monday at 3pm about catering for 50 guests?" },
  { name: "Kamran Sugar Mills", channel: "whatsapp", id: "demo-kamran", text: "Reminder: please clear the pending sugar payment by Tuesday." },
  { name: "Mehwish", channel: "instagram", id: "demo-mehwish", text: "Shukriya! Croissants bohat ache thay, sab ko pasand aaye" },
  { name: "Noor", channel: "instagram", id: "demo-noor", text: "How much is a 2 kg red velvet cake?" },
];

export function nextSimulatedMessage() {
  const pick = SIM_POOL[runtime.simulateIndex % SIM_POOL.length];
  runtime.simulateIndex++;
  return pick;
}
