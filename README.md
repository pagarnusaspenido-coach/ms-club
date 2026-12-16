# MS CLUB: Evaluasi Performa Biomotorik Atlet Pencak Silat (versi 2)

Aplikasi web statis (HTML, CSS, JavaScript) untuk GitHub Pages dengan Firebase Authentication dan Firestore.
Versi ini menyesuaikan fitur dan aturan hitung dari program PHP/MySQL lama, dengan keamanan data atlet yang lebih ketat.

## Fitur
**Publik (tanpa login):** beranda, profil tim, berita, keanggotaan (jumlah saja, tanpa nama).

**Atlet:** mendaftar sendiri (menunggu verifikasi pelatih), melengkapi biodata, melihat radar, nilai akhir A-E, raport per tes (bisa dicetak/PDF), Saran Otomatis (latihan mandiri di rumah), dan catatan pelatih.

**Pelatih:** verifikasi pendaftar, tambah atlet, sesi tes, input nilai satu tes untuk semua atlet, rekap sesi, kontingen (radar rata-rata ranting + program latihan bersama), catatan pelatih, menyembunyikan saran yang keliru, meninjau draf Gemini. Boleh memegang lebih dari satu ranting.

**Operator:** seperti pelatih untuk sesi dan input tes, ditambah Kelola web (profil tim, footer, berita). Operator **tidak** bisa melihat biodata pribadi atlet dan tidak bisa verifikasi.

**Admin:** ranting, pengguna dan peran, ranking, statistik, norma, bank latihan, pengaturan, angka halaman Keanggotaan.

## Aturan hitung (sama dengan program PHP lama)
1. Ambil maksimal 6 sesi terakhir yang punya hasil untuk atlet itu.
2. Rata-ratakan nilai mentah tiap tes.
3. Ubah rata-rata itu menjadi kategori SK/K/C/B/SB (poin 1-5) memakai norma sesuai usia dan jenis kelamin.
4. Nilai kelompok biomotorik = rata-rata poin tes anggotanya. Satu tes boleh masuk beberapa kelompok (mis. push-up di kekuatan dan daya tahan; tendangan di daya ledak, kecepatan, kelincahan).
5. Nilai akhir = rata-rata poin semua tes. A >= 4,5; B >= 3,5; C >= 2,5; D >= 1,5; E > 0.
6. Tendangan TD, TS, TT dicatat kiri dan kanan; nilai penilaian = kiri + kanan.

Radar atlet menghasilkan saran latihan mandiri (hanya tampil di halaman atlet). Radar kontingen adalah rata-rata semua atlet aktif ranting dan menghasilkan program latihan bersama (hanya tampil di halaman pelatih/operator).

## Isi paket
```
index.html                 halaman utama
css/style.css
js/firebase-config.js      konfigurasi Firebase proyek ms-club-af0c3 (sudah terisi)
js/firebase.js             inisialisasi Firebase (SDK 10.14.1 dari CDN)
js/state.js                keadaan bersama dan fungsi bantu
js/norms.js                12 tes, norma CONTOH, perhitungan, bank latihan CONTOH
js/engine.js               mesin Saran Otomatis (aturan)
js/app.js                  masuk/daftar, router, beranda
js/halaman-atlet.js        daftar atlet, halaman atlet, kontingen
js/halaman-tes.js          sesi tes, input per tes, rekap
js/halaman-admin.js        admin
js/halaman-publik.js       halaman publik dan Kelola web
firestore.rules            aturan keamanan database (WAJIB dipasang)
firestore.indexes.json     pengaturan indeks (untuk radar kontingen dan ranking)
firebase.json              konfigurasi deploy
functions/                 Cloud Function perantara Gemini (opsional)
uji/uji-hitungan.mjs       uji otomatis aturan hitung (node uji/uji-hitungan.mjs)
```

## Cara memperbarui dari versi 1 (yang sudah Anda pasang)
Konfigurasi Firebase **tidak perlu diatur ulang**: `js/firebase-config.js` sudah berisi konfigurasi proyek Anda dan SDK yang dipakai tetap sama.

1. **Pasang aturan baru dulu.** Firebase Console > Firestore Database > Rules > tempel isi `firestore.rules` > Publish.
   (Atau: `firebase deploy --only firestore` untuk aturan dan indeks sekaligus.)
