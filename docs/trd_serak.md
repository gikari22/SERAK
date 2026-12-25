# Technical Requirements Document (TRD)

## SERAK (Sistem E-Report All Karyawan)

| Metadata | Detail |
| :--- | :--- |
| **Produk** | **SERAK** (*Sistem E-Report All Karyawan*) |
| **Versi Dokumen** | v1.0 |
| **Referensi** | `PRD_ERP_Companion_Portal.md` (SERAK PRD v1.2) |
| **Tanggal** | 25 Desember 2026 |
| **Arsitektur** | **Paket B** — Modular & Portable (Zero Vendor Lock-in) |
| **Status** | Siap Jadi Acuan Setup Repo & Development |

---

## 1. Tech Stack & Tanggung Jawab Komponen

| Layer | Teknologi | Peran Teknis | Catatan |
| :--- | :--- | :--- | :--- |
| **Frontend & BFF** | **Next.js (App Router) + TypeScript + Tailwind CSS** | UI Mobile-first, Server Components, Server Actions / Route Handlers | Gunakan **Node.js Runtime** (bukan Edge) agar library hashing & PDF stabil |
| **Database** | **Neon (PostgreSQL 16+)** | Database relasional utama, *DB branching* (dev/staging/prod), transaksi ACID | Portable ke PostgreSQL VPS/on-prem kapan saja |
| **ORM & Migration** | **Drizzle ORM + `drizzle-kit`** | Schema type-safe, parameterized query (anti-SQLi), migration versi SQL | Lebih ringan & transparan dibanding ORM berat |
| **Authentication** | **Better Auth** (simpan sesi di Neon) | Login NIK/email + password, Argon2id/bcrypt, cookie `HttpOnly`, **instant session revocation** | Kontrol penuh atas status `active`/`frozen`/`resigned`/`terminated` |
| **File Storage** | **Cloudflare R2** (S3-compatible) | *Private bucket* untuk surat dokter & foto bukti tiket, *presigned URL* berumur pendek | *Free egress*, tidak ada file sensitif di folder publik |
| **Scheduler / Cron** | **Upstash QStash** (atau HTTP Cron internal) | Memanggil endpoint `/api/cron/escalate-approvals` setiap 15 menit | Dilindungi signature verification / secret token |
| **PDF Generator** | **`@react-pdf/renderer`** atau halaman `@media print` | Cetak dokumen **Bukti Peminjaman Aset** (`PINJ/YYYY/XXXX`) | Tarif denda & info aset diambil langsung dari snapshot/setting |
| **Validasi & Security** | **Zod** + **Upstash Redis / rate-limit** (opsional) | Validasi skema input server-side & rate limiting login/export | Bisa fallback ke DB/in-memory untuk environment lokal |
| **Hosting** | **Vercel** (MVP/demo) atau **Docker / VPS** (internal) | Deployment HTTPS/TLS + environment variables server | Siap *self-host* di server perusahaan |
| **Email (Fase 2)** | **Resend** *(nonaktif di v1)* | Siapkan interface `NotificationChannel` agar v1 cukup `in_app` | Jangan pasang API key/logic kirim email pada v1 |

---

## 2. Arsitektur Aplikasi & Alur Request

