import { NextResponse } from "next/server";
import type { z } from "zod";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Parse and validate a JSON body. Returns null data with an error response on failure. */
export async function readBody<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<{ data: z.infer<S>; error: null } | { data: null; error: NextResponse }> {
  let raw: unknown = {};
  try {
    const text = await req.text();
    raw = text ? JSON.parse(text) : {};
  } catch {
    return { data: null, error: fail("Invalid JSON body") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { data: null, error: fail("Invalid request") };
  return { data: parsed.data, error: null };
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong";
}
