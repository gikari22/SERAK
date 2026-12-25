# Product Requirements Document (PRD)

## SERAK (Sistem E-Report All Karyawan)

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk** | **SERAK** (*Sistem E-Report All Karyawan*) |
| **Versi Dokumen** | v1.2 |
| **Tanggal** | 25 Desember 2026 |
| **Posisi Produk** | Aplikasi Pendamping ERP (Employee Self-Service & Internal Ops) |
| **Cakupan Modul v1** | Core & Offboarding, Peminjaman Aset, Pengajuan HR (Cuti, Izin, Lembur, Koreksi Absen), Ticketing Antar Divisi, Inbox Approval & Eskalasi, Jembatan Data ERP |
| **Platform Target** | Web App Responsive (**Mobile-First**) |
| **Status** | Draft — Revisi Keamanan & Branding |

## 1. Latar Belakang & Positioning Produk

Tidak semua karyawan perlu memiliki akun ERP (karena biaya lisensi/seat ERP yang mahal, antarmuka ERP yang kompleks untuk kebutuhan harian sederhana, serta rendahnya adopsi pengguna non-admin). Akibatnya, proses operasional ringan seperti peminjaman aset, pengajuan cuti/izin/lembur, dan pelaporan masalah antar divisi sering kembali ke chat WhatsApp, formulir kertas, dan Excel yang tersebar.

**SERAK (Sistem E-Report All Karyawan)** hadir sebagai **lapisan depan (front-office) pendamping ERP** yang ringan, cepat, dan mobile-friendly untuk seluruh karyawan, sementara **ERP tetap menjadi otak belakang (core back-office)** untuk payroll, akuntansi, pembelian, dan master data utama.

### Prinsip Utama (Golden Rules)

1. **Pendamping, bukan pengganti ERP:** Jangan duplikasi logika payroll, jurnal akuntansi, atau depresiasi aset.
2. **Satu Source of Truth:** Master karyawan, divisi, dan kode aset mengacu pada data ERP.
3. **Mobile-first & zero-jargon:** Karyawan lapangan/gudang/staf umum harus bisa mengajukan sesuatu dalam < 1 menit dari HP.
4. **Zero Hard-Delete untuk Data Karyawan:** Karyawan resign/nonaktif tidak dihapus, melainkan dibekukan aksesnya dan disimpan utuh sebagai arsip audit & pertimbangan *rehire*.
5. **Konfigurasi Dinamis oleh Admin:** Parameter bisnis seperti tarif denda aset, batas durasi pinjam, dan jeda eskalasi approval tidak di-*hardcode*, melainkan diatur melalui halaman **Pengaturan Admin**.
6. **Security by Default:** Pembatasan akses, validasi status akun aktif, perlindungan file sensitif, dan jejak audit wajib ditegakkan di backend & database.

## 2. Tujuan, Non-Goals & Metrik Keberhasilan

### Tujuan (Goals)

* Menghemat kebutuhan lisensi/seat ERP untuk karyawan umum.
* Menggantikan pengajuan manual via WhatsApp/kertas menjadi satu portal dengan jejak audit jelas.
* Menyatukan alur persetujuan (*approval*) berjenjang Atasan/Lead → HR lengkap dengan mekanisme peringatan & eskalasi otomatis.
* Menyediakan output rekap bulanan yang siap di-import ke ERP/payroll.
* Menjaga riwayat lengkap karyawan aktif maupun nonaktif (termasuk evaluasi saat melamar kembali).

### Di Luar Cakupan v1 (Non-Goals)

* Payroll, perhitungan pajak (PPh 21), BPJS, dan penerbitan slip gaji.
* Jurnal akuntansi & pembayaran keuangan otomatis.
* Penilaian KPI / appraisal tahunan.
* Notifikasi eksternal (Email, WhatsApp Gateway, Push Notification) — masuk Fase 2.
* Integrasi real-time dua arah ke ERP pada hari pertama (v1 cukup memakai **Import/Export CSV/Excel ERP-ready**, arsitektur disiapkan agar mudah di-upgrade ke API/Webhook).

