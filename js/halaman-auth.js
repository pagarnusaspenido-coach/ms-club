// Masuk, daftar, lupa kata sandi, ganti sandi wajib, surat persetujuan orang tua/wali, dan halaman menunggu.
import {
  F, S, $, esc, hariIni, toast, pesanError, kerangka, auth, db, configured, logoUrl, pasangSandi, kekuatanSandi, pasangUnggahFoto, papanTtd,
  kunciLogin, tglPanjang, hitungUmurIso, namaRanting, berandaPeran,
} from './state.js';
import { formAtletHtml, bacaFormAtlet, pasangAsuransi, formPelatihHtml, bacaFormPelatih } from './form.js';
import { masukDengan, tulisPeta } from './akun.js';

const { doc, setDoc, getDoc, updateDoc, serverTimestamp, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, updatePassword } = F;

const kepala = (sub) => `<div class="kepala"><img src="${esc(logoUrl())}" alt="Logo"><h1>${esc(S.web.namaTim || 'MS CLUB')}</h1><p class="muted">${sub}</p></div>`;
const peringatanKonfig = () => (configured ? '' : '<div class="ban err">Konfigurasi Firebase belum diisi. Edit <code>js/firebase-config.js</code>.</div>');
export const pesanAkhir = { teks: '', err: false }; // pesan yang ditampilkan di halaman masuk (mis. setelah daftar)

// ---------------- masuk ----------------
export function halamanMasuk() {
  kerangka(`<div class="kotak"><div class="kotak-auth">${kepala('Evaluasi performa biomotorik atlet pencak silat')}${peringatanKonfig()}
    ${pesanAkhir.teks ? `<div class="${pesanAkhir.err ? 'ban err' : 'sukses'}">${esc(pesanAkhir.teks)}</div>` : ''}
    <form id="fm" novalidate><h2>Masuk</h2>
      <label for="id">Email, NIK, atau nama lengkap</label><input id="id" required autocomplete="username" placeholder="email / 16 digit NIK / nama lengkap" autocapitalize="none">
      <label for="pw">Kata sandi</label><input id="pw" type="password" required autocomplete="current-password">
      <button type="submit" style="width:100%">Masuk</button></form>
    <p style="text-align:center"><a href="#/lupa">Lupa kata sandi?</a></p><hr>
    <p style="text-align:center">Belum punya akun? <a href="#/daftar">Daftar sebagai atlet</a> · <a href="#/daftar-pelatih">Daftar sebagai pelatih</a></p>
    <p class="muted" style="text-align:center">Admin dan operator masuk dengan nama pengguna dan kata sandi.</p></div></div>`);
  pasangSandi('pw', { meter: false });
  $('#fm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#fm button[type=submit]'); const id = $('#id').value.trim(), pw = $('#pw').value;
    if (!id || !pw) { toast('Isi data masuk dan kata sandi.', true); return; }
    btn.disabled = true;
    try { await masukDengan(id, pw); } catch (err) { toast(pesanError(err), true); btn.disabled = false; }
  });
}

