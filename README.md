# MS CLUB – Web Evaluasi Atlet Pencak Silat (v3)

Web statis (GitHub Pages) + Firebase (Auth, Firestore, Cloud Functions). Tanpa build.

## Peran
- **Admin** (1): anggota (siswa/pelatih/operator/ranting), norma tes, konfigurasi AI, kelola web.
- **Operator** (maks. 2): hanya Berita.
- **Pelatih**: Profil, Atlet, Kontingen, Input tes, Nilai tes, Absensi, Kas.
- **Atlet**: Profil, Hasil nilai, Absensi, Kas, Notifikasi, Berita.

## Langkah pasang
1. Unggah isi folder ini ke repositori GitHub (Pages aktif). `js/firebase-config.js` sudah berisi konfigurasi Firebase Anda (kunci web ini memang publik; keamanan ada di rules).
2. Firebase Console → Authentication → aktifkan **Email/Password**.
3. **Hapus data uji lama** di Firestore (struktur v3 berbeda dari v2).
4. Firestore → Rules → tempel `firestore.rules` → Publish.
5. Firestore → Indexes → Single field → tambah pengecualian: koleksi `hasil_tes`, field `ranting`, scope **Collection group**, Ascending (lihat `firestore.indexes.json`).
6. **Buat akun Admin dan Operator (sekali saja, tanpa menaruh sandi di file apa pun):**
   - Authentication → Add user. Email memakai pola `namapengguna@msclub.invalid` (huruf kecil, mis. `msadmin@msclub.invalid`), sandi diisi sendiri di sini.
   - Salin UID. Firestore → koleksi `users` → dokumen ber-ID UID itu, isi: `nama` (nama pengguna), `email`, `role` = `admin` atau `operator`, `rantingList` = array kosong.
   - Masuk ke web memakai nama pengguna tersebut. Bila muncul halaman "Profil akun belum ada", halaman itu menampilkan UID Anda.
   - Admin hanya bisa dibuat lewat Console (aturan rules melarang promosi ke admin dari aplikasi). Operator ke-2 juga bisa ditambah dari menu Admin.
7. Admin → Norma tes → **Data contoh** (norma, kelompok umur, bank latihan hanyalah CONTOH; sesuaikan dengan proposal).
8. (Opsional, saran AI) `cd functions && npm i`, lalu `firebase functions:secrets:set GEMINI_API_KEY` dan `firebase deploy --only functions` (butuh paket Blaze). Kunci Gemini hanya di secret Cloud Functions, tidak pernah di repo.

## Keamanan
- Jangan menulis kata sandi/kunci rahasia di repo publik. Segera **ganti sandi akun admin/operator** yang pernah tertulis di chat.
- Aktifkan 2FA pada akun Google/GitHub/Firebase, batasi API key dengan referrer `https://pagarnusaspenido-coach.github.io/*`, pertimbangkan App Check.
- NIK, WA, alamat, surat persetujuan hanya di subdokumen privat; data ke Gemini tanpa identitas.
- Akun buatan pelatih memakai sandi awal `MSatlet123` dan **wajib diganti** saat masuk pertama.
- "Lupa sandi" memakai tautan reset lewat email (pencocokan email + nama). Admin/operator direset lewat Console.
- Foto/logo/tanda tangan disimpan terkompres di Firestore (tanpa Storage).

## Pengujian
`node uji/uji-hitungan.mjs` (hitungan skor). Alur UI diuji dengan simulasi Firebase di memori; **rules, Cloud Function + Gemini, kamera/Excel/cetak di perangkat nyata belum diuji**.
