import { errorMessage, fail, ok } from "@/lib/http";
import { runSync } from "@/lib/ingest";

export async function POST() {
  try {
    return ok(await runSync());
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
