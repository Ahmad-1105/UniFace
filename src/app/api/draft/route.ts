import { z } from "zod";
import { draftReply } from "@/lib/ai";
import { errorMessage, fail, ok, readBody } from "@/lib/http";
import { TONES } from "@/lib/types";

const schema = z.object({ conversationId: z.string().min(1).max(64), tone: z.enum(TONES).optional() });

export async function POST(req: Request) {
  const { data, error } = await readBody(req, schema);
  if (error) return error;
  try {
    return ok({ draft: await draftReply(data.conversationId, data.tone) });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
