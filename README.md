```markdown
# SERAK — Sistem E-Report All Karyawan

Portal *employee self-service* dan pendamping ERP untuk menggantikan alur manual berbasis WhatsApp, formulir kertas, dan spreadsheet pada peminjaman aset, pengajuan HR, persetujuan 2 lapis, serta tiket antar divisi.

**Live Production:** https://serak.vercel.app

## Ringkasan Modul

### 1. Aset & Peminjaman (`/assets`)
- Katalog aset dengan status `tersedia`, `dipinjam`, dan `rusak`, dilengkapi pencarian cepat langsung dari modal pengajuan.
- Penomoran dokumen otomatis `PINJ/YYYY/XXXX` melalui counter terpusat (`document_sequences`).
- Alur pengajuan berbasis `draft` → persetujuan admin/HR dengan row-level locking (`SELECT ... FOR UPDATE`) dan *partial unique index* untuk mencegah *double-borrow*.
- Perhitungan denda keterlambatan berbasis kebijakan global (`system_settings`) dengan dukungan *override* per kategori aset (`asset_categories`), plus pencatatan timestamp pengembalian (`returned_at`).
- Pembatalan otomatis seluruh draft saingan (`autoCancelPendingDrafts`) dalam transaksi yang sama ketika barang disetujui untuk peminjam lain atau ditandai rusak.

### 2. Pengajuan HR & Aturan Ketenagakerjaan (`/requests`)
- Empat jenis pengajuan dengan prefix dokumen terpisah: Cuti (`CUTI`), Izin (`IZIN`), Lembur/SPL (`SPL`), dan Koreksi Absen (`ABS`).
- Pembagian jenis kontrak karyawan: `harian_lepas`, `pkwt`, dan `pkwtt`.
- Engine aturan HR Indonesia (`src/shared/lib/hr-rules.ts`):
  - **Cuti Tahunan:** `pkwt` dan `pkwtt` berhak 12 hari setelah masa kerja minimal 12 bulan penuh; `harian_lepas` tidak mendapat cuti tahunan.
  - **Lembur:** Tarif per jam berbeda berdasarkan jenis kontrak (dikonfigurasi di `system_settings`) dan disimpan sebagai snapshot pada payload pengajuan.
  - **THR (Permenaker No. 6/2016):** Penuh 1× upah dasar untuk masa kerja ≥ 12 bulan, prorata untuk 1–11 bulan, dan belum berhak untuk < 1 bulan.

### 3. Inbox Approval 2-Lapis (`/approvals`)
- Alur persetujuan berjenjang **Atasan/Lead (L1) → HR & GA (L2)**; karyawan tanpa atasan langsung otomatis diarahkan ke HR.
- Pemotongan saldo cuti tahunan (`leave_balances.used_days`) dilakukan secara atomik di dalam transaksi persetujuan final HR.
- Mendukung delegasi approver sementara (`approver_delegations`) beserta batas waktu *warning* dan eskalasi dari tabel `approval_rules`.

### 4. Tiket Antar Divisi (`/tickets`)
- Penomoran `TKT/YYYY/XXXX` dengan target SLA otomatis sesuai prioritas (`urgent`, `high`, `medium`, `low`) dari `system_settings`.
- Penugasan PIC lintas departemen, thread komentar, kolom referensi dokumen ERP (`erp_ref_number`), dan tampilan detail bergaya *Work-Order Pass*.

### 5. Karyawan, Pengaturan & Notifikasi (`/hr/employees`, `/admin/settings`)
- Siklus hidup karyawan tanpa *hard-delete* (`active`, `frozen`, `resigned`, `terminated`, beserta proses *rehire* dan riwayat kerja `employment_histories`).
- Export CSV master dengan sanitasi anti *CSV formula injection*.
- Pusat notifikasi *in-app* di topbar yang terhubung langsung ke tabel `notifications` (penandaan baca per item maupun sekaligus).

## Arsitektur & Keamanan

- **Autentikasi:** Better Auth dengan hashing Argon2id (`@node-rs/argon2`), cookie `HttpOnly`/`Secure`/`SameSite=Lax`, *rate-limiting* percobaan login, dan wajib ganti password awal (`must_change_password`).
- **RBAC & Anti-IDOR:** Setiap halaman dan Server Action memvalidasi sesi aktif melalui `requireActiveEmployee()` serta membatasi query berdasarkan role (`employee`, `lead`, `hr_ga`, `admin`) dan kepemilikan data.
- **Audit Trail:** Tabel `audit_logs` bersifat *append-only* di level PostgreSQL (dilindungi `REVOKE` dan trigger SQL).
- **HTTP Security Headers:** Konfigurasi CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options: nosniff`, dan `Referrer-Policy` di `next.config.ts`.

## Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| Framework | Next.js 15 (App Router, Node.js Runtime), React, TypeScript |
| Styling & UI | Tailwind CSS, Phosphor Icons, `motion` (`LazyMotion`) |
| Database & ORM | Neon PostgreSQL, Drizzle ORM (`drizzle-kit`) |
| Auth & Validasi | Better Auth, `@node-rs/argon2`, Zod |
| Testing & Deploy | Vitest, ESLint, Vercel |

## Struktur Direktori

Setiap domain bisnis dipisahkan secara modular di bawah `src/features/<domain>/`:

```text
src/
├── app/
│   ├── (auth)/              # /login, /change-password
│   └── (portal)/            # Layout portal + 8 halaman utama
├── db/
│   ├── migrations/          # Migrasi SQL Drizzle (0000–0004)
│   ├── schema/              # Skema tabel per domain
│   └── seed.ts              # Seeder idempotent (5 departemen, 20 karyawan, policy default)
├── features/
│   └── <domain>/            # assets, requests, approvals, tickets, employees, settings, notifications
│       ├── schemas.ts       # Validasi input Zod
│       ├── queries.ts       # Read-only SELECT + filter anti-IDOR
│       ├── service.ts       # Logika bisnis, transaksi DB, dan audit log
│       ├── actions.ts       # Next.js Server Actions
│       └── components/      # Komponen UI Client
└── shared/
    ├── constants/           # Default policy, role, dan seed data
    ├── lib/                 # auth, rbac, audit, sequences, hr-rules, notifications, csv, format
    └── ui/                  # Primitif UI reusable & PortalShell

```

## Menjalankan Secara Lokal

### 1. Instalasi & Environment

```bash
npm install

```

Buat file `.env` di root proyek:

```env
DATABASE_URL="postgresql://<user>:<password>@<host>/<db>?sslmode=verify-full"
BETTER_AUTH_SECRET="<random-secret-minimal-32-karakter>"
BETTER_AUTH_URL="http://localhost:3000"
NEXT_PUBLIC_APP_URL="http://localhost:3000"

```

### 2. Migrasi & Seed Data Awal

```bash
npm run db:migrate
npm run db:seed

```

Perintah `db:seed` bersifat *idempotent* dan membuat 5 departemen (`IT`, `HRGA`, `WH`, `OPS`, `FIN`), kebijakan default di `system_settings`, serta 20 akun karyawan lintas kontrak (`harian_lepas`, `pkwt`, `pkwtt`).

**Akun Uji Utama** (password default: `SerakInit2026!`):

* `ADM001` — Admin Sistem (`admin`)
* `HRG001` — Staf HR & GA (`hr_ga`)
* `SPV001` — Supervisor Gudang (`lead`)
* `KRY001` — Operator Gudang, PKWT > 12 bulan (`employee`, login via NIK tanpa email)
* `HL001` — Helper Gudang, Harian Lepas (`employee`)

### 3. Jalankan Server & Verifikasi

```bash
npm run dev
npm run typecheck
npm run lint
npm test

```