# SERAK Fase 1A — MVP Core Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` (eksekusi langsung berurutan di sesi ini, **bukan** subagent per task, sesuai arahan user agar hemat token). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun fondasi teknis Fase 1A SERAK yang siap dijalankan dan terverifikasi: project Next.js App Router + TypeScript + Tailwind CSS + Drizzle ORM (Neon/PostgreSQL) + Better Auth + Cloudflare R2 helper, skema database & migrasi lengkap 5 klaster TRD (termasuk `audit_logs` append-only dan partial unique index anti double-borrow), seed idempoten, serta 3 helper inti (`requireActiveEmployee()`, `logAudit()`, `nextDocNumber()`).

**Architecture:** Arsitektur **feature-based** dengan Next.js App Router (Node.js Runtime). `src/app/` hanya berisi routing, layout, dan route handler tipis tanpa business logic; seluruh kode lintas fitur berada di `src/shared/` (`lib/`, `constants/`, `ui/`); skema database dipecah per domain di `src/db/schema/`; dan seluruh modul fitur (Fase 1B+) akan ditempatkan terisolasi di `src/features/<nama-fitur>/` (`components/`, `actions.ts`, `queries.ts`, `service.ts`, `schemas.ts`, `types.ts`). Koneksi database memakai `pg` Pool (`drizzle-orm/node-postgres`) agar `db.transaction()` dan `SELECT ... FOR UPDATE` berjalan penuh di Neon PostgreSQL (SSL) maupun Postgres lokal/VPS.

