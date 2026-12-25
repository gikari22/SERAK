# Design System — SERAK (Sistem E-Report All Karyawan)

> Sistem desain resmi **SERAK** yang disusun menggunakan panduan `ui-ux-pro-max`, mengacu pada [prd_serak.md](./prd_serak.md) dan [trd_serak.md](./trd_serak.md). Dirancang **clean, light-mode, berkontras tinggi**, dan **mobile-first (360px+)** agar staf lapangan/gudang maupun tim Lead, HR/GA, dan Admin IT dapat bekerja cepat tanpa hambatan visual.

---

## 1. Filosofi Visual & Konteks Lapangan

1. **Outdoor & Warehouse Legibility (Light Mode Kontras Tinggi):**
   - Staf gudang dan operasional sering membuka portal dari layar HP Android kelas menengah di area terang atau luar ruangan.
   - Seluruh permukaan menggunakan **Light Mode kontras tinggi** dengan garis batas (*border*) tegas `1px` — tidak mengandalkan bayangan tipis (*soft shadow*) atau teks abu-abu pucat yang hilang di bawah cahaya terang.
2. **< 60 Detik Tanpa Jargon:**
   - Form dibuat satu kolom lurus, label berbahasa Indonesia operasional sehari-hari (*"Pinjam Aset"*, *"Menunggu Atasan"*, *"Tembus ke HR"*, *"Lewat SLA"*), bukan istilah teknis database/ERP.
3. **Anti-Template Rules:**
   - Dilarang memakai gradasi ungu-biru template SaaS generik atau efek *glassmorphism* kabur.
   - Dilarang memakai emoji (📦, ✅, ⚠️) sebagai ikon navigasi, tombol, atau indikator status — wajib ikon vektor SVG yang konsisten.
   - Warna tidak pernah berdiri sendiri sebagai penanda status; selalu dipadukan dengan **ikon + label teks eksplisit**.

---

## 2. Palet Warna & Semantic Tokens

Gaya visual: **Architectural Utilitarian — "Dr. Doom Green"**. Tetap **light mode kontras tinggi** untuk lapangan: kanvas abu kehijauan `#F3F5F4`, kartu putih bergaris tegas `#CFD8D4`, aksen utama **Imperial Emerald `#0E3B2C`**, dan **Muted Brass `#B45309`** khusus untuk highlight/peringatan. Aksen oranye generik `#EA580C` **dihapus total**.

### 2.1 Token Warna Inti (Brand & Neutral Surfaces)

| Token CSS (`@theme`) | Hex | Kontras / Pasangan | Kegunaan Utama |
| :--- | :--- | :--- | :--- |
| `--color-background` | `#F3F5F4` | Teks `#1C2522` (14:1) | Kanvas aplikasi (`(portal)` & panel form `(auth)`) |
| `--color-surface` | `#FFFFFF` | Teks `#1C2522` (16:1) | Kartu, tabel, modal, topbar, bottom nav |
| `--color-surface-muted` | `#E8EDEB` | Teks `#35413D` | Header tabel, kotak read-only |
| `--color-foreground` / gunmetal | `#1C2522` | di atas `#FFFFFF` | Teks utama |
| `--color-foreground-muted` | `#46544F` | di atas `#FFFFFF` (8:1) | Label sekunder, metadata |
| `--color-border` / steel | `#CFD8D4` | `1px solid` | Border kartu, pemisah baris tabel |
| `--color-border-strong` | `#7F918B` | `1px solid` (≥ 3:1 non-text) | Border input & tombol sekunder |
| `--color-primary` | `#0E3B2C` | Teks `#FFFFFF` (12:1) | Tombol utama, sidebar, panel brand auth |
| `--color-primary-hover` | `#09291E` | Teks `#FFFFFF` | Hover tombol primary |
| `--color-primary-active` | `#195943` | Teks `#FFFFFF` (8:1) | Active/pressed, mid-tone |
| `--color-primary-soft` | `#EAF3EE` | Teks `#09291E` | Tint subtle: hover baris, latar terpilih |
| `--color-accent` (brass) | `#B45309` | Teks `#FFFFFF` (5.0:1) / bg `#FBF3E6` | Highlight, peringatan, dot notifikasi |
| `--color-danger` | `#DC2626` | Teks `#FFFFFF` (4.8:1) | Aksi destruktif |
| `--color-ring` | `#0E3B2C` | Outline `2px` + offset `2px` | Fokus keyboard |

