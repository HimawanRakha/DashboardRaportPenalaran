import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { TableName } from "../types";

/**
 * Lapisan data sederhana.
 *  - Jika SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY diisi  -> pakai Supabase (untuk online / Vercel)
 *  - Jika tidak                                           -> simpan di file lokal .data/db.json (untuk coba-coba di laptop)
 */

type Row = Record<string, unknown> & { id: string };
type Filter = Record<string, string | number | boolean | null>;

export interface Store {
  mode: "supabase" | "local";
  list<T>(table: TableName, filter?: Filter, order?: string): Promise<T[]>;
  get<T>(table: TableName, id: string): Promise<T | null>;
  insert<T>(table: TableName, row: Row): Promise<T>;
  update<T>(table: TableName, id: string, patch: Record<string, unknown>): Promise<T>;
  remove(table: TableName, filter: Filter): Promise<void>;
}

export function supabaseEnabled() {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

let sb: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!sb)
    sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
  return sb;
}

const supabaseStore: Store = {
  mode: "supabase",
  async list(table, filter, order = "created_at") {
    let q = supabase().from(table).select("*");
    for (const [k, v] of Object.entries(filter ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v);
    const col = table === "scores" ? "updated_at" : order;
    const { data, error } = await q.order(col, { ascending: true });
    if (error) throw new Error(error.message);
    return data as never[];
  },
  async get(table, id) {
    const { data, error } = await supabase().from(table).select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data as never;
  },
  async insert(table, row) {
    const { data, error } = await supabase().from(table).insert(row).select().single();
    if (error) throw new Error(error.message);
    return data as never;
  },
  async update(table, id, patch) {
    const { data, error } = await supabase().from(table).update(patch).eq("id", id).select().single();
    if (error) throw new Error(error.message);
    return data as never;
  },
  async remove(table, filter) {
    let q = supabase().from(table).delete();
    for (const [k, v] of Object.entries(filter)) q = v === null ? q.is(k, null) : q.eq(k, v);
    const { error } = await q;
    if (error) throw new Error(error.message);
  },
};

// ---------------- Mode lokal (file JSON) ----------------

export const LOCAL_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(LOCAL_DIR, "db.json");
type LocalDb = Record<TableName, Row[]>;

let lock: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = lock.then(fn, fn);
  lock = next.catch(() => undefined);
  return next;
}

async function readDb(): Promise<LocalDb> {
  try {
    return JSON.parse(await fs.readFile(DB_FILE, "utf8"));
  } catch {
    return { periods: [], departments: [], staff: [], scores: [], templates: [], email_logs: [] };
  }
}
async function writeDb(db: LocalDb) {
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  const tmp = DB_FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(db));
  await fs.rename(tmp, DB_FILE);
}
const match = (r: Row, f?: Filter) => Object.entries(f ?? {}).every(([k, v]) => (r[k] ?? null) === v);

const localStore: Store = {
  mode: "local",
  async list(table, filter) {
    const db = await readDb();
    return (db[table] ?? []).filter((r) => match(r, filter)) as never[];
  },
  async get(table, id) {
    const db = await readDb();
    return ((db[table] ?? []).find((r) => r.id === id) ?? null) as never;
  },
  insert(table, row) {
    return withLock(async () => {
      const db = await readDb();
      const now = new Date().toISOString();
      const full = { created_at: now, ...row } as Row;
      if (table === "scores" || table === "templates") full.updated_at = now;
      (db[table] ??= []).push(full);
      await writeDb(db);
      return full as never;
    });
  },
  update(table, id, patch) {
    return withLock(async () => {
      const db = await readDb();
      const r = (db[table] ?? []).find((x) => x.id === id);
      if (!r) throw new Error(`${table}/${id} tidak ditemukan`);
      Object.assign(r, patch);
      await writeDb(db);
      return r as never;
    });
  },
  remove(table, filter) {
    return withLock(async () => {
      const db = await readDb();
      db[table] = (db[table] ?? []).filter((r) => !match(r, filter));
      // cascade sederhana
      if (table === "staff" && filter.id) {
        db.scores = db.scores.filter((s) => s.staff_id !== filter.id);
        db.email_logs = db.email_logs.filter((s) => s.staff_id !== filter.id);
      }
      if (table === "periods" && filter.id) {
        db.scores = db.scores.filter((s) => s.period_id !== filter.id);
        db.email_logs = db.email_logs.filter((s) => s.period_id !== filter.id);
      }
      if (table === "departments" && filter.id) {
        db.staff = db.staff.filter((s) => s.department_id !== filter.id);
      }
      await writeDb(db);
    });
  },
};

export function db(): Store {
  return supabaseEnabled() ? supabaseStore : localStore;
}
