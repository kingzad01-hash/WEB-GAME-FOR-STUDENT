# Security Spec & Rules Playground Guide — Yura no Mitsuba

## Data Invariants
1. `usernames/{name}` hanya dapat dibuat (`create`) jika dokumen belum ada, `request.auth.uid == request.resource.data.uid`, dan `name` cocok regex `^[a-z][a-z0-9_]{2,15}$`.
2. `usernames/{name}` menolak semua `update` (`allow update: if false`), hanya mengizinkan `delete` oleh pemilik (`resource.data.uid == request.auth.uid`), dan `read` oleh pengguna yang sudah login.
3. `users/{uid}` mengizinkan pemilik mengubah `username`, `usernameLower`, `avatarId` (`1..8`), dan `usernameChangedAt` bersama field profil milik sendiri, sekaligus memverifikasi lewat `existsAfter` bahwa pengubahan `usernameLower` selalu menghapus `usernames/{lama}` dan membuat `usernames/{baru}` secara atomik dengan jeda minimal 30 hari (`request.time >= existing().usernameChangedAt + duration.value(30, 'd')` setelah klaim awal atau reset admin). Pembaruan `xp` oleh pemilik bersifat monotonik dengan kenaikan maksimal `+125 XP` per penulisan, `level` terikat pada `floor(sqrt(xp/50)) + 1`, dan `streak.count` hanya dapat naik `+1` pada `lastDate` baru (atau reset ke `1`).
4. `leaderboard/{uid}` dan `battleBoard/{uid}` (bila dokumen milik sendiri sudah ada) hanya mengizinkan pemilik memperbarui `username`, `avatarId`, `showOnBoard`, dan `updatedAt` sambil tetap memvalidasi keutuhan skema penuh dokumen.
5. `users/{uid}/survey/{surveyId}` hanya mengizinkan `create` oleh pemilik dengan skema `{ answers, at: request.time }`, dan menolak `read` (kecuali admin), `update`, serta `delete`.
6. `users/{uid}.unlockOverride` hanya dapat diisi/diubah oleh admin; pemilik dokumen dilarang menulis atau mengubah `unlockOverride` saat `create` maupun `update`.
7. `users/{uid}/kanjiMastery/{kanjiId}` hanya dapat dibaca (`get`, `list`) dan ditulis (`create`, `update`) oleh pemilik dengan skema `{ box (int 1..5), nextReview (timestamp), correct (int >=0), wrong (int >=0) }`, dan menolak `delete`.
8. `users/{uid}/progress/kanjiBattle_{stepId}_{stage}` hanya dapat ditulis pemilik dengan `{ stars (0..3), cleared (bool), bestHp (0..5), lastPlayed (request.time) }`, dan `users/{uid}/battleDaily/{YYYY-MM-DD}` membatasi `xp` maksimal `30` per hari (gabungan Menenangkan Bayangan & Adu Kata, dengan `duelCount` dan `rewardedRooms`) serta menolak penurunan/reset `xp`, `duelCount`, `rewardedStages`, atau `rewardedRooms` saat `update`.
9. `rooms/{code}` (kode 6 karakter `^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$`) menolak `list` (kecuali admin), hanya memuat `username` dan `avatarId` (tanpa nama/foto Google), mengizinkan tamu bergabung satu kali saat `status == 'waiting'`, membatasi pemain hanya menulis entri `players[uid]` miliknya sendiri, memberi hak majukan ronde kepada `hostUid`, serta mengizinkan klaim kemenangan saat `lastSeen` lawan tertinggal `> 20` detik.
10. `battleBoard/{uid}` hanya dapat dibuat/diperbarui oleh pemilik dengan delta rating maksimal `±24` per `lastRoomId` unik, rating minimal `100`, tanpa hak mengubah `hiddenByAdmin`, wajib membuktikan bahwa `rooms/{lastRoomId}` berstatus `'finished'` dengan `uid` sebagai peserta dan pencatatan W/L/D sesuai `winnerUid`, serta wajib membuat `battleBoard/{uid}/recordedRooms/{lastRoomId}` secara atomik (create-only) agar satu ruangan hanya dihitung satu kali per pemain; hanya dapat dibaca pihak lain bila `showOnBoard == true && hiddenByAdmin == false`.
11. `users/{uid}/hyogen/{hyogenId}` hanya dapat dibaca (`get`, `list`) dan ditulis (`create`, `update`) oleh pemilik dengan `unlockedAt == request.time`, dan menolak `delete`.
12. `users/{uid}/daily/{dayKey}`, `leaderboard/{uid}`, dan `dailyBoard/{dayKey}/students/{uid}` menegakkan penyelesaian Langkah Hari Ini atomik: `leaderboard` dan `dailyBoard` hanya dapat ditulis pemilik bila `getAfter(/users/{uid}/daily/{dayKey}).data.allDone == true` di batch yang sama, kenaikan `totalXp` maksimal `+125` per hari, `lastCompletedDay` tidak boleh berulang, `dailyBoard` hanya boleh `create` satu kali per hari per `uid`, serta pemilik dilarang mengubah `hiddenByAdmin`.
13. `admins/{uid}`, `adminLogs/{logId}`, `config/{docId}`, serta moderasi admin: `isAdmin()` mengecek keberadaan `admins/{request.auth.uid}` (tanpa email/env hardcode) dan `isOwner()` mengecek `role == 'owner'`. Hanya `owner` yang boleh menulis `admins/{uid}` (dan tidak bisa mencabut dirinya sendiri). Admin boleh membaca `users` & subkoleksinya, mengubah HANYA `['unlockOverride','username','usernameLower','usernameChangedAt','avatarId']` pada `users/{uid}`, menghapus `usernames/{name}`, menulis `config/*`, memoderasi `hiddenByAdmin` / `weeklyXp=0, weekKey` / menghapus entri `leaderboard` & `battleBoard`, membaca/menghapus `dailyBoard` & `rooms`, serta mencatat `adminLogs` (append-only).
14. `users/{uid}/badges/{badgeId}` (Halaman Buku: materi, STEP, daun penjaga, stempel wilayah) hanya boleh dibaca (`get`, `list`) oleh pemilik atau admin, serta hanya boleh `create` oleh pemilik dengan tepat satu field `{ earnedAt: request.time }` dan menolak semua `update` maupun `delete`.
15. `content/{docId}` (`stepXX_{kanji|kaiwa|dokkai}` dan `content/meta`): `content/meta` dapat dibaca (`get`) oleh pengguna login terverifikasi; dokumen konten hanya dapat dibaca oleh non-admin apabila `status == 'published'` (dokumen `'draft'` hanya terbaca oleh admin); seluruh operasi tulis (`create`, `update`, `delete`) dibatasi eksklusif untuk `isAdmin()`.