**Tech Stack:** Next.js (App Router, Node.js Runtime), TypeScript, Tailwind CSS v4, `@fontsource-variable/lexend`, `@fontsource-variable/source-sans-3`, `@fontsource-variable/jetbrains-mono`, Drizzle ORM (`drizzle-orm/node-postgres`) + `drizzle-kit` + `pg`, Better Auth (`better-auth` + plugin `username`), `@node-rs/argon2` (Argon2id, fallback `bcryptjs` cost 12 jika binary native gagal), `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (Cloudflare R2), `zod`, `@phosphor-icons/react`, `vitest`, `tsx`.

**Spec:**
- [prd_serak.md](../prd_serak.md)
- [trd_serak.md](../trd_serak.md)
- [DESIGN.md](../DESIGN.md)

## Global Constraints
- **Package Manager:** Gunakan `npm` (Node v26.12.1, npm 11.17.0 tersedia lokal; `pnpm` tidak terpasang).
- **Struktur Folder Wajib (Feature-Based):**
  - `src/app/` hanya untuk routing, layout, dan pemanggilan komponen/handler tipis (tanpa business logic langsung).
  - Semua logic dan UI fitur dikelompokkan di `src/features/<nama-fitur>/` dengan pola `components/`, `actions.ts`, `queries.ts`, `service.ts`, `schemas.ts`, `types.ts`.
  - Skema database dipecah per domain di `src/db/schema/`.
  - Kode lintas fitur ditaruh di `src/shared/` (`ui/`, `lib/`, `constants/`).
  - Hindari menumpuk semua komponen atau helper di satu folder global.
- **Runtime:** Wajib **Node.js Runtime** (bukan Edge Runtime) agar hashing Argon2id, `pg` Pool transaksi, dan PDF stabil.
- **Zero Hard-Delete:** Tidak boleh ada `ON DELETE CASCADE` pada tabel `employees` maupun tabel transaksi historis (`employment_histories`, `asset_loans`, `requests`, `request_approvals`, `tickets`, `ticket_comments`, `audit_logs`).
- **Timestamp & Timezone:** Seluruh timestamp DB memakai `TIMESTAMPTZ` (UTC).
- **Keamanan Secret:** `DATABASE_URL`, `BETTER_AUTH_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `CRON_SECRET` hanya di server env, **tidak pernah** diberi prefix `NEXT_PUBLIC_`.
- **Upload Privat R2:** Maksimal 5 MB, hanya `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, validasi MIME + ekstensi + magic bytes, nama objek UUID privat, akses baca lewat presigned URL 5–15 menit (default 10 menit).
- **Fase 2 Nonaktif di v1:** Jangan pasang API key atau logic kirim Email/WhatsApp (Resend) di Fase 1.
- **Verifikasi Offline Tanpa `.env`:** `npm test`, `npm run typecheck`, dan `npm run build` wajib lulus 100% secara offline sebelum `.env` Neon & Cloudflare R2 diisi (font self-hosted via `@fontsource-variable/*`; `getDb()`, `getAuth()`, dan `S3Client` R2 diinisialisasi secara lazy di runtime, bukan saat top-level module import). `npm run db:migrate` & `npm run db:seed` dijalankan setelah user mengisi `.env`.

## Review Focus
1. **Akun `frozen`/`resigned`/`terminated` dengan cookie sesi lama:** `requireActiveEmployee()` wajib menolak dengan `403` dan pesan netral `"Akun tidak aktif, hubungi HR"` serta mencabut sesi aktif, tidak pernah meloloskan user hanya karena cookie Better Auth masih valid.
2. **File spoofing / penyamaran ekstensi (`.exe`/`.html` diganti jadi `.pdf`/`.jpg`):** `validateMagicBytes()` di `src/shared/lib/r2.ts` wajib menolak file yang header magic bytes-nya tidak cocok dengan MIME type yang diklaim.
3. **Kebocoran secret/password ke `audit_logs`:** `logAudit()` wajib membersihkan/menyensor key sensitif (`password`, `passwordHash`, `token`, `secret`, `authorization`) dari `beforeData` & `afterData` sebelum insert ke tabel append-only.
4. **Balapan nomor dokumen & angka > 9999:** `nextDocNumber()` wajib memakai SQL atomik `INSERT ... ON CONFLICT DO UPDATE RETURNING` (bukan baca-lalu-tulis), memisahkan counter per `(doc_type, year)`, dan memformat `10000` tanpa memotong digit (`PINJ/2026/10000`).
5. **Seed dijalankan berulang (re-run):** `src/db/seed.ts` wajib 100% idempoten — tidak error saat dijalankan ulang dan **tidak menimpa** perubahan konfigurasi Admin pada `system_settings` atau `approval_rules` yang sudah ada.

---

## Peta Struktur File (Fase 1A)

```text
e:\Antigravity\serak-project\
├── .env.example
├── drizzle.config.ts
├── next.config.ts                      # Security headers (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy)
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── src/
│   ├── app/
│   │   ├── layout.tsx                  # Font Lexend, Source Sans 3, JetBrains Mono + metadata SERAK
│   │   ├── globals.css                 # Tailwind v4 + CSS tokens dari docs/DESIGN.md
│   │   ├── page.tsx                    # Halaman status/entry tipis (tanpa business logic)
│   │   └── api/
│   │       └── auth/[...all]/route.ts  # Thin Better Auth route handler
│   ├── db/
│   │   ├── index.ts                    # pg Pool + Drizzle instance (`db`, `DbClient`, `DbOrTx`)
│   │   ├── schema/
│   │   │   ├── enums.ts                # Semua PostgreSQL enum TRD
│   │   │   ├── auth.ts                 # Tabel Better Auth: user, session, account, verification
│   │   │   ├── organization.ts         # departments, employees, employment_histories
│   │   │   ├── system.ts               # system_settings, approval_rules, document_sequences, audit_logs
│   │   │   ├── assets.ts               # asset_categories, assets, asset_loans (+ partial unique index + check)
│   │   │   ├── hr-requests.ts          # leave_balances, requests (+ escalation index), request_approvals, approver_delegations
│   │   │   ├── tickets.ts              # tickets, ticket_comments, notifications (+ unread index), announcements
│   │   │   └── index.ts                # Barrel export seluruh schema
│   │   ├── migrations/                 # SQL migrations dari drizzle-kit + custom append-only audit_logs SQL
│   │   └── seed.ts                     # Idempotent seed: departments, admin pertama, system_settings, approval_rules
│   ├── shared/
│   │   ├── constants/
│   │   │   ├── roles.ts                # USER_ROLES, EMPLOYMENT_STATUSES, ACTIVE_STATUS, NEUTRAL_INACTIVE_MESSAGE
│   │   │   └── defaults.ts             # DEFAULT_ASSET_LOAN_POLICY, DEFAULT_TICKET_SLA_HOURS, DEFAULT_APPROVAL_RULES, SEED_DEPARTMENTS
│   │   ├── lib/
│   │   │   ├── env.ts                  # Validasi env server dengan Zod (lazy parse agar test/build aman)
│   │   │   ├── errors.ts               # AppError, AuthError, ForbiddenError, ValidationError
│   │   │   ├── password.ts             # Argon2id hashPassword & verifyPassword (untuk Better Auth & seed)
│   │   │   ├── auth.ts                 # Better Auth config (Drizzle adapter, username/NIK, Argon2id, HttpOnly cookie, active hook)
│   │   │   ├── session.ts              # requireActiveEmployee(), revokeEmployeeSessions()
│   │   │   ├── audit.ts                # logAudit(), sanitizeAuditPayload()
│   │   │   ├── sequences.ts            # nextDocNumber(), formatDocNumber()
│   │   │   └── r2.ts                   # validateUploadMeta(), validateMagicBytes(), buildPrivateObjectKey(), createPresignedUploadUrl(), createPresignedDownloadUrl()
│   │   └── ui/
│   │       └── .gitkeep                # Siap untuk primitif UI lintas fitur di Fase 1B
│   └── features/
│       └── .gitkeep                    # Siap untuk auth/, settings/, employees/, asset-loans/ di Fase 1B
└── tests/
    ├── shared/
    │   ├── env.test.ts
    │   ├── r2.test.ts
    │   ├── sequences.test.ts
    │   ├── audit.test.ts
    │   └── session.test.ts
    └── db/
        ├── schema-migration.test.ts    # Verifikasi SQL migrasi berisi index/constraint/append-only wajib
        └── seed-helpers.test.ts        # Verifikasi struktur & idempotensi data seed
```

> **Catatan Roadmap Fase 1B (Plan terpisah setelah Fase 1A selesai & terverifikasi):**
> Fase 1B akan membangun primitif `src/shared/ui/` sesuai `docs/DESIGN.md` serta 4 fitur MVP pertama di `src/features/`:
> - `src/features/auth/` (Login NIK/email + paksa ganti password)
> - `src/features/settings/` (Form Pengaturan Admin: tarif denda, durasi pinjam, jeda eskalasi, SLA tiket)
> - `src/features/employees/` (Daftar karyawan, Offboarding Guard, Freeze/Resign/Terminate, Rehire, Sync CSV)
> - `src/features/asset-loans/` (Master aset/kategori, pengajuan & konfirmasi anti double-borrow, denda dinamis & snapshot, Bukti PDF `PINJ/YYYY/XXXX`)

---

### Task 1: Project Scaffolding, Security Headers, Design Tokens & Test Harness

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.env.example`, `.gitignore`
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- Create: `src/shared/constants/roles.ts`, `src/shared/constants/defaults.ts`, `src/shared/lib/errors.ts`, `src/shared/lib/env.ts`
- Create: `src/shared/ui/.gitkeep`, `src/features/.gitkeep`
- Test: `tests/shared/env.test.ts`

**Interfaces:**
- Produces:
  - `src/shared/lib/errors.ts`: `AppError`, `AuthError`, `ForbiddenError`, `ValidationError`
  - `src/shared/lib/env.ts`: `getServerEnv(source?: NodeJS.ProcessEnv): ServerEnv`, `getR2Env(source?: NodeJS.ProcessEnv): R2Env`
  - `src/shared/constants/roles.ts`: `USER_ROLES`, `EMPLOYMENT_STATUSES`, `NEUTRAL_INACTIVE_MESSAGE`
  - `src/shared/constants/defaults.ts`: `DEFAULT_ASSET_LOAN_POLICY`, `DEFAULT_TICKET_SLA_HOURS`, `DEFAULT_APPROVAL_RULES`, `SEED_DEPARTMENTS`

- [ ] **Step 1: Initialize Next.js + TypeScript + Tailwind CSS v4 project & install core dependencies**

Inisialisasi file konfigurasi project di root repo (jangan menimpa `docs/` atau `.agents/`) lalu install dependensi:
- Dependencies: `next`, `react`, `react-dom`, `drizzle-orm`, `pg`, `better-auth`, `@node-rs/argon2`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `zod`, `@phosphor-icons/react`, `@fontsource-variable/lexend`, `@fontsource-variable/source-sans-3`, `@fontsource-variable/jetbrains-mono`
- DevDependencies: `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/pg`, `tailwindcss`, `@tailwindcss/postcss`, `drizzle-kit`, `vitest`, `tsx`, `dotenv`
- Scripts di `package.json`: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `db:generate` (`drizzle-kit generate`), `db:migrate` (`drizzle-kit migrate`), `db:seed` (`tsx src/db/seed.ts`).
- Konfigurasi path alias `@/*` -> `./src/*` di `tsconfig.json` dan `vitest.config.ts`.
- Buat `.env.example` persis sesuai `docs/trd_serak.md` §6 (plus `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` opsional untuk dev/initial setup, dan pastikan `.env*` selain `.env.example` masuk `.gitignore`).

- [ ] **Step 2: Configure `next.config.ts` with mandatory security headers & `src/app/` thin shell + design tokens**

- Di `next.config.ts`: set `headers()` untuk semua route (`/(.*)`): `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy` (ketat `'self'` untuk script/style/font karena font di-bundle lokal, plus `data: blob:` untuk gambar).
- Di `src/app/layout.tsx`: import `@fontsource-variable/lexend`, `@fontsource-variable/source-sans-3`, dan `@fontsource-variable/jetbrains-mono` (self-hosted, sehingga `next build` tidak butuh akses jaringan ke Google Fonts), set `lang="id"` dan metadata SERAK.
- Di `src/app/globals.css`: definisikan CSS custom properties & Tailwind v4 `@theme` tokens sesuai `docs/DESIGN.md` (`#0F766E` primary, `#EA580C` accent, `#F8FAFC` background, status tokens, font families, dan `@media (prefers-reduced-motion: reduce)`).
- Di `src/app/page.tsx`: halaman entry tipis sementara (tampilan bersih menggunakan token `DESIGN.md`, tanpa business logic).

- [ ] **Step 3: Write failing test for `env.ts`**

Buat `tests/shared/env.test.ts` yang memverifikasi:
1. `getServerEnv()` menolak bila `DATABASE_URL` kosong atau `BETTER_AUTH_SECRET` < 32 karakter.
2. `getServerEnv()` mengembalikan nilai tervalidasi bila `DATABASE_URL`, `BETTER_AUTH_SECRET`, dan `BETTER_AUTH_URL` valid.
3. `getR2Env()` menolak bila salah satu dari `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` tidak diisi.

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run tests/shared/env.test.ts`
Expected: FAIL karena `src/shared/lib/env.ts` belum ada.

- [ ] **Step 5: Implement `src/shared/constants/roles.ts`, `src/shared/constants/defaults.ts`, `src/shared/lib/errors.ts`, and `src/shared/lib/env.ts`**

- `roles.ts`: konstanta `USER_ROLES = ['employee', 'lead', 'hr_ga', 'admin'] as const`, `EMPLOYMENT_STATUSES = ['active', 'frozen', 'resigned', 'terminated'] as const`, `NEUTRAL_INACTIVE_MESSAGE = 'Akun tidak aktif, hubungi HR'`.
- `defaults.ts`: nilai default persis TRD §3.3 (`asset_loan_policy`, `ticket_sla_hours`, 4 `approval_rules`, 4 `SEED_DEPARTMENTS`: `IT`, `HRGA`, `WH`, `OPS`).
- `errors.ts`: class `AppError(code, status, message)` beserta turunan `AuthError` (`401`/`403`), `ForbiddenError` (`403`), `ValidationError` (`400`).
- `env.ts`: `getServerEnv(source = process.env)` dan `getR2Env(source = process.env)` dengan validasi Zod ketat.

- [ ] **Step 6: Verify tests and typecheck pass**

Run: `npx vitest run tests/shared/env.test.ts; npm run typecheck`
Expected: Semua test PASS, `tsc --noEmit` keluar dengan kode 0.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json next.config.ts postcss.config.mjs vitest.config.ts .env.example .gitignore src/app/ src/shared/ src/features/.gitkeep tests/shared/env.test.ts
git commit -m "chore: scaffold Next.js app, security headers, design tokens, and shared env"
```

---

### Task 2: Database Schema (5 Klaster TRD + Better Auth) & SQL Migrations

**Files:**
- Create: `drizzle.config.ts`
- Create: `src/db/index.ts`
- Create: `src/db/schema/enums.ts`
- Create: `src/db/schema/auth.ts`
- Create: `src/db/schema/organization.ts`
- Create: `src/db/schema/system.ts`
- Create: `src/db/schema/assets.ts`
- Create: `src/db/schema/hr-requests.ts`
- Create: `src/db/schema/tickets.ts`
- Create: `src/db/schema/index.ts`
- Create: `src/db/migrations/*` (generated via `drizzle-kit generate` + custom SQL migration untuk `audit_logs` append-only)
- Test: `tests/db/schema-migration.test.ts`

**Interfaces:**
- Consumes: `getServerEnv()` dari `src/shared/lib/env.ts`
- Produces:
  - `src/db/index.ts`: `getDb()`, `db` (lazy proxy atau singleton pool), `closeDb()`, tipe `DbClient` & `DbOrTx`
  - `src/db/schema/index.ts`: semua Drizzle table objects (`user`, `session`, `account`, `verification`, `departments`, `employees`, `employmentHistories`, `systemSettings`, `approvalRules`, `documentSequences`, `auditLogs`, `assetCategories`, `assets`, `assetLoans`, `leaveBalances`, `requests`, `requestApprovals`, `approverDelegations`, `tickets`, `ticketComments`, `notifications`, `announcements`) dan semua `pgEnum`

- [ ] **Step 1: Write failing test verifying schema exports and required SQL migration invariants**

Buat `tests/db/schema-migration.test.ts` yang memverifikasi:
1. Seluruh 22 tabel (4 Better Auth + 18 tabel domain TRD) ter-export dari `src/db/schema/index.ts`.
2. Gabungan file SQL di `src/db/migrations/*.sql` memuat:
   - `CREATE UNIQUE INDEX "idx_unique_active_asset_loan"` dengan klausa `WHERE` untuk `('dipinjam', 'terlambat')`
   - Constraint `chk_loan_dates` (`date_due >= date_borrow`)
   - Index `idx_requests_escalation_scan` (`WHERE ... 'waiting_lead'`)
   - Index `idx_notifications_unread`
   - `REVOKE UPDATE, DELETE ON audit_logs FROM PUBLIC`
   - Trigger `prevent_audit_logs_mutation` (`BEFORE UPDATE OR DELETE ON audit_logs`)
   - Tidak ada `ON DELETE CASCADE` pada tabel `employees`, `employment_histories`, `asset_loans`, `requests`, `tickets`, atau `audit_logs`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/db/schema-migration.test.ts`
Expected: FAIL karena `src/db/schema/` dan `src/db/migrations/` belum dibuat.

- [ ] **Step 3: Implement `drizzle.config.ts`, `src/db/index.ts`, and all domain schema files under `src/db/schema/`**

- `src/db/schema/enums.ts`: semua 9 `pgEnum` persis sesuai `docs/trd_serak.md` §3.1 (`user_role`, `employment_status`, `rehire_status`, `asset_status`, `loan_status`, `request_type`, `request_status`, `ticket_priority`, `ticket_status`).
- `src/db/schema/auth.ts`: tabel Better Auth standar (`user` + kolom plugin `username` & `displayUsername`, `session`, `account`, `verification`).
- `src/db/schema/organization.ts`: `departments`, `employees` (FK `auth_user_id -> user.id`, `department_id -> departments.id`, `manager_id -> employees.id` tanpa `onDelete: 'cascade'`), `employment_histories` (unique `(employee_id, period_no)`).
- `src/db/schema/system.ts`: `system_settings`, `approval_rules`, `document_sequences` (composite PK `(doc_type, year)`), `audit_logs` (`bigserial`, `inet`, `jsonb`).
- `src/db/schema/assets.ts`: `asset_categories`, `assets`, `asset_loans` lengkap dengan `check('chk_loan_dates', sql`${table.dateDue} >= ${table.dateBorrow}`)` dan `uniqueIndex('idx_unique_active_asset_loan').on(table.assetId).where(sql`${table.status} IN ('dipinjam', 'terlambat')`)`.
- `src/db/schema/hr-requests.ts`: `leave_balances` (unique `(employee_id, year, leave_type)`), `requests` + partial index `idx_requests_escalation_scan`, `request_approvals`, `approver_delegations`.
- `src/db/schema/tickets.ts`: `tickets`, `ticket_comments`, `notifications` + index `idx_notifications_unread`, `announcements`.
- `src/db/index.ts`: buat `Pool` dari `pg` dengan konfigurasi SSL otomatis jika `DATABASE_URL` memuat `sslmode=require` atau host `neon.tech`, dibungkus `drizzle(pool, { schema })`.

- [ ] **Step 4: Generate Drizzle SQL migration & add custom append-only `audit_logs` migration**

1. Jalankan: `npx drizzle-kit generate --name=init-serak-schema`
2. Jalankan: `npx drizzle-kit generate --custom --name=audit-logs-append-only`
3. Isi file SQL custom yang baru dihasilkan dengan:
   - `REVOKE UPDATE, DELETE ON audit_logs FROM PUBLIC;`
   - Fungsi trigger `prevent_audit_logs_mutation()` yang melempar `RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted'`
   - `CREATE TRIGGER trg_audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION prevent_audit_logs_mutation();`
   *(Catatan pitfall: di Neon, role pemilik tabel tetap bisa bypass `REVOKE ... FROM PUBLIC`, sehingga trigger `BEFORE UPDATE OR DELETE` wajib ada agar immutability benar-benar tegak di level DB).*

- [ ] **Step 5: Run test and typecheck to verify they pass**

Run: `npx vitest run tests/db/schema-migration.test.ts; npm run typecheck`
Expected: PASS seluruh assertion skema & isi migrasi SQL.

- [ ] **Step 6: Commit**

```bash
git add drizzle.config.ts src/db/ tests/db/schema-migration.test.ts
git commit -m "feat(db): add 5-cluster Drizzle schema and append-only audit_logs migrations"
```

---

### Task 3: Cloudflare R2 Private Storage Helper (`src/shared/lib/r2.ts`)

**Files:**
- Create: `src/shared/lib/r2.ts`
- Test: `tests/shared/r2.test.ts`

**Interfaces:**
- Consumes: `getR2Env()` dari `src/shared/lib/env.ts`, `ValidationError` dari `src/shared/lib/errors.ts`
- Produces:
  - `ALLOWED_UPLOAD_MIME_TYPES`, `MAX_UPLOAD_SIZE_BYTES` (`5 * 1024 * 1024`)
  - `validateUploadMeta(input: { fileName: string; contentType: string; sizeBytes: number }): { ext: string; contentType: AllowedMimeType }`
  - `validateMagicBytes(bytes: Uint8Array, expectedContentType: AllowedMimeType): boolean`
  - `buildPrivateObjectKey(folder: 'requests' | 'tickets', ext: string, now?: Date): string`
  - `createPresignedUploadUrl(params: { folder: 'requests' | 'tickets'; fileName: string; contentType: string; sizeBytes: number }): Promise<{ key: string; uploadUrl: string; expiresInSeconds: number }>`
  - `createPresignedDownloadUrl(key: string, expiresInSeconds?: number): Promise<{ downloadUrl: string; expiresInSeconds: number }>`

- [ ] **Step 1: Write failing tests for R2 validation, magic bytes, and object key generation**

Buat `tests/shared/r2.test.ts` yang menguji:
1. `validateUploadMeta()` menerima `JPG`, `PNG`, `WEBP`, `PDF` ≤ 5 MB dan menolak file > 5 MB, MIME tidak diizinkan (`text/html`, `application/x-msdownload`), atau ekstensi tidak cocok dengan MIME.
2. `validateMagicBytes()` memvalidasi header byte asli JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), WEBP (`RIFF....WEBP`), PDF (`%PDF-`) dan **menolak** buffer palsu (mis. konten `<html>` diklaim `application/pdf` atau `image/jpeg`).
3. `buildPrivateObjectKey()` selalu memakai UUID acak (`requests/2026/12/<uuid>.pdf`), tidak pernah menyertakan nama file asli atau path traversal (`../`).
4. `createPresignedDownloadUrl()` meng-clamp `expiresInSeconds` antara `300` (5 menit) dan `900` (15 menit), default `600` (10 menit), serta menolak key kosong atau berawal `/`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/shared/r2.test.ts`
Expected: FAIL karena `src/shared/lib/r2.ts` belum ada.

- [ ] **Step 3: Implement `src/shared/lib/r2.ts`**

Gunakan `@aws-sdk/client-s3` (`S3Client`, `PutObjectCommand`, `GetObjectCommand`) dengan endpoint `https://${accountId}.r2.cloudflarestorage.com`, region `'auto'`, dan `@aws-sdk/s3-request-presigner` (`getSignedUrl`). Pastikan `S3Client` dibuat secara lazy di fungsi presign agar fungsi validasi murni bisa diuji tanpa kredensial R2.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/shared/r2.test.ts`
Expected: PASS semua kasus uji.

- [ ] **Step 5: Commit**

```bash
git add src/shared/lib/r2.ts tests/shared/r2.test.ts
git commit -m "feat(storage): add Cloudflare R2 private bucket helper with magic-byte validation"
```

---

### Task 4: Core Helpers — `nextDocNumber()` & `logAudit()`

**Files:**
- Create: `src/shared/lib/sequences.ts`
- Create: `src/shared/lib/audit.ts`
- Test: `tests/shared/sequences.test.ts`
- Test: `tests/shared/audit.test.ts`

**Interfaces:**
- Consumes: `documentSequences`, `auditLogs` dari `src/db/schema/`, `DbOrTx` & `getDb()` dari `src/db/`
- Produces:
  - `src/shared/lib/sequences.ts`:
    - `type DocType = 'PINJ' | 'REQ' | 'TKT'`
    - `formatDocNumber(docType: DocType, year: number, seq: number): string`
    - `nextDocNumber(docType: DocType, options?: { year?: number; executor?: DbOrTx }): Promise<string>`
  - `src/shared/lib/audit.ts`:
    - `interface AuditLogInput { actorEmployeeId?: string | null; actorRole?: string | null; action: string; entityType: string; entityId?: string | null; beforeData?: Record<string, unknown> | null; afterData?: Record<string, unknown> | null; ipAddress?: string | null; userAgent?: string | null }`
    - `sanitizeAuditPayload(payload: Record<string, unknown> | null | undefined): Record<string, unknown> | null`
    - `logAudit(input: AuditLogInput, executor?: DbOrTx): Promise<void>`

- [ ] **Step 1: Write failing tests for `sequences.ts` and `audit.ts`**

- `tests/shared/sequences.test.ts`:
  1. `formatDocNumber('PINJ', 2026, 1)` → `'PINJ/2026/0001'`, `formatDocNumber('REQ', 2026, 42)` → `'REQ/2026/0042'`, `formatDocNumber('TKT', 2026, 10000)` → `'TKT/2026/10000'` (tanpa pemotongan).
  2. `nextDocNumber('PINJ', { year: 2026, executor: mockTx })` menjalankan upsert atomik (`onConflictDoUpdate`) dan mengembalikan string terformat `'PINJ/2026/0001'`, lalu `'PINJ/2026/0002'` pada pemanggilan kedua.
- `tests/shared/audit.test.ts`:
  1. `sanitizeAuditPayload()` menyensor key sensitif secara rekursif (`password`, `passwordHash`, `token`, `secret`, `authorization`, `cookie` → `'[REDACTED]'`) sambil mempertahankan field bisnis normal.
  2. `logAudit()` menolak bila `action` atau `entityType` kosong, dan memanggil `executor.insert(auditLogs).values(...)` dengan payload yang sudah disanitasi.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/shared/sequences.test.ts tests/shared/audit.test.ts`
Expected: FAIL karena modul belum dibuat.

- [ ] **Step 3: Implement `src/shared/lib/sequences.ts` and `src/shared/lib/audit.ts`**

- `sequences.ts`: gunakan Drizzle `executor.insert(documentSequences).values({ docType, year, lastNumber: 1 }).onConflictDoUpdate({ target: [documentSequences.docType, documentSequences.year], set: { lastNumber: sql`${documentSequences.lastNumber} + 1` } }).returning({ lastNumber: documentSequences.lastNumber })`. Default `year` memakai tahun UTC berjalan (`new Date().getUTCFullYear()`).
- `audit.ts`: implementasikan `sanitizeAuditPayload()` (rekursif dengan deteksi substring case-insensitive untuk key sensitif) dan `logAudit()` yang mendukung passing `tx` agar selalu atomik di dalam `db.transaction()`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/shared/sequences.test.ts tests/shared/audit.test.ts`
Expected: PASS seluruh test.

- [ ] **Step 5: Commit**

```bash
git add src/shared/lib/sequences.ts src/shared/lib/audit.ts tests/shared/sequences.test.ts tests/shared/audit.test.ts
git commit -m "feat(core): implement atomic nextDocNumber and append-only logAudit helpers"
```

---

### Task 5: Better Auth Setup (Argon2id + NIK Username) & `requireActiveEmployee()` Guard

**Files:**
- Create: `src/shared/lib/password.ts`
- Create: `src/shared/lib/auth.ts`
- Create: `src/shared/lib/session.ts`
- Create: `src/app/api/auth/[...all]/route.ts`
- Test: `tests/shared/session.test.ts`

**Interfaces:**
- Consumes: `getDb()`, `employees`, `session` dari `src/db/`, `AuthError`, `ForbiddenError` dari `src/shared/lib/errors.ts`, `NEUTRAL_INACTIVE_MESSAGE` dari `src/shared/constants/roles.ts`
- Produces:
  - `src/shared/lib/password.ts`: `hashPassword(plain: string): Promise<string>`, `verifyPassword(hash: string, plain: string): Promise<boolean>`
  - `src/shared/lib/auth.ts`: `getAuth()` (lazy singleton Better Auth server instance — dibuat saat dipanggil pertama kali menggunakan `getDb()` dan `getServerEnv()`, bukan saat top-level import)
  - `src/shared/lib/session.ts`:
    - `interface ActiveEmployeeContext { id: string; authUserId: string; nik: string; fullName: string; email: string | null; departmentId: string; managerId: string | null; role: UserRole; status: 'active'; mustChangePassword: boolean }`
    - `requireActiveEmployee(options?: { roles?: UserRole[]; headers?: Headers; deps?: SessionGuardDeps }): Promise<ActiveEmployeeContext>`
    - `revokeEmployeeSessions(authUserId: string, executor?: DbOrTx): Promise<void>`

- [ ] **Step 1: Write failing tests for password hashing and `requireActiveEmployee()`**

Buat `tests/shared/session.test.ts` yang menguji:
1. `hashPassword()` menghasilkan hash Argon2id (diawali `$argon2id$`) dan `verifyPassword()` bernilai `true` untuk password cocok serta `false` untuk password salah.
2. `requireActiveEmployee()` melempar `AuthError` (`401`) bila sesi tidak ada.
3. `requireActiveEmployee()` melempar `AuthError` (`403`, pesan persis `"Akun tidak aktif, hubungi HR"`) **dan** memanggil `revokeSessions(authUserId)` bila `employee.status` adalah `'frozen'`, `'resigned'`, atau `'terminated'`.
4. `requireActiveEmployee({ roles: ['admin', 'hr_ga'] })` melempar `ForbiddenError` (`403`) bila role employee adalah `'employee'` atau `'lead'`.
5. `requireActiveEmployee()` mengembalikan `ActiveEmployeeContext` untuk employee `active` tanpa pernah mengekspos `hrNotes` atau `exitReason`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/shared/session.test.ts`
Expected: FAIL karena `password.ts` & `session.ts` belum dibuat.

- [ ] **Step 3: Implement `password.ts`, `auth.ts`, `session.ts`, and thin `src/app/api/auth/[...all]/route.ts`**

- `password.ts`: pakai `@node-rs/argon2` (`Algorithm.Argon2id`, `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`). *(Pitfall check: jika `@node-rs/argon2` gagal di-load di environment Windows tertentu, hentikan dan eskalasi atau ganti ke `bcryptjs` cost 12 sesuai PRD §7.1 — jangan turunkan standar keamanan).*
- `auth.ts`: bungkus konfigurasi dalam `getAuth()` (lazy singleton memakai `getDb()` dan `getServerEnv()`) agar `next build` tidak pernah crash ketika `.env` belum diisi: `betterAuth({ database: drizzleAdapter(getDb(), { provider: 'pg', schema }), emailAndPassword: { enabled: true, password: { hash: hashPassword, verify: ({ hash, password }) => verifyPassword(hash, password) } }, plugins: [username(), nextCookies()], session: { expiresIn: 60 * 60 * 8, updateAge: 60 * 15 }, advanced: { useSecureCookies: process.env.NODE_ENV === 'production' }, databaseHooks: { session: { create: { before: ... } } } })` — hook `session.create.before` memverifikasi `employees.status === 'active'` sebelum sesi baru diterbitkan.
- `session.ts`: implementasikan `revokeEmployeeSessions(authUserId, executor)` (`DELETE FROM session WHERE userId = $1`) dan `requireActiveEmployee()` dengan `deps` injeksi opsional agar 100% unit-testable offline.
- `src/app/api/auth/[...all]/route.ts`: export `const runtime = 'nodejs'`, `const dynamic = 'force-dynamic'`, serta handler tipis `GET(request: Request)` dan `POST(request: Request)` yang mendelegasikan secara lazy ke `toNextJsHandler(getAuth())` agar `next build` sukses tanpa `.env`.

- [ ] **Step 4: Run tests and typecheck to verify they pass**

Run: `npx vitest run tests/shared/session.test.ts; npm run typecheck`
Expected: PASS semua test, `tsc --noEmit` keluar 0.

- [ ] **Step 5: Commit**

```bash
git add src/shared/lib/password.ts src/shared/lib/auth.ts src/shared/lib/session.ts src/app/api/auth/ tests/shared/session.test.ts
git commit -m "feat(auth): configure Better Auth with Argon2id and requireActiveEmployee guard"
```

---

### Task 6: Idempotent Initial Seed (`src/db/seed.ts`) & Full Phase 1A Verification

**Files:**
- Create: `src/db/seed.ts`
- Test: `tests/db/seed-helpers.test.ts`

**Interfaces:**
- Consumes: `getDb()`, `departments`, `employees`, `employmentHistories`, `user`, `account`, `systemSettings`, `approvalRules` dari `src/db/`, `SEED_DEPARTMENTS`, `DEFAULT_ASSET_LOAN_POLICY`, `DEFAULT_TICKET_SLA_HOURS`, `DEFAULT_APPROVAL_RULES` dari `src/shared/constants/defaults.ts`, `hashPassword` dari `src/shared/lib/password.ts`, `logAudit` dari `src/shared/lib/audit.ts`
- Produces:
  - `src/db/seed.ts`: `buildInitialSeedPlan()`, `runSeed(executor?: DbClient)` (CLI-runnable via `npm run db:seed`)

- [ ] **Step 1: Write failing test for seed plan & idempotency rules**

Buat `tests/db/seed-helpers.test.ts` yang memverifikasi:
1. `buildInitialSeedPlan()` menghasilkan tepat 4 departemen (`IT`, `HRGA`, `WH`, `OPS`), 2 key `system_settings` (`asset_loan_policy`, `ticket_sla_hours`), 4 `approval_rules` (`permit` 120/240, `overtime` 180/360, `attendance_fix` 720/1440, `leave` 1440/2880), dan 1 akun admin pertama (`nik: 'ADM001'`, `role: 'admin'`, `status: 'active'`, `mustChangePassword: true`).
2. `buildInitialSeedPlan()` menolak bila `SEED_ADMIN_PASSWORD` di-set dengan panjang < 8 karakter.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/db/seed-helpers.test.ts`
Expected: FAIL karena `src/db/seed.ts` belum ada.

- [ ] **Step 3: Implement `src/db/seed.ts`**

Di dalam `db.transaction()` (memakai `onConflictDoNothing()` di setiap entitas sehingga aman dijalankan ulang berkali-kali dan tidak menimpa setting yang sudah diubah Admin):
1. Seed `departments` (`IT`, `HRGA`, `WH`, `OPS`).
2. Seed `system_settings` (`asset_loan_policy`, `ticket_sla_hours`).
3. Seed `approval_rules` (4 aturan sesuai TRD §3.3).
4. Seed akun admin pertama (`ADM001`) di `user` (Better Auth, `username = 'ADM001'`), `account` (`providerId = 'credential'`, password di-hash dengan `hashPassword()`), `employees` (`role = 'admin'`, `status = 'active'`, `mustChangePassword = true`, `departmentId = IT.id`), dan `employment_histories` (`periodNo = 1`).
5. Catat entri `SYSTEM_SEED` di `audit_logs` hanya jika admin baru pertama kali dibuat.
6. Jalankan `runSeed()` hanya ketika file dieksekusi langsung (bukan saat di-import oleh test).

- [ ] **Step 4: Run full offline verification suite (tests + typecheck + production build)**

Run: `npm test; npm run typecheck; npm run build`
Expected:
- Semua unit test (`tests/shared/*.test.ts`, `tests/db/*.test.ts`) PASS.
- `tsc --noEmit` 0 errors.
- `next build` sukses membangun production bundle.

- [ ] **Step 5: Post-`.env` checklist — Database migration & seed verification (setelah user mengisi Neon & Cloudflare R2)**

Step 4 (`npm test; npm run typecheck; npm run build`) adalah **gerbang selesai offline** untuk Fase 1A. Langkah migrasi & seed di bawah ini dijalankan **nanti setelah user mengisi `.env`** (Neon `DATABASE_URL` & Cloudflare R2):
- Run: `npm run db:migrate; npm run db:seed; npm run db:seed`
- Expected: Migrasi berjalan bersih, seed pertama membuat data awal, seed kedua (re-run) keluar 0 tanpa error duplikat.

- [ ] **Step 6: Commit**

```bash
git add src/db/seed.ts tests/db/seed-helpers.test.ts
git commit -m "feat(db): add idempotent initial seed script for SERAK Phase 1A"
```
