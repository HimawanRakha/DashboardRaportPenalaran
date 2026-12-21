import type { NextRequest } from "next/server";
import { db } from "@/lib/server/db";
import { fail, handle, ok, pick } from "@/lib/server/http";
import { beforeInsert, READABLE, WRITABLE } from "@/lib/server/tables";
import type { TableName } from "@/lib/types";

type Ctx = { params: Promise<{ table: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  return handle(async () => {
    const table = (await params).table as TableName;
    if (!READABLE.includes(table)) return fail("Tabel tidak dikenal", 404);
    const filter: Record<string, string | boolean> = {};
    req.nextUrl.searchParams.forEach((v, k) => {
      if (/^[a-z_]+$/.test(k)) filter[k] = v === "true" ? true : v === "false" ? false : v;
    });
    return ok(await db().list(table, filter));
  });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  return handle(async () => {
    const table = (await params).table as TableName;
    const cols = WRITABLE[table];
    if (!cols) return fail("Tabel tidak bisa ditulis", 403);
    const body = await req.json();
    const row = await beforeInsert(table, pick(body, cols));
    return ok(await db().insert(table, row as never));
  });
}
