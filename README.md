# MS CLUB: Evaluasi Performa Biomotorik Atlet Pencak Silat

Aplikasi web statis (HTML, CSS, JavaScript) untuk GitHub Pages, dengan Firebase Authentication dan Firestore sebagai database.

Fitur:
- Input hasil 12 tes, penilaian otomatis (norma, kategori SK/K/C/B/SB, poin 1-5, nilai A-E dari rata-rata 6 sesi terakhir).
- Radar biomotorik 6 sumbu untuk **atlet** dan untuk **kontingen (ranting)**.
- **Saran Otomatis** berbasis aturan: tampil langsung (real time) mengikuti radar, tanpa layanan luar.
  Radar atlet menghasilkan latihan mandiri di rumah. Radar kontingen menghasilkan program latihan bersama (hanya di halaman pelatih).
- Tombol **Saran Gemini** (opsional) lewat Cloud Function. Hasilnya berupa draf yang ditinjau pelatih sebelum dilihat atlet.
- Pelatih bisa memberi catatan dan menyembunyikan saran yang keliru atau berbahaya.
- Peran: anggota (atlet), operator, pelatih, admin. Data dibatasi per ranting lewat aturan Firestore.

## Isi paket

```
index.html              halaman utama
css/style.css
js/firebase-config.js   ISI DENGAN konfigurasi Firebase Anda
js/firebase.js          inisialisasi Firebase
js/norms.js             12 tes, norma CONTOH, perhitungan nilai, bank latihan CONTOH
js/engine.js            mesin Saran Otomatis (aturan)
js/app.js               tampilan dan alur aplikasi
firestore.rules         aturan keamanan database
firestore.indexes.json  pengaturan indeks (untuk radar kontingen)
firebase.json           konfigurasi deploy Firebase
functions/              Cloud Function perantara Gemini (opsional)
```

## Langkah pemasangan

### 1. Buat proyek Firebase
1. Buka https://console.firebase.google.com lalu buat proyek.
2. **Authentication** > Sign-in method > aktifkan **Email/Password**.
3. **Firestore Database** > Create database > pilih mode **production** dan wilayah terdekat.
4. Project settings > Your apps > tambahkan **Web app**. Salin konfigurasinya ke `js/firebase-config.js`.
   (Konfigurasi ini boleh publik. Yang melindungi data adalah `firestore.rules`.)

### 2. Pasang aturan keamanan (wajib sebelum dipakai)
```
npm install -g firebase-tools
firebase login
firebase use --add            # pilih proyek Anda
firebase deploy --only firestore
```
Perintah ini memasang `firestore.rules` dan `firestore.indexes.json`. Tanpa indeks, halaman **Kontingen** gagal memuat.

### 3. Unggah ke GitHub dan aktifkan GitHub Pages
```
git init
git add .
git commit -m "MS CLUB"
git branch -M main
git remote add origin https://github.com/USERNAME/NAMA-REPO.git
git push -u origin main
```
Di GitHub: Settings > Pages > Source: **Deploy from a branch** > `main` / `(root)`.
Alamatnya: `https://USERNAME.github.io/NAMA-REPO/`.

Lalu di Firebase: Authentication > Settings > **Authorized domains** > tambahkan `USERNAME.github.io`.

### 4. Buat admin pertama
1. Buka aplikasi dan **daftar** akun biasa.
2. Di Firebase Console > Firestore > `users` > dokumen akun Anda > ubah field `role` menjadi `admin`.
3. Muat ulang aplikasi. Menu **Admin** akan muncul.

### 5. Siapkan data
1. Admin > Pengaturan > **Muat data contoh** (12 tes, norma contoh, kelompok usia contoh, bank latihan contoh).
2. Admin > **Norma**: ganti norma contoh dengan norma resmi dari proposal.
3. Admin > **Ranting**: buat ranting. Admin > **Pengguna**: tetapkan peran dan ranting untuk pelatih dan operator.
4. Pelatih/operator menambah atlet, lalu memberikan **kode atlet** kepada atlet. Atlet daftar, lalu memasukkan kode itu untuk menghubungkan akunnya.

### 6. Saran Gemini (opsional)
Butuh paket **Blaze** (bayar sesuai pemakaian) karena Cloud Functions. Tanpa ini, aplikasi tetap berjalan penuh dengan Saran Otomatis. Matikan tombol di Admin > Pengaturan.
```
firebase functions:secrets:set GEMINI_API_KEY     # tempel kunci dari Google AI Studio
cd functions && npm install && cd ..
firebase deploy --only functions
```
Wilayah di `functions/index.js` (`REGION`) harus sama dengan `functionsRegion` di `js/firebase-config.js`.
Nama model dapat diubah di Admin > Pengaturan (bawaan `gemini-2.5-flash`). Sesuaikan dengan model yang tersedia di akun Anda.
Fungsi hanya menerima angka dan pilihan tetap (tanpa nama atlet) dan menyimpan hasilnya sebagai draf "menunggu".

## Keamanan (ringkas)
- Repositori publik hanya berisi kode. **Data atlet ada di Firebase**, dilindungi `firestore.rules`.
- Konfigurasi Firebase di halaman memang terlihat publik. Itu normal. Jangan pernah menaruh kata sandi, kunci Gemini, atau data atlet di repositori.
- Kunci Gemini hanya di secret Cloud Functions.
- Disarankan: 
  - Batasi API key web di Google Cloud Console > APIs & Services > Credentials > HTTP referrers: `https://USERNAME.github.io/*`.
  - Aktifkan **Firebase App Check** (reCAPTCHA v3), isi `appCheckSiteKey` di `js/firebase-config.js`, lalu aktifkan enforcement.
  - Aktifkan verifikasi dua langkah untuk akun GitHub dan Google/Firebase Anda.
- Kode di halaman web tetap bisa dilihat siapa saja lewat peramban. Jika ingin melarang pemakaian ulang, tambahkan berkas `LICENSE` (perlindungan hukum, bukan teknis).
- Untuk atlet di bawah 18 tahun, siapkan persetujuan tertulis orang tua. Gunakan nama atau inisial sesuai persetujuan.

## Yang perlu Anda ketahui (batasan)
- **Angka norma, kelompok usia, dan bank latihan di paket ini hanyalah CONTOH** agar aplikasi bisa dicoba. Ganti dengan norma resmi (Nurhidayah 2024, Saputro 2018, atau hasil validasi ahli) dan sesuaikan kelompok usia dengan proposal.
- Paket ini diuji dengan Firebase tiruan di memori (alur admin, pelatih, operator, atlet) dan uji hitungan. **`firestore.rules` dan Cloud Function belum diuji di Firebase sungguhan.** Uji di Firebase Console > Firestore > Rules > Playground, atau dengan Firebase Emulator, sebelum dipakai untuk data atlet.
- Belum ada: berita, pengaturan tampilan web, ekspor laporan, dan penghapusan data atlet beserta sub-datanya dari aplikasi (hapus lewat Firebase Console).
- Radar kontingen membaca semua hasil tes satu ranting. Untuk ranting besar dengan riwayat panjang, sebaiknya dibatasi per periode.