## Skenario Uji Firebase Rules Playground

Buka **Firebase Console → Firestore Database → Rules → Rules Playground**, lalu jalankan skenario berikut (gunakan auth terverifikasi `email_verified: true`):

### 1. Nama Ganda (Expected: DENIED)
- **Simulation type**: `create`
- **Location**: `/usernames/pengelana_01` (pastikan dokumen `/usernames/pengelana_01` sudah ada di database)
- **Auth**: Authenticated, `uid: "userB"`, `email_verified: true`
- **Payload**: `{ "uid": "userB", "display": "pengelana_01", "createdAt": request.time }`
- **Hasil**: Ditolak karena `!exists(/databases/.../usernames/pengelana_01)` bernilai `false`.

### 2. Huruf Besar atau Awalan Tidak Valid (Expected: DENIED)
- **Simulation type**: `create`
- **Location**: `/usernames/Pengelana01` (mengandung huruf besar `P`) — uji juga `/usernames/1pengelana` dan `/usernames/_pengelana`
- **Auth**: Authenticated, `uid: "userA"`, `email_verified: true`
- **Payload**: `{ "uid": "userA", "display": "Pengelana01", "createdAt": request.time }`
- **Hasil**: Ditolak karena `isValidUsernameKey(name)` menuntut `^[a-z][a-z0-9_]{2,15}$`.

### 3. Mengambil atau Menghapus Nama Orang Lain (Expected: DENIED)
- **Kasus A (Create atas nama UID lain)**:
  - **Simulation type**: `create` di `/usernames/budi_tabi` dengan `uid: "userA"`, tetapi payload berisi `{ "uid": "userB", ... }` -> **Ditolak** (`data.uid == request.auth.uid` gagal).
- **Kasus B (Delete nama milik UID lain)**:
  - **Simulation type**: `delete` di `/usernames/pengelana_01` (dokumen dimiliki `uid: "userA"`), dijalankan sebagai `uid: "userB"` -> **Ditolak** (`existing().uid == request.auth.uid` gagal).

### 4. Ganti Nama Tanpa Menghapus yang Lama / Update Langsung `usernames` (Expected: DENIED)
- **Kasus A (Update langsung `usernames/{name}`)**:
  - **Simulation type**: `update` di `/usernames/pengelana_01` sebagai pemilik `userA` -> **Ditolak** (`allow update: if false`).
