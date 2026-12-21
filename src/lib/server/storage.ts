import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { LOCAL_DIR, supabase, supabaseEnabled } from "./db";

/** Penyimpanan file (foto staff, background slide).
 *  Supabase: bucket privat "raport". Lokal: folder .data/uploads */
const BUCKET = process.env.SUPABASE_BUCKET || "raport";
const UPLOAD_DIR = path.join(LOCAL_DIR, "uploads");

function safe(p: string) {
  const clean = p.replace(/\\/g, "/").replace(/\.\.+/g, "").replace(/^\/+/, "");
  if (!/^[\w\-./]+$/.test(clean)) throw new Error("Path file tidak valid");
  return clean;
}

export async function putFile(p: string, data: Buffer, contentType: string) {
  p = safe(p);
  if (supabaseEnabled()) {
    const { error } = await supabase().storage.from(BUCKET).upload(p, data, { contentType, upsert: true });
    if (error) throw new Error(error.message);
  } else {
    const full = path.join(UPLOAD_DIR, p);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
  }
  return p;
}

const cache = new Map<string, Buffer>();

export async function readFile(p: string): Promise<Buffer | null> {
  p = safe(p);
  const hit = cache.get(p);
  if (hit) return hit;
  let buf: Buffer | null = null;
  if (supabaseEnabled()) {
    const { data, error } = await supabase().storage.from(BUCKET).download(p);
    if (!error && data) buf = Buffer.from(await data.arrayBuffer());
  } else {
    buf = await fs.readFile(path.join(UPLOAD_DIR, p)).catch(() => null);
  }
  // path file selalu unik (berisi id acak), jadi aman di-cache
  if (buf && buf.length < 5_000_000) {
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    cache.set(p, buf);
  }
  return buf;
}

export async function deleteFile(p: string | null | undefined) {
  if (!p) return;
  p = safe(p);
  cache.delete(p);
  if (supabaseEnabled()) await supabase().storage.from(BUCKET).remove([p]);
  else await fs.unlink(path.join(UPLOAD_DIR, p)).catch(() => undefined);
}

export function contentTypeOf(p: string) {
  const ext = p.split(".").pop()?.toLowerCase();
  return ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
}
