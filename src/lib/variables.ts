import { aspectsFor, attributesOf, computeScore, kesanFor } from "./scoring";
import type { Department, Period, PeriodConfig, Score, Staff } from "./types";
import { fmtNum, PERIOD_KIND_LABEL } from "./util";

export type Ctx = Record<string, string>;

/** Ganti {{variabel}} dalam teks. Variabel tidak dikenal dibiarkan kosong. */
export function fill(text: string, ctx: Ctx): string {
  return text.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, k: string) => ctx[k.trim()] ?? "");
}

export function buildContext(
  period: Period,
  dept: Department | null,
  staff: Pick<Staff, "name" | "email"> | null,
  score: Pick<Score, "nilai" | "kesan"> | undefined,
): Ctx {
  const ctx: Ctx = {
    nama: staff?.name ?? "",
    email: staff?.email ?? "",
    departemen: dept?.label || dept?.name || "",
    periode: period.name,
    jenis_periode: PERIOD_KIND_LABEL[period.kind] ?? period.kind,
    tahun: period.year,
    pengantar: period.pengantar,
    "ketua.nama": period.ketua_nama,
    "ketua.jabatan": period.ketua_jabatan,
  };
  const res = computeScore(period.config, dept, score?.nilai);
  ctx.total = fmtNum(res.total);
  for (const a of aspectsFor(period.config, dept)) {
    const r = res.aspects.find((x) => x.key === a.key);
    ctx[`aspek.${a.key}`] = fmtNum(r?.avg ?? null);
    ctx[`bobot.${a.key}`] = `${a.weight}%`;
    ctx[`kontribusi.${a.key}`] = fmtNum(r?.weighted ?? null);
    attributesOf(a, dept).forEach((at, i) => {
      const v = fmtNum(score?.nilai?.[at.key] ?? null);
      ctx[`nilai.${at.key}`] = v;
      ctx[`atribut.${a.key}.${i + 1}.nama`] = at.name;
      ctx[`atribut.${a.key}.${i + 1}.nilai`] = v;
    });
  }
  // kesan yang tidak dipakai departemen ini dikosongkan -> slide-nya otomatis tersembunyi
  const used = new Set(kesanFor(period.config, dept).map((k) => k.key));
  for (const k of period.config.kesanTypes) ctx[`kesan.${k.key}`] = used.has(k.key) ? (score?.kesan?.[k.key] ?? "") : "";
  return ctx;
}

export type VarInfo = { key: string; label: string; group: string };

/** Daftar variabel untuk editor template. */
export function listVariables(config: PeriodConfig, dept: Pick<Department, "attributes"> | null): VarInfo[] {
  const v: VarInfo[] = [
    { key: "nama", label: "Nama staff", group: "Umum" },
    { key: "departemen", label: "Nama departemen", group: "Umum" },
    { key: "periode", label: "Nama periode", group: "Umum" },
    { key: "jenis_periode", label: "Kuartal 1 / Final ...", group: "Umum" },
    { key: "tahun", label: "Tahun kepengurusan", group: "Umum" },
    { key: "pengantar", label: "Kata pengantar", group: "Umum" },
    { key: "ketua.nama", label: "Nama ketua", group: "Umum" },
    { key: "ketua.jabatan", label: "Jabatan ketua", group: "Umum" },
    { key: "total", label: "Nilai akhir (berbobot)", group: "Nilai" },
  ];
  for (const a of config.aspects) {
    v.push({ key: `aspek.${a.key}`, label: `Rata-rata ${a.name}`, group: "Aspek" });
    v.push({ key: `bobot.${a.key}`, label: `Bobot ${a.name}`, group: "Aspek" });
    v.push({ key: `kontribusi.${a.key}`, label: `Nilai berbobot ${a.name}`, group: "Aspek" });
    if (a.perDepartment) {
      const n = Math.max(3, dept?.attributes.length ?? 0);
      for (let i = 1; i <= n; i++) {
        v.push({ key: `atribut.${a.key}.${i}.nama`, label: `${a.name} #${i} (nama)`, group: "Atribut departemen" });
        v.push({ key: `atribut.${a.key}.${i}.nilai`, label: `${a.name} #${i} (nilai)`, group: "Atribut departemen" });
      }
    } else {
      for (const at of a.attributes) v.push({ key: `nilai.${at.key}`, label: at.name, group: a.name });
    }
  }
  for (const k of config.kesanTypes) v.push({ key: `kesan.${k.key}`, label: `Kesan pesan ${k.label}`, group: "Kesan pesan" });
  return v;
}

/** Data contoh untuk editor bila belum ada staff. */
export function sampleContext(period: Period, dept: Department | null): Ctx {
  const nilai: Record<string, number> = {};
  let n = 84;
  for (const a of aspectsFor(period.config, dept))
    for (const at of attributesOf(a, dept)) nilai[at.key] = 80 + ((n += 7) % 15);
  const kesan: Record<string, string> = {};
  for (const k of period.config.kesanTypes)
    kesan[k.key] = `Contoh kesan pesan dari ${k.label}. Terima kasih atas kontribusinya selama periode ini, terus semangat dan tingkatkan lagi ya!`;
  return buildContext(period, dept, { name: "Nama Staff Contoh", email: "contoh@mail.com" }, { nilai, kesan });
}
