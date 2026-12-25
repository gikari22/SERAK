# SERAK Fase 1A — Fondasi Core (Offline-First) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` (eksekusi berurutan langsung di sesi ini, **bukan** subagent per task, agar hemat token). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun seluruh fondasi teknis **Fase 1A SERAK** secara **offline-first** di atas scaffolding feature-based yang sudah ada: dependensi Paket B + security headers lengkap, skema Drizzle ORM 5 klaster per domain + migrasi SQL (termasuk `audit_logs` append-only & partial unique index anti double-borrow), 4 helper inti di `src/shared/lib/` (`rbac.ts`, `audit.ts`, `sequences.ts`, `r2.ts`) + Better Auth Argon2id/NIK, script `src/db/seed.ts` idempoten (default settings + akun awal lintas role), serta verifikasi penuh offline (`typecheck`, `lint`, `build`, dan unit test Vitest).

**Architecture:** Menggunakan Next.js 15 App Router pada **Node.js Runtime** dengan pola **feature-based** ketat (`src/app/` hanya routing/layout/API handler tipis, `src/features/<domain>/` untuk modul fitur di Fase 1B+, `src/db/schema/` dipecah per domain, dan `src/shared/` untuk kode lintas fitur). Koneksi PostgreSQL memakai `pg` Pool + `drizzle-orm/node-postgres` agar mendukung transaksi ACID `db.transaction()` + `SELECT ... FOR UPDATE` secara identik di Neon maupun PostgreSQL lokal/VPS. Seluruh klien eksternal (`getDb()`, `getAuth()`, `getR2Client()`) diinisialisasi secara **lazy** saat dipanggil di runtime sehingga `typecheck`, `lint`, `build`, dan unit test berjalan 100% offline sebelum `.env` Neon & Cloudflare R2 diisi.

