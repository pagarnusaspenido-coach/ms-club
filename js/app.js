// MS CLUB: pintu masuk aplikasi (masuk/daftar, router, beranda).
import {
  F, S, $, esc, hariIni, toast, pesanError, sub, clearSubs, kerangka, bannerNorma, muatRef, muatPublik, isStaff, isAdmin, isOperator, role,
  auth, db, configured, namaRanting,
} from './state.js';
import { halamanDaftarAtlet, halamanAtlet, halamanKontingen } from './halaman-atlet.js';
import { halamanSesi, halamanSesiDetail, halamanInputKomponen, halamanRekap } from './halaman-tes.js';
import { halamanAdmin } from './halaman-admin.js';
import { halamanPublikBeranda, halamanProfil, halamanBerita, halamanKeanggotaan, halamanKelolaWeb } from './halaman-publik.js';

const { doc, getDoc, setDoc, updateDoc, collection, query, where, onSnapshot, serverTimestamp, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } = F;

// ---------------- masuk / daftar ----------------
function halamanMasuk(mode = 'masuk') {
  clearSubs();
  const daftar = mode === 'daftar';
  kerangka(`<div class="kotak card"><h1>${esc(S.web.namaTim || 'MS CLUB')}</h1><p class="muted">Sistem evaluasi performa biomotorik atlet pencak silat</p>
  ${configured ? '' : '<div class="ban err">Konfigurasi Firebase belum diisi. Edit <code>js/firebase-config.js</code>.</div>'}
  <form id="fm"><h2>${daftar ? 'Daftar akun' : 'Masuk'}</h2>
  ${daftar ? `<label>Saya mendaftar sebagai</label><select id="tipe"><option value="atlet">Atlet</option><option value="pengurus">Pengurus (pelatih/operator)</option></select>
  <label>Nama lengkap</label><input id="nama" required maxlength="80">
  <div id="blokAtlet"><label>Ranting</label><select id="ranting"><option value="">-- Pilih ranting --</option>${S.ranting.map((r) => `<option value="${esc(r.id)}">${esc(r.nama)}${r.lokasi ? ' (' + esc(r.lokasi) + ')' : ''}</option>`).join('')}</select>
  <div class="row"><div><label>Tanggal lahir</label><input id="tglLahir" type="date" max="${hariIni()}"></div><div><label>Jenis kelamin</label><select id="jk"><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></div></div>
  <p class="muted">Untuk atlet di bawah 18 tahun, pendaftaran sebaiknya dilakukan bersama orang tua/wali.</p></div>` : ''}
  <label>Email</label><input id="email" type="email" required autocomplete="username">
  <label>Kata sandi</label><input id="pw" type="password" required minlength="6" autocomplete="${daftar ? 'new-password' : 'current-password'}">
  <button type="submit">${daftar ? 'Daftar' : 'Masuk'}</button></form>
  <p>${daftar ? '<a href="#/masuk">Sudah punya akun? Masuk</a>' : '<a href="#/daftar">Belum punya akun? Daftar</a>'}</p>
  <p class="muted">${daftar ? 'Pendaftaran atlet menunggu verifikasi pelatih ranting. Peran pelatih, operator, dan admin ditetapkan oleh admin.' : ''}</p></div>`, '');
  if (daftar) {
    const tipe = $('#tipe'); const atur = () => { $('#blokAtlet').style.display = tipe.value === 'atlet' ? '' : 'none'; };
    tipe.addEventListener('change', atur); atur();
  }
  $('#fm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter || $('#fm button'); btn.disabled = true;
    try {
      const email = $('#email').value.trim(), pw = $('#pw').value;
      if (daftar) {
        const atlet = $('#tipe').value === 'atlet';
        if (atlet && (!$('#ranting').value || !$('#tglLahir').value)) { toast('Pilih ranting dan isi tanggal lahir.', true); btn.disabled = false; return; }
        S.mendaftar = true;
        const c = await createUserWithEmailAndPassword(auth, email, pw);
        const nama = $('#nama').value.trim();
        await setDoc(doc(db, 'users', c.user.uid), { nama, email, role: 'anggota', dibuatPada: serverTimestamp() });
        if (atlet) {
          try {
            await setDoc(doc(db, 'anggota', c.user.uid), { nama, tglLahir: $('#tglLahir').value, jk: $('#jk').value, ranting: $('#ranting').value, uid: c.user.uid, status: 'pending', sabuk: '', dibuatOleh: c.user.uid, dibuatPada: serverTimestamp() });
          } catch (er) { toast('Akun dibuat, tetapi data atlet belum tersimpan: ' + pesanError(er), true); }
        }
        S.mendaftar = false;
        await mulai(c.user);
      } else {
        await signInWithEmailAndPassword(auth, email, pw);
      }
    } catch (err) { S.mendaftar = false; toast(pesanError(err), true); btn.disabled = false; }
  });
}

