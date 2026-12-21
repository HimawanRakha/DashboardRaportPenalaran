"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TableName } from "../types";

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    cache: "no-store",
    headers: body instanceof FormData || body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Belum login");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data as T;
}

export const api = {
  get: <T>(url: string) => req<T>("GET", url),
  post: <T>(url: string, body?: unknown) => req<T>("POST", url, body),
  put: <T>(url: string, body?: unknown) => req<T>("PUT", url, body),
  patch: <T>(url: string, body?: unknown) => req<T>("PATCH", url, body),
  del: <T>(url: string) => req<T>("DELETE", url),

  list: <T>(table: TableName, filter: Record<string, string | boolean> = {}) => {
    const qs = new URLSearchParams(Object.entries(filter).map(([k, v]) => [k, String(v)])).toString();
    return req<T[]>("GET", `/api/data/${table}${qs ? "?" + qs : ""}`);
  },
  one: <T>(table: TableName, id: string) => req<T>("GET", `/api/data/${table}/${id}`),
  create: <T>(table: TableName, row: Record<string, unknown>) => req<T>("POST", `/api/data/${table}`, row),
  update: <T>(table: TableName, id: string, patch: Record<string, unknown>) =>
    req<T>("PATCH", `/api/data/${table}/${id}`, patch),
  remove: (table: TableName, id: string) => req<{ ok: true }>("DELETE", `/api/data/${table}/${id}`),

  upload: async (blob: Blob, folder: "staff" | "ketua" | "slides" | "images") => {
    const fd = new FormData();
    fd.append("file", blob, blob.type === "image/png" ? "f.png" : "f.jpg");
    fd.append("folder", folder);
    return (await req<{ path: string }>("POST", "/api/upload", fd)).path;
  },
};

/** Ambil data sekali saat komponen tampil (+ fungsi reload). */
export function useData<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const ref = useRef(loader);
  useEffect(() => {
    ref.current = loader;
  });

  const run = useCallback(async (isCancelled: () => boolean) => {
    try {
      const d = await ref.current();
      if (isCancelled()) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (!isCancelled()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    await run(() => false);
  }, [run]);

  useEffect(() => {
    let cancelled = false;
    run(() => cancelled);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, setData, error, loading, reload };
}
