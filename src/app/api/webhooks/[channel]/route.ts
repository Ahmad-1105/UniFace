// Meta webhooks for WhatsApp Cloud API and Instagram Messaging.
// GET  = Meta's subscription verification handshake.
// POST = incoming messages, verified with the X-Hub-Signature-256 HMAC.
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { parseInstagramWebhook } from "@/adapters/instagram";
import { parseWhatsAppWebhook } from "@/adapters/whatsapp";
import { fail, ok } from "@/lib/http";
import { ingest } from "@/lib/ingest";

type Ctx = { params: Promise<{ channel: string }> };
const SUPPORTED = new Set(["whatsapp", "instagram"]);

export async function GET(req: Request, { params }: Ctx) {
  const { channel } = await params;
  if (!SUPPORTED.has(channel)) return fail("Unknown channel", 404);
  const verify = process.env.META_VERIFY_TOKEN?.trim();
  if (!verify) return fail("Webhook not configured", 503);

  const url = new URL(req.url);
  if (url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === verify) {
    return new NextResponse(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return fail("Verification failed", 403);
}

function validSignature(raw: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const given = Buffer.from(header.slice(7));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function POST(req: Request, { params }: Ctx) {
  const { channel } = await params;
  if (!SUPPORTED.has(channel)) return fail("Unknown channel", 404);
  const secret = process.env.META_APP_SECRET?.trim();
  if (!secret) return fail("Webhook not configured", 503);

  const raw = await req.text();
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"), secret)) return fail("Invalid signature", 401);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("Invalid JSON", 400);
  }
  const messages = channel === "whatsapp" ? parseWhatsAppWebhook(body) : parseInstagramWebhook(body);
  await ingest(messages);
  return ok({ received: messages.length });
}