// ---------------- daftar ----------------
export function halamanDaftar(tipe = 'atlet') {
  const atlet = tipe === 'atlet';
  kerangka(`<div class="kotak lebar"><div class="kotak-auth">${kepala(atlet ? 'Pendaftaran atlet' : 'Pendaftaran pelatih')}${peringatanKonfig()}
    <form id="fd" novalidate>
      ${atlet ? formAtletHtml('r', { jk: 'L' }, { rantingList: S.ranting }) : formPelatihHtml('r', { jk: 'L' }, { rantingMinta: true })}
      <fieldset><legend>Akun</legend>
        <label for="r_pw">Kata sandi</label><input id="r_pw" type="password" autocomplete="new-password" required>
        <label for="r_pw2">Ulangi kata sandi</label><input id="r_pw2" type="password" autocomplete="new-password" required></fieldset>
      ${atlet ? '<p class="muted">Pendaftaran akan diperiksa pelatih ranting Anda. Anda baru bisa masuk setelah disetujui. Untuk atlet di bawah 18 tahun, Anda akan diminta surat persetujuan orang tua/wali yang ditandatangani saat pertama kali masuk.</p>'
        : '<p class="muted">Pendaftaran pelatih diperiksa dan ditetapkan rantingnya oleh admin. Anda baru bisa masuk setelah disetujui.</p>'}
      <button type="submit" style="width:100%">Kirim pendaftaran</button></form>
    <p style="text-align:center"><a href="#/masuk">Sudah punya akun? Masuk</a></p></div></div>`);
  pasangSandi('r_pw'); pasangSandi('r_pw2', { meter: false });
  const foto = pasangUnggahFoto('r_foto', 'r_prev', '', { maxDim: 360, maksChar: 90000 });
  if (atlet) pasangAsuransi('r');
  $('#fd').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#fd button[type=submit]');
    const hasil = atlet ? bacaFormAtlet('r', { perluEmail: true, perluRanting: true }) : bacaFormPelatih('r', { perluEmail: true, rantingMinta: true });
    if (hasil.error) { toast(hasil.error, true); return; }
    const d = hasil.data;
    const pw = $('#r_pw').value;
    if (!kekuatanSandi(pw).ok) { toast('Kata sandi terlalu lemah: minimal 8 karakter, memakai huruf dan angka.', true); return; }
    if (pw !== $('#r_pw2').value) { toast('Pengulangan kata sandi tidak sama.', true); return; }
    btn.disabled = true; S.sibuk = true;
    let uid = null;
    try {
      const c = await createUserWithEmailAndPassword(auth, d.email, pw);
      uid = c.user.uid;
      await setDoc(doc(db, 'users', uid), { nama: d.nama, email: d.email, role: 'anggota', dibuatPada: serverTimestamp() });
      if (atlet) {
        await setDoc(doc(db, 'anggota', uid), { nama: d.nama, tglLahir: d.tglLahir, jk: d.jk, ranting: d.ranting, uid, status: 'pending', sabuk: d.sabuk, dibuatOleh: uid, dibuatPada: serverTimestamp() });
        await setDoc(doc(db, 'anggota', uid, 'pribadi', 'data'), {
          nik: d.nik, nia: d.nia, tempatLahir: d.tempatLahir, noWa: d.noWa, tinggi: d.tinggi, berat: d.berat, alamat: d.alamat,
          namaOrtu: d.namaOrtu, noWaOrtu: d.noWaOrtu, asuransi: d.asuransi, foto: foto.ambil(), diperbarui: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'pelatih', uid), {
          nama: d.nama, email: d.email, nik: d.nik, nia: d.nia, tempatLahir: d.tempatLahir, tglLahir: d.tglLahir, jk: d.jk, noWa: d.noWa, sabuk: d.sabuk,
          alamat: d.alamat, foto: foto.ambil(), rantingMinta: d.rantingMinta, status: 'pending', dibuatPada: serverTimestamp(), diperbarui: serverTimestamp(),
        });
      }
      await tulisPeta(db, uid, d.email, { nama: d.nama, nik: d.nik });
      await signOut(auth);
      S.sibuk = false;
      pesanAkhir.teks = atlet ? 'Pendaftaran terkirim. Mohon tunggu persetujuan pelatih ranting Anda, lalu masuk dengan akun ini.' : 'Pendaftaran terkirim. Mohon tunggu persetujuan admin, lalu masuk dengan akun ini.';
      location.hash = '#/masuk'; S.rute();
    } catch (err) {
      S.sibuk = false;
      toast(pesanError(err) + (uid ? ' (Akun sudah dibuat tetapi data belum lengkap. Coba masuk, atau hubungi admin.)' : ''), true);
      btn.disabled = false;
    }
  });
}