### Metrik Keberhasilan

* Waktu rata-rata pengajuan karyawan (cuti/izin/lembur/pinjam aset/tiket) < 60 detik.
* 0 kasus *double-borrow* aset (1 aset dipinjam 2 orang bersamaan).
* 0 pengajuan karyawan menggantung tanpa tindak lanjut melewati batas eskalasi.
* 100% akun karyawan resign/nonaktif langsung terblokir aksesnya, dengan 100% riwayat transaksi tetap utuh.
* Pengurangan waktu rekap HR bulanan melalui export CSV/Excel siap pakai.

## 3. Role Pengguna & Matriks Akses (RBAC)

| Role | Hak Akses Utama | Batasan |
| :--- | :--- | :--- |
| **Karyawan** | Buat & pantau pengajuan miliknya (pinjam aset, cuti, izin, lembur, koreksi absen), buat & balas tiket, lihat sisa cuti, notifikasi *in-app*, & profil sendiri. | Hanya bisa melihat & mengelola data miliknya sendiri. |
| **Atasan / Lead / SPV** | Semua akses Karyawan + melihat & Approve/Reject pengajuan tahap 1 untuk anggota divisinya, delegasi approval sementara, memantau kalender cuti tim. | Hanya untuk karyawan di bawah struktur/divisinya. |
| **HR / GA** | Mengelola aset & kategori, konfirmasi pinjam/kembali aset, approval tahap 2 (final) maupun tindak lanjut pengajuan eskalasi dari Lead, mengelola saldo cuti, offboarding/freeze akun, export rekap ERP, & cek riwayat *rehire*. | Tidak mengubah konfigurasi teknis sistem/integrasi. |
| **Admin IT / System** | Akses penuh sistem, sync/import master data dari ERP, manajemen role & user, **form pengaturan sistem** (denda aset, durasi pinjam, jeda peringatan & eskalasi approval, SLA tiket), dan peninjauan audit log sistem. | Tidak dapat mengedit/menghapus `audit_logs` (*append-only*). |

## 4. Siklus Hidup Karyawan, Pembekuan Akses & Kebijakan Retensi/Rehire

Ini merupakan kebijakan inti **SERAK** agar data operasional selalu akurat tanpa kehilangan bukti historis.

### Status Akun Karyawan

| Status | Bisa Login & Akses API? | Muncul di Form/Assignee Baru? | Riwayat Lama Terlihat? | Kegunaan |
| :--- | :---: | :---: | :---: | :--- |
| `active` | Ya | Ya | Ya | Karyawan aktif bekerja |
| `frozen` | **Tidak** | **Tidak** | Ya (HR/Admin) | Skorsing, cuti panjang khusus, atau penonaktifan sementara |
| `resigned` | **Tidak** | **Tidak** | Ya (HR/Admin) | Karyawan mengundurkan diri |
| `terminated` | **Tidak** | **Tidak** | Ya (HR/Admin) | PHK / kontrak tidak diperpanjang |

### Aturan Bisnis Offboarding & Pembekuan Akses

1. **Dilarang Hard-Delete:** Sistem tidak menyediakan tombol hapus permanen untuk data karyawan dan seluruh transaksi historisnya (pinjaman aset, denda, cuti, izin, lembur, koreksi absen, tiket, dan log approval).
2. **Blokir Akses Seketika:** Begitu status diubah menjadi selain `active`, seluruh sesi aktif (*session/JWT refresh token*) langsung dicabut, upaya login ditolak dengan pesan netral ("Akun tidak aktif, hubungi HR"), dan semua query/endpoint API menolak akses (ditegakkan di level backend/RLS).
3. **Offboarding Guard (Peringatan Wajib):** Sebelum HR/Admin menyelesaikan status `resigned`/`terminated`, sistem otomatis menampilkan daftar tanggungan aktif:
   * Aset yang masih berstatus `dipinjam` atau `terlambat` (+ total denda berjalan).
   * Pengajuan `draft`/`submitted` yang belum selesai (ditawarkan auto-cancel).
   * Tiket aktif atau antrean approval milik karyawan tersebut (wajib *reassign* ke pengganti/atasan).