Skala utilitas Tailwind `teal-*`, `orange-*`, dan `slate-*` dipetakan ulang di `globals.css` ke hijau Dr. Doom, brass, dan gunmetal/steel, sehingga seluruh komponen otomatis mengikuti palet tanpa warna biru-abu bawaan.
### 2.2 Token Status Semantik per Domain Bisnis

Setiap badge status wajib memakai kombinasi **Latar + Border `1px` + Teks Kontras Tinggi (≥ 4.5:1) + Ikon SVG**.

#### A. Status Pengajuan HR & Approval 2 Lapis (`requests`)
| Status Sistem | Label UI | Teks | Latar | Border | Makna Visual |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `draft` | **Draf** | `#334155` | `#F1F5F9` | `#CBD5E1` | Belum dikirim pemohon |
| `waiting_lead` | **Menunggu Atasan** | `#B45309` | `#FEF3C7` | `#F59E0B` | Antrean tahap 1 di Lead/SPV |
| `pending_hr` | **Menunggu HR** | `#0369A1` | `#E0F2FE` | `#38BDF8` | Disetujui Lead, antrean final HR |
| `approved` | **Disetujui** | `#15803D` | `#DCFCE7` | `#4ADE80` | Selesai disetujui final |
| `rejected` | **Ditolak** | `#B91C1C` | `#FEE2E2` | `#F87171` | Ditolak Lead/HR (wajib alasan) |
| `cancelled` | **Dibatalkan** | `#475569` | `#F1F5F9` | `#CBD5E1` | Dibatalkan pemohon / offboarding |

#### B. Status Peringatan & Eskalasi Otomatis (Lead → HR)
| Kondisi Eskalasi | Label UI | Teks | Latar | Border | Makna Visual |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NOW() >= lead_warning_at` | **Hampir Lewat Batas** | `#92400E` | `#FDE68A` | `#D97706` | Peringatan aktif agar Lead segera merespons |
| `escalated_from_lead = true` | **Eskalasi ke HR** | `#9A3412` | `#FFEDD5` | `#FB923C` | Melewati batas waktu Lead, otomatis tembus ke HR |

#### C. Status Aset & Peminjaman (`assets` & `asset_loans`)
| Status Sistem | Label UI | Teks | Latar | Border | Catatan Tampilan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `tersedia` | **Tersedia** | `#15803D` | `#DCFCE7` | `#4ADE80` | Dapat diajukan pinjam |
| `dipinjam` | **Dipinjam** | `#0369A1` | `#E0F2FE` | `#38BDF8` | Sedang dibawa peminjam, belum jatuh tempo |
| `terlambat` | **Terlambat** | `#B91C1C` | `#FEE2E2` | `#EF4444` | Wajib tampilkan `+N hari` & denda berjalan (`tabular-nums`) |
| `rusak` | **Aset Rusak** | `#9F1239` | `#FFE4E6` | `#FB7185` | Tidak bisa dipinjam; warna rose gelap terpisah dari terlambat |
| `dikembalikan` | **Dikembalikan** | `#0F766E` | `#CCFBF1` | `#2DD4BF` | Transaksi selesai & terkunci (snapshot denda final) |
| `dibatalkan` | **Dibatalkan** | `#475569` | `#F1F5F9` | `#CBD5E1` | Draf kalah cepat (*auto-cancel* anti double-borrow) |

#### D. Prioritas, Status & SLA Tiket Antar Divisi (`tickets`)
| Indikator | Label UI | Teks | Latar | Border |
| :--- | :--- | :--- | :--- | :--- |
| Prioritas `low` | **Rendah** | `#475569` | `#F1F5F9` | `#CBD5E1` |
| Prioritas `medium` | **Normal** | `#0369A1` | `#E0F2FE` | `#7DD3FC` |
| Prioritas `high` | **Tinggi** | `#9A3412` | `#FFEDD5` | `#FB923C` |
| Prioritas `urgent` | **Darurat** | `#991B1B` | `#FEE2E2` | `#EF4444` |
| SLA Aman | **Dalam SLA** | `#15803D` | `#DCFCE7` | `#86EFAC` |
| SLA Kritis (< 25% sisa waktu) | **Segera Jatuh Tempo** | `#92400E` | `#FEF3C7` | `#F59E0B` |
| SLA Terlewati (`NOW() > sla_due_at`) | **Lewat SLA** | `#FFFFFF` | `#B91C1C` | `#991B1B` |

