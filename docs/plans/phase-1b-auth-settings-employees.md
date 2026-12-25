# SERAK Fase 1B — UI Core, Auth, Pengaturan Admin & Siklus Karyawan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` (eksekusi langsung berurutan di sesi ini, **bukan** subagent per task, agar hemat token). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun lapisan UI inti & portal shell mobile-first (`360px+`), alur autentikasi NIK/email + wajib ganti password awal, Form Pengaturan Admin dinamis (kebijakan aset global + override per kategori, aturan peringatan/eskalasi approval, SLA tiket), serta manajemen siklus hidup karyawan (*zero hard-delete*, *offboarding guard*, *freeze/resign/terminate*, *rehire*, dan import/export CSV master) di atas fondasi Fase 1A — menjaga modul operasional `assets` + PDF Bukti Pinjam tetap terpisah untuk **Fase 1C**.

**Architecture:** Mengikuti arsitektur **feature-based** ketat pada Next.js 15 App Router (Node.js Runtime). Primitif UI lintas fitur berbasis [DESIGN.md](../DESIGN.md) ditempatkan di `src/shared/ui/`; setiap domain bisnis (`src/features/auth/`, `src/features/settings/`, `src/features/employees/`) mengisolasi `types.ts`, `schemas.ts`, `queries.ts`, `service.ts`, `actions.ts`, dan `components/`; sedangkan `src/app/` hanya berisi layout, guard redirect tipis, halaman perakit, dan 1 route handler unduhan CSV (`src/app/api/exports/master/route.ts`). Seluruh mutasi berjalan di dalam `db.transaction()` dengan validasi Zod server-side, penegakan `requireActiveEmployee()`, pencabutan sesi instan (`revokeEmployeeSessions`), dan pencatatan `logAudit()` *append-only*.

**Tech Stack:** Next.js 15 (App Router, Server Components & Server Actions, Node.js Runtime), TypeScript 5, Tailwind CSS v4, `@phosphor-icons/react`, `@fontsource-variable/*` (`Lexend`, `Source Sans 3`, `JetBrains Mono`), Drizzle ORM (`drizzle-orm/node-postgres`) + `drizzle-kit` (Neon PostgreSQL), Better Auth (`better-auth` + `nextCookies` + Argon2id), `zod`, `vitest`, `eslint`.

**Spec:**
- [prd_serak.md](../prd_serak.md)
- [trd_serak.md](../trd_serak.md)
- [DESIGN.md](../DESIGN.md)
- [phase-1a-core.md](./phase-1a-core.md)

## Global Constraints

- **Batas Cakupan Fase 1B vs Fase 1C:** Fase 1B hanya membangun `shared/ui` + portal shell, `features/auth`, `features/settings` (termasuk CRUD override kebijakan per `asset_categories`), dan `features/employees` (termasuk import/export CSV master departemen & karyawan). Katalog peminjaman aset karyawan, konfirmasi anti double-borrow, kalkulasi denda pengembalian, dan cetak PDF `PINJ/YYYY/XXXX` tetap berada di **Fase 1C**.
- **Struktur Folder Wajib (Feature-Based):**
  - `src/app/` hanya routing, layout, dan handler tipis tanpa business logic langsung.
  - `src/features/<domain>/` wajib memakai pola `types.ts`, `schemas.ts`, `queries.ts`, `service.ts`, `actions.ts`, dan `components/`.
  - Dilarang membuat `src/modules/` atau menumpuk komponen bisnis di `src/shared/ui/`.
- **Desain & Aksesibilitas (`docs/DESIGN.md`):**
  - Clean **Light Mode** kontras tinggi (≥ 4.5:1), tanpa emoji sebagai ikon struktural (wajib `@phosphor-icons/react`), angka/kode memakai `font-mono tabular-nums`.
  - Mobile-first `360px+`: *bottom navigation* di mobile (`< lg`, `pb-24` + safe-area) & *sidebar* ringkas `240px` (`w-60`) di desktop (`>= lg`).
  - Touch target minimal `44×44px` (`min-h-11`, kontrol utama/input mobile `min-h-12` / `48px` dengan font `16px` `text-base` dan `gap-2` ≥ `8px`).
  - Setiap form multi-input wajib mendukung pesan error inline (`aria-invalid`, `aria-describedby`) **dan** `ErrorSummary` fokus otomatis (`role="alert"`, `tabIndex={-1}`).
- **Keamanan & Kepatuhan Data:**
  - Semua Server Action & Route Handler terlindungi wajib memanggil `requireActiveEmployee()` di baris pertama.
  - **Zero Hard-Delete:** Tidak ada endpoint, fungsi service, maupun tombol UI untuk menghapus baris `employees`, `employment_histories`, atau `departments`.
  - Setiap perubahan status non-aktif atau reset password wajib mencabut seluruh sesi aktif (`revokeEmployeeSessions`) di dalam transaksi yang sama.
  - Setiap login/logout/reset password, perubahan setting admin, perubahan siklus hidup karyawan, serta import & **export CSV** wajib menulis ke `logAudit()`.

## Review Focus

1. **Bypass `must_change_password = true` ke halaman portal atau Server Action bisnis:** Akun yang baru di-seed/dibuat/di-reset password (`mustChangePassword = true`) wajib diarahkan ke `/change-password` oleh `(portal)/layout.tsx` dan ditolak `403 PASSWORD_CHANGE_REQUIRED` oleh seluruh Server Action bisnis sampai password baru berhasil disimpan.
2. **Self-lockout & eskalasi role ilegal (`hr_ga` mengangkat akun menjadi `admin` atau Admin menonaktifkan dirinya sendiri):** `employees/service.ts` wajib menolak aksi *freeze/offboard/demote* terhadap `actor.id` sendiri serta menolak pengguna non-`admin` (`hr_ga`) membuat, mengedit, atau mereset akun ber-role `'admin'`.
3. **Konfigurasi Admin tidak logis pada `settings`:** `settings/schemas.ts` wajib menolak `escalateAfterMinutes <= warningAfterMinutes`, tarif denda `< 0`, `maxLoanDays < 1`, override kategori negatif, atau urutan jam SLA tiket yang terbalik (`urgent > high`, `high > medium`, `medium > low`).
4. **Offboarding karyawan yang masih membawa aset aktif atau menjadi approver tunggal tanpa pengganti:** `changeEmployeeLifecycleStatus()` wajib memblokir status `resigned`/`terminated` bila karyawan masih memiliki `asset_loans` berstatus `'dipinjam'` atau `'terlambat'`, serta mewajibkan `reassignToEmployeeId` (karyawan berstatus `'active'`) bila karyawan tersebut masih memegang antrean `requests` (`waiting_lead`), bawahan langsung aktif, atau tiket terbuka.
5. **CSV Formula Injection & kegagalan parsial saat Import/Export Master:** Serializer CSV wajib menetralkan sel yang diawali `=`, `+`, `-`, `@`, `\t`, `\r` agar aman dibuka di Excel HR; proses import wajib menyediakan tahap *preview/validation report* per nomor baris dan menjalankan tulis data secara transaksional penuh.

