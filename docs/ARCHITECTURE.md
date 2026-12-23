# Arsitektur Sistem SIMAS Pesantren

## 1. Gambaran Umum
**SIMAS (Sistem Informasi Manajemen Asrama Pesantren)** dibangun menggunakan React, TypeScript, Tailwind CSS v4, Recharts, dan Firebase (Authentication Email/Password + Cloud Firestore + Storage).

> Catatan: Tidak ada Google Sign-In di aplikasi ini. Seluruh autentikasi menggunakan **Firebase Authentication Email/Password**.

## 2. Alur Autentikasi & RBAC
1. Pengguna login menggunakan **Email & Password**.
2. Aplikasi memanggil `signInWithEmailAndPassword(auth, email, password)`.
3. Aplikasi membaca dokumen profil `users/{uid}` dari Firestore untuk memverifikasi `role` dan status `isActive`.
4. Jika `isActive == false`, sesi langsung ditutup (`signOut`) dengan pesan jelas.
5. Jika `mustChangePassword == true`, pengguna wajib mengganti password sebelum mengakses fitur operasional.
6. Dashboard dan menu samping dirender dinamis berdasarkan role yang terverifikasi.

## 3. Matriks Hak Akses (Role Permission Matrix)

| Modul | Super Admin | Mudir | Pengurus | Ketua Kamar | Santri | Orang Tua |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Dashboard | Semua | Monitoring | Binaan | Kamar | Pribadi | Anak |
| Manajemen Akun | Penuh | Baca | Baca | - | - | - |
| Data Santri | Penuh | Baca | Kelola | Kamar Sendiri | Pribadi | Anak Terhubung |
| Gedung & Kamar | Penuh | Baca | Kelola | Baca | Baca | Baca |
| Absensi | Penuh | Baca | Kelola | Catat Kamar | Pribadi | Anak Terhubung |
| Perizinan | Penuh | Setujui | Proses/Check | - | Ajukan & QR | Konfirmasi |
| Jadwal Kegiatan | Penuh | Baca | Kelola | Baca | Baca | Baca |
| Kebersihan & Piket | Penuh | Baca | Inspeksi | Isi Checklist | Baca | - |
| Kedisiplinan | Penuh | Baca | Kelola | Lapor | - | - |
| Konseling (Terbatas) | Penuh | Baca | Kelola | - | - | - |
| Fasilitas & Inventaris | Penuh | Baca | Kelola | Lapor Rusak | Lapor Rusak | - |
| Laporan & Ekspor | Penuh | Penuh | Terbatas | - | - | - |
| Pengumuman | Penuh | Baca | Kelola | Baca | Baca | Baca |
| Audit Log & Pengaturan | Penuh | Baca Log | - | - | - | - |

## 4. Koleksi Firestore Utama
- `users`, `students`
- `dormitories`, `buildings`, `rooms`, `beds`, `room_assignments`
- `attendances`, `leave_requests`
- `activity_schedules`, `cleaning_records`
- `incident_records`, `counseling_records`
- `facility_assets`, `maintenance_reports`, `inventory_transactions`
- `announcements`, `notifications`, `audit_logs`, `system_settings`

## 5. Aktivasi Email/Password di Firebase Console
1. Buka **Firebase Console** → proyek `gen-lang-client-0404990868`.
2. Masuk ke **Authentication → Sign-in method**.
3. **Aktifkan** provider **Email/Password**.
4. **Nonaktifkan** provider **Google** agar hanya Email/Password yang berlaku.
5. Untuk pengujian produksi, buat akun **Super Admin** pertama melalui Firebase Console atau jalankan `scripts/seed-accounts.ts` pada lingkungan development dengan proyek Firebase milik Anda.