4. **Arsip & Penilaian *Rehire*:** Pada profil karyawan nonaktif, HR/Admin menyimpan dan dapat melihat:
   * Tanggal masuk (`join_date`), tanggal keluar (`exit_date`), tipe keluar, alasan keluar (`exit_reason`), & catatan HR.
   * Flag rekomendasi: `rehire_eligible` (`eligible` / `review` / `not_eligible`).
   * **Ringkasan Track Record Otomatis:** total peminjaman aset, jumlah keterlambatan pengembalian & riwayat denda, total cuti/izin/lembur, serta riwayat tiket.
5. **Alur *Rehire* (Masuk Kembali):** Jika mantan karyawan diterima kembali, HR tidak membuat akun ganda yang memutus riwayat. Sistem mengaktifkan kembali identitas karyawan menggunakan **periode kerja baru (`employment_history`)** dan mereset saldo cuti sesuai kebijakan baru, sementara riwayat periode lama tetap terpisah rapi dan bisa diaudit.

## 5. Kebutuhan Fungsional per Modul

### Modul 1 — Core, Notifikasi In-App & Pengaturan Admin

* **FR-1.1 Autentikasi:** Login dengan NIK atau email kantor + password, paksa ganti password saat login pertama atau setelah reset oleh Admin/HR, pencatatan waktu & riwayat login terakhir.
* **FR-1.2 Dashboard Mobile-First:** Menampilkan ringkasan sisa cuti tahunan, status pengajuan aktif, tiket terbuka, pengumuman terbaru, dan tombol shortcut pengajuan cepat.
* **FR-1.3 Notifikasi In-App (v1):** Lonceng notifikasi *in-app* di dalam portal dengan status *unread/read* untuk:
  * Perubahan status pengajuan & hasil approval.
  * Pengajuan baru masuk ke antrean Lead/HR.
  * **Peringatan jeda approval (escalation warning)** ketika pengajuan mendekati/melewati batas waktu respon Lead.
  * Komentar baru atau perubahan status pada tiket.
  * *(Kanal eksternal seperti Email/WhatsApp disiapkan secara arsitektural, tetapi baru diaktifkan pada Fase 2).*
* **FR-1.4 Pengumuman Internal:** HR/Admin dapat mempublikasikan pengumuman dengan masa tayang (`start_date` – `end_date`) dan target divisi.
* **FR-1.5 Form Pengaturan Admin:** Antarmuka khusus Admin untuk mengelola parameter dinamis sistem:
  * Tarif denda keterlambatan aset (tarif global default & opsional override per kategori aset), *grace period* (opsional), dan batas maksimal durasi pinjam.
  * Aturan durasi **peringatan & eskalasi approval** (Lead → HR) per jenis pengajuan.
  * Target SLA prioritas tiket antar divisi.

### Modul 2 — Peminjaman Aset