---

## Temuan Audit Skema Fase 1A (`src/db/schema/assets.ts`)

Hasil pengecekan `src/db/schema/assets.ts`:
- Tabel `asset_categories` saat ini **sudah memiliki** kolom `daily_fine_override` (`NUMERIC(12, 2)`), tetapi **belum memiliki** kolom override untuk batas hari pinjam (`max_loan_days_override`), masa tenggang (`grace_period_days_override`), dan penanda waktu ubah (`updated_at`).
- Oleh karena itu, **Task 1** menambahkan kolom nullable `max_loan_days_override` (`INTEGER`), `grace_period_days_override` (`INTEGER`), dan `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT NOW()`) pada `asset_categories` disertai migrasi SQL `0002_asset_category_policy_overrides.sql` serta langkah `npm run db:migrate` ke Neon lokal.

---

## Peta File Fase 1B

```text
e:\Antigravity\serak-project\
├── src/
│   ├── db/
│   │   ├── schema/
│   │   │   └── assets.ts                         # (Modify) Tambah maxLoanDaysOverride, gracePeriodDaysOverride, updatedAt di assetCategories
│   │   └── migrations/
│   │       └── 0002_asset_category_policy_overrides.sql # (Generate) Migrasi aditif asset_categories
│   ├── shared/
│   │   ├── lib/
│   │   │   ├── auth.ts                           # (Modify) Perluas usernameValidator NIK (._/- hingga 32 char)
│   │   │   ├── rate-limit.ts                     # (Create) Sliding-window login rate limiter (5 gagal / 15 menit)
│   │   │   ├── csv.ts                            # (Create) Parser & serializer CSV RFC-4180 + anti formula injection
│   │   │   └── format.ts                         # (Create) Formatter Rupiah, tanggal WIB, & label role/status
│   │   └── ui/                                   # (Hapus .gitkeep, primitif sesuai docs/DESIGN.md)
│   │       ├── button.tsx                        # Button (touch >= 44/48px, loading anti double-submit)
│   │       ├── form-field.tsx                    # Input, Select, Textarea, FormField (aria-describedby), ErrorSummary (role="alert" focusable)
│   │       ├── status-badge.tsx                  # StatusBadge semantik (warna + border + ikon Phosphor + label nowrap)
│   │       ├── card.tsx                          # Card, CardHeader, CardBody, CardFooter
│   │       ├── feedback.tsx                      # EmptyState & ErrorState
│   │       ├── modal.tsx                         # Modal / Dialog aksesibel berbasis <dialog>
│   │       ├── responsive-data-list.tsx          # Stacked card list mobile (< md) + tabel responsif desktop (>= md)
│   │       ├── portal-shell.tsx                  # PortalShell: MobileBottomNav + DesktopSidebar (240px) + PortalTopBar
│   │       └── index.ts                          # Barrel export primitif UI
│   ├── features/
│   │   ├── auth/                                 # (Hapus components/.gitkeep)
│   │   │   ├── types.ts
│   │   │   ├── schemas.ts
│   │   │   ├── queries.ts
│   │   │   ├── service.ts
│   │   │   ├── actions.ts
│   │   │   └── components/
│   │   │       ├── login-form.tsx
│   │   │       ├── change-password-form.tsx
│   │   │       └── logout-button.tsx
│   │   ├── settings/                             # (Hapus components/.gitkeep)
│   │   │   ├── types.ts
│   │   │   ├── schemas.ts
│   │   │   ├── queries.ts
│   │   │   ├── service.ts                        # Termasuk resolveEffectiveAssetLoanPolicy() untuk Fase 1C
│   │   │   ├── actions.ts
│   │   │   └── components/
│   │   │       ├── asset-policy-form.tsx
│   │   │       ├── category-override-manager.tsx
│   │   │       ├── approval-rules-form.tsx
│   │   │       └── ticket-sla-form.tsx
│   │   └── employees/                            # (Hapus components/.gitkeep)
│   │       ├── types.ts
│   │       ├── schemas.ts
│   │       ├── queries.ts
│   │       ├── service.ts
│   │       ├── actions.ts
│   │       └── components/
│   │           ├── employee-directory.tsx
│   │           ├── employee-form-modal.tsx
│   │           ├── reset-password-modal.tsx
│   │           ├── employee-detail-view.tsx
│   │           ├── offboarding-modal.tsx
│   │           ├── rehire-modal.tsx
│   │           └── master-csv-panel.tsx
│   └── app/
│       ├── page.tsx                              # (Modify) Redirect tipis berdasarkan status sesi
│       ├── (auth)/                               # (Hapus .gitkeep)
│       │   ├── layout.tsx                        # Centered card shell light-mode kontras tinggi
│       │   ├── login/page.tsx                    # Halaman /login (NIK atau email)
│       │   └── change-password/page.tsx          # Halaman wajib ganti password awal/reset
│       ├── (portal)/                             # (Hapus .gitkeep)
│       │   ├── layout.tsx                        # Server guard requireActiveEmployee() + PortalShell
│       │   ├── dashboard/page.tsx                # Beranda ringkas sesuai role
│       │   ├── admin/settings/page.tsx           # Halaman Pengaturan Admin Dinamis (role: admin)
│       │   └── hr/employees/
│       │       ├── page.tsx                      # Direktori Karyawan & Panel Import/Export CSV (role: hr_ga, admin)
│       │       └── [id]/page.tsx                 # Profil, Riwayat Periode Kerja, Track Record, Offboarding & Rehire
│       └── api/
│           └── exports/master/route.ts           # (Create) Thin GET handler download CSV master + logAudit()
└── tests/
    ├── shared/
    │   ├── csv.test.ts
    │   ├── rate-limit.test.ts
    │   └── status-badge.test.ts
    └── features/
        ├── auth.test.ts
        ├── settings.test.ts
        └── employees.test.ts
```