- **Kasus B (Update `users/{uid}` ke nama baru tanpa menghapus `usernames/{lama}`)**:
  - Ketika pengguna `userA` sudah memiliki `usernameLower: "pengelana_01"` dan dokumen `/usernames/pengelana_01` masih ada, lalu mencoba mengubah `users/userA` menjadi `username: "pengelana_02", usernameLower: "pengelana_02"` tanpa transaksi yang menghapus `/usernames/pengelana_01` -> **Ditolak** oleh `isUsernameSyncValid()` (`!existsAfter(.../usernames/pengelana_01)` gagal).

### 5. Survey Awal (`users/{uid}/survey/{surveyId}`)
- **Create oleh pemilik (Expected: ALLOWED)**: `create` di `/users/userA/survey/s1` sebagai `uid: "userA"` dengan `{ answers: { experience, kana, kanji, goal, dailyTime, challenge }, at: request.time }`.
- **Create ke UID orang lain / Update / Read survey (Expected: DENIED)**: `create` di `/users/userB/survey/s1` sebagai `uid: "userA"` atau `update`/`read` di `/users/userA/survey/s1` sebagai `uid: "userA"` -> **Ditolak**.

### 6. Siswa Mengubah `unlockOverride` Sendiri & Akses URL STEP Terkunci (Expected: DENIED)
- **Kasus A (Siswa menulis `unlockOverride` sendiri di `users/{uid}`)**:
  - **Simulation type**: `update` di `/users/userA` sebagai pemilik `uid: "userA"` dengan perubahan `unlockOverride: 15` -> **Ditolak** karena `unlockOverride` tidak termasuk `affectedKeys().hasOnly(...)` dan diblokir oleh `!('unlockOverride' in incoming().diff(existing()).affectedKeys())`.
  - **Simulation type**: `create` di `/users/userA` sebagai `uid: "userA"` dengan `unlockOverride: 15` -> **Ditolak** oleh `!('unlockOverride' in incoming())`.
- **Kasus B (Siswa membuka STEP terkunci lewat URL)**:
  - Saat `unlockedMax = 2`, membuka `/#/game/kotoba?step=10` secara langsung di browser ditahan oleh `resolveGameStepParam()` di sisi klien: konten STEP 10 tidak pernah dimuat, dan layar menampilkan peringatan **STEP 10 Masih Terkunci** (`Selesaikan STEP 9 atau tunggu kelas sampai di sini`).

### 7. SRS Kanji (`users/{uid}/kanjiMastery/{kanjiId}`)
- **Write oleh pemilik (Expected: ALLOWED)**: `create` atau `update` di `/users/userA/kanjiMastery/kanji_02_01` sebagai `uid: "userA"` dengan `{ box: 2, nextReview: request.time, correct: 1, wrong: 0 }`.
- **Box di luar 1..5 / UID lain (Expected: DENIED)**: `box: 6`, `delete`, atau akses oleh `uid: "userB"` pada `/users/userA/kanjiMastery/kanji_02_01` -> **Ditolak**.

### 8. Battle Menenangkan Bayangan (`kanjiBattle_*` & `battleDaily`)
- **Progres Stage (Expected: ALLOWED)**: `create` di `/users/userA/progress/kanjiBattle_2_1` sebagai `uid: "userA"` dengan `{ stars: 3, cleared: true, bestHp: 5, lastPlayed: request.time }`.
- **Batas XP Battle Harian > 30 (Expected: DENIED)**: `create` di `/users/userA/battleDaily/2026-12-10` sebagai `uid: "userA"` dengan `{ xp: 35 }` -> **Ditolak** (`data.xp <= 30`).

### 9. Ruangan Duel Adu Kata (`rooms/{code}`)
- **Create oleh host (Expected: ALLOWED)**: `create` di `/rooms/K7M3P9` sebagai `uid: "userA"` dengan `hostUid: "userA"`, `guestUid: null`, `status: "waiting"`, `currentRound: 0`, `rounds: 10`, `createdAt: request.time`, dan `players.userA` valid.
- **List ruangan atau ubah jawaban lawan (Expected: DENIED)**: `list` di `/rooms`, atau `update` pada `players.userA` oleh `uid: "userB"` -> **Ditolak**.
- **Klaim kemenangan disconnect (Expected: ALLOWED)**: `update` di `/rooms/K7M3P9` menjadi `{ status: "finished", winnerUid: "userB" }` saat `request.time > existing().players[hostUid].lastSeen + 20s`.

### 10. Papan Adu Kata (`battleBoard/{uid}`)
- **Update Elo > +24 atau `lastRoomId` sama (Expected: DENIED)**: `update` di `/battleBoard/userA` dengan `lastRoomId` tidak berubah atau `rating` melompat `+100` -> **Ditolak**.
- **Mengubah `hiddenByAdmin` oleh pemilik (Expected: DENIED)**: `update` di `/battleBoard/userA` yang mengubah `hiddenByAdmin: true -> false` -> **Ditolak**.