#### E. Siklus Hidup Akun Karyawan (`employees.status`)
| Status | Label UI | Teks | Latar | Border |
| :--- | :--- | :--- | :--- | :--- |
| `active` | **Aktif** | `#15803D` | `#DCFCE7` | `#86EFAC` |
| `frozen` | **Dibekukan** | `#1E40AF` | `#DBEAFE` | `#93C5FD` |
| `resigned` | **Resign** | `#475569` | `#F1F5F9` | `#CBD5E1` |
| `terminated` | **Diberhentikan** | `#991B1B` | `#FEE2E2` | `#FCA5A5` |

---

## 3. Tipografi & Ikonografi

### 3.1 Pasangan Font (Self-Hosted Offline-Safe)
Seluruh font di-bundle lokal melalui paket `@fontsource-variable/*` (tanpa request eksternal ke Google Fonts saat build maupun runtime):
- **Heading (`--font-heading`):** `Lexend Variable` — bukaan huruf lebar, sangat mudah dipindai oleh staf non-IT di layar kecil.
- **Body & Form (`--font-sans`):** `Source Sans 3 Variable` — netral, jernih untuk label panjang, deskripsi tiket, dan catatan HR.
- **Kode & Angka Tabular (`--font-mono`):** `JetBrains Mono Variable` (`font-variant-numeric: tabular-nums`) — wajib untuk **NIK**, **kode aset ERP**, **nomor dokumen** (`PINJ/2026/0001`, `REQ/2026/0001`, `TKT/2026/0001`), **referensi ERP** (`erp_ref_number`), hitungan jam/hari, dan **nominal rupiah** (`Rp 10.000`).

### 3.2 Skala Tipografi
| Level | Ukuran (`rem` / `px`) | Line Height | Weight | Penggunaan |
| :--- | :--- | :--- | :--- | :--- |
| **Page Title** | `1.375rem` (`22px`) mobile / `1.5rem` (`24px`) desktop | `1.3` | `700` (Lexend) | Judul utama halaman |
| **Section Title** | `1.125rem` (`18px`) | `1.35` | `600` (Lexend) | Judul seksi / grup kartu / dialog |
| **Card Title** | `1rem` (`16px`) | `1.4` | `600` (Source Sans 3) | Nama aset, judul tiket, nama karyawan di kartu |
| **Body & Input** | `1rem` (`16px`) | `1.5` | `400` / `500` | Teks isi & **seluruh nilai `<input>`/`<select>`/`<textarea>`** (wajib ≥ 16px agar browser mobile tidak auto-zoom) |
| **Secondary / Label** | `0.875rem` (`14px`) | `1.45` | `500` / `600` | Label form, header tabel, metadata kartu |
| **Caption / Badge** | `0.75rem` (`12px`) – `0.8125rem` (`13px`) | `1.3` | `600` | Isi `StatusBadge`, label tab bottom nav |
| **Mono Data** | `0.8125rem` (`13px`) – `0.875rem` (`14px`) | `1.4` | `500` (JetBrains Mono) | Nomor dokumen, NIK, kode aset, nominal denda |

### 3.3 Ikonografi
- **Library:** `@phosphor-icons/react`.
- **Ukuran Token:** `16px` (dalam badge/meta), `20px` (dalam tombol/input/sidebar), `24px` (bottom navigation & header aksi), `36px` (empty state).
- **Gaya:** Konsisten `weight="regular"` untuk seluruh kontrol; `weight="fill"` hanya digunakan untuk menandai tab navigasi yang sedang aktif.
- **Aturan Aksesibilitas:** Ikon di samping teks terlihat wajib `aria-hidden="true"`. Tombol khusus ikon (mis. lonceng notifikasi) wajib memiliki `aria-label` deskriptif dan status jumlah utuh (`role="status" aria-atomic="true"`, contoh: `"3 notifikasi belum dibaca"`).

---

## 4. Spacing, Radius, Border & Touch Target

### 4.1 Sistem Spacing (Ritme 4px / 8px)
- **Skala dasar:** `4px` (`p-1`), `8px` (`p-2`), `12px` (`p-3`), `16px` (`p-4`), `24px` (`p-6`), `32px` (`p-8`).
- **Padding Halaman (Gutter):**
  - Mobile (`360px–767px`): `16px` horizontal (`px-4`), `16px` vertikal (`py-4`), ditambah ruang bawah `pb-24` agar daftar paling bawah tidak pernah tertutup *bottom navigation*.
  - Tablet (`768px–1023px`): `24px` (`px-6 py-6`).
  - Desktop (`1024px+`): `32px` (`px-8 py-6`) dengan lebar kontainer maksimum `1280px` (`max-w-7xl`).