**Tech Stack:** Next.js 15 (App Router, Node.js Runtime), TypeScript 5, Tailwind CSS v4, `@fontsource-variable/lexend`, `@fontsource-variable/source-sans-3`, `@fontsource-variable/jetbrains-mono`, `@phosphor-icons/react`, Drizzle ORM (`drizzle-orm`, `pg`) + `drizzle-kit`, Better Auth (`better-auth` + plugin `username`), `@node-rs/argon2` (Argon2id), `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (Cloudflare R2), `zod`, ESLint 9 (`eslint`, `@eslint/js`, `typescript-eslint`), `vitest`, `tsx`, `dotenv`.

**Spec:**
- [prd_serak.md](../prd_serak.md)
- [trd_serak.md](../trd_serak.md)
- [DESIGN.md](../DESIGN.md)

## Global Constraints

- **Offline-First Gate (Wajib di Fase 1A):** `npm run typecheck`, `npm run lint`, `npm test`, dan `npm run build` wajib lulus 100% secara **offline** tanpa koneksi ke Neon maupun Cloudflare R2. Script `npm run db:migrate` dan `npm run db:seed` disiapkan penuh tetapi **tidak dijalankan ke database remote** sampai user mengisi `.env`.
- **Struktur Folder Wajib (Feature-Based):**
  - `src/app/` tipis (routing, layout, API handler tipis — tanpa business logic langsung).
  - `src/features/<nama-fitur>/` (`auth`, `employees`, `assets`, `requests`, `approvals`, `tickets`, `notifications`, `settings`, `exports`) dipertahankan untuk Fase 1B+; **dilarang** membuat folder `src/modules/`.
  - `src/db/schema/` dipecah per domain.
  - `src/shared/` (`ui/`, `lib/`, `constants/`).
- **Node.js Runtime:** Jangan gunakan Edge Runtime pada layout atau route handler agar Argon2id, `pg` Pool, dan generator PDF stabil.
- **Zero Hard-Delete:** Dilarang memasang `ON DELETE CASCADE` pada `employees` maupun tabel histori/transaksi (`employment_histories`, `asset_loans`, `requests`, `request_approvals`, `tickets`, `ticket_comments`, `audit_logs`).
- **UTC Timestamps:** Seluruh kolom waktu di database wajib `TIMESTAMPTZ` (` timestamp(..., { withTimezone: true })`).
- **Server-Only Secrets:** `DATABASE_URL`, `BETTER_AUTH_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `CRON_SECRET`, `QSTASH_*` tidak pernah diberi prefix `NEXT_PUBLIC_`.
- **R2 Private Storage Rules:** Ukuran maks. `5 MB` (`5 * 1024 * 1024` byte), hanya `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, validasi ganda MIME + ekstensi + *magic bytes*, key objek berupa UUID acak privat, dan presigned URL baca berumur pendek `5–15 menit` (default `10 menit` / `600 detik`).
- **Fase 2 Nonaktif di v1:** Jangan menginstal SDK email/WA (Resend) atau mengirim notifikasi eksternal di Fase 1.

## Review Focus

1. **Karyawan `frozen`/`resigned`/`terminated` masih memegang cookie sesi aktif:** `requireActiveEmployee()` di `src/shared/lib/rbac.ts` wajib mengecek `employees.status === 'active'` di database pada setiap request, mencabut seluruh sesi user (`revokeEmployeeSessions`), dan melempar `403` dengan pesan netral `"Akun tidak aktif, hubungi HR"`.
2. **Penyamaran file berbahaya (`.exe`/`.html` diganti nama menjadi `.pdf`/`.jpg`):** `validateMagicBytes()` di `src/shared/lib/r2.ts` wajib memeriksa *file signature* biner asli dan menolak buffer yang tidak sesuai meskipun nama file dan header `Content-Type` tampak valid.
3. **Kebocoran password/token ke `audit_logs` yang *append-only*:** Karena `audit_logs` tidak bisa di-`UPDATE`/`DELETE` setelah ditulis, `logAudit()` di `src/shared/lib/audit.ts` wajib menyensor field sensitif (`password`, `passwordHash`, `token`, `secret`, `authorization`, `cookie`) secara rekursif dari `beforeData` & `afterData` sebelum `INSERT`.
4. **Immutability `audit_logs` pada koneksi table-owner Neon:** Di PostgreSQL, `REVOKE UPDATE, DELETE ON audit_logs FROM PUBLIC` saja masih bisa di-bypass oleh role pemilik tabel (default Neon). Migrasi SQL wajib menambahkan trigger `BEFORE UPDATE OR DELETE ON audit_logs` yang selalu melempar exception.
5. **Anti-IDOR & kebocoran `hr_notes` / `rehire_eligible`:** `rbac.ts` wajib menyediakan guard kepemilikan data (`assertOwnerOrRoles`) serta pembersih/guard field HR sensitif sehingga role `employee` dan `lead` tidak pernah menerima `hrNotes`, `exitReason`, atau `rehireEligible`.

---

## Peta File Fase 1A (Di Atas Scaffolding Saat Ini)

```text
e:\Antigravity\serak-project\
├── .env.example                        # (Create) Template env lengkap sesuai TRD §6 + variabel seed opsional
├── drizzle.config.ts                   # (Create) Konfigurasi drizzle-kit -> src/db/schema/* & src/db/migrations
├── eslint.config.mjs                   # (Create) Flat config ESLint + TypeScript untuk `npm run lint` offline
├── vitest.config.ts                    # (Create) Konfigurasi Vitest + alias `@/*` -> `./src/*`
├── next.config.ts                      # (Modify) Lengkapi CSP ketat + HSTS + X-Frame-Options + nosniff + Referrer-Policy
├── package.json                        # (Modify) Tambah deps Paket B & scripts: lint, test, db:generate, db:migrate, db:seed
├── src/
│   ├── app/
│   │   ├── globals.css                 # (Modify) Token CSS & @theme sesuai docs/DESIGN.md
│   │   ├── layout.tsx                  # (Modify) Load font self-hosted @fontsource-variable (Lexend, Source Sans 3, JetBrains Mono)
│   │   └── api/
│   │       └── auth/[...all]/route.ts  # (Create, hapus .gitkeep) Handler tipis Better Auth (lazy, Node.js runtime)
│   ├── db/
│   │   ├── index.ts                    # (Create) Lazy pg Pool + Drizzle instance (`getDb`, `DbClient`, `DbOrTx`)
│   │   ├── seed.ts                     # (Create) Seed idempoten: departments, system_settings, approval_rules, 4 akun awal (admin/hr_ga/lead/employee)
│   │   ├── migrations/                 # (Create) Hasil `drizzle-kit generate` + custom SQL append-only `audit_logs`
│   │   └── schema/                     # (Hapus .gitkeep, pecah per domain)
│   │       ├── enums.ts                # 9 PostgreSQL enum TRD
│   │       ├── auth.ts                 # Better Auth: user (+ username NIK), session, account, verification
│   │       ├── organization.ts         # departments, employees, employment_histories
│   │       ├── system.ts               # system_settings, approval_rules, document_sequences, audit_logs
│   │       ├── assets.ts               # asset_categories, assets, asset_loans (+ partial unique index & check tanggal)
│   │       ├── hr-requests.ts          # leave_balances, requests (+ escalation index), request_approvals, approver_delegations
│   │       ├── tickets.ts              # tickets, ticket_comments, notifications (+ unread index), announcements
│   │       └── index.ts                # Barrel export seluruh tabel & enum
│   └── shared/
│       ├── constants/                  # (Hapus .gitkeep)
│       │   ├── roles.ts                # Role, status akun, pesan netral akun nonaktif, matriks hak baca field sensitif
│       │   └── defaults.ts             # Default settings (denda aset, batas pinjam, grace period, warn/eskalasi, SLA tiket) & daftar seed awal
│       └── lib/                        # (Hapus .gitkeep)
│           ├── env.ts                  # Validasi Zod server env (lazy per grup: DB/Auth vs R2)
│           ├── errors.ts               # AppError, AuthError, ForbiddenError, NotFoundError, ValidationError
│           ├── password.ts             # Argon2id hashPassword() & verifyPassword()
│           ├── auth.ts                 # Lazy Better Auth instance (`getAuth`) + hook blokir login non-active
│           ├── rbac.ts                 # requireActiveEmployee(), revokeEmployeeSessions(), assertOwnerOrRoles(), stripSensitiveEmployeeFields()
│           ├── audit.ts                # logAudit() append-only + sanitizeAuditPayload()
│           ├── sequences.ts            # nextDocNumber() atomik (`PINJ/YYYY/XXXX`, `REQ/YYYY/XXXX`, `TKT/YYYY/XXXX`)
│           └── r2.ts                   # Helper Cloudflare R2 privat (5MB, MIME + magic bytes, UUID key, presigned PUT/GET 5–15m)
└── tests/
    ├── shared/
    │   ├── env.test.ts
    │   ├── r2.test.ts
    │   ├── sequences.test.ts
    │   ├── audit.test.ts
    │   └── rbac.test.ts
    └── db/
        ├── schema-migration.test.ts
        └── seed.test.ts