async function mulai(user) {
  S.user = user;
  try {
    const p = await getDoc(doc(db, 'users', user.uid));
    S.prof = p.exists() ? p.data() : { nama: user.email, role: 'anggota' };
    await muatRef();
  } catch (e) { toast(pesanError(e), true); }
  if (/^#\/(masuk|daftar|keluar)/.test(location.hash) || !location.hash) { location.hash = '#/'; return; }
  rute();
}

// ---------------- router ----------------
const PUBLIK = ['', 'profil', 'berita', 'keanggotaan'];
function rute() {
  clearSubs();
  const [p1 = '', p2, p3] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  try {
    if (p1 === 'keluar') { signOut(auth); location.hash = '#/'; return; }
    if (!S.user) {
      if (p1 === 'daftar') return halamanMasuk('daftar');
      if (p1 === 'masuk') return halamanMasuk('masuk');
      if (p1 === 'profil') return halamanProfil();
      if (p1 === 'berita') return halamanBerita(p2);
      if (p1 === 'keanggotaan') return halamanKeanggotaan();
      if (p1 === '') return halamanPublikBeranda();
      return halamanMasuk('masuk');
    }
    if (p1 === 'profil') return halamanProfil();
    if (p1 === 'berita') return halamanBerita(p2);
    if (p1 === 'keanggotaan') return halamanKeanggotaan();
    if (p1 === 'atlet' && p2 && isStaff()) return halamanAtlet(p2, 'staf');
    if (p1 === 'atlet' && isStaff()) return halamanDaftarAtlet();
    if (p1 === 'tes' && isStaff()) {
      if (p2 && p3 === 'rekap') return halamanRekap(p2);
      if (p2 && p3) return halamanInputKomponen(p2, p3);
      if (p2) return halamanSesiDetail(p2);
      return halamanSesi();
    }
    if (p1 === 'kontingen' && isStaff()) return halamanKontingen();
    if (p1 === 'web' && isOperator()) return halamanKelolaWeb();
    if (p1 === 'admin' && isAdmin()) return halamanAdmin(p2 || 'ranting');
    if (PUBLIK.includes(p1)) return halamanBeranda();
    return halamanBeranda();
  } catch (e) { toast(pesanError(e), true); }
}
S.rute = rute;
window.addEventListener('hashchange', rute);

// ---------------- beranda (setelah masuk) ----------------
function halamanBeranda() {
  if (isStaff()) {
    kerangka(`${bannerNorma()}<h1>Beranda</h1><div class="grid g3">
      <a class="tile" href="#/atlet"><b>Atlet</b>Daftar atlet, verifikasi pendaftar, radar, dan saran</a>
      <a class="tile" href="#/tes"><b>Input tes</b>Buat sesi, isi nilai tiap tes, rekap</a>
      <a class="tile" href="#/kontingen"><b>Kontingen</b>Radar rata-rata dan program latihan bersama</a>
      ${isOperator() ? '<a class="tile" href="#/web"><b>Kelola web</b>Profil tim, berita, footer</a>' : ''}
      ${isAdmin() ? '<a class="tile" href="#/admin"><b>Admin</b>Ranting, pengguna, ranking, statistik, norma</a>' : ''}</div>
      ${isAdmin() || (S.prof.rantingList && S.prof.rantingList.length) ? '' : '<div class="ban err">Akun Anda belum ditetapkan ke ranting. Hubungi admin.</div>'}`, '');
    return;
  }
  // atlet
  kerangka('<p class="loading">Memuat...</p>', '');
  const q = query(collection(db, 'anggota'), where('uid', '==', S.user.uid));
  sub(onSnapshot(q, (s) => {
    if (s.empty) {
      $('#main').innerHTML = `<div class="card"><h1>Hubungkan akun</h1><p>Akun Anda belum terhubung ke data atlet. Jika pelatih sudah menambahkan Anda, masukkan <b>kode atlet</b> dari pelatih. Jika Anda mendaftar sebagai pengurus, tunggu admin menetapkan peran Anda.</p>
        <form id="kl"><label>Kode atlet</label><input id="kode" required maxlength="20" autocomplete="off" style="text-transform:uppercase"><button type="submit">Hubungkan</button></form></div>`;
      $('#kl').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await updateDoc(doc(db, 'anggota', $('#kode').value.trim().toUpperCase()), { uid: S.user.uid }); toast('Akun terhubung.'); }
        catch (err) { toast('Kode tidak valid atau sudah dipakai. ' + pesanError(err), true); }
      });
    } else {
      clearSubs(); halamanAtlet(s.docs[0].id, 'sendiri');
    }
  }, (e) => toast(pesanError(e), true)));
}

// ---------------- mulai ----------------
(async () => {
  await muatPublik();
  if (!configured) { halamanMasuk('masuk'); return; }
  onAuthStateChanged(auth, async (u) => {
    if (S.mendaftar) return;
    if (!u) { S.user = null; S.prof = null; clearSubs(); rute(); return; }
    await mulai(u);
  });
})();
void role; void namaRanting;
