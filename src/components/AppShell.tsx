"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster } from "./ui";

const NAV = [
  { href: "/", label: "Dashboard", icon: "▦" },
  { href: "/periode", label: "Periode", icon: "◷" },
  { href: "/departemen", label: "Departemen & Staff", icon: "◫" },
  { href: "/template", label: "Template Raport", icon: "▤" },
  { href: "/riwayat", label: "Riwayat", icon: "↺" },
  { href: "/pengaturan", label: "Pengaturan", icon: "⚙" },
];

type Status = { storage: "supabase" | "local"; smtp: boolean; auth: boolean; vercel: boolean };

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then(setStatus)
      .catch(() => undefined);
  }, []);

  if (path === "/login") return <>{children}</>;
  // editor template tampil layar penuh
  if (/^\/template\/[^/]+$/.test(path))
    return (
      <>
        {children}
        <Toaster />
      </>
    );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-zinc-200 bg-white md:flex">
        <div className="px-5 py-5">
          <div className="text-xs font-semibold tracking-widest text-brand-600 uppercase">Raport</div>
          <div className="text-lg leading-tight font-semibold">UKM Penalaran</div>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 px-3">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" || path.startsWith("/p/") : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                  active ? "bg-brand-50 font-medium text-brand-700" : "text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                <span className="w-4 text-center opacity-70">{n.icon}</span>
                {n.label}
              </Link>
            );
          })}
        </nav>
        {status?.auth && (
          <button
            className="mx-3 mb-4 rounded-lg px-3 py-2 text-left text-sm text-zinc-500 hover:bg-zinc-50"
            onClick={async () => {
              await fetch("/api/login", { method: "DELETE" });
              window.location.href = "/login";
            }}
          >
            ⎋ Keluar
          </button>
        )}
      </aside>
      <div className="min-w-0 flex-1">
        {/* nav mobile */}
        <div className="flex gap-1 overflow-x-auto border-b border-zinc-200 bg-white px-3 py-2 md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="shrink-0 rounded-md px-2 py-1 text-sm text-zinc-600">
              {n.label}
            </Link>
          ))}
        </div>
        {status && (status.storage === "local" || !status.smtp) && (
          <div className="border-b border-amber-200 bg-amber-50 px-6 py-2 text-xs text-amber-900">
            {status.storage === "local" && (
              <span className="mr-4">
                ● <b>Mode lokal</b>: data disimpan di folder <code>.data/</code>
                {status.vercel ? " — di Vercel data ini TIDAK permanen, isi env Supabase!" : "."}
              </span>
            )}
            {!status.smtp && (
              <span>
                ● <b>SMTP belum diatur</b>: pengiriman email hanya disimulasikan. Lihat{" "}
                <Link href="/pengaturan" className="underline">
                  Pengaturan
                </Link>
                .
              </span>
            )}
          </div>
        )}
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8">{children}</main>
      </div>
      <Toaster />
    </div>
  );
}
