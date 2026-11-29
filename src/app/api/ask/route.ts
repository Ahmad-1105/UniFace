import { z } from "zod";
import { answerQuestion } from "@/lib/ai";
import { errorMessage, fail, ok, readBody } from "@/lib/http";

const schema = z.object({ question: z.string().trim().min(1).max(500) });

export async function POST(req: Request) {
  const { data, error } = await readBody(req, schema);
  if (error) return error;
  try {
    return ok({ answer: await answerQuestion(data.question) });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