// ---------------- lupa kata sandi ----------------
export function halamanLupa() {
  kerangka(`<div class="kotak"><div class="kotak-auth">${kepala('Atur ulang kata sandi')}
    <ol class="muted" style="padding-left:1.1rem"><li>Isi email dan nama lengkap yang terdaftar.</li><li>Jika cocok, tautan atur ulang dikirim ke email.</li><li>Buka email, ikuti tautannya, buat kata sandi baru.</li></ol>
    <form id="fl" novalidate><label for="le">Email terdaftar</label><input id="le" type="email" required autocomplete="email">
      <label for="ln">Nama lengkap</label><input id="ln" required maxlength="80" autocomplete="name">
      <button type="submit" style="width:100%">Kirim tautan atur ulang</button></form>
    <div id="hasil"></div>
    <p class="muted">Admin dan operator: kata sandi diatur ulang oleh admin melalui Firebase Console.</p>
    <p style="text-align:center"><a href="#/masuk">Kembali ke halaman masuk</a></p></div></div>`);
  $('#fl').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#le').value.trim().toLowerCase(), nama = $('#ln').value.trim();
    if (!email || !nama) { toast('Isi email dan nama lengkap.', true); return; }
    const btn = $('#fl button'); btn.disabled = true;
    try {
      const [de, dn] = await Promise.all([getDoc(doc(db, 'login_map', await kunciLogin('e', email))), getDoc(doc(db, 'login_map', await kunciLogin('m', nama)))]);
      if (de.exists() && dn.exists() && de.data().email === email && dn.data().email === email) await sendPasswordResetEmail(auth, email);
      // Pesan sengaja sama untuk semua kasus agar tidak membocorkan email mana yang terdaftar.
      $('#hasil').innerHTML = '<div class="sukses" style="margin-top:1rem">Jika email dan nama cocok dengan data kami, tautan atur ulang kata sandi sudah dikirim. Periksa kotak masuk dan folder spam, lalu buat kata sandi baru dari tautan itu.</div>';
    } catch (err) { toast(pesanError(err), true); }
    btn.disabled = false;
  });
}

// ---------------- ganti sandi wajib (akun yang dibuatkan pelatih) ----------------
export function halamanGantiSandi() {
  kerangka(`<div class="kotak"><div class="kotak-auth">${kepala('Buat kata sandi baru')}
    <div class="ban">Akun Anda dibuat oleh pelatih dengan kata sandi awal. Demi keamanan, buat kata sandi baru sebelum melanjutkan.</div>
    <form id="fg" novalidate><label for="g1">Kata sandi baru</label><input id="g1" type="password" autocomplete="new-password" required>
      <label for="g2">Ulangi kata sandi baru</label><input id="g2" type="password" autocomplete="new-password" required>
      <button type="submit" style="width:100%">Simpan dan lanjutkan</button></form>
    <p style="text-align:center"><a href="#/keluar">Keluar</a></p></div></div>`);
  pasangSandi('g1'); pasangSandi('g2', { meter: false });
  $('#fg').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('#g1').value;
    if (!kekuatanSandi(pw).ok) { toast('Kata sandi terlalu lemah: minimal 8 karakter, huruf dan angka, bukan kata sandi awal.', true); return; }
    if (pw !== $('#g2').value) { toast('Pengulangan kata sandi tidak sama.', true); return; }
    const btn = $('#fg button[type=submit]'); btn.disabled = true;
    try {
      await updatePassword(auth.currentUser, pw);
      await updateDoc(doc(db, 'users', auth.currentUser.uid), { wajibGantiSandi: false });
      S.prof = { ...S.prof, wajibGantiSandi: false };
      toast('Kata sandi diperbarui.'); location.hash = berandaPeran(); S.rute();
    } catch (err) { toast(pesanError(err), true); btn.disabled = false; }
  });
}