* **FR-2.1 Master Aset & Kategori:** Kelola kategori dan aset dengan `code` unik (selaras kode ERP), status (`tersedia`, `dipinjam`, `rusak`), catatan kondisi, dan riwayat pinjam per aset.
* **FR-2.2 Pengajuan Pinjam:** Karyawan mengajukan peminjaman pada aset `tersedia` dengan batas maksimal durasi pinjam sesuai pengaturan Admin (default: 7 hari dari tanggal pinjam).
* **FR-2.3 Anti Double-Borrow:** Sistem menegakkan **transaksi atomik / partial unique constraint** pada aset berstatus aktif (`dipinjam` atau `terlambat`). Saat Admin/GA mengonfirmasi satu pengajuan, semua pengajuan `draft` pesaing pada aset yang sama otomatis berubah menjadi `dibatalkan` beserta catatan log.
* **FR-2.4 Perhitungan Keterlambatan & Denda Dinamis:**
  * Status berubah menjadi `terlambat` ketika `today > date_due` dan belum dikembalikan.
  * **Tarif denda tidak di-*hardcode***, melainkan diambil dari **Form Pengaturan Admin** (mendukung tarif default global atau tarif khusus per kategori aset, serta opsi aktif/nonaktif denda).
  * Hari terlambat (`late_days`) dan denda berjalan (`late_days × tarif_berlaku`) **dihitung dinamis** selama `date_return` masih kosong agar terus akurat setiap hari.
  * Saat aset dikembalikan (`dikembalikan`), sistem menyimpan **snapshot** tarif & nominal denda final ke record transaksi agar perubahan tarif di masa depan tidak mengubah riwayat lama.
* **FR-2.5 Proteksi Data Final:** Transaksi berstatus `dikembalikan` atau `dibatalkan` terkunci di level database/backend (tidak bisa diubah atau dihapus).
* **FR-2.6 Tandai Rusak:** Admin/GA dapat menandai aset `tersedia` menjadi `rusak` (otomatis membatalkan pengajuan `draft` terkait); aset yang sedang `dipinjam` tidak bisa ditandai `rusak`.
* **FR-2.7 Bukti Peminjaman (PDF/Print):** Menghasilkan dokumen **Bukti Peminjaman Aset** bernomor `PINJ/YYYY/XXXX` lengkap dengan kop surat, info peminjam, tabel detail aset, ketentuan denda sesuai tarif aktif pada pengaturan Admin, dan kolom tanda tangan.

### Modul 3 — Pengajuan HR *(Unified Approval Engine)*

Semua pengajuan di modul ini memakai satu mesin alur kerja 2 lapis yang sama:
**`draft` → `submitted` (Menunggu Lead) → `pending_hr` (Menunggu HR) → `approved` / `rejected` / `cancelled`**
*(Jika Lead melewati batas waktu respon, sistem memberi peringatan dan meneruskan status ke `pending_hr` dengan penanda `escalated_from_lead` — detail pada Modul 5).*

* **FR-3.1 Pengajuan Cuti:**
  * Jenis cuti (Tahunan, Sakit, Melahirkan, Menikah, Duka, dll.) dengan aturan pemotongan kuota masing-masing.
  * Validasi sisa saldo cuti otomatis sebelum kirim.
  * Lampiran dokumen opsional/wajib sesuai jenis cuti.
  * Indikator kalender tim (*siapa saja di divisi yang sedang cuti pada tanggal tersebut*) agar jadwal kerja tidak bentrok.
* **FR-3.2 Pengajuan Izin:**
  * Kategori izin (datang terlambat, pulang cepat, keluar urusan pribadi, sakit singkat, keperluan mendadak).
  * Input tanggal, jam mulai–selesai, alasan, dan lampiran pendukung (misal surat dokter).
* **FR-3.3 Pengajuan Lembur (SPL):**
  * Input tanggal lembur, jam mulai–selesai, kalkulasi durasi jam otomatis, dan deskripsi pekerjaan.
  * Mendukung status approval sebelum pelaksanaan (rencana) maupun verifikasi jam aktual setelah selesai.
* **FR-3.4 Koreksi Absen:**
  * Pengajuan lupa tap masuk/pulang atau kendala mesin absen dengan input jam seharusnya, alasan, dan bukti pendukung (foto/keterangan atasan).

### Modul 4 — Ticketing Problem Antar Divisi

