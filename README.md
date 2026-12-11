# Yura no Mitsuba (ユラのみつば)

Web game belajar bahasa Jepang bertema petualangan tenang bergaya cat air untuk pembelajar Indonesia yang menyiapkan **JFT-Basic (level A2)** dengan acuan kurikulum Irodori (STEP 2–15).

## Teknologi

- React 19 + TypeScript + Vite + Tailwind CSS (SPA statis)
- `HashRouter` (`react-router-dom`)
- Firebase Authentication (Sign in with Google) & Cloud Firestore (client-side)
- Web Speech API (`ja-JP`) untuk pengucapan bahasa Jepang

## Langkah Setup Firebase

1. **Buat Proyek Firebase**:
   - Buka [Firebase Console](https://console.firebase.google.com/) dan buat proyek baru (atau pilih proyek yang sudah ada).
   - Daftarkan **Web App** pada Project Settings untuk mendapatkan objek konfigurasi (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
2. **Aktifkan Firebase Authentication (Google)**:
   - Masuk ke **Authentication → Sign-in method**.
   - Aktifkan penyedia **Google** dan isi email dukungan proyek.
3. **Buat Cloud Firestore & Indeks**:
   - Masuk ke **Firestore Database → Create database**.
   - Pilih lokasi region terdekat (misalnya `asia-southeast2` atau `asia-east1`).
   - Jika memakai named database selain `(default)`, catat ID database tersebut untuk `VITE_FIREBASE_DATABASE_ID` (kosongkan atau isi `(default)` jika memakai database default).
   - Terapkan seluruh composite index yang terdaftar di `firestore.indexes.json` melalui Firebase CLI (`firebase deploy --only firestore:indexes`) atau buat sesuai pesan tautan konsol jika diminta.
4. **Terapkan Aturan Keamanan (`firestore.rules`)**:
   - Salin isi file `firestore.rules` di repositori ini ke tab **Firestore Database → Rules** lalu publikasikan (atau jalankan `firebase deploy --only firestore:rules`).
5. **Konfigurasi Kelas Awal (Opsional)**:
   - Buat dokumen di koleksi `config` dengan ID `class`:
     ```json
     {
       "currentStep": 2,
       "updatedAt": "<server timestamp>"
     }
     ```
   - Jika dokumen belum dibuat, aplikasi otomatis memakai nilai default `currentStep: 2`.

## Cara Membuat Admin Pertama (`admins/{uid}`)

Aplikasi memeriksa hak akses admin murni dari koleksi Firestore `admins/{uid}` (tanpa hardcode email maupun variabel environment). Karena rule `admins/{uid}` membatasi pembuatan admin dari klien hanya kepada `owner`, **admin pertama (role `owner`) harus dibuat sekali lewat Firebase Console**:

1. Buka aplikasi lalu masuk memakai akun Google yang akan dijadikan pemilik/pengajar utama (langkah ini membuat akun muncul di daftar Authentication).
2. Buka **Firebase Console → Authentication → Users**, lalu salin **User UID** milik akun tersebut.
3. Buka **Firestore Database → Start collection / Add document** di koleksi **`admins`**, isi **Document ID** dengan **User UID** tadi, lalu tambahkan keempat field berikut:
   - `email` (`string`): alamat email Google akun tersebut
   - `role` (`string`): `owner`
   - `addedAt` (`timestamp`): pilih tanggal/waktu saat ini
   - `addedBy` (`string`): isi dengan **User UID** yang sama
4. Muat ulang halaman aplikasi. Tab **Admin** (`/admin`) akan langsung muncul di navigasi.
5. Setelah `owner` aktif, penambahan pengajar berikutnya (`role: "teacher"`) cukup dilakukan dari dalam aplikasi lewat `/admin` → tab **Daftar Admin**.

## Cara Mengubah `classStep` (`config/class.currentStep`)

1. Masuk ke aplikasi dengan akun admin (`owner` atau `teacher`), lalu buka tab **Admin** (`#/admin`).
2. Pilih sub-tab **Kelas** pada navigasi bawah panel admin.
3. Pilih nilai **STEP Kelas Aktif (2–15)** yang diinginkan lalu tekan simpan.
4. Konfirmasi perubahan pada dialog yang menjelaskan dampaknya:
   - Mengubah target **Langkah Hari Ini** seluruh siswa ke STEP kelas yang dipilih (jika konten STEP belum lengkap, otomatis jatuh ke STEP sebelumnya minimal STEP 2).
   - Membuka akses STEP pada seluruh permainan hingga minimal `classStep` melalui perhitungan `unlockedMax = min(15, max(classStep, progressStep, unlockOverride || 2))` secara real-time (`onSnapshot`).

## Environment Variables (Lokal & Vercel)

Salin `.env.example` menjadi `.env.local` untuk pengembangan lokal, atau masukkan ke **Project Settings → Environment Variables** di Vercel:

- **Wajib untuk Aplikasi Pemain (Firebase Client SDK)**:
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_STORAGE_BUCKET`
  - `VITE_FIREBASE_MESSAGING_SENDER_ID`
  - `VITE_FIREBASE_APP_ID`
  - `VITE_FIREBASE_DATABASE_ID` (isi ID database Firestore jika bukan `(default)`)
- **KHUSUS AI Studio — JANGAN dipasang di Vercel**:
  - `GEMINI_API_KEY` **TIDAK BOLEH** ditambahkan ke Environment Variables Vercel. Fitur **Studio Konten** (`/admin/studio`) sengaja hanya aktif di server lokal/AI Studio; pada deploy statis Vercel tanpa `GEMINI_API_KEY`, aplikasi otomatis menyembunyikan pemanggilan Gemini dan menampilkan `"Studio Konten hanya tersedia di AI Studio"`.
- **Opsional Google Drive untuk Studio Konten (AI Studio / Admin)**:
  - `VITE_DRIVE_API_KEY`: **kosongkan pada deploy produksi Vercel** jika Studio Konten hanya dipakai di AI Studio. Bila tetap dipasang, wajib dibatasi di **Google Cloud Console → Credentials** dengan **API restrictions → Google Drive API only** dan **Application restrictions → HTTP referrers** domain aplikasi.

## Deploy Statis ke Vercel & Authorized Domains

1. Hubungkan repositori ke Vercel dengan pengaturan build statis standar:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - File `vercel.json` sudah mengonfigurasi rewrite semua rute ke `/index.html`, dan aplikasi memakai `HashRouter` sehingga penyegaran URL langsung (misalnya `/#/game/kotoba?step=2`) tidak menghasilkan 404.
2. **WAJIB — Daftarkan Authorized Domains di Firebase**:
   - Buka **Firebase Console → Authentication → Settings → Authorized domains**.
   - Pastikan domain berikut terdaftar agar **Masuk dengan Google** (`signInWithPopup`) tidak gagal dengan `auth/unauthorized-domain`:
     - `localhost` (untuk pengembangan lokal)
     - Domain preview AI Studio (jika menguji dari AI Studio)
     - Domain produksi Vercel Anda (misalnya `nama-proyek.vercel.app` dan custom domain jika ada)

## Uji Manual (Keamanan, Onboarding & Aturan STEP)

Daftar lengkap spesifikasi keamanan dan skenario uji Rules Playground tersedia pada `security_spec.md` dan `firestore.rules.test.ts`. Ringkasan skenario uji utama:

1. **Onboarding & Refresh / Offline**:
   - Masuk dengan Google baru -> **Buat Namamu** (huruf besar otomatis dinormalisasi ke huruf kecil) -> **Survey Awal** (pilih **Lewati survey** atau selesaikan 6 langkah lalu **Kirim**) -> masuk ke **Api Unggun** (`/`).
   - Refresh browser, buka `#/survey` atau `#/buat-nama`, atau keluar lalu masuk ulang -> langsung diarahkan ke **Api Unggun** tanpa mengulang onboarding.
   - Simulasikan **Offline** di DevTools sebelum menekan **Kirim** / **Lewati survey** -> error tercatat di `console.error`, muncul pesan ramah dan tombol **Coba lagi** tanpa macet.
2. **Aturan Buka STEP & `classStep`**:
   - Ubah `config/class.currentStep` via `/admin` → **Kelas** atau `unlockOverride` siswa di tab **Siswa** -> UI Api Unggun & Profil langsung terbuka tanpa refresh.
   - Saat `unlockedMax = 2`, buka `#/game/kotoba?step=10`, `#/game/kaiwa?step=10`, atau `#/game/dokkai?step=10` -> permainan tertahan dan menampilkan layar terkunci.
3. **Kontrol Akses & Anti-Cheat Firestore Rules**:
   - Verifikasi via Firebase Rules Playground bahwa akun siswa biasa ditolak membaca `admins`, `adminLogs`, atau `users/{uidLain}`, ditolak menulis `config/*` maupun `unlockOverride`, ditolak menaikkan `users/{uid}.xp` > `+125` per transaksi, ditolak mereset `battleDaily`, ditolak memanipulasi rating Elo `> ±24` / memutar ulang `recordedRooms`, dan ditolak menulis `leaderboard` dua kali di `dayKey` yang sama.
