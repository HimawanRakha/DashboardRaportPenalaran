import type { NextRequest } from "next/server";
import { contentTypeOf, readFile } from "@/lib/server/storage";

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const p = (await params).path.map(decodeURIComponent).join("/");
  try {
    const buf = await readFile(p);
    if (!buf) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": contentTypeOf(p),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Bad path", { status: 400 });
  }
}
