import "server-only";
import { NextResponse } from "next/server";

export function ok(data: unknown, init?: ResponseInit) {
  const res = NextResponse.json(data, init);
  // data selalu terbaru: jangan disimpan cache browser / CDN
  res.headers.set("Cache-Control", "no-store, max-age=0");
  return res;
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}

export function pick(obj: Record<string, unknown>, keys: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out;
}
