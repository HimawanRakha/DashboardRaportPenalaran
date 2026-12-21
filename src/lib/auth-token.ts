// Dipakai di proxy.ts dan route login (Web Crypto, jalan di semua runtime).
export const SESSION_COOKIE = "raport_session";

export function authEnabled() {
  return !!process.env.APP_PASSWORD;
}

export async function expectedToken(): Promise<string> {
  const data = new TextEncoder().encode(
    `${process.env.APP_PASSWORD}:${process.env.AUTH_SECRET || "raport-penalaran"}`,
  );
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
