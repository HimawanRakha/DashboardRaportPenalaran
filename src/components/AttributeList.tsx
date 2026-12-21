"use client";
import type { Attribute } from "@/lib/types";
import { uniqueKey } from "@/lib/util";

/** Editor daftar atribut (nama bisa diubah; key tetap supaya nilai lama tidak hilang). */
export function AttributeList({
  items,
  onChange,
  usedKeys,
  keyPrefix = "",
  placeholder = "Nama atribut",
}: {
  items: Attribute[];
  onChange: (items: Attribute[]) => void;
  usedKeys: Set<string>;
  keyPrefix?: string;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      {items.map((a, i) => (
        <div key={a.key} className="flex items-center gap-2">
          <span className="w-5 text-right text-xs text-zinc-400">{i + 1}.</span>
          <input
            className="input py-1.5"
            value={a.name}
            onChange={(e) => onChange(items.map((x) => (x.key === a.key ? { ...x, name: e.target.value } : x)))}
          />
          <button
            type="button"
            className="btn-ghost px-2 text-zinc-400"
            title="Naikkan"
            disabled={i === 0}
            onClick={() => {
              const n = [...items];
              [n[i - 1], n[i]] = [n[i], n[i - 1]];
              onChange(n);
            }}
          >
            ↑
          </button>
          <button
            type="button"
            className="btn-ghost px-2 text-red-500"
            title="Hapus"
            onClick={() => {
              if (confirm(`Hapus atribut "${a.name}"? Nilai yang sudah diisi untuk atribut ini tidak dipakai lagi.`))
                onChange(items.filter((x) => x.key !== a.key));
            }}
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn-ghost text-brand-700"
        onClick={() => {
          const name = prompt(placeholder);
          if (!name?.trim()) return;
          const used = new Set([...usedKeys, ...items.map((x) => x.key)]);
          onChange([...items, { key: uniqueKey(keyPrefix + name, used), name: name.trim() }]);
        }}
      >
        + Tambah atribut
      </button>
    </div>
  );
}
