# Dashboard Raport — UKM Penalaran

Dashboard untuk membuat, mengecek, dan mengirim raport staff secara otomatis.
Pengganti script `generate-raport.py` — tidak butuh PowerPoint/LibreOffice, bisa dipakai online, dan mudah diteruskan ke pengurus berikutnya.

## Fitur

| Kebutuhan | Di mana |
|---|---|
| Template raport bisa diganti & diedit per slide | **Template Raport** → editor slide (background + kotak teks/foto/nilai/bar yang bisa digeser) |
| Pakai template PPTX lama | **Template Raport → Import PPTX** (gambar jadi background, `{{placeholder}}` lama otomatis diubah) |
| Nilai di-import CSV per departemen | Halaman departemen di Dashboard → **Import CSV** (bisa langsung CSV hasil export sheet Excel lama yang 2 baris judul) |
| Cek nilai & kesan pesan yang masih kosong | Tab **Nilai & kelengkapan** — sel merah = kosong, bisa diedit langsung |
| Lihat hasil dulu, lalu kirim email 1 klik | Tab **Preview & kirim** → *Kirim semua yang siap* (+ download semua PDF sebagai ZIP) |
| Periode Kuartal 1, 2, 3, Final | **Periode** — tiap periode punya nilai, pengaturan & riwayat sendiri |
| Data history | **Riwayat** (nilai akhir semua periode + tren) dan tab **Riwayat kirim** |
| Foto ketua & kata pengantar bisa diubah | **Periode → Pengaturan** (dipakai di slide lewat elemen *Foto ketua* dan `{{pengantar}}`) |
| Atribut, bobot & jenis kesan pesan bisa diatur | **Periode → Pengaturan** dan **Departemen** (atribut keahlian) |

## Alur kerja tiap periode

1. **Periode → + Periode baru** (mis. *Kuartal 2 2026*). Pengaturan periode sebelumnya (atribut, bobot, kesan pesan, pengantar, foto ketua, template email) otomatis tersalin. Ubah kata pengantar bila perlu.
2. Di **Dashboard**, buka departemen → **⬇ Template CSV** → bagikan ke kadep/staff ahli untuk diisi (atau pakai sheet Excel seperti biasa, lalu *File → Save As → CSV*).
3. **⬆ Import CSV** → cek pencocokan kolom → Import. Staff baru otomatis ditambahkan. Sel kosong di CSV tidak menghapus data lama, jadi nilai & kesan pesan boleh di-import terpisah.
4. Lengkapi yang merah (klik sel untuk mengisi), upload foto staff (**Departemen → Upload foto massal**, nama file = nama staff).
5. Tab **Preview & kirim** → cek beberapa raport (**Buka PDF** untuk hasil persis) → **Kirim semua yang siap**.

## Membuat / mengganti desain template

- Desain di Canva/PowerPoint ukuran **1080 × 1920** (portrait 9:16). Bagian yang berubah per orang (nama, nilai, kesan pesan, foto) **jangan** dimasukkan ke gambar.
- Export semua slide jadi PNG/JPG → di editor klik **Upload background massal** (urut sesuai nama file 1, 2, 3 …).
- Tambahkan elemen: **Teks** (pakai *Sisipkan variabel* seperti `{{nama}}`, `{{nilai.etika}}`, `{{aspek.prestatif}}`, `{{kesan.bph}}`, `{{pengantar}}`), **Foto staff**, **Foto ketua**, **Bar nilai**, **Kotak**.
- Shortcut: geser dengan mouse, panah = geser 1px (Shift 10px), Ctrl+D duplikat, Delete hapus, Ctrl+Z undo, Ctrl+S simpan.
- Pilih template untuk tiap departemen di halaman **Departemen**.

## Menjalankan di laptop

Butuh [Node.js](https://nodejs.org) versi 20 atau lebih baru.

```powershell
cd dashboard
npm install
npm run dev
```

Buka http://localhost:3000. Tanpa file `.env.local`, data disimpan di folder `dashboard/.data/` (mode lokal) dan email hanya disimulasikan.

## Online (Vercel + Supabase) — setup sekali

1. **Supabase**: buat project gratis di https://supabase.com → **SQL Editor** → jalankan isi file [`supabase/schema.sql`](supabase/schema.sql). Ambil `Project URL` dan `service_role key` di **Project Settings → API**.
2. **Gmail pengirim**: aktifkan 2-Step Verification → buat **App password** (Google Account → Security → App passwords).
3. **Vercel**: push folder ini ke GitHub → https://vercel.com → *Add New Project* → pilih repo → **Root Directory = `dashboard`** → isi Environment Variables sesuai [`.env.example`](.env.example) → Deploy.
4. Buka situsnya, login dengan `APP_PASSWORD`, cek **Pengaturan** (semua hijau) → **Kirim tes** email.

> ⚠️ Kunci rahasia (service role key, App Password) hanya di Environment Variables — jangan ditulis di kode atau dibagikan di grup.

## Serah terima ke pengurus berikutnya

- Berikan: akses akun Supabase & Vercel (atau undang ke *team*), `APP_PASSWORD`, dan akun Gmail pengirim.
- Sebelum serah terima: **Pengaturan → Download backup JSON**.
- Pengurus baru: ganti `APP_PASSWORD` di Vercel (lalu Redeploy), buat periode baru, nonaktifkan staff lama (Departemen → Edit → Aktif), import staff/nilai baru via CSV. Riwayat periode lama tetap tersimpan.

## Struktur kode

```
src/app/            halaman (dashboard, periode, departemen, template, riwayat, pengaturan) + API
src/app/api/        data (CRUD), scores, upload, files, raport (PDF), send (email)
src/lib/scoring.ts  perhitungan nilai, bobot & cek kelengkapan
src/lib/variables.ts daftar variabel {{...}} untuk template
src/lib/server/pdf.tsx  pembuat PDF (@react-pdf/renderer)
src/lib/server/db.ts    penyimpanan: Supabase atau file lokal
src/lib/client/pptx.ts  import PPTX
```
