# Design System — SERAK (Sistem E-Report All Karyawan)

> Ringkasan sistem desain berbasis `ui-ux-pro-max` sebagai acuan seluruh komponen UI SERAK. Dibuat **mobile-first (360px+)**, berkontras tinggi, bebas jargon teknis, dan menghindari tampilan template SaaS generik.

## 1. Prinsip Desain & Konteks Pengguna
- **Pengguna Utama:** Karyawan lapangan/gudang dan staf non-IT (mayoritas memakai HP Android layar 360–412px di pencahayaan gudang/outdoor) serta Lead, HR/GA, dan Admin IT (mobile & desktop 1024–1440px).
- **Target Interaksi:** Pengajuan umum (pinjam aset, cuti, izin, lembur, tiket) selesai dalam **< 60 detik** dari HP.
- **Bahasa Antarmuka:** Bahasa Indonesia sehari-hari yang lugas — gunakan istilah operasional ("Pinjam Aset", "Menunggu Atasan", "Terlambat 2 hari") alih-alih jargon teknis/ERP.
- **Anti-Template Rules:**
  - Tidak memakai palet biru-ungu gradasi generik.
  - Tidak memakai emoji sebagai ikon struktural/navigasi.
  - Tidak menumpuk bayangan berat (*heavy drop-shadow*) atau animasi dekoratif yang memperlambat HP kelas menengah.

## 2. Arah Visual & Palet Warna (Light-First, Kontras Tinggi)
Gaya: **Minimalism & Swiss Utilitarian** — fokus pada keterbacaan data, batas kartu tegas, dan pemisahan status yang langsung terbaca sekilas.

### Token Warna Inti (Tailwind CSS v4 `@theme` / CSS Variables)
| Peran | Hex | CSS Variable | Penggunaan |
| :--- | :--- | :--- | :--- |
| **Primary** | `#0F766E` | `--color-primary` | Aksi utama, navigasi aktif, tautan utama (Deep Operational Teal) |
| **Primary Hover** | `#115E59` | `--color-primary-hover` | State hover/active tombol utama |
| **Primary Tint** | `#F0FDFA` | `--color-primary-soft` | Highlight kartu aktif, latar icon container |
| **On Primary** | `#FFFFFF` | `--color-on-primary` | Teks/ikon di atas tombol primary (kontras > 5.4:1) |
| **Accent / Urgent CTA** | `#EA580C` | `--color-accent` | Aksi cepat penting & penanda eskalasi (Industrial Action Orange) |
| **On Accent** | `#FFFFFF` | `--color-on-accent` | Teks di atas tombol accent |
| **Background (Canvas)** | `#F8FAFC` | `--color-background` | Latar halaman utama (Slate 50) |
| **Surface (Card)** | `#FFFFFF` | `--color-surface` | Permukaan kartu, form, modal, bottom bar |
| **Muted Surface** | `#F1F5F9` | `--color-muted` | Latar tabel header, input read-only, chip netral |
| **Foreground (Text)** | `#0F172A` | `--color-foreground` | Teks utama (kontras > 15:1) |
| **Muted Text** | `#475569` | `--color-muted-foreground` | Label bantu, metadata waktu (kontras > 7:1) |
| **Border** | `#E2E8F0` | `--color-border` | Garis pemisah halus & border kartu |
| **Border Strong** | `#CBD5E1` | `--color-border-strong` | Border input form agar jelas di layar HP terang |

### Token Status Semantik (Wajib Warna + Ikon + Label Teks)
Warna **tidak pernah** menjadi satu-satunya penanda status. Setiap badge status wajib memuat ikon kecil + label teks singkat (`whitespace-nowrap`).

| Status Operasional | Teks | Latar | Border |
| :--- | :--- | :--- | :--- |
| **Sukses** (`tersedia`, `approved`, `dikembalikan`, `active`, `resolved`) | `#15803D` | `#DCFCE7` | `#86EFAC` |
| **Peringatan** (`waiting_lead`, `pending_hr`, `hampir_lewat_batas`, `waiting`) | `#B45309` | `#FEF3C7` | `#FCD34D` |
| **Bahaya / Urgent** (`terlambat`, `rejected`, `rusak`, `urgent`, `overdue`) | `#B91C1C` | `#FEE2E2` | `#FCA5A5` |
| **Info / Proses** (`dipinjam`, `in_progress`, `escalated_from_lead`) | `#0369A1` | `#E0F2FE` | `#7DD3FC` |
| **Netral / Arsip** (`draft`, `dibatalkan`, `cancelled`, `frozen`, `resigned`, `terminated`, `closed`) | `#475569` | `#F1F5F9` | `#CBD5E1` |