// ---------------- surat persetujuan ----------------
export function isiSurat({ namaAtlet, namaWali, ranting, usia, penanda }) {
  const wali = penanda === 'wali';
  const subjek = wali ? `saya, <b>${esc(namaWali || '................')}</b>, selaku orang tua/wali dari <b>${esc(namaAtlet)}</b> (ranting <b>${esc(ranting)}</b>)` : `saya, <b>${esc(namaAtlet)}</b> (ranting <b>${esc(ranting)}</b>)`;
  return `<h3 style="text-align:center;margin:0">SURAT PERNYATAAN DAN PERSETUJUAN ${wali ? 'ORANG TUA/WALI' : 'ATLET'}</h3>
  <p style="text-align:center" class="muted">Pemantauan performa biomotorik atlet pencak silat ${esc(S.web.namaTim || 'MS CLUB')}</p>
  <p>Dengan ini ${subjek}${wali ? '' : `, berusia ${esc(usia)} tahun`} menyatakan hal-hal berikut:</p>
  <ol>
    <li>${wali ? 'Mengizinkan anak/anak asuh saya' : 'Saya bersedia'} mengikuti latihan, tes kebugaran biomotorik (misalnya push-up, sit-up, plank, lari, dan tes lain), serta kegiatan evaluasi yang diselenggarakan pelatih di ranting.</li>
    <li>Kondisi kesehatan ${wali ? 'anak saya' : 'saya'} pada saat ini baik dan layak mengikuti latihan. ${wali ? 'Saya' : 'Saya'} akan segera memberi tahu pelatih bila ada keluhan kesehatan, cedera, atau kondisi khusus yang perlu diperhatikan.</li>
    <li>${wali ? 'Saya' : 'Saya'} memahami bahwa latihan dan tes fisik mengandung risiko cedera, dan pelatih berusaha mengurangi risiko tersebut dengan pemanasan, pengawasan, dan penghentian tes bila diperlukan.</li>
    <li>${wali ? 'Saya' : 'Saya'} menyetujui data diri, hasil tes, kehadiran, dan catatan pelatih disimpan di aplikasi ${esc(S.web.namaTim || 'MS CLUB')} untuk keperluan pembinaan, serta dapat digunakan untuk penelitian akademik tugas akhir dalam bentuk angka tanpa identitas.</li>
    <li>${wali ? 'Saya' : 'Saya'} memahami bahwa saran latihan, pola makan, dan istirahat yang dibantu kecerdasan buatan (AI) hanyalah saran umum yang diperiksa pelatih terlebih dahulu dan <b>bukan nasihat medis</b>. Untuk masalah kesehatan, ${wali ? 'saya' : 'saya'} akan berkonsultasi dengan tenaga kesehatan.</li>
    <li>${wali ? 'Saya' : 'Saya'} memahami bahwa pelatih atau admin dapat menonaktifkan akun bila terjadi pelanggaran tata tertib, dan ${wali ? 'saya' : 'saya'} dapat meminta penghapusan data kepada pelatih ranting.</li>
    <li>Pernyataan ini dibuat dengan sadar dan tanpa paksaan.</li>
  </ol><p>Tanggal: ${esc(tglPanjang(hariIni()))}</p>
  <p class="muted">Catatan: naskah ini adalah draf yang perlu ditinjau pengurus/pelatih sebelum dipakai secara resmi.</p>`;
}