### Pola Lapisan Kode (`src/`)
```text
src/
├── app/
│   ├── (auth)/login/page.tsx
│   ├── (app)/                         # Route terlindungi (wajib active session)
│   │   ├── dashboard/page.tsx
│   │   ├── assets/page.tsx            # Katalog & peminjaman aset
│   │   ├── requests/page.tsx          # Cuti, izin, lembur, koreksi absen
│   │   ├── tickets/page.tsx           # Ticketing antar divisi
│   │   ├── approvals/page.tsx         # Inbox 2 lapis (Lead -> HR)
│   │   ├── notifications/page.tsx     # In-app notifications
│   │   ├── hr/employees/page.tsx      # Offboarding, freeze, rehire, sync CSV
│   │   └── admin/settings/page.tsx    # Tarif denda, jeda eskalasi, SLA tiket
│   └── api/
│       ├── auth/[...all]/route.ts     # Better Auth handler
│       ├── uploads/presign/route.ts   # Validasi & presigned URL Cloudflare R2
│       ├── exports/erp/route.ts       # Export CSV/Excel ERP-ready (+ audit log)
│       ├── assets/loans/[id]/pdf/     # Bukti peminjaman PDF
│       └── cron/
│           └── escalate-approvals/route.ts  # Cek peringatan & eskalasi Lead -> HR
├── db/
│   ├── index.ts                       # Neon pool + Drizzle instance
│   ├── schema/                        # File schema per klaster
│   └── migrations/                    # SQL generated oleh drizzle-kit
├── lib/
│   ├── auth.ts                        # Konfigurasi Better Auth + hook cek status active
│   ├── rbac.ts                        # Guard server-side (role + dept + active)
│   ├── r2.ts                          # Client S3 Cloudflare R2 (private bucket)
│   ├── audit.ts                       # Helper append-only audit_logs
│   ├── notifications.ts               # Dispatcher v1 (in_app), adapter siap Fase 2
│   └── sequences.ts                   # Generator nomor dokumen atomik per tahun
└── modules/                           # Business logic murni (transaction-safe)
    ├── asset-loan/
    ├── hr-requests/
    ├── tickets/
    ├── offboarding/
    └── settings/
```

### Aturan Ketat Lapisan Server
- Semua mutasi data penting (`confirmLoan`, `returnLoan`, `submitRequest`, `approveRequest`, `offboardEmployee`, `rehireEmployee`) berjalan di dalam **`db.transaction()`**.
- UI hanya memanggil Server Action / API Route; **client tidak pernah mengakses database atau bucket R2 secara langsung**.

---

## 3. Skema Database PostgreSQL (Neon)

Semua timestamp menggunakan `TIMESTAMPTZ` (UTC). Tidak ada `ON DELETE CASCADE` atau tombol hard-delete pada tabel karyawan dan riwayat transaksi.

### 3.1 Enum Utama
```sql
CREATE TYPE user_role AS ENUM ('employee', 'lead', 'hr_ga', 'admin');
CREATE TYPE employment_status AS ENUM ('active', 'frozen', 'resigned', 'terminated');
CREATE TYPE rehire_status AS ENUM ('eligible', 'review', 'not_eligible');

CREATE TYPE asset_status AS ENUM ('tersedia', 'dipinjam', 'rusak');
CREATE TYPE loan_status AS ENUM ('draft', 'dipinjam', 'terlambat', 'dikembalikan', 'dibatalkan');

CREATE TYPE request_type AS ENUM ('leave', 'permit', 'overtime', 'attendance_fix');
CREATE TYPE request_status AS ENUM (
  'draft',
  'waiting_lead',
  'pending_hr',
  'approved',
  'rejected',
  'cancelled'
);

CREATE TYPE ticket_priority AS ENUM ('low', 'medium', 'high', 'urgent');
CREATE TYPE ticket_status AS ENUM ('open', 'in_progress', 'waiting', 'resolved', 'closed');
```

### 3.2 Klaster 1 — Organisasi, Auth & Siklus Karyawan
> Better Auth mengelola tabel `user`, `session`, `account`, `verification`. Tabel `employees` terhubung 1:1 ke `user.id` untuk menyimpan data HR, status aktif/beku, dan riwayat kerja.

