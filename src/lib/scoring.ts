import type { Aspect, Attribute, Department, KesanType, Period, PeriodConfig, Score, Staff } from "./types";

export type DeptLike = Pick<Department, "attributes"> & { id?: string };

export function attributesOf(aspect: Aspect, dept: DeptLike | null): Attribute[] {
  return aspect.perDepartment ? dept?.attributes ?? [] : aspect.attributes;
}

/** Jenis kesan pesan yang dipakai departemen ini (yang disembunyikan tidak ikut). */
export function kesanFor(config: PeriodConfig, dept: DeptLike | null): KesanType[] {
  return config.kesanTypes.filter((k) => !(dept?.id && k.hiddenFor?.includes(dept.id)));
}

/** Apakah kesan pesan ini wajib diisi untuk departemen ini. */
export function kesanRequired(k: KesanType, dept: DeptLike | null): boolean {
  return k.required && !(dept?.id && k.optionalFor?.includes(dept.id));
}

/** Aspek yang berlaku untuk departemen ini, dengan bobot khusus departemen (jika diatur). */
export function aspectsFor(config: PeriodConfig, dept: DeptLike | null): Aspect[] {
  const custom = dept?.id ? config.deptWeights?.[dept.id] : undefined;
  if (!custom) return config.aspects;
  return config.aspects
    .filter((a) => (Number(custom[a.key]) || 0) > 0)
    .map((a) => ({ ...a, weight: Number(custom[a.key]) }));
}

/** Semua atribut yang harus dinilai untuk satu departemen (urut sesuai aspek). */
export function allAttributes(config: PeriodConfig, dept: DeptLike | null) {
  const out: (Attribute & { aspectKey: string; aspectName: string })[] = [];
  for (const a of aspectsFor(config, dept)) {
    for (const at of attributesOf(a, dept)) out.push({ ...at, aspectKey: a.key, aspectName: a.name });
  }
  return out;
}

export type AspectResult = {
  key: string;
  name: string;
  weight: number;
  avg: number | null;
  weighted: number | null;
};

export function computeScore(
  config: PeriodConfig,
  dept: DeptLike | null,
  nilai: Record<string, number | null> | undefined,
) {
  const aspects: AspectResult[] = aspectsFor(config, dept).map((a) => {
    const vals = attributesOf(a, dept)
      .map((at) => nilai?.[at.key])
      .filter((v): v is number => typeof v === "number");
    const total = attributesOf(a, dept).length;
    const avg = vals.length && vals.length === total ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    return {
      key: a.key,
      name: a.name,
      weight: a.weight,
      avg,
      weighted: avg === null ? null : (avg * a.weight) / 100,
    };
  });
  const complete = aspects.every((a) => a.weighted !== null);
  const total = complete ? aspects.reduce((s, a) => s + (a.weighted ?? 0), 0) : null;
  return { aspects, total };
}

export type Completeness = {
  missingValues: string[];
  missingKesan: string[];
  missingEmail: boolean;
  missingPhoto: boolean;
  ready: boolean;
};

export function checkCompleteness(
  period: Pick<Period, "config">,
  dept: DeptLike | null,
  staff: Pick<Staff, "email" | "photo">,
  score: Pick<Score, "nilai" | "kesan"> | undefined,
): Completeness {
  const missingValues = allAttributes(period.config, dept)
    .filter((a) => typeof score?.nilai?.[a.key] !== "number")
    .map((a) => a.name);
  const missingKesan = kesanFor(period.config, dept)
    .filter((k) => kesanRequired(k, dept) && !String(score?.kesan?.[k.key] ?? "").trim())
    .map((k) => k.label);
  const missingEmail = !/^\S+@\S+\.\S+$/.test(staff.email || "");
  const missingPhoto = !staff.photo;
  return {
    missingValues,
    missingKesan,
    missingEmail,
    missingPhoto,
    ready: !missingValues.length && !missingKesan.length && !missingEmail,
  };
}

export const DEFAULT_CONFIG: PeriodConfig = {
  aspects: [
    {
      key: "prestatif",
      name: "PRESTATIF",
      weight: 15,
      perDepartment: false,
      attributes: [
        { key: "kualitas_kinerja", name: "Kualitas Kinerja" },
        { key: "tanggung_jawab_dan_konsistensi", name: "Tanggung jawab dan Konsistensi" },
        { key: "inisiatif", name: "Inisiatif" },
        { key: "prestasi", name: "Prestasi Individual & Representasi Organisasi" },
      ],
    },
    {
      key: "inklusif",
      name: "INKLUSIF",
      weight: 15,
      perDepartment: false,
      attributes: [
        { key: "empati", name: "Empati & Kepedulian Organisasi" },
        { key: "etika", name: "Etika" },
      ],
    },
    {
      key: "kolaboratif",
      name: "KOLABORATIF",
      weight: 20,
      perDepartment: false,
      attributes: [
        { key: "komunikasi_terbuka", name: "Komunikasi Terbuka" },
        { key: "kerjasama_tim", name: "Kerjasama Tim" },
        { key: "penyampaian_pendapat", name: "Penyampaian Pendapat" },
        { key: "kontribusi", name: "Kontribusi" },
      ],
    },
    {
      key: "kritis",
      name: "KRITIS",
      weight: 20,
      perDepartment: false,
      attributes: [
        { key: "analisis_masalah", name: "Analisis Masalah" },
        { key: "dasar_argumen", name: "Dasar Argumen" },
      ],
    },
    {
      key: "keahlian",
      name: "KEAHLIAN BIRO / DEPARTEMEN",
      weight: 30,
      perDepartment: true,
      attributes: [],
    },
  ],
  kesanTypes: [
    { key: "staff_ahli", label: "Staff Ahli", required: true },
    { key: "bph", label: "BPH", required: true },
  ],
};

export const DEFAULT_PENGANTAR =
  "Selamat atas dedikasi, kerja keras, dan kontribusi yang telah diberikan selama satu kuartal kepengurusan di UKM Penalaran. Setiap proses, tantangan, dan pencapaian yang dilalui menjadi bagian penting dalam perjalanan pengembangan diri maupun organisasi.\n\nTerima kasih telah menjadi bagian dari keluarga besar UKM Penalaran dan turut berkontribusi dalam menciptakan lingkungan yang aktif, kritis, serta progresif. Tetap semangat dalam berkarya, belajar, dan memberikan dampak positif di mana pun berada.\nSalam Penalaran, Salam Kritis";

export const DEFAULT_EMAIL_SUBJECT = "Raport Kinerja {{periode}} - {{departemen}} - {{nama}}";
export const DEFAULT_EMAIL_BODY = `Halo {{nama}},

Terlampir adalah raport evaluasi kinerja kamu untuk periode {{periode}} di departemen {{departemen}}.
Terima kasih banyak atas dedikasi, kontribusi, dan kerja kerasnya!

Semoga evaluasi ini bisa menjadi bekal yang baik untuk perkembangan kamu ke depannya.

Salam hangat,
Personalia`;
