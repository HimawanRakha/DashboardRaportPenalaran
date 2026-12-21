import type { NextRequest } from "next/server";
import { db } from "@/lib/server/db";
import { fail, handle, ok, pick } from "@/lib/server/http";
import { beforeDelete, beforeUpdate, READABLE, WRITABLE } from "@/lib/server/tables";
import type { TableName } from "@/lib/types";

type Ctx = { params: Promise<{ table: string; id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  return handle(async () => {
    const { table, id } = await params;
    if (!READABLE.includes(table as TableName)) return fail("Tabel tidak dikenal", 404);
    const row = await db().get(table as TableName, id);
    return row ? ok(row) : fail("Data tidak ditemukan", 404);
  });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  return handle(async () => {
    const { table, id } = await params;
    const cols = WRITABLE[table as TableName];
    if (!cols) return fail("Tabel tidak bisa ditulis", 403);
    const patch = await beforeUpdate(table as TableName, id, pick(await req.json(), cols));
    return ok(await db().update(table as TableName, id, patch));
  });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  return handle(async () => {
    const { table, id } = await params;
    if (!WRITABLE[table as TableName]) return fail("Tabel tidak bisa dihapus", 403);
    await beforeDelete(table as TableName, id);
    await db().remove(table as TableName, { id });
    return ok({ ok: true });
  });
}