2. **Buat indeks** (jika belum): Firestore > Indexes > Single field > Add exemption: Collection ID `hasil_tes`, field `ranting`, Query scope **Collection group**, Ascending. Atau pakai perintah deploy di atas.
3. **Unggah file ke GitHub** (ganti semua file lama dengan isi zip ini, termasuk folder `js`). Tunggu GitHub Pages selesai membangun, lalu Ctrl+Shift+R.
4. **Bersihkan data percobaan versi 1** (jika ada): hapus dokumen percobaan di koleksi `anggota` dan `catatan_pelatih` lewat Firebase Console. Struktur hasil tes berubah (satu dokumen per sesi), jadi data percobaan lama tidak dipakai.
5. **Perbarui data acuan:** masuk sebagai admin > Admin > Pengaturan > **Muat data contoh**. Ini mengganti 12 tes (ID mengikuti program PHP lama), kelompok usia, dan membuang tes versi lama. Lalu ganti norma contoh dengan norma resmi di Admin > Norma.
6. **Atur ulang peran:** di Firestore, akun pelatih dan operator versi 1 memakai field `ranting` (satu ranting). Versi ini memakai `rantingList` (daftar). Buka Admin > Pengguna, centang ranting untuk tiap pelatih/operator, lalu Simpan.
7. Admin > Statistik > **Perbarui angka halaman Keanggotaan**.

## Pemasangan dari awal
1. Buat proyek Firebase. Aktifkan **Authentication > Email/Password** dan **Firestore Database** (mode production).
2. Isi `js/firebase-config.js` dengan konfigurasi web app Anda. Hanya `export const firebaseConfig`, `appCheckSiteKey`, dan `functionsRegion`. Jangan ada baris `import`.
3. Pasang aturan dan indeks (langkah 1-2 di atas).
4. Unggah ke GitHub, aktifkan Pages (branch `main`, folder root), tambahkan `USERNAME.github.io` di Authentication > Settings > Authorized domains.
5. Daftar akun di aplikasi (pilih "Pengurus"), lalu di Firestore > `users` > dokumen akun itu ubah `role` menjadi `admin`. Muat ulang. Lanjutkan dari langkah 5 di atas.

## Alur pengguna
- **Admin** membuat ranting. Calon pelatih/operator **mendaftar sendiri** (pilih "Pengurus"), lalu admin mengubah peran dan ranting mereka di Admin > Pengguna.
- **Atlet** mendaftar (pilih ranting) lalu menunggu verifikasi pelatih. Atlet yang belum punya akun (mis. anak kecil) bisa ditambahkan pelatih; berikan **kode atlet** supaya akunnya bisa dihubungkan.
- **Pelatih** membuat **sesi tes** (Input tes), membuka tiap tes, mengisi nilai semua atlet dalam satu tabel, lalu melihat rekap, radar, dan saran.

## Keamanan data atlet
- Repositori publik hanya berisi kode. **Semua data ada di Firebase** dan dilindungi `firestore.rules`.
- **Data pribadi** (tempat lahir, WhatsApp, orang tua, alamat, tinggi, berat) disimpan di dokumen terpisah `anggota/{id}/pribadi/data`. Hanya atlet bersangkutan, pelatih di ranting yang sama, dan admin yang bisa membaca. Operator dan atlet lain tidak bisa.
- **NIK dan foto sengaja tidak disimpan** (data minimal; foto anak dan NIK berisiko tinggi dan foto butuh paket Firebase berbayar).
- Pelatih/operator hanya melihat atlet di ranting yang ditetapkan admin. Peran dan ranting hanya bisa diubah admin. Pendaftar baru selalu berperan atlet berstatus menunggu.
- Atlet hanya melihat datanya sendiri. Atlet tidak bisa mengubah tanggal lahir atau jenis kelamin setelah diverifikasi (mencegah norma "dipilih" sendiri).
- Hasil tes hanya bisa ditulis untuk atlet aktif, pada sesi ranting yang sama, dengan tanggal sesi.
- Isi berita ditampilkan sebagai **teks biasa** (bukan HTML), tautan hanya diterima jika diawali `https://`, sehingga tidak bisa dipakai menyisipkan skrip.
- Saran Gemini: kunci hanya di secret Cloud Functions. Data yang dikirim hanya angka dan pilihan tetap, **tanpa nama atau data pribadi**. Hasilnya berupa draf yang harus disetujui pelatih sebelum dilihat atlet.
- Disarankan: batasi API key web ke `https://USERNAME.github.io/*` (Google Cloud Console > APIs & Services > Credentials), aktifkan Firebase App Check, aktifkan verifikasi dua langkah di akun GitHub dan Google, dan **jangan pernah** mengunggah kunci Gemini, kata sandi, atau data atlet ke repositori.
- Atlet di bawah 18 tahun: siapkan persetujuan tertulis orang tua/wali untuk pengumpulan datanya.
- Kode di halaman web tetap bisa dilihat siapa saja. Tambahkan berkas `LICENSE` jika ingin membatasi pemakaian ulang secara hukum.