- **Padding Internal Kartu:** `16px` (`p-4`) di mobile, `20px–24px` (`p-5` / `p-6`) di desktop.

### 4.2 Border Radius & Elevasi (Arsitektural)
- `--radius-sm`: `4px` — `StatusBadge`, chip, logo mark.
- `--radius-md`: `6px` (`rounded-md`) — `Button`, tombol logout.
- `--radius-lg`: `8px` (`rounded-lg`) — `Input`, `Select`, `Card`, tabel, modal, `ErrorSummary`.
- `--radius-xl`/`2xl`/`3xl` dibatasi ke `8px`: tidak ada sudut lebih bulat; hindari *pill soup*.
- **Elevasi:** kartu = `border border-slate-200 bg-white` tanpa bayangan. `shadow-sm` hanya untuk modal. Tidak ada `shadow-md`/`shadow-lg`.

### 4.2.1 Hierarki Tipografi Data
- Header tabel & label metadata: `11px`, `font-semibold`, `uppercase`, `tracking-wider` (utilitas `.label-micro`).
- NIK, kode aset, nomor dokumen, nominal: `JetBrains Mono` + `tabular-nums`.
- Kartu mobile memakai aksen **border kiri `3px`** sesuai status agar mudah dipindai.
### 4.3 Touch Target Minimal 44px
- **Ukuran Minimal:** Seluruh elemen interaktif (tombol, tab bottom nav, baris pilihan aset, tombol aksi cepat Approve/Reject, ikon lonceng, checkbox/radio wrapper) wajib memiliki area sentuh **minimal `44×44px`** (`min-h-11 min-w-11`), dengan tinggi standar tombol utama & input di mobile **`48px`** (`min-h-12`).
- **Jarak Aman Antar Tombol:** Minimal **`8px`** (`gap-2`) antar dua elemen sentuh bersebelahan (mis. tombol *Setujui* dan *Tolak*) untuk mencegah salah tekan.
- **Respons Sentuh:** Terapkan `touch-action: manipulation` dan feedback tekan instan (`active:scale-[0.99]` atau perubahan warna latar `120ms` tanpa menggeser layout sekitar).

---

## 5. Arsitektur Layout: Mobile-First (360px+) ke Desktop

### 5.1 Shell Navigasi (`src/app/(portal)/`)
- **Mobile (`360px–1023px`):**
  - **Top App Bar (`56px`):** wordmark SERAK + NIK mono, lonceng notifikasi, tombol keluar.
  - **Bottom Navigation (`64px` + safe-area):** 4–5 item; item aktif ditandai **garis `3px` hijau Dr. Doom di tepi atas tab** + ikon `fill`. Touch target ≥ 48px.
- **Desktop (`1024px+`):**
  - **Sidebar `240px`** berlatar **Dr. Doom Green `#0E3B2C`**, teks terang, grup berlabel mikro kapital (`OPERASIONAL`, `HR & ADMIN`), indikator aktif **garis vertikal `3px` di tepi kiri**. Footer: nama + NIK monospace.
  - **Topbar (`64px`)** putih, border bawah `1px`, judul halaman tegas, lonceng, dan tombol Keluar.
- **Dashboard:** header identitas (NIK mono + departemen), *action bar* tegas, lalu grid asimetris `2fr / 1fr` (ringkasan di kiri, pengumuman di kanan).

### 5.2 Shell Autentikasi (`src/app/(auth)/`)
- **Desktop:** *asymmetric split* — panel kiri **42%** Dr. Doom Green dengan pola grid arsitektural tipis (`.bg-blueprint`), wordmark SERAK, tagline operasional, dan detail sistem di bawah; panel kanan berisi form bersih tanpa kartu melayang.
- **Mobile (`360px+`):** panel kiri menjadi *brand header band* hijau ringkas di atas form.

---
## 6. Pola Komponen Inti

Primitif lintas fitur ditempatkan di `src/shared/ui/`, sedangkan rakitan spesifik domain berada di `src/features/<domain>/components/`.