```

---

### Task 1: Dependencies Paket B, Tooling Offline (`lint` & `test`), `.env.example`, Security Headers & Design Tokens

**Files:**
- Modify: `package.json`
- Modify: `next.config.ts`
- Modify: `src/app/layout.tsx`
- Modify: `src/app/globals.css`
- Create: `.env.example`
- Create: `eslint.config.mjs`
- Create: `vitest.config.ts`
- Create: `src/shared/constants/roles.ts`
- Create: `src/shared/constants/defaults.ts`
- Create: `src/shared/lib/errors.ts`
- Create: `src/shared/lib/env.ts`
- Remove: `src/shared/constants/.gitkeep`, `src/shared/lib/.gitkeep`
- Test: `tests/shared/env.test.ts`

**Interfaces:**
- Produces:
  - `src/shared/constants/roles.ts`:
    - `USER_ROLES = ['employee', 'lead', 'hr_ga', 'admin'] as const`, `type UserRole`
    - `EMPLOYMENT_STATUSES = ['active', 'frozen', 'resigned', 'terminated'] as const`, `type EmploymentStatus`
    - `NEUTRAL_INACTIVE_MESSAGE = 'Akun tidak aktif, hubungi HR'`
    - `NEUTRAL_INVALID_LOGIN_MESSAGE = 'NIK/email atau password salah'`
  - `src/shared/constants/defaults.ts`:
    - `DEFAULT_ASSET_LOAN_POLICY` (`{ maxLoanDays: 7, fineEnabled: true, defaultDailyFine: 10000, gracePeriodDays: 0 }`)
    - `DEFAULT_TICKET_SLA_HOURS` (`{ urgent: 4, high: 24, medium: 48, low: 120 }`)
    - `DEFAULT_APPROVAL_RULES` (`permit` 120/240, `overtime` 180/360, `attendance_fix` 720/1440, `leave` 1440/2880 menit)
    - `SEED_DEPARTMENTS` (`IT`, `HRGA`, `WH`, `OPS`) & `SEED_ACCOUNTS` (`ADM001`, `HRG001`, `SPV001`, `KRY001`)
  - `src/shared/lib/errors.ts`: `AppError`, `AuthError`, `ForbiddenError`, `NotFoundError`, `ValidationError`
  - `src/shared/lib/env.ts`: `getDbEnv(env?: NodeJS.ProcessEnv)`, `getAuthEnv(env?: NodeJS.ProcessEnv)`, `getR2Env(env?: NodeJS.ProcessEnv)`

- [ ] **Step 1: Install Paket B runtime & dev dependencies and update `package.json` scripts**

Tambahkan ke `package.json` dan jalankan `npm install`:
- `dependencies`: `drizzle-orm`, `pg`, `better-auth`, `@node-rs/argon2`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `zod`, `@phosphor-icons/react`, `@fontsource-variable/lexend`, `@fontsource-variable/source-sans-3`, `@fontsource-variable/jetbrains-mono`
- `devDependencies`: `@types/pg`, `drizzle-kit`, `vitest`, `tsx`, `dotenv`, `eslint`, `@eslint/js`, `typescript-eslint`
- `scripts`:
  - `"lint": "eslint src tests"`
  - `"test": "vitest run"`
  - `"typecheck": "tsc --noEmit"`
  - `"db:generate": "drizzle-kit generate"`
  - `"db:migrate": "drizzle-kit migrate"`
  - `"db:seed": "tsx src/db/seed.ts"`

- [ ] **Step 2: Configure `eslint.config.mjs`, `vitest.config.ts`, `.env.example`, `next.config.ts`, `layout.tsx`, and `globals.css`**

- `eslint.config.mjs`: flat config menggunakan `@eslint/js` + `typescript-eslint` untuk memeriksa `src/**/*.{ts,tsx}` dan `tests/**/*.ts` tanpa prompt interaktif.
- `vitest.config.ts`: environment `'node'`, alias `'@': path.resolve(__dirname, './src')`.
- `.env.example`: variabel lengkap sesuai `docs/trd_serak.md` §6 (`NEXT_PUBLIC_APP_URL`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, ditambah `SEED_INITIAL_PASSWORD` opsional untuk override password awal seed).
- `next.config.ts`: lengkapi security headers pada `source: '/(.*)'`:
  - `Content-Security-Policy`: `"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.r2.cloudflarestorage.com; font-src 'self' data:; connect-src 'self' https://*.r2.cloudflarestorage.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"`
  - `Strict-Transport-Security`: `"max-age=63072000; includeSubDomains; preload"`
  - `X-Frame-Options`: `"DENY"`
  - `X-Content-Type-Options`: `"nosniff"`
  - `Referrer-Policy`: `"strict-origin-when-cross-origin"`
- `src/app/layout.tsx` & `src/app/globals.css`: import `@fontsource-variable/lexend`, `@fontsource-variable/source-sans-3`, `@fontsource-variable/jetbrains-mono` dan pasang seluruh CSS custom properties / `@theme` warna, radius, font, `tabular-nums`, dan `prefers-reduced-motion` sesuai `docs/DESIGN.md`.

- [ ] **Step 3: Write failing test `tests/shared/env.test.ts`**

Uji:
1. `getDbEnv()` menolak `DATABASE_URL` kosong atau bukan skema `postgres://` / `postgresql://`.
2. `getAuthEnv()` menolak `BETTER_AUTH_SECRET` < 32 karakter dan menerima secret ≥ 32 karakter + `BETTER_AUTH_URL` valid.
3. `getR2Env()` menolak jika salah satu dari `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` kosong.
4. Import modul `src/shared/lib/env.ts` **tidak** melempar error ketika `process.env` kosong (validasi wajib *lazy*).

