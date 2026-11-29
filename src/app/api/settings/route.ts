import { z } from "zod";
import { db } from "@/lib/db";
import { errorMessage, fail, ok, readBody } from "@/lib/http";
import { TONES } from "@/lib/types";

const schema = z.object({
  tone: z.enum(TONES).optional(),
  ownerName: z.string().trim().min(1).max(60).optional(),
  businessName: z.string().trim().min(1).max(80).optional(),
});

export async function PATCH(req: Request) {
  const { data, error } = await readBody(req, schema);
  if (error) return error;
  try {
    const s = await db.settings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
    return ok({ ownerName: s.ownerName, businessName: s.businessName, tone: s.tone });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