---

### Task 1: Migrasi Override `asset_categories`, Utilitas `csv.ts`, `rate-limit.ts`, `format.ts` & Sinkronisasi DB Neon

**Files:**
- Modify: `src/db/schema/assets.ts`
- Modify: `src/shared/lib/auth.ts`
- Modify: `tests/db/schema-migration.test.ts`
- Create: `src/db/migrations/0002_asset_category_policy_overrides.sql` (via `drizzle-kit generate`)
- Create: `src/shared/lib/csv.ts`
- Create: `src/shared/lib/rate-limit.ts`
- Create: `src/shared/lib/format.ts`
- Test: `tests/shared/csv.test.ts`, `tests/shared/rate-limit.test.ts`

**Interfaces:**
- Produces:
  - `src/db/schema/assets.ts`: `assetCategories` dengan kolom tambahan `maxLoanDaysOverride: integer("max_loan_days_override")`, `gracePeriodDaysOverride: integer("grace_period_days_override")`, `updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()`
  - `src/shared/lib/csv.ts`:
    - `parseCsvRecords(csvText: string): { headers: string[]; rows: Array<{ lineNumber: number; values: Record<string, string> }> }`
    - `sanitizeCsvCell(value: unknown): string` (menetralkan awalan `=`, `+`, `-`, `@`, `\t`, `\r` dengan prefix `'`)
    - `serializeCsv(headers: readonly string[], rows: ReadonlyArray<Record<string, unknown>>): string`
  - `src/shared/lib/rate-limit.ts`:
    - `checkRateLimit(key: string, options?: { maxAttempts?: number; windowMs?: number; now?: number }): { allowed: boolean; retryAfterSeconds: number; remaining: number }`
    - `recordFailedAttempt(key: string, options?: { maxAttempts?: number; windowMs?: number; now?: number }): void`
    - `clearRateLimit(key: string): void`
  - `src/shared/lib/format.ts`:
    - `formatRupiah(amount: number | string): string`
    - `formatDateWib(date: Date | string | null | undefined): string`
    - `ROLE_LABELS: Record<UserRole, string>`

- [ ] **Step 1: Write failing tests for schema override columns, `csv.ts`, and `rate-limit.ts`**

1. Tambahkan assertion di `tests/db/schema-migration.test.ts` bahwa `assetCategories` mengekspos `dailyFineOverride`, `maxLoanDaysOverride`, `gracePeriodDaysOverride`, dan SQL migrasi memuat `max_loan_days_override` serta `grace_period_days_override`.
2. Buat `tests/shared/csv.test.ts`:
   - Mem-parsing CSV dengan kutip ganda, koma di dalam sel, baris kosong di akhir, dan CRLF (`\r\n`) sambil mempertahankan `lineNumber` asli (baris data pertama = line `2`).
   - `serializeCsv()` menetralkan payload berbahaya (`=CMD|' /C calc'!A0`, `+62812` bila formula/atau prefix `'=`, `@SUM(1,2)`, `-1+1`) agar tidak dieksekusi sebagai formula spreadsheet.
3. Buat `tests/shared/rate-limit.test.ts`:
   - Mengizinkan hingga 5 percobaan, memblokir percobaan ke-6 dalam jendela 15 menit (`allowed: false`, `retryAfterSeconds > 0`), membuka blokir setelah `windowMs` lewat, dan mereset penuh saat `clearRateLimit(key)` dipanggil.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/db/schema-migration.test.ts tests/shared/csv.test.ts tests/shared/rate-limit.test.ts`
Expected: FAIL karena kolom baru & modul `csv.ts` / `rate-limit.test.ts` belum ada.

- [ ] **Step 3: Update `assets.ts` & `auth.ts`, generate migration `0002`, and implement `csv.ts`, `rate-limit.ts`, `format.ts`**

- Di `src/db/schema/assets.ts`: tambahkan `maxLoanDaysOverride`, `gracePeriodDaysOverride`, dan `updatedAt` pada `assetCategories` disertai `check("chk_category_overrides_non_negative", ...)` opsional atau validasi aplikasi ketat.
- Di `src/shared/lib/auth.ts`: konfigurasikan `username({ minUsernameLength: 2, maxUsernameLength: 32, usernameValidator: (value) => /^[a-zA-Z0-9._/-]+$/.test(value) })` agar format NIK perusahaan dengan tanda hubung/titik/garis miring hingga 32 karakter valid.
- Jalankan `npx drizzle-kit generate --name=asset_category_policy_overrides` untuk menghasilkan `0002_asset_category_policy_overrides.sql`.
- Implementasikan `csv.ts`, `rate-limit.ts`, dan `format.ts`. *(Catatan di `csv.ts`: angka negatif murni seperti `-100` tetap aman atau hanya string non-numerik berawalan `=`, `+`, `-`, `@`, `\t`, `\r` yang diberi prefix `'`; pastikan `=CMD...`, `+CMD...`, `-CMD...`, `@SUM...` selalu dinetralkan).*

- [ ] **Step 4: Run unit tests, typecheck, lint, and apply migration + seed to local `.env` Neon**

Run: `npm test -- tests/db/schema-migration.test.ts tests/shared/csv.test.ts tests/shared/rate-limit.test.ts; if ($LASTEXITCODE -eq 0) { npm run typecheck }; if ($LASTEXITCODE -eq 0) { npm run lint }; if ($LASTEXITCODE -eq 0) { npm run db:migrate }; if ($LASTEXITCODE -eq 0) { npm run db:seed }`
Expected: Semua test PASS, `typecheck` & `lint` 0 error, migrasi `0000`–`0002` dan `seed` berjalan sukses & idempoten di Neon PostgreSQL.

