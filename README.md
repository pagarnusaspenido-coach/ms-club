# MS CLUB – Web Evaluasi Atlet Pencak Silat (v3)

Web statis (GitHub Pages) + Firebase (Auth, Firestore, Cloud Functions). Tanpa build.

## Alur akun
- Daftar atlet: nama lengkap, ranting/rayon, email, kata sandi. Daftar pelatih: nama lengkap, email, kata sandi.
- Setelah disetujui (atlet oleh pelatih/admin, pelatih oleh admin), login pertama langsung ke halaman **biodata** yang wajib dilengkapi. Atlet lalu membaca dan menandatangani syarat dan ketentuan sebelum menu terbuka.
- Admin dan pelatih hanya dapat mengubah **status keanggotaan** dan **memindahkan ranting**; biodata hanya diubah atlet sendiri.
- Halaman Keanggotaan (beranda dan menu) membaca angka secara real-time dan disamakan otomatis setiap admin/pelatih membuka daftar anggota.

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
8. (Opsional, saran AI) Deploy fungsi: `cd functions && npm i`, lalu `firebase deploy --only functions` (butuh paket Blaze). **Kunci Gemini dimasukkan lewat web**: login admin → menu **Konfigurasi AI** → kolom *Kunci API Gemini* → Simpan kunci → Uji sambungan. Kunci dibuat di aistudio.google.com/apikey. Kunci disimpan di dokumen `rahasia/gemini` yang **tidak bisa dibaca dari browser** (rules menolak semua pembacaan); hanya Cloud Function yang membacanya.

## Keamanan
- Jangan menulis kata sandi/kunci rahasia di repo publik (kunci Gemini diisi lewat menu admin, bukan file). Segera **ganti sandi akun admin/operator** yang pernah tertulis di chat.
- Aktifkan 2FA pada akun Google/GitHub/Firebase, batasi API key dengan referrer `https://pagarnusaspenido-coach.github.io/*`, pertimbangkan App Check.
- NIK, WA, alamat, surat persetujuan hanya di subdokumen privat; data ke Gemini tanpa identitas.
- Akun buatan pelatih memakai sandi awal `MSatlet123` dan **wajib diganti** saat masuk pertama.
- "Lupa sandi" memakai tautan reset lewat email (pencocokan email + nama). Admin/operator direset lewat Console.
- Foto/logo/tanda tangan disimpan terkompres di Firestore (tanpa Storage).

## Pengujian
`node uji/uji-hitungan.mjs` (hitungan skor). Alur UI diuji dengan simulasi Firebase di memori; **rules, Cloud Function + Gemini, kamera/Excel/cetak di perangkat nyata belum diuji**.
