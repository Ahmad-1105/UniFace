import { errorMessage, fail, ok } from "@/lib/http";
import { seedDemo } from "@/lib/seed";

// Loads demo data (only adds data if the inbox is empty).
export async function POST() {
  try {
    await seedDemo();
    return ok({ seeded: true });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
