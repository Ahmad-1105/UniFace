import { z } from "zod";
import { errorMessage, fail, ok, readBody } from "@/lib/http";
import { ingest } from "@/lib/ingest";
import { nextSimulatedMessage } from "@/lib/seed";
import { CHANNELS } from "@/lib/types";

// Empty body = next message from the demo pool. With fields = a custom simulated message.
const schema = z.object({
  channel: z.enum(CHANNELS).optional(),
  contactName: z.string().trim().min(1).max(60).optional(),
  text: z.string().trim().min(1).max(1000).optional(),
});

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "guest";
}

export async function POST(req: Request) {
  const { data, error } = await readBody(req, schema);
  if (error) return error;

  const custom = data.text && data.contactName && data.channel;
  const pick = custom
    ? { name: data.contactName!, channel: data.channel!, id: `demo-${slug(data.contactName!)}`, text: data.text! }
    : nextSimulatedMessage();

  try {
    await ingest([
      {
        channel: pick.channel,
        contactExternalId: pick.id,
        contactName: pick.name,
        text: pick.text,
        externalId: `sim-${Date.now()}`,
        sentAt: new Date(),
      },
    ]);
    return ok({ contactName: pick.name, channel: pick.channel, text: pick.text });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