- [ ] **Step 5: Commit**

```bash
git add src/db/ src/shared/lib/ tests/db/schema-migration.test.ts tests/shared/csv.test.ts tests/shared/rate-limit.test.ts
git commit -m "feat(core): add asset category override columns, CSV sanitizer, and login rate limiter"
```

---

### Task 2: Primitif UI Design System (`src/shared/ui/`)

**Files:**
- Remove: `src/shared/ui/.gitkeep`
- Create: `src/shared/ui/button.tsx`
- Create: `src/shared/ui/form-field.tsx`
- Create: `src/shared/ui/status-badge.tsx`
- Create: `src/shared/ui/card.tsx`
- Create: `src/shared/ui/feedback.tsx`
- Create: `src/shared/ui/modal.tsx`
- Create: `src/shared/ui/responsive-data-list.tsx`
- Create: `src/shared/ui/index.ts`
- Test: `tests/shared/status-badge.test.ts`

**Interfaces:**
- Produces (`src/shared/ui/index.ts`):
  - `Button` (`variant?: 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost'`, `size?: 'sm' | 'md'`, `isLoading?: boolean`, `loadingText?: string`, `fullWidth?: boolean`)
  - `Input`, `Select`, `Textarea`, `FormField` (`id`, `label`, `required?`, `hint?`, `error?`, `children`), `ErrorSummary` (`title?`, `errors: ReadonlyArray<{ fieldId?: string; message: string }>`)
  - `StatusBadge` & `getStatusBadgeMeta(domain, status)` untuk domain `'employment' | 'approval' | 'escalation' | 'asset' | 'loan' | 'ticketPriority' | 'ticketSla'`
  - `Card`, `CardHeader`, `CardBody`, `CardFooter`
  - `EmptyState`, `ErrorState`
  - `Modal` (`open: boolean`, `onClose: () => void`, `title: string`, `description?: string`, `footer?: ReactNode`, `children`)
  - `ResponsiveDataList<T>` (`items: readonly T[]`, `keyExtractor: (item: T) => string`, `columns: ReadonlyArray<DataColumn<T>>`, `renderMobileCard: (item: T) => ReactNode`, `emptyState: ReactNode`)

- [ ] **Step 1: Write failing test `tests/shared/status-badge.test.ts`**

Uji bahwa `getStatusBadgeMeta()` untuk setiap nilai pada ke-7 domain (`active`/`frozen`/`resigned`/`terminated`, `draft`/`waiting_lead`/`pending_hr`/`approved`/`rejected`/`cancelled`, `warning`/`escalated`, `tersedia`/`dipinjam`/`rusak`, `terlambat`/`dikembalikan`/`dibatalkan`, `low`/`medium`/`high`/`urgent`, `on_track`/`warning`/`overdue`) selalu mengembalikan:
1. Label bahasa Indonesia non-kosong sesuai `docs/DESIGN.md` §2.2.
2. Kelas warna teks, latar, dan border `1px` kontras tinggi (bukan fallback kosong).
3. Nama/komponen ikon Phosphor yang terdefinisi (warna tidak pernah berdiri sendiri).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/shared/status-badge.test.ts`
Expected: FAIL karena `src/shared/ui/status-badge.tsx` belum dibuat.

- [ ] **Step 3: Implement all UI primitives in `src/shared/ui/` strictly matching `docs/DESIGN.md`**

Pastikan kepatuhan penuh pada `docs/DESIGN.md`:
- `Button`: `min-h-12` (`48px`) untuk `md`, `min-h-11` (`44px`) untuk `sm`, `gap-2`, `cursor-pointer`, `disabled:opacity-60 disabled:cursor-not-allowed`, spinner SVG dengan `aria-hidden="true"` saat `isLoading`.
- `FormField` & kontrol form: tinggi minimal `48px` (`min-h-12`), ukuran font `text-base` (`16px`), border `border-slate-400`, focus ring `focus-visible:ring-2 focus-visible:ring-teal-700`, `aria-invalid={Boolean(error)}`, `aria-describedby` menggabungkan `{id}-hint` dan `{id}-error`.
- `ErrorSummary`: client component dengan `useEffect` yang memindahkan `.focus()` ke kontainer `<div role="alert" tabIndex={-1}>` setiap kali daftar `errors` baru muncul setelah submit gagal, lengkap dengan anchor `<a href={`#${err.fieldId}`}>` bila `fieldId` tersedia.
- `Modal`: menggunakan elemen native `<dialog>` (`showModal()` / `close()`), tombol tutup `min-h-11 min-w-11` ber-`aria-label="Tutup dialog"`, dan backdrop `bg-slate-900/50`.
- `ResponsiveDataList`: `<div className="space-y-3 md:hidden">` untuk kartu mobile dan `<div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">` untuk tabel desktop.

- [ ] **Step 4: Run tests, typecheck, and lint**

