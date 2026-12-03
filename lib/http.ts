import { NextResponse } from "next/server";

export const ok = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function guard<T>(fn: () => Promise<T>) {
  try {
    return ok(await fn());
  } catch (e) {
    console.error(e);
    return fail((e as Error).message || "Unexpected error", 500);
  }
}