* **FR-4.1 Pembuatan Tiket:** Nomor otomatis `TKT/YYYY/XXXX`, pilih divisi pengirim (otomatis) & divisi tujuan (IT, GA/Maintenance, HR, PPIC, dll.), kategori masalah, prioritas (`low`, `medium`, `high`, `urgent`), deskripsi, dan upload foto bukti.
* **FR-4.2 Penugasan & Alur Status:** `open` → `in_progress` → `waiting` (menunggu pihak lain/sparepart) → `resolved` → `closed` (dengan konfirmasi pelapor atau auto-close).
* **FR-4.3 SLA & Eskalasi:** Setiap prioritas memiliki target waktu respon/selesai yang diatur Admin (default: *Urgent* = 4 jam, *High* = 1 hari, *Medium* = 2 hari, *Low* = 5 hari) beserta badge indikator melewati SLA (*overdue*).
* **FR-4.4 Thread Komentar:** Kolom diskusi dua arah di dalam tiket lengkap dengan lampiran dan timestamp.
* **FR-4.5 Referensi Dokumen ERP:** Kolom opsional `erp_ref_number` (misal nomor PO/PR/MO dari ERP) jika penyelesaian tiket memerlukan tindakan lanjutan di ERP.

### Modul 5 — Inbox Approval Berjenjang & Eskalasi Otomatis (Lead → HR)

* **FR-5.1 Satu Antrean Terpadu:** Menampilkan seluruh pengajuan yang menunggu tindakan (`cuti`, `izin`, `lembur`, `koreksi absen`, `peminjaman aset`) dengan filter per tipe, divisi, & status eskalasi.
* **FR-5.2 Alur 2 Lapis (Atasan/Lead → HR):**
  * Setiap pengajuan HR masuk terlebih dahulu ke antrean **Atasan/Lead** (`waiting_lead`).
  * Setelah disetujui Lead, pengajuan otomatis berpindah ke antrean **HR** (`pending_hr`) untuk verifikasi & persetujuan final.
  * Jika Lead menolak (*Reject*), proses berhenti dan alasan penolakan dikirim ke karyawan via notifikasi *in-app*.
* **FR-5.3 Jeda Waktu, Peringatan & Eskalasi Otomatis (Configurable per Case):**
  * Admin dapat mengatur batas jeda respon Lead yang **berbeda untuk setiap jenis pengajuan/case** melalui Form Pengaturan Admin. Contoh konfigurasi awal:

    | Jenis Pengajuan / Case | Peringatan ke Lead | Otomatis Tembus ke HR |
    | :--- | :---: | :---: |
    | Izin Mendadak / Sakit | 2 jam | 4 jam |
    | Lembur (SPL) | 3 jam | 6 jam |
    | Koreksi Absen | 12 jam | 24 jam |
    | Cuti Tahunan | 24 jam | 48 jam |

  * Saat menyentuh batas *Peringatan*, sistem otomatis mengirim notifikasi *in-app* pengingat ke Lead dan menampilkan badge **Hampir Lewat Batas**.
  * Saat melewati batas *Eskalasi*, pengajuan otomatis **tembus ke antrean HR** (`pending_hr`) dengan penanda **`escalated_from_lead = true`**, mengirim notifikasi *in-app* ke Lead (bahwa pengajuan telah dieskalasi) & HR, serta mencatatnya di jejak audit. HR dapat langsung memutus (*Approve/Reject*) agar proses karyawan tidak macet.
* **FR-5.4 Aksi Cepat & Delegasi:** Tombol *Approve* dan *Reject* (alasan wajib diisi saat *Reject*), serta fitur delegasi approver sementara saat Lead sedang cuti.
* **FR-5.5 Jejak Audit Lengkap:** Setiap perubahan status (termasuk peringatan & eskalasi otomatis) mencatat aktor/sistem, role, timestamp, status sebelum/sesudah, dan catatan.

### Modul 6 — Jembatan Integrasi ERP (Admin & HR)