```sql
CREATE TABLE departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  erp_department_id VARCHAR(64),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id TEXT UNIQUE NOT NULL, -- FK ke Better Auth `user.id`
  nik VARCHAR(32) UNIQUE NOT NULL,
  erp_employee_id VARCHAR(64) UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE,         -- Nullable: karyawan lapangan bisa login via NIK
  phone VARCHAR(30),
  department_id UUID NOT NULL REFERENCES departments(id),
  manager_id UUID REFERENCES employees(id),
  role user_role NOT NULL DEFAULT 'employee',
  status employment_status NOT NULL DEFAULT 'active',
  must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  rehire_eligible rehire_status,
  current_join_date DATE NOT NULL,
  exit_date DATE,
  exit_reason TEXT,
  hr_notes TEXT,                     -- Hanya boleh dibaca role hr_ga / admin
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE employment_histories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id),
  period_no INT NOT NULL,
  department_id UUID NOT NULL REFERENCES departments(id),
  job_title VARCHAR(120),
  join_date DATE NOT NULL,
  end_date DATE,
  exit_type employment_status,
  exit_reason TEXT,
  rehire_eligible rehire_status,
  recorded_by UUID REFERENCES employees(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, period_no)
);
```

### 3.3 Klaster 2 — Pengaturan Dinamis, Sequence & Audit Log
```sql
CREATE TABLE system_settings (
  key VARCHAR(80) PRIMARY KEY,
  value_json JSONB NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES employees(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Contoh seed awal:
-- 'asset_loan_policy' => {"max_loan_days": 7, "fine_enabled": true, "default_daily_fine": 10000, "grace_period_days": 0}
-- 'ticket_sla_hours'  => {"urgent": 4, "high": 24, "medium": 48, "low": 120}

CREATE TABLE approval_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type request_type UNIQUE NOT NULL,
  warning_after_minutes INT NOT NULL,    -- Batas kirim reminder in-app ke Lead
  escalate_after_minutes INT NOT NULL,   -- Batas otomatis tembus ke HR
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES employees(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Contoh seed awal:
-- permit         -> warning: 120  (2 jam),  escalate: 240  (4 jam)
-- overtime       -> warning: 180  (3 jam),  escalate: 360  (6 jam)
-- attendance_fix -> warning: 720  (12 jam), escalate: 1440 (24 jam)
-- leave          -> warning: 1440 (24 jam), escalate: 2880 (48 jam)

CREATE TABLE document_sequences (
  doc_type VARCHAR(32) NOT NULL,  -- 'PINJ', 'REQ', 'TKT'
  year INT NOT NULL,
  last_number INT NOT NULL DEFAULT 0,
  PRIMARY KEY (doc_type, year)
);

CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_employee_id UUID REFERENCES employees(id),
  actor_role VARCHAR(32),
  action VARCHAR(80) NOT NULL,    -- mis. 'AUTH_LOGIN_FAIL', 'EMPLOYEE_FREEZE', 'SETTING_UPDATE', 'CSV_EXPORT'
  entity_type VARCHAR(64) NOT NULL,
  entity_id TEXT,
  before_data JSONB,
  after_data JSONB,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cegah modifikasi / hapus di level database (append-only)
REVOKE UPDATE, DELETE ON audit_logs FROM PUBLIC;
```

### 3.4 Klaster 3 — Peminjaman Aset
```sql
CREATE TABLE asset_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) UNIQUE NOT NULL,
  daily_fine_override NUMERIC(12, 2), -- NULL = ikut default system_settings
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) UNIQUE NOT NULL,   -- Kunci sinkronisasi ERP
  name VARCHAR(150) NOT NULL,
  category_id UUID REFERENCES asset_categories(id),
  status asset_status NOT NULL DEFAULT 'tersedia',
  condition_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE asset_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_no VARCHAR(32) UNIQUE NOT NULL, -- PINJ/YYYY/XXXX
  employee_id UUID NOT NULL REFERENCES employees(id),
  asset_id UUID NOT NULL REFERENCES assets(id),
  date_borrow DATE NOT NULL,
  date_due DATE NOT NULL,
  date_return DATE,
  status loan_status NOT NULL DEFAULT 'draft',
  notes TEXT,
  -- Snapshot dikunci saat pengembalian agar perubahan tarif tidak merusak riwayat lama
  daily_fine_snapshot NUMERIC(12, 2),
  late_days_snapshot INT,
  fine_amount_snapshot NUMERIC(12, 2),
  confirmed_by UUID REFERENCES employees(id),
  returned_by UUID REFERENCES employees(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_loan_dates CHECK (date_due >= date_borrow)
);

-- Jaminan keras anti double-borrow di level database
CREATE UNIQUE INDEX idx_unique_active_asset_loan
  ON asset_loans (asset_id)
  WHERE status IN ('dipinjam', 'terlambat');
```

