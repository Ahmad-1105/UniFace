# Uniface

**Every chat, one timeline.**

Small business owners lose clients in the gaps between WhatsApp, Instagram, email and Telegram. Uniface pulls those conversations into one inbox. Its built-in AI drafts replies (English and Roman Urdu), turns messages into orders, meetings and deadlines on a Schedule, and answers questions like *"What am I doing today?"*

## The problem

Customers now reach businesses through whatever social app they like. Owners juggle five apps, miss messages, and spend hours replying. Take Ahmad, who runs Crumb & Co Bakery in Lahore: an order on WhatsApp, a meeting request on Instagram and a supplier deadline on Telegram all compete for his attention.

## Quick start

Requires Node.js 20+.

```bash
git clone https://github.com/Ahmad-1105/UniFace.git
cd UniFace
npm install
npm run dev
```

Open http://localhost:3000. That's all you need:

- `.env` is created from `.env.example` automatically on first run.
- The SQLite database is created automatically. No migrate step is needed.
- Demo data for Crumb & Co Bakery loads on first visit, so the Schedule is already populated.
- **No API keys needed.** With no keys, every channel runs in demo mode and AI runs on the built-in local engine.

> Windows PowerShell: if `npm` is blocked by the execution policy, run `npm.cmd install` and `npm.cmd run dev` instead.

## Features

| Feature | How it works |
|---|---|
| Unified inbox | All channels in one list sorted by latest message, with channel badges, unread markers and channel filters with unread counts |
| Thread view | Full conversation with day separators and send status (sent / simulated) |
| AI reply drafts | One click, three tones (friendly, formal, short). Replies in the customer's language: English or Roman Urdu. Never invents prices or availability. Nothing is sent until you press Send |
| Commitment extraction | Every incoming message is scanned for orders, meetings and deadlines. Dates such as "tomorrow", "Thursday 10am", "kal shaam 6 baje" are resolved in `APP_TIMEZONE` |
| Schedule | Extracted items grouped by day. New items flash and show a toast. Click one to open its chat |
| Ask Uniface | "What am I doing today?", "What's the schedule for Thursday?", "Any orders this week?", "Who is waiting for a reply?", "Kal kya hai?" |
| Auto-poll | While the tab is open, Uniface syncs live channels every 8 seconds. **Sync now** forces it |
| Simulator | **Simulate message** sends a realistic customer message from a demo pool. ✎ lets you write your own |
| Privacy | Local SQLite storage, visible privacy note, and **Wipe all my data** (with confirmation) |

## Connected channels

Each platform is one adapter file in `src/adapters/`. Every adapter normalises messages into the same shape, and each one switches from demo to live as soon as its credentials are in `.env`.

| Channel | Receive | Send | Status |
|---|---|---|---|
| Telegram | Bot API `getUpdates` polling (no public URL needed) | `sendMessage` | Live with `TELEGRAM_BOT_TOKEN`, otherwise demo |
| WhatsApp | Meta webhook `POST /api/webhooks/whatsapp` (HMAC-verified) | Cloud API `/{phone-id}/messages` | Built. Live with `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` + Meta business approval, otherwise demo |
| Instagram | Meta webhook `POST /api/webhooks/instagram` (HMAC-verified) | Graph API `/me/messages` | Built. Live with `INSTAGRAM_TOKEN` + Meta app review, otherwise demo |
| Gmail | | | Planned |
| Messenger | | | Planned |

Seeded and simulated contacts use `demo-*` IDs. Replies to them are stored in the thread and marked "Simulated (demo)", and they are never sent to a real API.

### Going live with Telegram (about 2 minutes)

1. In Telegram, message **@BotFather**, send `/newbot`, and copy the token.
2. Put it in `.env` as `TELEGRAM_BOT_TOKEN=...` and restart `npm run dev`.
3. Message your bot from your phone. It appears in Uniface within about 8 seconds. Reply from Uniface and it arrives on your phone.

### Going live with WhatsApp / Instagram

Both need a Meta developer app with business verification and app review. Expose the app over HTTPS (for example with a tunnel), set the callback URL to `https://<host>/api/webhooks/whatsapp` or `/instagram`, and set `META_VERIFY_TOKEN` and `META_APP_SECRET` in `.env`. Webhook requests without a valid `X-Hub-Signature-256` signature are rejected.

