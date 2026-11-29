import { z } from "zod";
import { db } from "@/lib/db";
import { errorMessage, fail, ok, readBody } from "@/lib/http";

const schema = z.object({ confirm: z.literal("WIPE") });

// Deletes every record and resets the Telegram offset. Demo data is NOT reloaded automatically.
export async function POST(req: Request) {
  const { error } = await readBody(req, schema);
  if (error) return error;
  try {
    await db.$transaction([
      db.commitment.deleteMany(),
      db.message.deleteMany(),
      db.conversation.deleteMany(),
      db.contact.deleteMany(),
      db.settings.deleteMany(),
      db.settings.create({ data: { id: 1, telegramOffset: 0 } }),
    ]);
    return ok({ wiped: true });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