**Formula Denda Real-Time (dipakai query/service):**
- Jika `date_return IS NULL` dan `CURRENT_DATE > date_due`:
  `late_days = GREATEST(0, (CURRENT_DATE - date_due) - grace_period_days)`
  `tarif = COALESCE(category.daily_fine_override, settings.default_daily_fine)`
  `fine_amount = IF(fine_enabled, late_days * tarif, 0)`
- Jika `status = 'dikembalikan'`: gunakan `daily_fine_snapshot`, `late_days_snapshot`, dan `fine_amount_snapshot`.

### 3.5 Klaster 4 — Unified HR Requests, Approval & Eskalasi
```sql
CREATE TABLE leave_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id),
  year INT NOT NULL,
  leave_type VARCHAR(40) NOT NULL DEFAULT 'tahunan',
  quota_days NUMERIC(5, 2) NOT NULL DEFAULT 12,
  used_days NUMERIC(5, 2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, year, leave_type)
);

CREATE TABLE requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_no VARCHAR(32) UNIQUE NOT NULL, -- REQ/YYYY/XXXX
  type request_type NOT NULL,
  requester_id UUID NOT NULL REFERENCES employees(id),
  department_id UUID NOT NULL REFERENCES departments(id),
  current_lead_id UUID REFERENCES employees(id), -- Lead atau delegasinya
  status request_status NOT NULL DEFAULT 'draft',
  -- Tracking jeda peringatan & eskalasi otomatis
  submitted_at TIMESTAMPTZ,
  lead_warning_at TIMESTAMPTZ,
  lead_deadline_at TIMESTAMPTZ,
  warning_sent_at TIMESTAMPTZ,
  escalated_from_lead BOOLEAN NOT NULL DEFAULT FALSE,
  escalated_at TIMESTAMPTZ,
  -- Data spesifik per jenis request (validasi via Zod per `type`)
  payload JSONB NOT NULL,
  attachment_key TEXT,                    -- Object key privat di Cloudflare R2
  reject_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_requests_escalation_scan
  ON requests (status, lead_deadline_at)
  WHERE status = 'waiting_lead';

CREATE TABLE request_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES requests(id),
  step_level INT NOT NULL,                -- 1 = Lead, 2 = HR
  actor_id UUID REFERENCES employees(id), -- NULL jika aksi sistem (eskalasi)
  action VARCHAR(32) NOT NULL,            -- 'submit','warn','escalate','approve','reject','cancel'
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE approver_delegations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES employees(id),
  delegate_id UUID NOT NULL REFERENCES employees(id),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.6 Klaster 5 — Ticketing, Notifikasi In-App & Pengumuman
```sql
CREATE TABLE tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_no VARCHAR(32) UNIQUE NOT NULL,  -- TKT/YYYY/XXXX
  reporter_id UUID NOT NULL REFERENCES employees(id),
  source_department_id UUID NOT NULL REFERENCES departments(id),
  target_department_id UUID NOT NULL REFERENCES departments(id),
  assignee_id UUID REFERENCES employees(id),
  category VARCHAR(80) NOT NULL,
  priority ticket_priority NOT NULL DEFAULT 'medium',
  status ticket_status NOT NULL DEFAULT 'open',
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  attachment_key TEXT,                    -- Object key privat di R2
  erp_ref_number VARCHAR(80),             -- Opsional: nomor PO/PR/MO dari ERP
  sla_due_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ticket_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES tickets(id),
  author_id UUID NOT NULL REFERENCES employees(id),
  body TEXT NOT NULL,
  attachment_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id),
  type VARCHAR(64) NOT NULL,              -- 'approval_waiting','lead_warning','escalated_to_hr','ticket_reply', dll.
  title VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  target_url VARCHAR(255),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_unread
  ON notifications (employee_id, is_read, created_at DESC);