Run: `npm test -- tests/shared/status-badge.test.ts; if ($LASTEXITCODE -eq 0) { npm run typecheck }; if ($LASTEXITCODE -eq 0) { npm run lint }`
Expected: PASS dengan exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/shared/ui/ tests/shared/status-badge.test.ts
git commit -m "feat(ui): build high-contrast mobile-first design system primitives"
```

---

### Task 3: Fitur Autentikasi (`src/features/auth/`) — Login NIK/Email, Paksa Ganti Password Awal & Logout

**Files:**
- Remove: `src/features/auth/components/.gitkeep`, `src/app/(auth)/.gitkeep`
- Create: `src/features/auth/types.ts`
- Create: `src/features/auth/schemas.ts`
- Create: `src/features/auth/queries.ts`
- Create: `src/features/auth/service.ts`
- Create: `src/features/auth/actions.ts`
- Create: `src/features/auth/components/login-form.tsx`
- Create: `src/features/auth/components/change-password-form.tsx`
- Create: `src/features/auth/components/logout-button.tsx`
- Create: `src/app/(auth)/layout.tsx`
- Create: `src/app/(auth)/login/page.tsx`
- Create: `src/app/(auth)/change-password/page.tsx`
- Test: `tests/features/auth.test.ts`

**Interfaces:**
- Consumes: `getAuth()`, `toInternalAuthEmail()` dari `@/shared/lib/auth`, `hashPassword()`, `verifyPassword()`, `validatePasswordPolicy()` dari `@/shared/lib/password`, `requireActiveEmployee()`, `revokeEmployeeSessions()` dari `@/shared/lib/rbac`, `logAudit()` dari `@/shared/lib/audit`, `checkRateLimit()`, `recordFailedAttempt()`, `clearRateLimit()` dari `@/shared/lib/rate-limit`, primitif dari `@/shared/ui`
- Produces:
  - `src/features/auth/service.ts`:
    - `loginWithNikOrEmail(input: LoginServiceInput, deps?: AuthServiceDeps): Promise<LoginServiceResult>`
    - `changeEmployeePassword(input: ChangePasswordServiceInput, deps?: ChangePasswordDeps): Promise<void>`
    - `logoutEmployee(context: RequestMetaContext, deps?: LogoutDeps): Promise<void>`
  - `src/features/auth/actions.ts`: `loginAction`, `changePasswordAction`, `logoutAction`
  - `src/features/auth/components/*`: `LoginForm`, `ChangePasswordForm`, `LogoutButton`

- [ ] **Step 1: Write failing unit tests `tests/features/auth.test.ts`**

Uji logika `src/features/auth/schemas.ts` & `src/features/auth/service.ts` dengan dependency injection mock:
1. Login dengan **NIK** (`kry001` case-insensitive, tanpa email kantor) maupun **email kantor** (`admin@serak.local`) berhasil menerbitkan sesi dan mengembalikan `redirectTo: '/change-password'` bila `mustChangePassword === true`, atau `'/dashboard'` bila `false`, serta mencatat `AUTH_LOGIN_SUCCESS`.
2. Identifier tidak ditemukan atau password salah mengembalikan pesan generik `"NIK/email atau password salah"` (tanpa membocorkan apakah NIK ada), menaikkan counter rate-limit, dan mencatat `AUTH_LOGIN_FAIL`.
3. Password benar tetapi akun berstatus `'frozen'` / `'resigned'` / `'terminated'` memanggil `revokeSessions`, mencatat `AUTH_LOGIN_BLOCKED_INACTIVE`, dan mengembalikan pesan netral `"Akun tidak aktif, hubungi HR"`.
4. Percobaan login ke-6 setelah 5 gagal berturut-turut ditolak oleh rate limiter sebelum menyentuh DB.
5. `changeEmployeePassword()` menolak bila `newPassword === currentPassword` atau gagal kebijakan huruf+angka ≥ 8 karakter, memverifikasi password saat ini, memperbarui hash Argon2id, mengubah `employees.mustChangePassword` menjadi `false`, mencabut sesi perangkat lain, dan mencatat `AUTH_PASSWORD_CHANGED`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/features/auth.test.ts`
Expected: FAIL karena file di `src/features/auth/` belum ada.

- [ ] **Step 3: Implement `src/features/auth/*` and thin `(auth)` pages**

- `queries.ts`: `findAuthAccountByIdentifier(identifier)` mencari `employees` join `user` & `account` (`providerId = 'credential'`) menggunakan `LOWER(employees.email) = LOWER($id)` jika mengandung `@`, atau `LOWER(employees.nik) = LOWER($id)` jika NIK.
- `service.ts`:
  - Gunakan precomputed dummy Argon2id hash saat kandidat tidak ditemukan agar waktu respon tetap seragam (*timing-attack mitigation*).
  - Saat kredensial & status `'active'` valid, panggil `getAuth().api.signInEmail({ body: { email: candidate.authUserEmail, password }, headers })` agar Better Auth menulis cookie `HttpOnly` melalui plugin `nextCookies()`.
  - Pada `changeEmployeePassword()`, verifikasi `currentPassword` terhadap hash saat ini, hash `newPassword` dengan `hashPassword()`, dalam `db.transaction()` update `account.password` + `employees.mustChangePassword = false` + hapus sesi lain selain token sesi aktif saat ini + `logAudit('AUTH_PASSWORD_CHANGED')`.
- `components/login-form.tsx` & `change-password-form.tsx`: memakai `useActionState`, `FormField`, `ErrorSummary`, toggle tampilkan password (`min-h-11 min-w-11`), serta label ramah staf gudang (*"NIK atau Email Kantor"*, *"Contoh: KRY001 atau nama@kantor.co.id"*).
- `(auth)/login/page.tsx`: jika sudah punya sesi aktif, redirect ke `/change-password` atau `/dashboard`.
- `(auth)/change-password/page.tsx`: panggil `requireActiveEmployee({ allowMustChangePassword: true })` (jika belum login → redirect `/login`).

- [ ] **Step 4: Verify unit tests, typecheck, and lint**

Run: `npm test -- tests/features/auth.test.ts; if ($LASTEXITCODE -eq 0) { npm run typecheck }; if ($LASTEXITCODE -eq 0) { npm run lint }`
Expected: PASS dengan exit code 0.

- [ ] **Step 5: Commit**

```bash
git add -A src/features/auth/ "src/app/(auth)/" tests/features/auth.test.ts
git commit -m "feat(auth): implement NIK/email login, forced initial password change, and rate limiting"
```

---

### Task 4: Mobile-First Portal Shell (`PortalShell`), `(portal)/layout.tsx` Guard & Halaman `/dashboard`

**Files:**
- Remove: `src/app/(portal)/.gitkeep`
- Create: `src/shared/ui/portal-shell.tsx`
- Modify: `src/shared/ui/index.ts`
- Modify: `src/app/page.tsx`
- Create: `src/app/(portal)/layout.tsx`
- Create: `src/app/(portal)/dashboard/page.tsx`

**Interfaces:**
- Consumes: `requireActiveEmployee()` dari `@/shared/lib/rbac`, `LogoutButton` slot (`logoutSlot: ReactNode`) dari `(portal)/layout.tsx` agar `src/shared/ui/portal-shell.tsx` tetap bebas dari import ke `src/features/*`!
- Produces:
  - `PortalShell` (`employee: ActiveEmployeeSession`, `unreadNotificationCount: number`, `logoutSlot: ReactNode`, `children: ReactNode`)

- [ ] **Step 1: Implement `src/shared/ui/portal-shell.tsx` and export from `src/shared/ui/index.ts`**

- Navigasi berbasis role (`employee.role`):
  - Semua role: `Beranda` (`/dashboard`)
  - Role `hr_ga` & `admin`: `Karyawan` (`/hr/employees`)
  - Role `admin`: `Pengaturan` (`/admin/settings`)
  - *(Item modul fase berikutnya seperti `Aset` dapat ditampilkan sebagai info "Segera hadir di Fase 1C" pada kartu dashboard, sehingga tidak ada link mati / 404 di menu utama).*
- **Desktop (`>= lg`):** Sidebar kiri tetap `w-60` (`240px`) dengan identitas SERAK, daftar menu aktif (`#F0FDFA` + `#0F766E` + ikon `weight="fill"`), blok identitas karyawan (`fullName`, `nik` dalam `font-mono`, badge role), dan `logoutSlot`.
- **Mobile (`< lg`):**
  - Topbar tinggi `56px` menampilkan logo/judul ringkas, indikator lonceng notifikasi dengan `<span className="sr-only" role="status" aria-atomic="true">{unreadCount} notifikasi belum dibaca</span>`, NIK singkat, dan `logoutSlot`.
  - Bottom Navigation Bar tetap di bawah (`fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]`) dengan tinggi target tiap tab ≥ `56px`, dan area `<main className="pb-24 lg:pb-8">`.

- [ ] **Step 2: Implement `(portal)/layout.tsx`, `(portal)/dashboard/page.tsx`, and root `src/app/page.tsx`**

- `src/app/(portal)/layout.tsx`:
  - Panggil `requireActiveEmployee()`:
    - Tangkap `AuthError` (`401`/`403`) → `redirect('/login')`.
    - Tangkap `ForbiddenError` dengan `code === 'PASSWORD_CHANGE_REQUIRED'` → `redirect('/change-password')`.
  - Hitung `unreadNotificationCount` dari tabel `notifications` (`WHERE employee_id = actor.id AND is_read = false`).
  - Render `<PortalShell employee={actor} unreadNotificationCount={count} logoutSlot={<LogoutButton />}>{children}</PortalShell>`.
- `src/app/(portal)/dashboard/page.tsx`:
  - Menampilkan kartu profil kerja aktif (Nama, NIK monospace, Departemen, Atasan langsung, Sisa Cuti Tahunan dari `leave_balances`), pengumuman aktif dari `announcements`, serta tombol akses cepat sesuai role (Ganti Password, Kelola Karyawan untuk HR/Admin, Pengaturan Sistem untuk Admin).
- `src/app/page.tsx`: redirect tipis ke `/dashboard` (yang otomatis diarahkan ke `/login` atau `/change-password` oleh guard server).

- [ ] **Step 3: Verify typecheck, lint, and full test suite**

Run: `npm run typecheck; if ($LASTEXITCODE -eq 0) { npm run lint }; if ($LASTEXITCODE -eq 0) { npm test }`
Expected: PASS dengan exit code 0.

- [ ] **Step 4: Commit**

```bash
git add src/shared/ui/ src/app/page.tsx "src/app/(portal)/"
git commit -m "feat(portal): add mobile-first portal shell, server auth guard layout, and dashboard"
```

---

### Task 5: Form Pengaturan Admin Dinamis (`src/features/settings/`)

**Files:**
- Remove: `src/features/settings/components/.gitkeep`
- Create: `src/features/settings/types.ts`
- Create: `src/features/settings/schemas.ts`
- Create: `src/features/settings/queries.ts`
- Create: `src/features/settings/service.ts`
- Create: `src/features/settings/actions.ts`
- Create: `src/features/settings/components/asset-policy-form.tsx`
- Create: `src/features/settings/components/category-override-manager.tsx`
- Create: `src/features/settings/components/approval-rules-form.tsx`
- Create: `src/features/settings/components/ticket-sla-form.tsx`
- Create: `src/app/(portal)/admin/settings/page.tsx`
- Test: `tests/features/settings.test.ts`

**Interfaces:**
- Consumes: `systemSettings`, `approvalRules`, `assetCategories` dari `@/db/schema`, `requireActiveEmployee({ roles: ['admin'] })` dari `@/shared/lib/rbac`, `logAudit()` dari `@/shared/lib/audit`
- Produces:
  - `src/features/settings/service.ts`:
    - `resolveEffectiveAssetLoanPolicy(globalPolicy: AssetLoanPolicySetting, category?: AssetCategoryPolicyOverride | null): EffectiveAssetLoanPolicy`
    - `updateGlobalAssetLoanPolicy(actor: ActiveEmployeeSession, input: unknown, executor?: DbClient): Promise<AssetLoanPolicySetting>`
    - `upsertAssetCategoryOverride(actor: ActiveEmployeeSession, input: unknown, executor?: DbClient): Promise<AssetCategoryRecord>`
    - `updateApprovalEscalationRules(actor: ActiveEmployeeSession, input: unknown, executor?: DbClient): Promise<ApprovalRuleRecord[]>`
    - `updateTicketSlaSettings(actor: ActiveEmployeeSession, input: unknown, executor?: DbClient): Promise<TicketSlaHoursSetting>`
  - `src/features/settings/queries.ts`: `getAdminSettingsBundle()`

- [ ] **Step 1: Write failing unit tests `tests/features/settings.test.ts`**

Uji seluruh aturan bisnis pengaturan dinamis:
1. `resolveEffectiveAssetLoanPolicy()`:
   - Mengembalikan nilai global default (`defaultDailyFine: 10000`, `maxLoanDays: 7`, `gracePeriodDays: 0`) ketika kategori tidak memiliki override (`null`).
   - Meng-override hanya field kategori yang terisi (mis. kategori "Alat Berat Gudang" mengisi `dailyFineOverride: '25000.00'` dan `maxLoanDaysOverride: 3`, sementara `gracePeriodDaysOverride: null` tetap mengikuti global `gracePeriodDays`).
   - Memaksa `effectiveDailyFine = 0` ketika global `fineEnabled === false`.
2. Validasi Zod (`schemas.ts`):
   - Menolak `defaultDailyFine < 0`, `maxLoanDays < 1` atau `> 90`, `gracePeriodDays < 0`.
   - Menolak `approval_rules` bila `escalateHours <= warningHours` (atau `escalateAfterMinutes <= warningAfterMinutes`), menerima default awal (Izin 2/4 jam, Lembur 3/6 jam, Koreksi Absen 12/24 jam, Cuti 24/48 jam) maupun angka custom baru (mis. Cuti diubah menjadi 12/36 jam).
   - Menolak `ticket_sla_hours` bila nilai `<= 0` atau urutan prioritas tidak konsisten (`urgent > high` atau `high > medium` atau `medium > low`).
3. Service mutasi mencatat `logAudit()` dengan `beforeData` dan `afterData` yang akurat di dalam transaksi.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/features/settings.test.ts`
Expected: FAIL karena modul `src/features/settings/` belum dibuat.

- [ ] **Step 3: Implement `src/features/settings/*` and `/admin/settings/page.tsx`**

- `schemas.ts`: dukung input jam desimal/bulat ramah Admin di UI untuk aturan eskalasi (konversi ke menit bulat `Math.round(hours * 60)` atau input jam dengan step `0.5` jam minimal `0.25` jam) dan konversi string kosong `""` pada field override kategori menjadi `null` (artinya *"Ikuti Default Global"*).
- `components/*`:
  - `AssetPolicyForm`: toggle `fineEnabled`, input `defaultDailyFine` (`inputMode="numeric"`), `maxLoanDays`, `gracePeriodDays`.
  - `CategoryOverrideManager`: daftar kategori aset (`ResponsiveDataList`) menampilkan badge *"Default Global"* bila override `null` atau nilai override dalam `font-mono`, dilengkapi form tambah/edit kategori & tombol *"Reset ke Default Global"*.
  - `ApprovalRulesForm`: tabel/kartu 4 jenis pengajuan (`Izin`, `Lembur`, `Koreksi Absen`, `Cuti`) dengan input Jam Peringatan ke Lead, Jam Eskalasi Otomatis ke HR, dan toggle aktif.
  - `TicketSlaForm`: input jam target SLA untuk `Darurat (Urgent)`, `Tinggi (High)`, `Normal (Medium)`, `Rendah (Low)`.
- `src/app/(portal)/admin/settings/page.tsx`: panggil `requireActiveEmployee({ roles: ['admin'] })` (selain admin ditolak / diarahkan kembali ke `/dashboard`) dan rakit ke-4 bagian pengaturan.

- [ ] **Step 4: Verify unit tests, typecheck, and lint**

Run: `npm test -- tests/features/settings.test.ts; if ($LASTEXITCODE -eq 0) { npm run typecheck }; if ($LASTEXITCODE -eq 0) { npm run lint }`
Expected: PASS dengan exit code 0.

- [ ] **Step 5: Commit**

```bash
git add -A src/features/settings/ "src/app/(portal)/admin/settings/" tests/features/settings.test.ts
git commit -m "feat(settings): build dynamic admin settings with per-category asset overrides and audit logs"
```

---

### Task 6: Siklus Karyawan, Offboarding Guard, Rehire & Master CSV Import/Export (`src/features/employees/`)

**Files:**
- Remove: `src/features/employees/components/.gitkeep`
- Create: `src/features/employees/types.ts`
- Create: `src/features/employees/schemas.ts`
- Create: `src/features/employees/queries.ts`
- Create: `src/features/employees/service.ts`
- Create: `src/features/employees/actions.ts`
- Create: `src/features/employees/components/employee-directory.tsx`
- Create: `src/features/employees/components/employee-form-modal.tsx`
- Create: `src/features/employees/components/reset-password-modal.tsx`
- Create: `src/features/employees/components/employee-detail-view.tsx`
- Create: `src/features/employees/components/offboarding-modal.tsx`
- Create: `src/features/employees/components/rehire-modal.tsx`
- Create: `src/features/employees/components/master-csv-panel.tsx`
- Create: `src/app/(portal)/hr/employees/page.tsx`
- Create: `src/app/(portal)/hr/employees/[id]/page.tsx`
- Create: `src/app/api/exports/master/route.ts`
- Test: `tests/features/employees.test.ts`

**Interfaces:**
- Consumes: `departments`, `employees`, `employmentHistories`, `leaveBalances`, `assetLoans`, `requests`, `approverDelegations`, `tickets`, `user`, `account` dari `@/db/schema`, `requireActiveEmployee()`, `revokeEmployeeSessions()` dari `@/shared/lib/rbac`, `hashPassword()`, `validatePasswordPolicy()` dari `@/shared/lib/password`, `toInternalAuthEmail()` dari `@/shared/lib/auth`, `parseCsvRecords()`, `serializeCsv()` dari `@/shared/lib/csv`, `logAudit()` dari `@/shared/lib/audit`
- Produces:
  - `src/features/employees/queries.ts`:
    - `listEmployees(filters: EmployeeFilterInput)`
    - `getEmployeeDetailWithHistory(employeeId: string)` (profil + `employment_histories` + ringkasan track record aset/pengajuan/tiket + *offboarding blockers* terkini)
    - `listActiveDepartments()` & `listActiveApproverCandidates(excludeEmployeeId?: string)`
  - `src/features/employees/service.ts`:
    - `createEmployee(actor, input)`
    - `updateEmployee(actor, employeeId, input)`
    - `resetEmployeePassword(actor, employeeId, newTempPassword)`
    - `evaluateOffboardingGuard(summary: OffboardingWorkloadSummary, decision: OffboardingDecisionInput)`
    - `changeEmployeeLifecycleStatus(actor, employeeId, input)` (`frozen` / `resigned` / `terminated`)
    - `reactivateOrRehireEmployee(actor, employeeId, input)` (*unfreeze* pada periode sama atau *rehire* dengan `periodNo + 1` & reset saldo cuti)
    - `previewMasterCsvImport(kind: 'departments' | 'employees', csvText: string)`
    - `commitMasterCsvImport(actor, kind: 'departments' | 'employees', csvText: string)`
    - `exportMasterCsv(actor, kind: 'departments' | 'employees', filters?: EmployeeExportFilter)`

- [ ] **Step 1: Write failing unit tests `tests/features/employees.test.ts`**

Uji aturan kritis siklus karyawan & CSV:
1. **Privilege & Self-Lockout Guard:**
   - Menolak `actor.id === target.id` saat *freeze/offboard*.
   - Menolak `hr_ga` membuat akun `'admin'`, mengangkat role menjadi `'admin'`, atau memodifikasi/mereset password akun ber-role `'admin'`.
2. **Offboarding Guard (`evaluateOffboardingGuard`):**
   - Menolak status `resigned` / `terminated` bila karyawan masih memiliki `activeAssetLoansCount > 0` (`dipinjam` / `terlambat`).
   - Menolak `frozen` / `resigned` / `terminated` bila karyawan masih memiliki antrean approval (`pendingLeadApprovalsCount > 0`), bawahan aktif (`directSubordinatesCount > 0`), atau tiket terbuka (`assignedOpenTicketsCount > 0`) **tanpa** `reassignToEmployeeId` yang valid (atau bila `reassignToEmployeeId === target.id`).
   - Mewajibkan keputusan eksplisit (`autoCancelPendingRequests: true`) bila pemohon memiliki pengajuan aktif belum selesai.
3. **Reset Password & Freeze/Offboard:**
   - Mengaktifkan `mustChangePassword = true`, memanggil `revokeSessions(target.authUserId)`, tidak menghapus data historis apa pun (*zero hard-delete*), menutup periode kerja aktif di `employment_histories` saat `resigned`/`terminated`, dan memanggil `logAudit()`.
4. **Rehire vs Unfreeze:**
   - *Unfreeze* (`frozen` → `active`) mempertahankan periode kerja aktif tanpa membuat `periodNo` baru.
   - *Rehire* (`resigned`/`terminated` → `active`) menolak bila status sebelumnya `rehireEligible === 'not_eligible'` kecuali `overrideNotEligibleNote` diisi HR/Admin, menambah periode baru `periodNo = lastPeriodNo + 1` di `employment_histories` tanpa menduplikasi baris `employees`, mengeset `mustChangePassword = true`, dan mencatat `logAudit('EMPLOYEE_REHIRE')`.
5. **CSV Master Preview, Import & Audited Export:**
   - `previewMasterCsvImport('employees', csv)` memvalidasi setiap baris dengan Zod dan mengembalikan daftar baris valid + daftar error spesifik per `lineNumber` (mis. NIK kosong, kode departemen tidak dikenal, format tanggal `YYYY-MM-DD` salah, role ilegal).
   - `exportMasterCsv()` menghasilkan CSV terproteksi formula injection **dan** selalu menulis baris `logAudit('CSV_EXPORT_EMPLOYEES' | 'CSV_EXPORT_DEPARTMENTS')` lengkap dengan filter & `rowCount`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/features/employees.test.ts`
Expected: FAIL karena modul `src/features/employees/` belum dibuat.

- [ ] **Step 3: Implement `src/features/employees/*`, `/hr/employees` pages, and `/api/exports/master/route.ts`**

- Pastikan seluruh komponen UI memakai primitif `src/shared/ui/` (`ResponsiveDataList`, `StatusBadge`, `Modal`, `FormField`, `ErrorSummary`, `EmptyState`), ramah layar HP `360px+` maupun desktop HR.
- Di `EmployeeDetailView` (`/hr/employees/[id]`): tampilkan identitas lengkap, badge `status` & `rehireEligible`, kartu **Ringkasan Track Record** (pinjaman aset aktif & selesai, total keterlambatan & denda historis, total pengajuan HR, total tiket), tabel/kartu **Riwayat Periode Kerja (`employment_histories`)**, serta tombol aksi kontekstual (*Edit*, *Reset Password*, *Bekukan / Offboard* bila `active`, atau *Aktifkan Kembali / Rehire* bila non-aktif — tanpa tombol Hapus!).
- Di `MasterCsvPanel`: sediakan tombol unduh template CSV (`departments` & `employees`), tombol Export CSV aktif (mengarah ke `/api/exports/master?kind=employees...`), serta alur Import 2 langkah (**1. Cek & Preview CSV** → tampilkan ringkasan baris valid & tabel error per baris → **2. Eksekusi Import** hanya jika 0 error).
- Di `src/app/api/exports/master/route.ts`: `export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';`, panggil `requireActiveEmployee({ roles: ['hr_ga', 'admin'], headers: request.headers })`, jalankan `exportMasterCsv()`, dan kembalikan `Response` `text/csv; charset=utf-8` dengan `Content-Disposition: attachment`.

- [ ] **Step 4: Run complete Phase 1B verification suite (Tests + Typecheck + Lint + Build + Neon DB Check)**

Run: `npm run typecheck; if ($LASTEXITCODE -eq 0) { npm run lint }; if ($LASTEXITCODE -eq 0) { npm test }; if ($LASTEXITCODE -eq 0) { npm run build }; if ($LASTEXITCODE -eq 0) { npm run db:migrate }`
Expected:
- `npm run typecheck`: **PASS** (0 error)
- `npm run lint`: **PASS** (0 error)
- `npm test`: **PASS** (seluruh unit test Fase 1A + Fase 1B hijau)
- `npm run build`: **PASS** (seluruh route `/login`, `/change-password`, `/dashboard`, `/admin/settings`, `/hr/employees`, `/hr/employees/[id]`, `/api/auth/[...all]`, `/api/exports/master` terkompilasi bersih)
- `npm run db:migrate`: **PASS** (skema Neon sinkron termasuk migrasi `0002`)

- [ ] **Step 5: Commit**

```bash
git add -A src/features/employees/ "src/app/(portal)/hr/employees/" src/app/api/exports/ tests/features/employees.test.ts
git commit -m "feat(employees): implement lifecycle management, offboarding guard, rehire, and audited master CSV sync"
```
