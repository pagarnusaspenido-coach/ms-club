# MS CLUB – Web Evaluasi Atlet Pencak Silat

Web statis (GitHub Pages) + Firebase (Authentication dan Firestore). Tanpa build, tanpa server, tanpa paket berbayar (Blaze tidak diperlukan).

## Pasang (urutan penting)
1. **Firestore → Rules**: tempel isi `firestore.rules` → **Publish**. Lakukan ini setiap kali file rules berubah.
2. Unggah **semua isi folder ini** ke repositori GitHub (Pages aktif), timpa file lama. `js/firebase-config.js` berisi konfigurasi Firebase Anda (kunci web memang publik; keamanan ada di rules).
3. Authentication → aktifkan **Email/Password**.
4. Buka web di jendela Private atau hapus cache (Ctrl+F5) agar file baru terbaca.
5. Indeks Firestore **tidak diperlukan**.
6. **Buat akun Admin dan Operator (sekali saja; jangan menaruh sandi di file apa pun):**
   - Authentication → Add user. Email memakai pola `namapengguna@msclub.invalid` (huruf kecil), sandi diisi di sini.
   - Salin UID. Firestore → koleksi `users` → dokumen ber-ID UID itu, isi: `nama`, `email`, `role` = `admin` atau `operator`, `rantingList` = array kosong.
   - Admin hanya bisa dibuat lewat Console. Operator ke-2 bisa ditambah dari menu Admin.
7. Admin → Norma tes → **Data contoh** (norma, kelompok umur, dan bank latihan hanyalah CONTOH; sesuaikan dengan proposal).
8. (Opsional, saran AI) Buat kunci di aistudio.google.com/apikey tanpa penagihan. Login admin → **Konfigurasi AI** → tempel kunci → Simpan → Uji sambungan. Nama model bawaan `gemini-3.5-flash-lite` (ubah di kolom Nama model bila model berganti). Batasi kunci ke situs Anda di Google Cloud Console (referrer `https://pagarnusaspenido-coach.github.io/*`).

## Peran dan menu
- **Admin** (1): Keanggotaan (siswa, pelatih, operator, ranting), Norma tes, Kas dan Inventaris (hanya melihat rekap), Konfigurasi AI, Kelola web.
- **Operator** (maks. 2): Berita (editor artikel dengan gambar dan tautan media sosial) dan Poster (pamflet + tautan).
- **Pelatih**: Profil, Atlet, Kontingen, Input tes, Nilai tes, Absensi (+ rekap kehadiran), Kas, Inventaris.
- **Aspel** (asisten pelatih): hak akses sama dengan pelatih, masuk ke halaman pelatih, namanya tidak tampil di profil atlet. Jabatan ditetapkan admin saat menyetujui atau di kartu pelatih aktif.
- **Atlet**: Profil (termasuk nama pelatih otomatis), Hasil nilai, Absensi, Kas, Inventaris, Notifikasi, Berita, Poster.

## Alur akun
- Daftar atlet: nama lengkap, ranting/rayon, email, kata sandi. Daftar pelatih/aspel: nama lengkap, email, kata sandi.
- Setelah disetujui, login pertama langsung ke halaman **biodata** wajib. Atlet lalu membaca dan menandatangani syarat dan ketentuan sebelum menu lain terbuka.
- Admin dan pelatih hanya mengubah **status keanggotaan** dan **memindahkan ranting**; biodata hanya diubah atlet sendiri. NIK harus unik.
- Akun buatan pelatih memakai sandi awal `MSatlet123` dan wajib diganti saat masuk pertama.
- **Lupa kata sandi:** isi email atau NIK. Jika ditemukan, muncul popup dan tautan atur ulang resmi Firebase dikirim ke email akun (cek folder Spam). Kode OTP tidak dipakai karena tidak bisa aman tanpa server. Akun yang dibuatkan pelatih (tanpa email aktif) perlu bantuan pelatih/admin. Admin/operator direset lewat Console.

## Fitur utama
- **Tes biomotorik**: sesi tes, input per atlet dengan simpan otomatis, stopwatch hanya untuk tes berwaktu, kategori SK/K/C/B/SB, radar, saran latihan (aturan bawaan di `js/engine.js` dan, opsional, Gemini).
- **Tes beep (Vo2Max)**: audio beep dan suara level di browser, tombol **Catat** mengisi nilai `level.balikan` (mis. 5.4).
- **Absensi**: atlet absen sendiri pada jam sesi; izin/sakit wajib keterangan, alasan, foto kamera, dan lokasi (tautan Google Maps untuk pelatih). Bukti dihapus otomatis setelah 30 hari (status tetap).
- **Rekap kehadiran**: per semester atau rentang bulan (present, izin, sakit, absen, persen hadir, keaktifan), unduh Excel dan cetak.
- **Kas** per ranting (pelatih mengelola; atlet dan admin hanya melihat).
- **Inventaris alat**: pelatih CRUD; atlet menekan **Saya bawa** untuk menjadi PJ; pelatih dapat mengganti PJ langsung.
- **Berita dan Poster** oleh operator; tampil di beranda dan halaman publik.
- **Penghapusan data atlet** oleh admin hanya setelah pelatih ranting menyetujui lewat popup. Akun login terhapus saat pemiliknya membuka halaman masuk sekali (atau hapus di Console).

## Keamanan
- Jangan menulis kata sandi/kunci rahasia di repo publik. Segera **ganti sandi akun admin/operator** yang pernah tertulis di chat.
- Aktifkan 2FA pada akun Google/GitHub/Firebase, batasi API key dengan referrer situs Anda.
- NIK, WA, alamat, surat persetujuan hanya di subdokumen privat; data ke Gemini tanpa identitas.
- Foto, logo, tanda tangan, dan gambar artikel/poster disimpan terkompres di Firestore (tanpa Storage).

## Pengujian
`node uji/uji-hitungan.mjs` (hitungan skor). Alur UI diuji dengan simulasi Firebase di memori. **Rules di Firebase sungguhan, Gemini, kamera, GPS, audio, Excel, dan cetak di perangkat nyata belum diuji otomatis**; cobalah langsung setelah dipasang.
