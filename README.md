# SERAK — Sistem E-Report All Karyawan

Portal operasional karyawan (*Employee Front-Office / Self-Service Portal*) sebagai pendamping ERP untuk menggantikan alur manual via WhatsApp, kertas, dan spreadsheet.

**Live Demo:** [https://serak.vercel.app](https://serak.vercel.app)

## Modul Utama (v1)
- **Core & Auth:** Login via NIK atau email kantor, wajib ganti password awal, *instant session revocation*, notifikasi *in-app*, dan Form Pengaturan Admin dinamis.
- **Siklus Karyawan:** Direktori karyawan, *zero hard-delete* (Freeze / Resign / Terminated & Rehire dengan *offboarding guard*), serta import/export CSV master data teraudit.
- **Peminjaman Aset:** Katalog aset, anti *double-borrow* (`FOR UPDATE` + partial unique index), denda keterlambatan dinamis (*override* per kategori + *snapshot*), dan cetak Bukti Peminjaman PDF (`PINJ/YYYY/XXXX`).
- **Pengajuan HR & Approval 2 Lapis:** Cuti, Izin, Lembur (SPL), dan Koreksi Absen (`REQ/YYYY/XXXX`) dengan alur **Atasan/Lead → HR**, delegasi approver, serta peringatan & eskalasi otomatis.
- **Ticketing Antar Divisi:** Nomor `TKT/YYYY/XXXX`, prioritas & SLA dinamis, penugasan PIC, thread komentar + lampiran privat, dan referensi dokumen ERP (`erp_ref_number`).

## Tech Stack
- **Framework:** Next.js 15 (App Router, Node.js Runtime), TypeScript, Tailwind CSS
- **UI & Motion:** Phosphor Icons, Fontsource (`Lexend`, `Source Sans 3`, `JetBrains Mono`), `motion` (`LazyMotion`)
- **Database & Auth:** Neon PostgreSQL, Drizzle ORM, Better Auth (`@node-rs/argon2`)
- **Storage & Scheduler:** Cloudflare R2 (*private bucket*), Upstash QStash
- **Validasi & Testing:** Zod, Vitest, ESLint

## Menjalankan Secara Lokal
1. Salin template environment:
   ```bash
   cp .env.example .env