* **FR-6.1 Sync / Import Master Data:** Import CSV/Excel untuk master karyawan (termasuk flag aktif/resign), departemen, relasi atasan langsung, dan master aset (`code`).
* **FR-6.2 Export Rekap ERP-Ready:** Filter berdasarkan periode & divisi untuk mengunduh file Excel/CSV (rekap cuti, izin, lembur, koreksi absen, dan denda keterlambatan aset) dengan struktur kolom yang mudah di-import ke ERP/payroll.
* **FR-6.3 Dashboard Analitik Ringkas:** Jumlah aset terlambat & total denda berjalan, akumulasi jam lembur per divisi, tingkat penyelesaian tiket vs SLA, dan rasio pengajuan yang tereskalasi ke HR.

### Parkir Fase 2 (Out of Scope v1, Arsitektur Siap)

* Notifikasi eksternal (Email, WhatsApp Gateway, & Browser Push Notification).
* Booking ruang meeting & kendaraan operasional (reuse logika anti-bentrok aset).
* Reimbursement / kasbon (upload struk + status *Paid*).
* Tukar shift (*shift swap* 2 arah).
* Request surat keterangan HR otomatis (PDF).
* Integrasi API/Webhook langsung ke ERP.

## 6. Rancangan Arsitektur Data (High-Level Schema)

Untuk menghindari duplikasi tabel, data inti dikelompokkan menjadi **5 klaster**:

| Klaster | Tabel Utama | Catatan Desain |
| :--- | :--- | :--- |
| **Organisasi & Siklus Karyawan** | `departments`, `employees`, `employment_histories`, `employee_offboardings` | `employees` menyimpan status (`active`, `frozen`, `resigned`, `terminated`), `rehire_eligible`, & referensi ID ERP (`erp_employee_id`). Tidak ada hard-delete. |
| **Unified Request & Eskalasi** | `requests`, `request_approvals`, `approval_rules`, `leave_balances`, `request_logs` | `approval_rules` menyimpan `warning_after_minutes` & `escalate_after_minutes` per jenis pengajuan. `requests` menyimpan `status`, `is_escalated`, `lead_deadline_at`, & `payload` (JSONB). |
| **Aset Kantor** | `asset_categories`, `assets`, `asset_loans` | `asset_loans` memiliki partial unique index `(asset_id) WHERE status IN ('dipinjam', 'terlambat')` serta kolom `daily_fine_snapshot` untuk mengunci tarif denda saat pengembalian. |
| **Ticketing** | `tickets`, `ticket_comments` | Menyimpan divisi pengirim/tujuan, prioritas, assignee, `sla_due_at`, dan `erp_ref_number`. |
| **Sistem, Pengaturan & Audit** | `system_settings`, `announcements`, `notifications`, `document_sequences`, `audit_logs` | `system_settings` menyimpan konfigurasi dinamis Admin (tarif denda aset, batas hari pinjam, dll.). `audit_logs` bersifat *append-only* untuk keamanan & kepatuhan. |

## 7. Kebutuhan Keamanan, Privasi & Non-Fungsional

### 7.1 Autentikasi & Manajemen Sesi
* **Password Hashing:** Wajib menggunakan **Argon2id** atau **bcrypt** (cost minimal 12); password tidak pernah disimpan atau dicatat dalam *plaintext* maupun log.
* **Kebijakan Password:** Minimal 8 karakter (kombinasi huruf & angka); wajib ganti password pada login pertama atau setelah di-reset oleh Admin/HR.
* **Session / Token Security:**
  * Gunakan *short-lived access token* (mis. 15–60 menit) dengan *refresh token rotation*, disimpan di cookie **`HttpOnly`, `Secure`, `SameSite=Lax`** (bukan di `localStorage`).
  * **Instant Revocation:** Saat akun diubah ke `frozen`, `resigned`, atau `terminated`, seluruh sesi aktif langsung dicabut (invalidasi *token version* / sesi server).
* **Anti Brute-Force:** Rate limiting endpoint login (mis. maks. 5 percobaan gagal per 15 menit per IP/akun) disertai *temporary lockout* dan pesan error generik ("NIK/email atau password salah") agar tidak membocorkan eksistensi akun (*user enumeration*).