CREATE TABLE announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(160) NOT NULL,
  content TEXT NOT NULL,
  target_department_id UUID REFERENCES departments(id), -- NULL = semua divisi
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_by UUID NOT NULL REFERENCES employees(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 4. Kontrak API & Alur Transaksi Kritis

### 4.1 Generator Nomor Dokumen Atomik (`sequences.ts`)
```sql
INSERT INTO document_sequences (doc_type, year, last_number)
VALUES ($1, $2, 1)
ON CONFLICT (doc_type, year)
DO UPDATE SET last_number = document_sequences.last_number + 1
RETURNING last_number;
-- Output: PINJ/2026/0001, REQ/2026/0001, TKT/2026/0001
```

### 4.2 Alur Konfirmasi Pinjam Aset (Anti Race Condition)
Di dalam `db.transaction()`:
1. Kunci baris aset: `SELECT * FROM assets WHERE id = $1 FOR UPDATE`.
2. Pastikan `assets.status = 'tersedia'`.
3. Update `asset_loans` yang dipilih → `status = 'dipinjam'`, `confirmed_by = actor`.
   *(Jika ada 2 admin klik bersamaan, baris kedua langsung ditolak oleh `idx_unique_active_asset_loan` / `FOR UPDATE`).*
4. Update `assets.status = 'dipinjam'`.
5. Auto-cancel semua pengajuan `draft` pesaing pada `asset_id` yang sama → `status = 'dibatalkan'` + buat notifikasi *in-app* untuk pemohon yang dibatalkan.
6. Tulis entri ke `audit_logs`.

### 4.3 Offboarding & Pembekuan Akses Instan (`offboardEmployee`)
Di dalam `db.transaction()`:
1. Cek tanggungan aktif (*offboarding guard*): aset `dipinjam`/`terlambat`, pengajuan aktif, tiket/antrean approval. Kembalikan warning jika belum diselesaikan.
2. Update `employees.status` → `frozen` / `resigned` / `terminated`, simpan `exit_date`, `exit_reason`, `rehire_eligible`, dan `hr_notes`.
3. Tutup periode aktif di `employment_histories`.
4. **Cabut seluruh sesi aktif seketika:** `DELETE FROM "session" WHERE "userId" = $authUserId`.
5. Tulis `audit_logs` dengan aksi `EMPLOYEE_OFFBOARD` / `EMPLOYEE_FREEZE`.

### 4.4 Scheduler Peringatan & Eskalasi Otomatis (`/api/cron/escalate-approvals`)
Dijalankan setiap **15 menit** oleh Upstash QStash (wajib verifikasi signature `Upstash-Signature` atau Bearer secret):
1. **Scan Peringatan ke Lead:**
   - Cari `requests` dengan `status = 'waiting_lead'`, `warning_sent_at IS NULL`, dan `NOW() >= lead_warning_at`.
   - Set `warning_sent_at = NOW()`.
   - Kirim notifikasi *in-app* ke `current_lead_id` ("Pengajuan segera melewati batas waktu respon").
   - Catat ke `request_approvals` (`action = 'warn'`).
2. **Scan Eskalasi Otomatis ke HR:**
   - Cari `requests` dengan `status = 'waiting_lead'` dan `NOW() >= lead_deadline_at`.
   - Update `status = 'pending_hr'`, `escalated_from_lead = TRUE`, `escalated_at = NOW()`.
   - Kirim notifikasi *in-app* ke Lead (pemberitahuan eskalasi) & semua akun aktif ber-role `hr_ga`.
   - Catat ke `request_approvals` (`action = 'escalate'`) & `audit_logs`.
3. **Scan Keterlambatan Aset (Update Status):**
   - Update `asset_loans` dari `dipinjam` → `terlambat` jika `CURRENT_DATE > date_due` (+ grace period), lalu kirim notifikasi *in-app* ke peminjam & HR/GA.

---

## 5. Keamanan & Middleware Guard (Implementasi Konkret)

| Area | Implementasi Wajib |
| :--- | :--- |
| **Auth Guard** | `requireActiveEmployee()` dipanggil di **setiap** Server Action & API Route: verifikasi sesi Better Auth → fetch `employees` → tolak `401/403` jika `status !== 'active'`. |
| **Login NIK** | Better Auth mendukung identifier kustom; endpoint login me-resolve `nik` atau `email` → akun internal, lalu verifikasi password via **Argon2id**. Pesan gagal selalu generik. |
| **RBAC & Anti-IDOR** | Setiap query `employee` otomatis memfilter `WHERE employee_id = currentUser.id`; `lead` difilter `department_id` / bawahan langsung; `hr_notes` & `rehire_eligible` hanya di-select untuk `hr_ga` & `admin`. |
| **Cookie & CSRF** | `HttpOnly`, `Secure` (prod), `SameSite=Lax`, short-lived session dengan rolling refresh. |
| **Upload Cloudflare R2** | Endpoint `/api/uploads/presign` memvalidasi: ekstensi + `Content-Type` (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), ukuran ≤ **5 MB**, nama file diubah ke `UUID`. Bucket **private**, akses baca menggunakan `GetObjectCommand` *presigned URL* (expiry **10 menit**). |
| **Verifikasi Magic Bytes** | Setelah upload atau via proxy upload kecil, pastikan *file signature* sesuai tipe file asli sebelum metadata disimpan ke DB. |
| **Audit Export CSV** | Setiap request ke `/api/exports/erp` wajib menulis baris ke `audit_logs` berisi `actor_employee_id`, jenis export, filter periode/divisi, dan jumlah baris. |
| **Security Headers** | Set di `next.config.ts`: `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Content-Security-Policy`. |
| **Proteksi Secret** | `DATABASE_URL`, `BETTER_AUTH_SECRET`, `R2_SECRET_ACCESS_KEY`, dan `QSTASH_CURRENT_SIGNING_KEY` hanya di server env, **tidak pernah** diberi prefix `NEXT_PUBLIC_`. |

---

## 6. Environment Variables (`.env.example`)

```env
# App
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Neon PostgreSQL
DATABASE_URL=postgresql://user:pass@ep-xxx.aws.neon.tech/serak?sslmode=require

# Better Auth
BETTER_AUTH_SECRET=replace-with-32-byte-random-hex
BETTER_AUTH_URL=http://localhost:3000

# Cloudflare R2 (Private Bucket)
R2_ACCOUNT_ID=xxx
R2_ACCESS_KEY_ID=xxx
R2_SECRET_ACCESS_KEY=xxx
R2_BUCKET_NAME=serak-private-uploads

# Scheduler (Upstash QStash / Cron Secret)
CRON_SECRET=replace-with-strong-random-secret
QSTASH_CURRENT_SIGNING_KEY=xxx
QSTASH_NEXT_SIGNING_KEY=xxx

# Fase 2 Only (Jangan diaktifkan di v1)
# RESEND_API_KEY=
```

---

## 7. Checklist Setup Awal Development (Fase 1)

1. Init repo Next.js (`App Router`, `TypeScript`, `Tailwind`) + install `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless` / `pg`, `better-auth`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `zod`.
2. Buat database **Neon** dengan 2 branch: `dev` dan `main`.
3. Buat *private bucket* **Cloudflare R2** (`serak-private-uploads`) tanpa *public access*.
4. Jalankan migrasi skema Drizzle (`drizzle-kit push` / `migrate`) + script **seed** awal (`departments`, akun `admin` pertama, `system_settings`, dan `approval_rules`).
5. Implementasi `requireActiveEmployee()`, `logAudit()`, dan `nextDocNumber()` **sebelum** membuat UI modul.
6. Bangun berurutan: Login/Change Password → Form Pengaturan Admin → Offboarding/Freeze/Rehire → Modul Peminjaman Aset (+ PDF) → Unified HR Requests & Eskalasi Lead → HR → Ticketing Antar Divisi.