### 6.1 Card List Mobile (`< md`)
Digunakan untuk menggantikan tabel lebar pada layar HP (daftar aset, riwayat pinjaman, inbox approval, daftar tiket):
- **Baris Atas:** Nomor dokumen / kode aset (`font-mono text-xs text-slate-600`) di kiri + `StatusBadge` (`whitespace-nowrap`) di kanan.
- **Baris Tengah:** Judul utama (`16px semibold`, maks. 2 baris) + 2–3 baris info kunci berlabel jelas (mis. *Jatuh Tempo*, *Divisi Tujuan*, atau *Denda Berjalan*).
- **Baris Bawah (Aksi):** Maksimal 1 tombol utama penuh atau 2 tombol berdampingan (`min-h-11`, `gap-2`), dipisahkan garis tipis `border-t border-slate-100 pt-3`.

### 6.2 Tabel Responsif Desktop (`>= md`)
Digunakan pada layar tablet lanskap & desktop HR/GA/Admin:
- Dibungkus kontainer `overflow-x-auto rounded-lg border border-slate-200 bg-white`.
- Header tabel: `bg-slate-100 text-slate-700 text-xs font-semibold uppercase tracking-wide`.
- Sel kode/nomor memakai `font-mono`, sel angka/rupiah memakai `font-mono tabular-nums text-right`.
- Status eskalasi atau keterlambatan menonjol lewat `StatusBadge` tanpa mewarnai seluruh baris secara berlebihan.

### 6.3 Badge Status (`StatusBadge`)
- Struktur: `<span class="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold whitespace-nowrap">`.
- Tidak pernah memotong teks ke baris kedua (`whitespace-nowrap`); gunakan label baku singkat dari tabel §2.2.

### 6.4 Form Input & Validasi Ramah Lapangan
- **Struktur Wajib per Field (`FormField`):**
  1. `<label htmlFor={id}>` permanen di atas input (`14px font-semibold text-slate-800`), tanda `*` merah dengan `aria-hidden="true"` untuk field wajib (disertai atribut `required`).
  2. Petunjuk singkat opsional (`13px text-slate-600`) tepat di bawah label bila ada aturan khusus (mis. *"Maks. 7 hari pinjam — JPG/PNG/PDF maks. 5 MB"*).
  3. Kontrol input tinggi `48px` (`min-h-12 px-3.5 text-base`), `border-slate-400` (`#94A3B8`), fokus `focus-visible:ring-2 focus-visible:ring-teal-700`, dan atribut keyboard mobile yang sesuai (`inputMode="numeric"` untuk angka/tarif, `autoComplete="username"` untuk NIK/email, `autoComplete="current-password"` / `"new-password"` untuk sandi).
  4. Pesan error spesifik di bawah input (`text-sm font-medium text-red-700` dengan ikon peringatan kecil), terhubung lewat `aria-invalid="true"` dan `aria-describedby="{id}-error"`.
- **Focusable Error Summary (`ErrorSummary`):**
  - Bila form dengan banyak field gagal disubmit, tampilkan kotak ringkasan di puncak form (`role="alert"`, `tabIndex={-1}`, fokus dipindahkan ke sini saat gagal submit) berisi daftar tautan langsung ke masing-masing input yang perlu diperbaiki, sambil tetap mempertahankan pesan error inline di tiap field.
- **Anti Double-Submit:** Tombol submit wajib berubah ke state `disabled` + spinner SVG tipis + teks progres (*"Menyimpan..."* / *"Mengirim..."*) selama Server Action berjalan.

### 6.5 Empty State & Error State
- **Empty State (`EmptyState`):**
  - Kotak terpusat `rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center`.
  - Memuat ikon Phosphor `36px` berwarna `text-slate-400`, judul lugas (*"Belum ada pengajuan aktif"*), penjelasan 1 kalimat, dan tombol CTA langsung bila pengguna berhak membuat data baru.
- **Error State & Akses Ditolak:**
  - Menyampaikan masalah tanpa stack-trace teknis (*"Gagal memuat daftar aset"* atau *"Akun tidak aktif, hubungi HR"*), disertai langkah pemulihan nyata (tombol *"Muat Ulang"* atau *"Kembali ke Beranda"*).

### 6.6 Dokumen Cetak Bukti Peminjaman (`PINJ/YYYY/XXXX`)
- Layout khusus cetak A4 / PDF memakai latar putih murni `#FFFFFF`, teks hitam `#000000`, border tabel hitam/abu tegas `1px` (tetap tajam meski dicetak printer hitam-putih kantor/gudang), nomor dokumen & tarif denda dari snapshot/setting dalam `JetBrains Mono`, serta dua kolom tanda tangan basah (*Peminjam* & *Petugas GA/HR*).