### 11. Buku Ungkapan (`users/{uid}/hyogen/{hyogenId}`)
- **Create oleh pemilik (Expected: ALLOWED)**: `create` di `/users/userA/hyogen/kaiwa_02_01_0` sebagai `uid: "userA"` dengan `unlockedAt: request.time` dan seluruh field wajib terisi.
- **Akses oleh pengguna lain atau delete (Expected: DENIED)**: akses oleh `uid: "userB"` atau operasi `delete` -> **Ditolak**.

### 12. Langkah Hari Ini & Daftar Pengelana (`daily`, `leaderboard`, `dailyBoard`)
- **Write langsung `leaderboard/{uid}` tanpa `daily/{dayKey}.allDone` (Expected: DENIED)**: `create` atau `update` di `/leaderboard/userA` secara langsung tanpa `writeBatch` yang mengisi `/users/userA/daily/{dayKey}.allDone = true` -> **Ditolak** oleh `getAfter(...)`.
- **Kenaikan `totalXp` > +125 atau ulang `lastCompletedDay` sama (Expected: DENIED)**: `update` di `/leaderboard/userA` dengan selisih `totalXp > 125` atau `lastCompletedDay == existing().lastCompletedDay` -> **Ditolak**.
- **Mengubah `hiddenByAdmin` pada `leaderboard/{uid}` (Expected: DENIED)**: `update` oleh pemilik yang mengubah `hiddenByAdmin` -> **Ditolak**.
- **Create ganda di `dailyBoard/{dayKey}/students/{uid}` (Expected: DENIED)**: `create` kedua kali di hari yang sama atau `update`/`delete` -> **Ditolak**.

### 13. Sistem Admin (`admins`, `adminLogs`, `config`, Moderasi Papan & Siswa)
- **Siswa biasa ke koleksi admin (Expected: DENIED)**: `list` di `/admins` atau `/adminLogs` maupun `create` di `/admins/{uid}` sebagai siswa tanpa dokumen `/admins/{uid}` -> **Ditolak**.
- **Teacher menulis `admins/{uid}` (Expected: DENIED)**: `create`/`update`/`delete` di `/admins/student2` sebagai admin ber-role `'teacher'` -> **Ditolak** (`isOwner()` bernilai `false`).
- **Teacher mengubah `xp` atau `streak` siswa (Expected: DENIED)**: `update` di `/users/userA` oleh admin yang menyertakan `xp` atau `streak` -> **Ditolak** (`affectedKeys().hasOnly(['unlockOverride','username','usernameLower','usernameChangedAt','avatarId'])`).
- **Siswa mengubah `hiddenByAdmin` sendiri (Expected: DENIED)**: `update` di `/leaderboard/userA` atau `/battleBoard/userA` oleh pemilik dengan perubahan `hiddenByAdmin` -> **Ditolak**.
- **Owner menambah teacher (Expected: ALLOWED)**: `create` di `/admins/teacher2` oleh admin ber-role `'owner'` dengan `{ email, role: 'teacher', addedAt: request.time, addedBy: request.auth.uid }` -> **Diizinkan**.

### 14. Halaman Buku (`users/{uid}/badges/{badgeId}`)
- **Create oleh pemilik (Expected: ALLOWED)**: `create` di `/users/userA/badges/A1-3` sebagai `uid: "userA"` dengan `{ earnedAt: request.time }` -> **Diizinkan**.
- **Field tambahan atau update/delete (Expected: DENIED)**: `create` dengan field tambahan selain `earnedAt`, atau `update`/`delete` pada `/users/userA/badges/A1-3` -> **Ditolak**.

### 15. Konten Studio (`content/{docId}` & `content/meta`)
- **Siswa membaca dokumen `draft` (Expected: DENIED)**: `get` pada `/content/step03_kanji` yang berstatus `'draft'` sebagai siswa terverifikasi -> **Ditolak**.
- **Siswa membaca dokumen `published` atau `content/meta` (Expected: ALLOWED)**: `get` pada `/content/step03_kanji` berstatus `'published'` atau `/content/meta` sebagai siswa terverifikasi -> **Diizinkan**.
- **Siswa menulis ke `content/*` (Expected: DENIED)**: `create`/`update`/`delete` pada `/content/step03_kanji` atau `/content/meta` sebagai non-admin -> **Ditolak**.
- **Admin menulis dan menerbitkan `content/*` (Expected: ALLOWED)**: `create`/`update` pada `/content/step03_kanji` dan `/content/meta` oleh pengguna yang terdaftar di `/admins/{uid}` -> **Diizinkan**.

