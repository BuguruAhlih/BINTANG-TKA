# BuguruAshlih TKA — Premium CBT Starter

Implementasi awal yang bisa dijalankan untuk landing page, login Supabase, daftar paket, sesi CBT, autosave jawaban, timer, penilaian server-side, riwayat nilai, dan tampilan monitoring dasar.

> Ini adalah fondasi MVP, bukan klaim bahwa seluruh 16 kelompok fitur dalam brief sudah selesai. Fitur wali murid, analisis butir statistik, ekspor PDF/XLSX, editor soal penuh, impor Excel, dan sinkronisasi dua arah Sheets perlu tahap pengembangan berikutnya.

## Arsitektur hybrid
- **Supabase**: Auth, PostgreSQL, RLS, sesi ujian, jawaban, hasil, dan koreksi melalui Edge Function.
- **Google Sheets**: mirror laporan/rekap dan jalur impor-ekspor administratif. Jangan jadikan Sheet tempat menyimpan kunci jawaban.
- **Frontend**: HTML/CSS/JavaScript tanpa build step.

## 1. Jalankan frontend
1. Buat project Supabase.
2. Salin `config.example.js` menjadi `config.js`.
3. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` dari Project Settings → API.
4. Jalankan folder ini melalui server lokal (misalnya `python -m http.server 5500`), lalu buka `http://localhost:5500`. Jangan buka file dengan `file://`.
5. `config.js` tidak disertakan ke repositori publik; tambahkan ke `.gitignore`.

## 2. Siapkan database
1. Buka Supabase → SQL Editor.
2. Jalankan `supabase/schema.sql`.
3. Buat akun melalui Supabase Auth (Authentication → Users).
4. Buat profil untuk user dengan UUID Auth yang sama. Contoh:
```sql
insert into public.profiles(id, full_name, role)
values ('UUID_AUTH_USER', 'Admin TKA', 'super_admin');
```
5. Buat minimal satu subject, package, question, dan question_options. Contoh:
```sql
insert into subjects(name) values ('Matematika');
insert into packages(title, description, duration_minutes, is_published)
values ('Paket Simulasi 1','Latihan TKA SD Kelas 6',60,true);
-- Isi questions.answer_key dengan UUID opsi benar, bukan teks opsi.
```
Untuk soal pilihan tunggal, `answer_key` adalah UUID opsi yang benar (JSON string).
Untuk soal multi-select, `answer_key` adalah JSON array UUID opsi benar.

## 3. Deploy penilaian aman
Install Supabase CLI, login, link project, lalu:
```bash
supabase link --project-ref PROJECT_REF
supabase functions deploy submit-exam
```
Atur secrets jika diperlukan:
```bash
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```
Supabase menyediakan `SUPABASE_URL` dan anon key secara otomatis untuk Edge Functions. **Service role key hanya berada di server/secret, jangan pernah dimasukkan ke HTML, JS browser, Sheet, atau Git.**

## 4. Google Sheets
1. Buat Google Spreadsheet.
2. Extensions → Apps Script, tempel `google-apps-script/Code.gs`.
3. Project Settings → Script Properties: tambahkan `SYNC_TOKEN` dengan token acak panjang.
4. Deploy sebagai Web App. Batasi akses sesuai tata kelola sekolah.
5. Salin URL deployment ke `SHEETS_WEB_APP_URL` dalam `config.js`.
6. Sinkronisasi hasil perlu dipanggil dari proses backend (Edge Function) dengan token tersimpan sebagai secret. Jangan menaruh token di browser. Contoh pemanggilan backend belum diaktifkan di starter ini.

## 5. Keamanan dan kesiapan produksi
- Jalankan audit RLS sebelum memasukkan data siswa sungguhan.
- Tambahkan validasi server-side untuk jadwal akses, batas waktu, percobaan ulang, dan role.
- Buat trigger untuk `updated_at` dan audit log.
- Tambahkan proteksi rate limit, CAPTCHA bila perlu, backup, serta kebijakan privasi dan persetujuan wali.
- Pastikan penilaian multi-select mengikuti rubrik sekolah. Starter ini memakai exact-match (semua pilihan benar harus dipilih dan tidak boleh ada pilihan ekstra).
- Jangan berikan akses SELECT ke `questions` bagi role murid. View `questions_public` menyaring kunci jawaban.
- Untuk monitoring real-time, gunakan Supabase Realtime dan batasi channel sesuai kelas/role.

## Struktur
```text
index.html
styles.css
app.js
config.example.js
supabase/
  schema.sql
  functions/submit-exam/index.ts
google-apps-script/Code.gs
```
