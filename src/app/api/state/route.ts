import { errorMessage, fail, ok } from "@/lib/http";
import { getAppState } from "@/lib/state";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok(await getAppState());
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
