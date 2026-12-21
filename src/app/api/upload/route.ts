import type { NextRequest } from "next/server";
import { fail, handle, ok } from "@/lib/server/http";
import { putFile } from "@/lib/server/storage";
import { uid } from "@/lib/util";

const FOLDERS = ["staff", "ketua", "slides", "images"];

// Gambar sudah dikecilkan & dijadikan JPG/PNG di browser sebelum dikirim.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const form = await req.formData();
    const file = form.get("file");
    const folder = String(form.get("folder") || "images");
    if (!(file instanceof File)) return fail("File tidak ada");
    if (!FOLDERS.includes(folder)) return fail("Folder tidak valid");
    if (file.size > 4_000_000) return fail("File terlalu besar (maks 4 MB)");
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    const p = `${folder}/${uid()}.${type === "image/png" ? "png" : "jpg"}`;
    await putFile(p, Buffer.from(await file.arrayBuffer()), type);
    return ok({ path: p });
  });
}