## 3. Tipografi & Ikonografi
- **Heading Font:** `Lexend` (weight `600`, `700`) — dirancang khusus untuk keterbacaan tinggi di layar kecil.
- **Body Font:** `Source Sans 3` (weight `400`, `500`, `600`) — bersih dan nyaman dibaca pada paragraf, label form, dan catatan HR.
- **Monospace / Data Tabular:** `JetBrains Mono` (`font-variant-numeric: tabular-nums`) — khusus untuk **NIK**, **kode aset**, **nomor dokumen** (`PINJ/2026/0001`, `REQ/2026/0001`, `TKT/2026/0001`), durasi, dan **nominal denda** (`Rp 10.000`).
- **Distribusi Font (Self-Hosted):** Font di-bundle lokal melalui `@fontsource-variable/lexend`, `@fontsource-variable/source-sans-3`, dan `@fontsource-variable/jetbrains-mono` agar build offline selalu stabil tanpa fetch eksternal dan pemuatan di HP gudang/lapangan tetap cepat.
- **Skala Minimum Mobile:**
  - Body & input form: **16px** (`text-base`) untuk mencegah *auto-zoom* pada browser mobile dan menjaga keterbacaan.
  - Label/metadata sekunder: minimal **13–14px** (`text-sm`), hindari teks penting di bawah 12px.
- **Ikonografi:**
  - Library utama: **`@phosphor-icons/react`** (konsisten `weight="regular"`, ukuran token `16px` / `20px` / `24px`; `weight="fill"` hanya untuk item navigasi aktif).
  - Aksesibilitas ikon: ikon dekoratif di sebelah teks wajib `aria-hidden="true"`; tombol ikon saja wajib memiliki `aria-label` jelas.

## 4. Layout Mobile-First (360px+) & Responsivitas
- **Breakpoints:**
  - `360px–767px` (Mobile — prioritas utama): Layout 1 kolom, padding horizontal `16px` (`px-4`), jarak antar blok `16px–24px` (ritme 4/8px).
  - `768px–1023px` (Tablet): Grid 2 kolom untuk ringkasan metrik dan kartu daftar.
  - `1024px–1440px` (Desktop HR/Admin): Sidebar kiri ringkas (`240px`), konten utama maksimum `1280px` agar baris tabel dan teks tetap nyaman dibaca.
- **Navigasi Mobile:**
  - **Bottom Navigation Bar** tetap di bawah dengan maksimal **4–5 menu utama** sesuai role (mis. `Beranda`, `Aset`, `Pengajuan`/`Approval`, `Notifikasi`/`Profil`), menghormati `env(safe-area-inset-bottom)`.
  - Konten halaman wajib diberi `pb-24` pada mobile agar elemen paling bawah tidak tertutup bottom bar.
- **Tabel vs Kartu:**
  - Di layar mobile (`< md`), daftar transaksi (pinjaman aset, karyawan, audit log) dirender sebagai **stacked cards** (maks. 4 info utama per kartu + 1 aksi utama) — tidak memaksa scroll horizontal untuk baca harian.
  - Di desktop (`>= md`), dirender sebagai tabel terstruktur dengan wrapper `overflow-x-auto` dan kolom nominal/tanggal `tabular-nums`.

## 5. Ergonomi Form, Interaksi & Aksesibilitas
- **Target Sentuh:** Semua tombol, input, item menu, dan baris klik di mobile wajib minimal **`48px`** (`min-h-12`) dengan jarak antar target sentuh minimal **`8px`** (`gap-2`) dan `touch-action: manipulation`.
- **Form Ramah Staf Non-IT:**
  - Form 1 kolom vertikal dengan label jelas di atas input (tidak mengandalkan placeholder sebagai label).
  - Validasi *inline* di bawah field (`aria-describedby`) + **Focusable Error Summary** (`role="alert"`, `tabIndex={-1}`) di atas form saat submit gagal agar langsung terlihat tanpa mencari-cari.
  - Tombol submit menampilkan state loading eksplisit ("Menyimpan...") dan dinonaktifkan saat memproses untuk mencegah klik ganda.
- **Notifikasi & Live Count:** Badge lonceng notifikasi menggunakan satu status aksesibel (`role="status" aria-atomic="true"`, mis. `"3 notifikasi belum dibaca"`), bukan mengumumkan angka mentah.
- **Gerakan & Transisi:** Transisi halus `150ms–200ms` (warna/opasitas saja, tanpa pergeseran layout). Wajib menghormati `prefers-reduced-motion: reduce`.
- **Dokumen Cetak (`PINJ/YYYY/XXXX`):** Layout Bukti Peminjaman Aset mendukung `@media print` / PDF A4 kontras tinggi (hitam-putih aman cetak), kop dokumen, tabel aset, ketentuan denda dari snapshot/pengaturan aktif, dan blok tanda tangan Peminjam & GA/HR.

## 6. Pemetaan ke Struktur Folder (Feature-Based)
- **`src/shared/ui/`**: Hanya primitif lintas fitur tanpa logika bisnis (`Button`, `Input`, `Select`, `Card`, `StatusBadge`, `FormField`, `ErrorSummary`, `EmptyState`, `AppShell`, `BottomNav`, `Sidebar`).
- **`src/features/<nama-fitur>/components/`**: Seluruh UI spesifik fitur (form login, katalog & kartu pinjaman aset, form pengaturan admin, tabel offboarding karyawan, dll.).
- **`src/app/`**: Hanya routing, `layout.tsx`, `globals.css`, dan pemanggilan tipis ke komponen dari `src/features/*`.