- [ ] **Step 4: Run test to verify it fails**

Run: `npm test -- tests/shared/env.test.ts`
Expected: FAIL karena `src/shared/lib/env.ts` belum dibuat.

- [ ] **Step 5: Implement `roles.ts`, `defaults.ts`, `errors.ts`, and `env.ts`**

Implementasikan sesuai kontrak `Interfaces` di atas dan hapus `.gitkeep` pada `src/shared/constants/` serta `src/shared/lib/`.

- [ ] **Step 6: Verify `test`, `typecheck`, and `lint` pass**

Run: `npm test -- tests/shared/env.test.ts; npm run typecheck; npm run lint`
Expected: Semua PASS dengan exit code 0.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json eslint.config.mjs vitest.config.ts .env.example next.config.ts src/app/ src/shared/ tests/shared/env.test.ts
git commit -m "chore(core): add Paket B dependencies, security headers, design tokens, and lazy env validation"
```

---

### Task 2: Skema Database Drizzle per Domain (`src/db/schema/`) & Migrasi SQL Offline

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
- Remove: `src/db/schema/.gitkeep`
- Create: `src/db/migrations/*` (generated offline via `drizzle-kit generate` + custom SQL append-only `audit_logs`)
- Test: `tests/db/schema-migration.test.ts`

**Interfaces:**
- Consumes: `getDbEnv()` dari `src/shared/lib/env.ts`
- Produces:
  - `src/db/index.ts`: `getDb(): DbClient`, `closeDb(): Promise<void>`, `type DbClient`, `type DbTransaction`, `type DbOrTx`
  - `src/db/schema/index.ts`:
    - Enums: `userRoleEnum`, `employmentStatusEnum`, `rehireStatusEnum`, `assetStatusEnum`, `loanStatusEnum`, `requestTypeEnum`, `requestStatusEnum`, `ticketPriorityEnum`, `ticketStatusEnum`
    - Auth tables: `user`, `session`, `account`, `verification`
    - Organization tables: `departments`, `employees`, `employmentHistories`
    - System tables: `systemSettings`, `approvalRules`, `documentSequences`, `auditLogs`
    - Asset tables: `assetCategories`, `assets`, `assetLoans`
    - HR Request tables: `leaveBalances`, `requests`, `requestApprovals`, `approverDelegations`
    - Ticket & Comms tables: `tickets`, `ticketComments`, `notifications`, `announcements`

- [ ] **Step 1: Write failing test `tests/db/schema-migration.test.ts`**

Verifikasi secara offline terhadap objek Drizzle & file SQL di `src/db/migrations/*.sql`:
1. Seluruh 22 tabel (4 Better Auth + 18 tabel domain TRD) dan 9 enum ter-export dari `@/db/schema`.
2. Tabel `employees` memiliki kolom `nik` unik, `status` default `'active'`, `mustChangePassword` default `true`, `rehireEligible`, `erpEmployeeId`, dan `hrNotes`.
3. SQL migrasi memuat:
   - Partial unique index anti double-borrow: `CREATE UNIQUE INDEX "idx_unique_active_asset_loan" ON "asset_loans" USING btree ("asset_id") WHERE` dengan kondisi `'dipinjam'` & `'terlambat'`.
   - Check constraint `chk_loan_dates` (`date_due >= date_borrow`).
   - Partial index eskalasi `idx_requests_escalation_scan` (`WHERE` `'waiting_lead'`).
   - Index notifikasi `idx_notifications_unread`.
   - Proteksi *append-only* ganda pada `audit_logs`: `REVOKE UPDATE, DELETE ON audit_logs FROM PUBLIC;` **dan** trigger `trg_audit_logs_append_only` (`BEFORE UPDATE OR DELETE ON audit_logs`).
4. SQL migrasi **tidak** memuat `ON DELETE CASCADE` pada referensi ke `employees`, `departments`, `assets`, `asset_loans`, `requests`, `tickets`, maupun `audit_logs` (hanya `session` / `account` internal Better Auth yang boleh cascade terhadap `user` auth bila diperlukan, namun `employees` tetap `NO ACTION` / `RESTRICT`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/db/schema-migration.test.ts`
Expected: FAIL karena file skema & migrasi belum ada.

- [ ] **Step 3: Implement domain schema files in `src/db/schema/`, `src/db/index.ts`, and `drizzle.config.ts`**

Rincian per file domain sesuai `docs/trd_serak.md` §3:
- `enums.ts`: 9 `pgEnum` persis TRD §3.1.
- `auth.ts`: `user` (`id` text PK, `name`, `email` unique, `emailVerified`, `image`, `username` text unique untuk NIK login, `displayUsername` text, `createdAt`, `updatedAt`), `session` (`id`, `expiresAt`, `token` unique, `createdAt`, `updatedAt`, `ipAddress`, `userAgent`, `userId` FK ke `user.id`), `account`, `verification`.
- `organization.ts`:
  - `departments` (`id` uuid PK, `code` unique, `name`, `erpDepartmentId`, `isActive`, timestamps).
  - `employees` (`id` uuid PK, `authUserId` text unique FK `user.id`, `nik` varchar(32) unique, `erpEmployeeId` unique, `fullName`, `email` unique nullable, `phone`, `departmentId` FK `departments.id`, `managerId` self-FK `employees.id` via `AnyPgColumn`, `role` default `'employee'`, `status` default `'active'`, `mustChangePassword` default `true`, `rehireEligible`, `currentJoinDate`, `exitDate`, `exitReason`, `hrNotes`, timestamps).
  - `employmentHistories` (`id`, `employeeId` FK, `periodNo` int, `departmentId` FK, `jobTitle`, `joinDate`, `endDate`, `exitType`, `exitReason`, `rehireEligible`, `recordedBy` FK, `createdAt`, `unique(employeeId, periodNo)`).
- `system.ts`:
  - `systemSettings` (`key` varchar(80) PK, `valueJson` jsonb, `description`, `updatedBy` FK `employees.id`, `updatedAt`) — menyimpan pengaturan dinamis Admin (`asset_loan_policy`: tarif denda, batas hari pinjam, grace period; `ticket_sla_hours`: SLA prioritas tiket; serta setting global lain).
  - `approvalRules` (`id` uuid PK, `requestType` unique, `warningAfterMinutes` int, `escalateAfterMinutes` int, `isActive` default `true`, `updatedBy` FK, `updatedAt`).
  - `documentSequences` (`docType` varchar(32), `year` int, `lastNumber` int default 0, composite PK `(docType, year)`).
  - `auditLogs` (`id` bigserial PK, `actorEmployeeId` FK, `actorRole`, `action` varchar(80), `entityType` varchar(64), `entityId` text, `beforeData` jsonb, `afterData` jsonb, `ipAddress` inet, `userAgent` text, `createdAt`).
- `assets.ts`: `assetCategories` (`dailyFineOverride` numeric(12,2)), `assets` (`code` unique selaras ERP, `status` default `'tersedia'`), `assetLoans` (`loanNo` unique, snapshot kolom `dailyFineSnapshot`, `lateDaysSnapshot`, `fineAmountSnapshot`, `check('chk_loan_dates', ...)`, partial `uniqueIndex('idx_unique_active_asset_loan')`).
- `hr-requests.ts`: `leaveBalances` (`unique(employeeId, year, leaveType)`), `requests` (`requestNo` unique, `escalatedFromLead` boolean default `false`, `submittedAt`, `leadWarningAt`, `leadDeadlineAt`, `warningSentAt`, `escalatedAt`, `payload` jsonb, `attachmentKey`, `rejectReason`, partial index `idx_requests_escalation_scan`), `requestApprovals`, `approverDelegations`.
- `tickets.ts`: `tickets` (`ticketNo` unique, `sourceDepartmentId`, `targetDepartmentId`, `assigneeId`, `priority`, `status`, `attachmentKey`, `erpRefNumber`, `slaDueAt`, `resolvedAt`, `closedAt`), `ticketComments`, `notifications` + `idx_notifications_unread`, `announcements`.
- `src/db/index.ts`: lazy singleton `Pool` (`pg`) + `drizzle(pool, { schema })` — hanya membaca `getDbEnv()` saat `getDb()` dipanggil.
- `drizzle.config.ts`: `dialect: 'postgresql'`, `schema: './src/db/schema/index.ts'`, `out: './src/db/migrations'`, `dbCredentials: { url: process.env.DATABASE_URL ?? 'postgresql://offline:offline@localhost:5432/serak' }` (`drizzle-kit generate` bekerja murni dari file TS tanpa koneksi jaringan!).

- [ ] **Step 4: Generate SQL migrations offline & add custom `audit_logs` append-only trigger**

1. Jalankan: `npx drizzle-kit generate --name=0000_init_serak_core`
2. Jalankan: `npx drizzle-kit generate --custom --name=0001_audit_logs_append_only`
3. Tulis di file SQL `0001_audit_logs_append_only`:
   - `REVOKE UPDATE, DELETE ON "audit_logs" FROM PUBLIC;`
   - Fungsi PL/pgSQL `prevent_audit_logs_mutation()` yang menjalankan `RAISE EXCEPTION 'audit_logs bersifat append-only dan tidak dapat diubah atau dihapus';`
   - `CREATE TRIGGER "trg_audit_logs_append_only" BEFORE UPDATE OR DELETE ON "audit_logs" FOR EACH ROW EXECUTE FUNCTION prevent_audit_logs_mutation();`

- [ ] **Step 5: Verify schema tests, typecheck, and lint pass**

Run: `npm test -- tests/db/schema-migration.test.ts; npm run typecheck; npm run lint`
Expected: PASS dengan exit code 0.

- [ ] **Step 6: Commit**

```bash
git add drizzle.config.ts src/db/ tests/db/schema-migration.test.ts
git commit -m "feat(db): define 5-cluster domain schemas and append-only audit_logs SQL migrations"
```

---

### Task 3: Core Shared Helpers — `audit.ts`, `sequences.ts`, & `r2.ts`

**Files:**
- Create: `src/shared/lib/audit.ts`
- Create: `src/shared/lib/sequences.ts`
- Create: `src/shared/lib/r2.ts`
- Test: `tests/shared/audit.test.ts`
- Test: `tests/shared/sequences.test.ts`
- Test: `tests/shared/r2.test.ts`

**Interfaces:**
- Consumes: `auditLogs`, `documentSequences` dari `@/db/schema`, `getDb()`, `DbOrTx` dari `@/db`, `getR2Env()` dari `@/shared/lib/env`, `ValidationError` dari `@/shared/lib/errors`
- Produces:
  - `src/shared/lib/audit.ts`:
    - `sanitizeAuditPayload(data: Record<string, unknown> | null | undefined): Record<string, unknown> | null`
    - `logAudit(input: AuditLogInput, executor?: DbOrTx): Promise<void>`
  - `src/shared/lib/sequences.ts`:
    - `DOC_TYPES = ['PINJ', 'REQ', 'TKT'] as const`, `type DocType`
    - `formatDocNumber(docType: DocType, year: number, sequenceNumber: number): string`
    - `nextDocNumber(docType: DocType, options?: { year?: number; executor?: DbOrTx }): Promise<string>`
  - `src/shared/lib/r2.ts`:
    - `MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024`
    - `ALLOWED_UPLOAD_TYPES` (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`)
    - `validateUploadMetadata(input: { fileName: string; contentType: string; sizeBytes: number }): ValidatedUploadMeta`
    - `detectMimeFromMagicBytes(bytes: Uint8Array): AllowedUploadMime | null`
    - `validateMagicBytes(bytes: Uint8Array, expectedMime: AllowedUploadMime): boolean`
    - `generatePrivateObjectKey(scope: 'requests' | 'tickets', ext: string, now?: Date): string`
    - `createPresignedUploadUrl(input: PresignUploadInput): Promise<{ objectKey: string; uploadUrl: string; expiresInSeconds: number }>`
    - `createPresignedDownloadUrl(objectKey: string, expiresInSeconds?: number): Promise<{ downloadUrl: string; expiresInSeconds: number }>`

- [ ] **Step 1: Write failing unit tests for `audit.ts`, `sequences.ts`, and `r2.ts`**

1. `tests/shared/audit.test.ts`:
   - Menyensor key sensitif (`password`, `newPassword`, `passwordHash`, `accessToken`, `refreshToken`, `secret`, `authorization`, `cookie`) secara rekursif menjadi `'[REDACTED]'` di `beforeData` dan `afterData`.
   - Menolak `action` atau `entityType` kosong dengan `ValidationError`.
   - Memanggil `executor.insert(auditLogs).values(...)` pada mock transaksi tanpa menyentuh jaringan DB.
2. `tests/shared/sequences.test.ts`:
   - `formatDocNumber('PINJ', 2026, 1)` → `'PINJ/2026/0001'`, `formatDocNumber('TKT', 2026, 99)` → `'TKT/2026/0099'`, `formatDocNumber('REQ', 2026, 12345)` → `'REQ/2026/12345'`.
   - `nextDocNumber()` mengeksekusi `insert(documentSequences)...onConflictDoUpdate(...)` pada mock executor dan menghasilkan nomor berurutan per `(docType, year)`.
3. `tests/shared/r2.test.ts`:
   - Menolak ukuran `<= 0` atau `> 5 MB` (`5_242_880` byte), menolak MIME ilegal (`text/html`, `image/svg+xml`, `application/x-msdownload`), dan menolak ketidakcocokan ekstensi vs MIME (mis. `surat.pdf` dengan `image/png`).
   - `validateMagicBytes()` menerima signature asli JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), WEBP (`52 49 46 46 .... 57 45 42 50`), PDF (`25 50 44 46 2D`) dan **menolak** file teks/EXE yang disamarkan.
   - `generatePrivateObjectKey()` menghasilkan format `<scope>/<YYYY>/<MM>/<uuid>.<ext>` tanpa menyisakan nama file asli user.
   - `createPresignedDownloadUrl()` menolak TTL di luar `300..900` detik (atau meng-clamp/validasi ketat dalam rentang 5–15 menit, default `600` detik) serta dapat menghasilkan signed URL valid secara lokal menggunakan kredensial R2 dummy di test env (karena signing S3 SigV4 bersifat kriptografis lokal tanpa panggilan jaringan).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/shared/audit.test.ts tests/shared/sequences.test.ts tests/shared/r2.test.ts`
Expected: FAIL karena ketiga file belum dibuat.

- [ ] **Step 3: Implement `src/shared/lib/audit.ts`, `src/shared/lib/sequences.ts`, and `src/shared/lib/r2.ts`**

- `audit.ts`: fungsi append-only murni (hanya `INSERT`, tanpa helper update/delete).
- `sequences.ts`: upsert atomik SQL `ON CONFLICT (doc_type, year) DO UPDATE SET last_number = document_sequences.last_number + 1 RETURNING last_number`.
- `r2.ts`: lazy `S3Client` (`region: 'auto'`, `endpoint: https://${accountId}.r2.cloudflarestorage.com`), `PutObjectCommand` dengan `ContentType` & `ContentLength` terkunci, serta `GetObjectCommand` dengan `expiresIn` wajib di rentang `300–900` detik (default `600`).

- [ ] **Step 4: Verify unit tests, typecheck, and lint pass**

Run: `npm test -- tests/shared/audit.test.ts tests/shared/sequences.test.ts tests/shared/r2.test.ts; npm run typecheck; npm run lint`
Expected: Semua PASS dengan exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/shared/lib/audit.ts src/shared/lib/sequences.ts src/shared/lib/r2.ts tests/shared/audit.test.ts tests/shared/sequences.test.ts tests/shared/r2.test.ts
git commit -m "feat(shared): implement append-only logAudit, atomic nextDocNumber, and private R2 helper"
```

---

### Task 4: Better Auth (Argon2id + NIK) & Server RBAC Guard (`src/shared/lib/rbac.ts`)

**Files:**
- Create: `src/shared/lib/password.ts`
- Create: `src/shared/lib/auth.ts`
- Create: `src/shared/lib/rbac.ts`
- Create: `src/app/api/auth/[...all]/route.ts`
- Remove: `src/app/api/auth/[...all]/.gitkeep`
- Test: `tests/shared/rbac.test.ts`

**Interfaces:**
- Consumes: `getDb()`, `employees`, `session` dari `@/db`, `getAuthEnv()` dari `@/shared/lib/env`, `AuthError`, `ForbiddenError` dari `@/shared/lib/errors`, konstanta dari `@/shared/constants/roles`
- Produces:
  - `src/shared/lib/password.ts`:
    - `hashPassword(plainText: string): Promise<string>`
    - `verifyPassword(hash: string, plainText: string): Promise<boolean>`
    - `validatePasswordPolicy(plainText: string): void` (minimal 8 karakter, wajib kombinasi huruf & angka sesuai PRD §7.1)
  - `src/shared/lib/auth.ts`:
    - `getAuth()` (lazy Better Auth instance dengan Drizzle adapter, plugin `username` untuk login NIK, Argon2id password callbacks, cookie `HttpOnly` + `SameSite=Lax`, dan `databaseHooks.session.create.before` yang menolak pembuatan sesi bila `employees.status !== 'active'`)
    - `toInternalAuthEmail(nik: string, email?: string | null): string` (`email?.trim().toLowerCase() || "${nik.trim().toLowerCase()}@internal.serak.local"`)
  - `src/shared/lib/rbac.ts`:
    - `type ActiveEmployeeSession` (`id`, `authUserId`, `nik`, `fullName`, `email`, `departmentId`, `managerId`, `role`, `status: 'active'`, `mustChangePassword`)
    - `requireActiveEmployee(options?: { roles?: readonly UserRole[]; allowMustChangePassword?: boolean; headers?: Headers; deps?: RbacDeps }): Promise<ActiveEmployeeSession>`
    - `revokeEmployeeSessions(authUserId: string, executor?: DbOrTx): Promise<number>`
    - `assertOwnerOrRoles(actor: ActiveEmployeeSession, resourceOwnerEmployeeId: string, elevatedRoles?: readonly UserRole[]): void`
    - `canReadSensitiveHrFields(role: UserRole): boolean` (`role === 'hr_ga' || role === 'admin'`)
    - `stripSensitiveEmployeeFields<T extends Record<string, unknown>>(record: T, viewerRole: UserRole): T`

- [ ] **Step 1: Write failing unit tests in `tests/shared/rbac.test.ts`**

Uji seluruh skenario keamanan kritis:
1. `validatePasswordPolicy()` menolak password < 8 karakter, hanya huruf, atau hanya angka; `hashPassword()` menghasilkan hash `$argon2id$` dan `verifyPassword()` memverifikasi dengan benar.
2. `requireActiveEmployee()` melempar `AuthError` (`401`) bila sesi Better Auth kosong.
3. `requireActiveEmployee()` melempar `AuthError` (`403`, pesan persis `"Akun tidak aktif, hubungi HR"`) **dan** memanggil `revokeSessions(authUserId)` bila status karyawan `'frozen'`, `'resigned'`, atau `'terminated'`.
4. `requireActiveEmployee()` melempar `ForbiddenError` (`403`, code `'PASSWORD_CHANGE_REQUIRED'`) bila `mustChangePassword === true` kecuali opsi `allowMustChangePassword: true` diberikan (untuk endpoint ganti password awal).
5. `requireActiveEmployee({ roles: ['hr_ga', 'admin'] })` menolak role `'employee'` dan `'lead'` dengan `ForbiddenError` (`403`).
6. Anti-IDOR: `assertOwnerOrRoles()` menolak karyawan A mengakses pengajuan/lampiran milik karyawan B, tetapi mengizinkan pemilik sendiri atau role `hr_ga`/`admin`.
7. Privasi UU PDP: `stripSensitiveEmployeeFields()` menghapus/mengosongkan `hrNotes`, `exitReason`, dan `rehireEligible` ketika `viewerRole` adalah `'employee'` atau `'lead'`, tetapi mempertahankannya untuk `'hr_ga'` dan `'admin'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/shared/rbac.test.ts`
Expected: FAIL karena `password.ts`, `auth.ts`, dan `rbac.ts` belum dibuat.

- [ ] **Step 3: Implement `password.ts`, `auth.ts`, `rbac.ts`, and thin `src/app/api/auth/[...all]/route.ts`**

- `password.ts`: gunakan `@node-rs/argon2` (`Algorithm.Argon2id`, `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
- `auth.ts`: inisialisasi lazy `betterAuth(...)` hanya ketika `getAuth()` dipanggil.
- `rbac.ts`: implementasikan `requireActiveEmployee()` dengan default membaca `headers()` dari `next/headers` namun mendukung `options.headers` dan `options.deps` agar dapat dipakai baik di Server Actions, Route Handlers, maupun unit test offline.
- `src/app/api/auth/[...all]/route.ts`: handler tipis (`export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';`) yang memanggil `toNextJsHandler(getAuth())` di dalam fungsi `GET` dan `POST` (hapus `.gitkeep` lama).

- [ ] **Step 4: Verify unit tests, typecheck, and lint pass**

Run: `npm test -- tests/shared/rbac.test.ts; npm run typecheck; npm run lint`
Expected: PASS dengan exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/shared/lib/password.ts src/shared/lib/auth.ts src/shared/lib/rbac.ts src/app/api/auth/ tests/shared/rbac.test.ts
git commit -m "feat(auth): add Better Auth Argon2id config, thin auth route, and server RBAC guard"
```

---

### Task 5: Script Seed Idempoten (`src/db/seed.ts`) & Verifikasi Penuh Offline Fase 1A

**Files:**
- Create: `src/db/seed.ts`
- Test: `tests/db/seed.test.ts`

**Interfaces:**
- Consumes: `@/db`, `@/db/schema`, `@/shared/constants/defaults`, `hashPassword` & `validatePasswordPolicy` dari `@/shared/lib/password`, `toInternalAuthEmail` dari `@/shared/lib/auth`, `logAudit` dari `@/shared/lib/audit`
- Produces:
  - `src/db/seed.ts`:
    - `buildSeedPayload(options?: { initialPassword?: string; currentYear?: number }): SeedPayload`
    - `runSeed(dbClient?: DbClient): Promise<SeedSummary>` (dieksekusi otomatis hanya bila dijalankan via CLI `npm run db:seed`)

- [ ] **Step 1: Write failing unit tests in `tests/db/seed.test.ts`**

Uji secara offline:
1. `buildSeedPayload()` menyiapkan:
   - 4 departemen awal (`IT`, `HRGA`, `WH`, `OPS`).
   - `system_settings` lengkap untuk `asset_loan_policy` (`maxLoanDays: 7`, `fineEnabled: true`, `defaultDailyFine: 10000`, `gracePeriodDays: 0`) dan `ticket_sla_hours` (`urgent: 4`, `high: 24`, `medium: 48`, `low: 120`).
   - 4 `approval_rules` (`permit` 120/240, `overtime` 180/360, `attendance_fix` 720/1440, `leave` 1440/2880 menit).
   - 4 akun awal lintas role:
     - `ADM001` (`role: 'admin'`, dept `IT`, `mustChangePassword: true`)
     - `HRG001` (`role: 'hr_ga'`, dept `HRGA`, `mustChangePassword: true`)
     - `SPV001` (`role: 'lead'`, dept `WH`, `mustChangePassword: true`)
     - `KRY001` (`role: 'employee'`, dept `WH`, `managerNik: 'SPV001'`, `email: null` di `employees` dan `kry001@internal.serak.local` di `user` Better Auth untuk menguji login NIK karyawan gudang tanpa email kantor).
2. `buildSeedPayload()` menolak `initialPassword` yang tidak memenuhi kebijakan password (minimal 8 karakter kombinasi huruf & angka).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/db/seed.test.ts`
Expected: FAIL karena `src/db/seed.ts` belum dibuat.

- [ ] **Step 3: Implement `src/db/seed.ts`**

Implementasikan `buildSeedPayload()` dan `runSeed()`:
- Di dalam `db.transaction()`:
  1. Upsert/insert `departments` dengan `onConflictDoNothing()`.
  2. Insert `system_settings` & `approval_rules` dengan `onConflictDoNothing()` (agar tidak pernah menimpa nilai yang sudah diubah Admin di produksi).
  3. Untuk setiap akun awal (`ADM001`, `HRG001`, `SPV001`, `KRY001`), cek berdasarkan `employees.nik`; jika belum ada, buat baris `user` (Better Auth, `username = nik.toLowerCase()`, `displayUsername = nik`), `account` (`providerId = 'credential'`, Argon2id hash), `employees` (`mustChangePassword = true`, hubungkan `KRY001.managerId -> SPV001.id`), `employment_histories` (`periodNo = 1`), dan `leave_balances` tahun berjalan (`quotaDays = '12.00'`).
  4. Catat `logAudit({ action: 'SYSTEM_INITIAL_SEED', entityType: 'system', ... }, tx)` bila ada akun/data awal baru yang ditambahkan.
- Pastikan blok CLI runner menggunakan deteksi entry module sehingga `import { buildSeedPayload } from '@/db/seed'` di Vitest **tidak** memicu koneksi database.

- [ ] **Step 4: Run full offline verification suite (Mandatory Phase 1A Gate)**

Run: `npm run typecheck; if ($LASTEXITCODE -eq 0) { npm run lint }; if ($LASTEXITCODE -eq 0) { npm test }; if ($LASTEXITCODE -eq 0) { npm run build }`
Expected:
- `tsc --noEmit`: **PASS** (0 error)
- `eslint src tests`: **PASS** (0 error)
- `vitest run`: **PASS** (seluruh suite `env`, `schema-migration`, `audit`, `sequences`, `r2`, `rbac`, `seed` hijau offline)
- `next build`: **PASS** (build produksi Next.js 15 berhasil tanpa `.env` dan tanpa akses jaringan)

- [ ] **Step 5: Commit**

```bash
git add src/db/seed.ts tests/db/seed.test.ts
git commit -m "feat(db): add idempotent multi-role seed script and pass offline verification"
```

---

## Checklist Pasca-Pengisian `.env` (Dijalankan Nanti Setelah Kredensial Neon & R2 Siap)

> Langkah ini **sengaja tidak dieksekusi** pada Fase 1A offline-first dan baru dijalankan setelah user mengisi `.env` lokal dari `.env.example`:

- [ ] Salin `.env.example` ke `.env` lalu isi `DATABASE_URL` (Neon branch `dev`), `BETTER_AUTH_SECRET`, dan kredensial bucket privat Cloudflare R2 (`serak-private-uploads`).
- [ ] Jalankan migrasi skema ke Neon: `npm run db:migrate`
- [ ] Jalankan seed awal: `npm run db:seed`
- [ ] Jalankan ulang `npm run db:seed` sekali lagi untuk memastikan idempotensi di database nyata (keluar `0` tanpa duplikasi).