### 7.2 Otorisasi & Perlindungan Data (*Defense in Depth*)
* **Backend & RLS Enforcement:** Hak akses (`role`), status akun (`status = 'active'`), dan kepemilikan data (`employee_id` / `department_id`) wajib diverifikasi di **backend API dan/atau Row-Level Security (RLS)** database — menyembunyikan tombol di UI saja **tidak dianggap aman**.
* **Anti-IDOR (*Insecure Direct Object Reference*):** Karyawan tidak dapat membuka pengajuan, tiket, atau lampiran milik orang lain dengan mengubah ID pada URL/request API.
* **Prinsip *Least Privilege*:** Akun aplikasi tidak menggunakan superuser database. Kunci sensitif (`SERVICE_ROLE_KEY`, secret JWT, kredensial DB) hanya boleh ada di *environment variables* server, tidak pernah bocor ke *client bundle* atau repositori Git.

### 7.3 Keamanan File Upload (Surat Dokter, Foto Bukti Tiket)
* **Validasi Ganda:** Batas ukuran maksimal **5 MB**; validasi tipe file berdasarkan *MIME type* dan **magic bytes** (bukan hanya ekstensi), hanya izinkan `JPG`, `PNG`, `WEBP`, dan `PDF`.
* **Penyimpanan Privat:** File disimpan di **private bucket** dengan nama file acak (`UUID`) — dilarang menyimpan di folder publik.
* **Signed URL Berumur Pendek:** Akses unduh/lihat lampiran menggunakan *signed URL* (kadaluarsa 5–15 menit) setelah lolos cek hak akses pengguna (hanya pemohon, Lead terkait, HR, atau PIC tiket yang bisa membuka).

### 7.4 Hardening Aplikasi & API
* **Validasi Input Server-Side:** Seluruh payload form & API divalidasi dengan skema ketat (mis. Zod di Next.js atau FormRequest di Laravel).
* **Proteksi OWASP Top 10:**
  * *SQL Injection:* Wajib parameterized query / ORM, hindari string concatenation SQL mentah.
  * *XSS:* Escape output teks (khususnya deskripsi tiket, catatan izin, komentar), sanitasi jika ada rich text.
  * *CSRF:* Dilindungi via token CSRF / kebijakan `SameSite` cookie.
* **Security Headers & Transport:** Wajib **HTTPS/TLS** di produksi; terapkan header `Content-Security-Policy (CSP)`, `Strict-Transport-Security (HSTS)`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, dan konfigurasi **CORS** ketat hanya untuk domain resmi SERAK.
* **Security Rate Limiting:** Batasi request API sensitif (export CSV, upload file, pembuatan tiket/pengajuan massal) untuk mencegah penyalahgunaan atau *spam*.

### 7.5 Audit Log (*Append-Only*) & Kepatuhan Privasi
* **Immutable Audit Trail:** Tabel `audit_logs` bersifat **append-only** (tidak ada fungsi edit/hapus di UI maupun hak `UPDATE`/`DELETE` bagi user aplikasi, termasuk Admin).
* **Event Wajib Dicatat:**
  * Login berhasil/gagal, logout, reset password, dan perubahan role.
  * Perubahan status karyawan (`active` ↔ `frozen` / `resigned` / `terminated` / *rehire*).
  * Perubahan konfigurasi di **Form Pengaturan Admin** (tarif denda aset, batas durasi pinjam, jam eskalasi approval).
  * Konfirmasi/pengembalian aset, approval/reject/eskalasi otomatis pengajuan.
  * **Setiap aktivitas Import Master Data & Export Rekap CSV/Excel** (siapa mengunduh, filter apa, dan kapan) untuk mencegah kebocoran data HR tanpa jejak.
* **Minimasi & Perlindungan Data Pribadi:** Mengacu pada prinsip pelindungan data pribadi (UU PDP) — data sensitif seperti alasan keluar, catatan *rehire*, dan lampiran surat dokter **hanya dapat dilihat oleh HR/Admin yang berwenang**, tidak tampil di layar Lead/karyawan lain.

