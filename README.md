# Uniface
**Every chat, one timeline.**

Small business owners lose clients in the gaps between WhatsApp, Instagram,
email and Telegram. Uniface pulls all of those conversations into one inbox
and uses an onboard AI to draft replies, so nothing gets missed.

## The problem
Customers now reach businesses through whatever social app they like.
Owners juggle five apps, miss messages, and spend hours replying.

## What Uniface does
- **Unified inbox:** messages from every connected app on one timeline
- **AI reply drafts:** one click to generate a reply in the owner's tone, edit, then send
- **Daily briefing:** ask "What am I doing today?" or "What's on Thursday?" and get answers pulled from your chats
- **Privacy first:** stores only business dealings (orders, meetings, deadlines), not full chat history; deleting your account wipes your data

## Connected channels
| Channel | Status |
|---|---|
| Telegram | Live |
| Gmail | Live |
| Demo connector (simulated WhatsApp/Instagram) | Live |
| WhatsApp / Instagram / Messenger | Planned (needs Meta business API approval) |

## Tech stack
Next.js, TypeScript, SQLite (Prisma), Tailwind, LLM API for drafting.

## Getting started
git clone https://github.com/<you>/uniface.git
cd uniface
cp .env.example .env     # add your keys
npm install
npx prisma migrate dev
npm run dev

## Architecture
Each channel is an adapter that implements `fetchMessages()` and
`sendMessage()`. Everything is normalised into one `Message` shape, so adding
a new platform means writing one adapter.

## Roadmap
Auto-replies, Zoom/Google Meet link generation, calendar sync, more channels.

## Team
<names>

## License
MIT