## AI

All AI goes through `src/lib/ai.ts`.

- **No key (default):** a built-in local engine (`src/lib/local-ai.ts`, `src/lib/nlp.ts`). It is rule-based, works offline, and handles English and Roman Urdu. Nothing leaves the device.
- **With a key:** set `LLM_PROVIDER` (`gemini`, `openai` or `anthropic`) and `LLM_API_KEY`. Optionally set `LLM_MODEL` (Gemini default: `gemini-3.5-flash-lite`, which is on the free tier; the 2.x models are retired). LLM JSON output is validated with zod and retried once. If the LLM fails (for example a 429 rate limit), Uniface falls back to the local engine so the app keeps working.
- **Choose which features use the AI** with `LLM_FEATURES=draft,extract,ask`. The default is all three. Free-tier keys allow only a few requests per minute, so `LLM_FEATURES=draft` keeps reply drafting on the AI and runs the Schedule and Ask on the local engine.
- Each generated draft shows a label saying who wrote it, either the AI model or the local engine. If it says "AI unavailable", click Generate reply again.

## Tech stack

Next.js 15 (App Router), TypeScript, Tailwind CSS, Prisma with SQLite, zod. LLM access is plain `fetch`, with no SDKs.

## Architecture

```
src/
  adapters/        telegram.ts, whatsapp.ts, instagram.ts, index.ts, types.ts (ChannelAdapter interface)
  app/
    page.tsx       the app (client UI)
    api/state      inbox + schedule + channel status
    api/conversations/[id]  thread (marks read)
    api/sync       pull live channels, extract commitments
    api/draft      AI reply draft
    api/send       send via the right adapter
    api/ask        Ask Uniface
    api/simulate   simulated incoming message
    api/wipe       delete everything
    api/seed       load demo data
    api/settings   tone
    api/webhooks/[channel]  Meta webhooks
  components/      Sidebar, ConversationList, Thread, AskBar, SchedulePanel, SimulateDialog, ui
  lib/
    ai.ts          draftReply, extractCommitments, answerQuestion
    llm.ts         provider wrapper
    local-ai.ts    offline engine
    nlp.ts         dates, intents, items (English + Roman Urdu)
    ingest.ts      store incoming messages, sync lock
    seed.ts        demo data + simulator pool
    time.ts        timezone helpers
prisma/schema.prisma   Contact, Conversation, Message, Commitment, Settings
```

Each channel is an adapter implementing `fetchNewMessages()` and `sendMessage()`. Everything is normalised into one message shape, so adding a platform means writing one adapter. Flow: an adapter (polling or webhook) produces messages. `ingest()` stores them, commitments are extracted, and the UI picks them up on its next poll.

## Privacy

- Data is stored locally in a SQLite file (`prisma/dev.db`) on your device.
- Only business dealings (orders, meetings, deadlines) are extracted into the Schedule.
- With the local engine, message text is not sent to any AI service. With an LLM key, it is sent to your chosen provider only to draft replies and extract items, under that provider's API terms.
- **Wipe all my data** deletes every record and resets the Telegram offset. Demo data is only reloaded if you click **Load demo data**.
- Message text and API keys are never logged.

## Demo script (3 minutes)

1. Open Uniface: six conversations from three apps in one list. The Schedule is already filled in.
2. Open **John**, click **Generate reply**, edit a word, and **Send**.
3. Open **Ayesha Malik** (Roman Urdu) and click **Generate reply**. The reply comes back in Roman Urdu.
4. Click **Simulate message**. Zara asks for 2 dozen cupcakes by Friday, and the Schedule flashes with the new order.
5. Ask **"What am I doing today?"** and **"What's the schedule for Thursday?"**
6. (With a bot token) message the Telegram bot from your phone, watch it appear, reply, and show it arrive.
7. Show the privacy note and **Wipe all my data**.

## Roadmap

- Real WhatsApp and Instagram onboarding (Meta embedded signup)
- Gmail and Messenger adapters
- Auto-replies per contact
- Zoom / Google Meet link generation when a meeting is detected
- Calendar sync, reminders, marking schedule items done

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Create `.env` if missing, sync DB schema, start dev server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |

## Team

<names>

## License

MIT