### 7.6 Kebutuhan Non-Fungsional, Integritas Data & Backup
* **UI/UX:** Mobile-first responsive (nyaman di layar HP 360px+ maupun desktop admin), tombol ramah sentuhan, dan badge warna status yang konsisten.
* **Transaksi ACID:** Wajib untuk konfirmasi peminjaman, pengembalian, pembatalan draft pesaing, pemotongan saldo cuti, dan offboarding.
* **Scheduler Eskalasi:** Background job berkala (setiap 15–30 menit) untuk mengecek `lead_deadline_at`, mengirim peringatan *in-app* ke Lead, dan mengeksekusi eskalasi otomatis ke HR.
* **Zona Waktu:** Seluruh timestamp disimpan dalam **UTC** dan ditampilkan dalam **WIB** (atau zona waktu lokal perusahaan).
* **Backup & Pemulihan:** Backup database otomatis harian dalam kondisi terenkripsi (retensi minimal 30 hari) + jadwal uji *restore* berkala agar arsip karyawan dan transaksi tidak hilang.
* **Rekomendasi Tech Stack:**
  * **Opsi A (Cepat & Modern):** Next.js + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Auth, RLS, Private Storage, pg_cron/Edge Function) + Vercel.
  * **Opsi B (Strong Backend/Monolith ERP-style):** Laravel + PostgreSQL + Scheduler/Queue + Blade/Inertia/Livewire.

## 8. Rencana Rilis (Roadmap)

| Fase | Fokus Utama | Deliverable |
| :--- | :--- | :--- |
| **Fase 1 — MVP Core** | Auth (hardened + session revoke), Master Sync CSV, Offboarding/Freeze/Rehire, Notifikasi *In-App*, `audit_logs`, **Form Pengaturan Admin**, & Modul **Peminjaman Aset** | Portal dasar SERAK aman & jalan, PDF Bukti Pinjam, tarif denda dinamis oleh Admin, kontrol akses karyawan nonaktif beres. |
| **Fase 2 — Unified HR & Eskalasi** | **Cuti**, **Izin**, **Lembur**, **Koreksi Absen**, **Inbox Approval 2 Lapis (Lead → HR) dengan peringatan & eskalasi otomatis**, + Export rekap CSV ERP | Karyawan bisa mengajukan seluruh kebutuhan HR dari HP, pengajuan anti-macet, HR cukup export bulanan. |
| **Fase 3 — Cross-Dept Ops** | **Ticketing Antar Divisi** (SLA, prioritas, komentar, foto privat), & dashboard statistik | Seluruh komunikasi problem antar divisi pindah dari WA ke sistem terukur. |
| **Fase 4 — Ekspansi (Opsional)** | Notifikasi eksternal (Email/WA), Booking ruang/kendaraan, Reimbursement, Shift Swap, Surat HR PDF, atau integrasi API langsung ke ERP | Ekosistem pendamping ERP SERAK lengkap. |

## 9. Pertanyaan Terbuka (Perlu Dikunci Sebelum Development)

1. **Stack final:** Pilih **Next.js + Supabase** atau **Laravel + PostgreSQL**?
2. **Aturan cuti tahunan:** Apakah kuota cuti dihitung prorata, *carry-over* ke tahun berikutnya, atau hangus di akhir tahun?
3. **Nilai default jam peringatan & eskalasi:** Apakah tabel contoh di **FR-5.3** (Izin 2/4 jam, Lembur 3/6 jam, Koreksi Absen 12/24 jam, Cuti 24/48 jam) sudah pas untuk nilai awal?
4. **Cakupan tarif denda aset:** Cukup satu tarif global di Form Pengaturan Admin, atau langsung siapkan override tarif per kategori aset?
5. **Retensi audit & lampiran:** Berapa lama lampiran sensitif (seperti surat dokter) perlu disimpan sebelum diarsipkan/dihapus sesuai kebijakan internal perusahaan?