## Daftar uji aturan database (lakukan sebelum dipakai untuk data asli)
Aturan ini **belum diuji di emulator** (pengunduhan emulator tidak tersedia di tempat pembuatannya). Ujilah di Firebase Console > Firestore > Rules > **Rules Playground** (atau Firebase Emulator di komputer Anda). Kasus yang harus **ditolak**:
1. Tanpa login: membaca `anggota/{id}`, `users/{uid}`, `anggota/{id}/hasil_tes/{x}`.
2. Atlet A membaca `anggota/{id atlet B}` dan `anggota/{id B}/pribadi/data`.
3. Operator membaca `anggota/{id}/pribadi/data`.
4. Pelatih ranting 1 membaca atau menulis atlet di ranting 2.
5. Akun baru membuat `users/{uid}` dengan `role: 'admin'`.
6. Pengguna mengubah `role` atau `rantingList` miliknya sendiri.
7. Atlet mengubah `status` atau `ranting` miliknya.
8. Atlet menulis `hasil_tes` miliknya sendiri.
9. Operator mengubah `status` atlet (verifikasi).
10. Menulis `hasil_tes` untuk atlet berstatus `pending`.
11. Menulis `berita` sebagai pelatih atau atlet.

Kasus yang harus **diizinkan**: pendaftar membuat `anggota/{uid sendiri}` berstatus `pending`; pelatih ranting yang sama verifikasi atlet; pelatih/operator menulis `hasil_tes/{sesiId}` untuk atlet aktif di ranting dan sesi yang sama; atlet membaca `pribadi/data` miliknya; siapa saja membaca `berita`, `ranting`, `pengaturan_web`, `statistik`.

Catatan: aturan bukan penyaring. Kueri harus tetap memakai `where('ranting', '==', ...)` (sudah begitu di kode).

## Perbedaan dari program PHP lama
- Login memakai **email** (bukan username). Peran dan verifikasi pendaftar tetap ada.
- Norma memakai 4 titik batas per tes, usia, dan jenis kelamin (bukan rentang bawah/atas per kategori). Angka norma di paket ini hanya **contoh**; isi dengan norma resmi Anda.
- Kategori manual per hasil, foto atlet, NIK, ekspor PDF dengan FPDF, dan catatan per komponen tes **tidak dibawa**. Raport dicetak lewat tombol Cetak/simpan PDF di browser.
- Berita berupa teks biasa (tanpa editor HTML).
- Saran AI tidak otomatis menimpa catatan setiap kali nilai disimpan. Saran Otomatis (aturan) tampil langsung; Saran Gemini diminta lewat tombol, tanpa nama atlet, dan perlu persetujuan pelatih.
- Satu sesi tes milik satu ranting (bukan satu pelatih).
- Memindahkan data MySQL lama ke Firebase belum dikerjakan (butuh ekspor tabel).

## Saran Gemini (opsional, butuh paket Blaze)
```
firebase functions:secrets:set GEMINI_API_KEY
cd functions && npm install && cd ..
firebase deploy --only functions
```
Wilayah di `functions/index.js` (`REGION`) harus sama dengan `functionsRegion` di `js/firebase-config.js`. Nama model dapat diubah di Admin > Pengaturan. Tanpa fungsi ini, aplikasi berjalan penuh dengan Saran Otomatis.

## Menjalankan uji hitungan
`node uji/uji-hitungan.mjs` (butuh Node.js). Harus berakhir dengan `bad 0`.