export async function halamanPersetujuan() {
  kerangka('<p class="loading">Memuat...</p>');
  const a = S.atlet; if (!a) { location.hash = '#/'; return; }
  let pri = {};
  try { const p = await getDoc(doc(db, 'anggota', a.id, 'pribadi', 'data')); if (p.exists()) pri = p.data(); } catch (e) { /* abaikan */ }
  const usia = hitungUmurIso(a.tglLahir) ?? 0;
  const wali = usia < 18; const penanda = wali ? 'wali' : 'atlet';
  const rn = namaRanting(a.ranting);
  $('#main').innerHTML = `<div class="kotak lebar"><div class="card"><h2>Persetujuan sebelum mulai</h2>
    <p class="muted">${wali ? 'Karena usia di bawah 18 tahun, surat ini harus dibaca dan ditandatangani orang tua/wali.' : 'Silakan baca dan tandatangani surat pernyataan berikut.'} Baca sampai bagian paling bawah, lalu tandatangani.</p>
    ${wali ? `<label for="pw_wali">Nama orang tua/wali</label><input id="pw_wali" maxlength="80" value="${esc(pri.namaOrtu || '')}" required>` : ''}
    <div class="surat" id="surat"></div>
    <label>Tanda tangan ${wali ? 'orang tua/wali' : 'atlet'} (gambar dengan jari atau mouse)</label>
    <canvas id="ttd" class="ttd" width="640" height="220"></canvas>
    <div class="aksi"><button type="button" class="alt kecil" id="ttdHapus">Hapus tanda tangan</button></div>
    <label style="margin-top:1rem"><input type="checkbox" id="setuju" disabled> Saya telah membaca seluruh surat dan menyetujuinya.</label>
    <p class="muted" id="petunjuk">Kotak persetujuan aktif setelah surat dibaca sampai bawah dan tanda tangan dibuat.</p>
    <button id="lanjut" disabled>Kirim persetujuan dan lanjutkan</button> <a href="#/keluar" class="btn alt">Keluar</a></div></div>`;
  const surat = $('#surat');
  const gambarSurat = () => { surat.innerHTML = isiSurat({ namaAtlet: a.nama, namaWali: wali ? ($('#pw_wali') ? $('#pw_wali').value : pri.namaOrtu) : '', ranting: rn, usia, penanda }); };
  gambarSurat();
  const pd = papanTtd('ttd');
  let sampaiBawah = surat.scrollHeight <= surat.clientHeight + 4;
  const atur = () => {
    const siap = sampaiBawah && pd.ada() && (!wali || ($('#pw_wali').value.trim().length > 2));
    const cb = $('#setuju'); cb.disabled = !siap; if (!siap) cb.checked = false;
    $('#lanjut').disabled = !(siap && cb.checked);
    $('#petunjuk').style.display = siap ? 'none' : '';
  };
  surat.addEventListener('scroll', () => { if (surat.scrollTop + surat.clientHeight >= surat.scrollHeight - 6) { sampaiBawah = true; atur(); } });
  $('#ttd').addEventListener('pointerup', () => setTimeout(atur, 0));
  $('#ttdHapus').addEventListener('click', () => { pd.hapus(); atur(); });
  $('#setuju').addEventListener('change', atur);
  if ($('#pw_wali')) $('#pw_wali').addEventListener('input', () => { gambarSurat(); atur(); });
  atur();
  $('#lanjut').addEventListener('click', async () => {
    const btn = $('#lanjut'); btn.disabled = true;
    try {
      await setDoc(doc(db, 'anggota', a.id, 'persetujuan', 'data'), {
        namaAtlet: a.nama, namaWali: wali ? $('#pw_wali').value.trim() : '', ttd: pd.ambil(), usia, penanda, versi: 1, tanggal: serverTimestamp(),
      });
      S.persetujuan = true; toast('Terima kasih. Persetujuan tersimpan.'); location.hash = berandaPeran(); S.rute();
    } catch (err) { toast(pesanError(err), true); btn.disabled = false; }
  });
}

// ---------------- menunggu persetujuan admin (pelatih baru) ----------------
export function halamanTertunda() {
  kerangka(`<div class="kotak"><div class="kotak-auth">${kepala('Menunggu persetujuan')}
    <div class="ban">Pendaftaran pelatih Anda sedang menunggu persetujuan admin. Setelah disetujui dan rantingnya ditetapkan, menu pelatih akan muncul di sini.</div>
    <p class="muted">Jika sudah lama menunggu, hubungi admin MS CLUB.</p>
    <button class="alt" id="segar" style="width:100%">Periksa lagi</button><p style="text-align:center"><a href="#/keluar">Keluar</a></p></div></div>`);
  $('#segar').addEventListener('click', () => location.reload());
}
