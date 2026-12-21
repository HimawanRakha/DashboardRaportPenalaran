// Tipe data utama aplikasi raport.

export type Attribute = { key: string; name: string };

/** Aspek penilaian, mis. PRESTATIF 15%. Jika perDepartment = true,
 *  atributnya diambil dari departemen (mis. KEAHLIAN BIRO / DEPARTEMEN). */
export type Aspect = {
  key: string;
  name: string;
  weight: number; // persen
  perDepartment: boolean;
  attributes: Attribute[];
};

export type KesanType = {
  key: string;
  label: string;
  required: boolean;
  /** Departemen yang TIDAK wajib mengisi kesan ini (mis. kesan BPH untuk Atlet BSO). */
  optionalFor?: string[];
  /** Departemen yang TIDAK memakai kesan ini sama sekali (kolom & slide disembunyikan). */
  hiddenFor?: string[];
};

export type PeriodConfig = {
  aspects: Aspect[];
  kesanTypes: KesanType[];
  /** Bobot khusus per departemen: deptId -> (aspectKey -> bobot %).
   *  Aspek yang tidak ada / bobot 0 = tidak dinilai untuk departemen itu (mis. Atlet BSO). */
  deptWeights?: Record<string, Record<string, number>>;
  /** Template khusus periode ini: "*" = semua departemen, atau per deptId (mis. template FINAL). */
  templateMap?: Record<string, string>;
};

export type PeriodKind = "Q1" | "Q2" | "Q3" | "FINAL" | "LAINNYA";

export type Period = {
  id: string;
  name: string;
  kind: PeriodKind;
  year: string;
  is_active: boolean;
  config: PeriodConfig;
  pengantar: string;
  ketua_nama: string;
  ketua_jabatan: string;
  ketua_photo: string | null;
  email_subject: string;
  email_body: string;
  created_at: string;
};

export type Department = {
  id: string;
  name: string;
  label: string; // teks yang muncul di raport
  template_id: string | null;
  attributes: Attribute[]; // atribut khusus departemen (aspek perDepartment)
  sort: number;
  created_at: string;
};

export type Staff = {
  id: string;
  name: string;
  email: string;
  photo: string | null;
  department_id: string;
  active: boolean;
  created_at: string;
};

export type Score = {
  id: string;
  period_id: string;
  staff_id: string;
  department_id: string;
  nilai: Record<string, number | null>;
  kesan: Record<string, string>;
  updated_at: string;
};

export type EmailLog = {
  id: string;
  period_id: string;
  staff_id: string;
  department_id: string;
  recipient: string;
  status: "sent" | "simulated" | "failed";
  error: string | null;
  created_at: string;
};

// ---------- Template slide ----------

export type FontKey = "Poppins" | "Montserrat" | "Anton" | "Bebas Neue" | "Lora";

type ElBase = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotate?: number;
  /** Tampilkan elemen hanya jika variabel ini terisi (mis. atribut.keahlian.3.nama). */
  showIf?: string;
};

export type TextEl = ElBase & {
  type: "text";
  text: string;
  font: FontKey;
  size: number;
  color: string;
  weight: number;
  align: "left" | "center" | "right" | "justify";
  valign: "top" | "middle" | "bottom";
  lineHeight: number;
  uppercase?: boolean;
  autoFit?: boolean; // kecilkan otomatis bila teks terlalu panjang
};

export type ImageEl = ElBase & {
  type: "image";
  source: "staff" | "ketua" | "static";
  src?: string | null;
  shape: "rect" | "rounded" | "circle";
  radius?: number;
  fit: "cover" | "contain";
  borderWidth?: number;
  borderColor?: string;
};

export type BarEl = ElBase & {
  type: "bar";
  value: string; // mis. {{aspek.prestatif}}
  max: number;
  color: string;
  track: string;
  radius: number;
};

export type RectEl = ElBase & {
  type: "rect";
  fill: string;
  opacity: number;
  radius: number;
  borderWidth: number;
  borderColor: string;
};

export type SlideElement = TextEl | ImageEl | BarEl | RectEl;

export type Slide = {
  id: string;
  name: string;
  background: string | null;
  elements: SlideElement[];
  /** kosongkan slide jika variabel ini kosong, mis. "kesan.bph" */
  hideIfEmpty?: string;
};

export type Template = {
  id: string;
  name: string;
  width: number;
  height: number;
  slides: Slide[];
  created_at: string;
  updated_at: string;
};

export type TableName =
  | "periods"
  | "departments"
  | "staff"
  | "scores"
  | "templates"
  | "email_logs";
