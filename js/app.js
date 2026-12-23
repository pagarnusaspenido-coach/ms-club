// MS CLUB: pintu masuk aplikasi (sesi login, penentuan peran, router, dan penjaga akses per peran).
import {
  F, S, $, esc, toast, pesanError, clearSubs, kerangka, muatRef, muatPublik, auth, db, configured, berandaPeran, judul, bersihGrafik,
} from './state.js';
import { tulisPeta } from './akun.js';
import { halamanMasuk, halamanDaftar, halamanLupa, halamanGantiSandi, halamanPersetujuan, halamanTertunda, pesanAkhir } from './halaman-auth.js';
import { halamanBeranda, halamanProfilTim, halamanBerita, halamanKeanggotaan, halamanKelolaBerita } from './halaman-publik.js';
import { halamanPoster, halamanKelolaPoster } from './halaman-berita.js';
import { halamanProfilPelatih, halamanProfilAtlet } from './halaman-profil.js';
import { halamanAtletPelatih } from './halaman-atlet-pelatih.js';
import { halamanKontingen } from './halaman-kontingen.js';
import { halamanSesi, halamanSesiDetail, halamanInputTes } from './halaman-tes.js';
import { halamanNilaiDaftar, halamanNilaiDetail } from './halaman-nilai.js';
import { halamanInventarisPelatih, halamanInventarisAtlet, halamanAdminInventaris, halamanAdminKas } from './halaman-inventaris.js';
import { tampilKas } from './halaman-kas.js';
import { halamanRekapAbsensi } from './halaman-rekap-absensi.js';
import { halamanAbsensiPelatih, halamanAbsensiSesiPelatih, halamanAbsensiAtlet, halamanAbsensiSesiAtlet } from './halaman-absensi.js';
import { halamanKasPelatih, halamanKasAtlet, halamanKasTim } from './halaman-kas.js';
import { halamanHasilAtlet, halamanNotifAtlet } from './halaman-atlet.js';
import { pantauPenghapusanAdmin, pantauPermintaanPelatih, bersihkanBuktiAbsensi } from './hapus.js';
import { pantauHapusSesi, adalahAspel } from './hapus-sesi.js';
import { halamanAdminKeanggotaan, halamanAdminNorma, halamanAdminAi, halamanAdminWeb } from './halaman-admin.js';

const { doc, getDoc, onSnapshot, collection, query, where, onAuthStateChanged, signOut } = F;
let tokenRute = 0; let unsubNotif = null; let unsubHapus = null;
const hentikanHapus = () => { if (unsubHapus) { unsubHapus(); unsubHapus = null; } };

function setBadge(n) {
  S.belumBaca = n;
  const a = document.querySelector('#menu a[href="#/a/notif"]'); if (!a) return;
  const lama = a.querySelector('.lencana'); if (lama) lama.remove();
  if (n) { const s = document.createElement('span'); s.className = 'lencana'; s.textContent = n; a.appendChild(s); }
}

function profilKosong(user) {
  kerangka(`<div class="kotak"><div class="card"><h2>Profil akun belum ada di database</h2>
    <p>Akun ini sudah terdaftar di Firebase Authentication, tetapi dokumen profilnya (koleksi <code>users</code>) belum dibuat.</p>
    <p class="muted">Jika ini akun admin atau operator yang Anda buat lewat Firebase Console: buka Firestore Database, buat dokumen di koleksi <b>users</b> dengan ID (Document ID) berikut, dan isi field <code>nama</code>, <code>email</code>, <code>role</code> (admin atau operator).</p>
    <p><b>UID:</b> <code style="word-break:break-all">${esc(user.uid)}</code><br><b>Email:</b> <code>${esc(user.email || '')}</code></p>
    <a class="btn alt" href="#/keluar">Keluar</a></div></div>`);
}

async function mulai(user) {
  S.user = user; S.atlet = null; S.pelatihDoc = null; S.persetujuan = true; S.lengkap = true; S.kedudukan = null; S.sibuk = false;
  let gagal = null;
  try {
    const p = await getDoc(doc(db, 'users', user.uid));
    if (!p.exists()) {
      // akun yang datanya sudah dihapus admin: hapus juga akun loginnya (hanya pemilik akun yang dapat melakukannya) lalu keluar
      const t = await getDoc(doc(db, 'akun_dihapus', user.uid)).catch(() => null);
      if (t && t.exists()) {
        try { await F.deleteDoc(doc(db, 'akun_dihapus', user.uid)); } catch (e) { /* abaikan */ }
        try { await F.deleteUser(user); } catch (e) { try { await signOut(auth); } catch (e2) { /* abaikan */ } }
        S.user = null; S.prof = null; S.kedudukan = null; pesanAkhir.teks = 'Akun ini sudah dihapus oleh admin, termasuk email loginnya. Silakan mendaftar baru bila diperlukan.'; pesanAkhir.err = true; location.hash = '#/masuk'; rute(); return;
      }
      S.prof = { nama: user.email, email: user.email, role: 'anggota' }; profilKosong(user); return;
    }
    S.prof = p.data();
    const r = S.prof.role;
    if (r === 'admin' || r === 'operator') S.kedudukan = r;
    else if (r === 'pelatih') {
      S.kedudukan = r;
      const pd = await getDoc(doc(db, 'pelatih', user.uid)).catch(() => null);
      S.pelatihDoc = pd && pd.exists() ? pd.data() : null;
      // lengkap bila ditandai, atau data lama yang sudah berisi NIK
      S.lengkap = !!S.pelatihDoc && (S.pelatihDoc.profilLengkap === true || (S.pelatihDoc.profilLengkap === undefined && !!S.pelatihDoc.nik));
    }
    else {
      const a = await getDoc(doc(db, 'anggota', user.uid));
      if (a.exists()) {
        const st = a.data().status;
        if (st === 'pending') { await tolakMasuk('Akun Anda masih menunggu persetujuan pelatih ranting. Coba lagi setelah disetujui.', false); return; }
        if (st === 'blacklist') { await tolakMasuk('Akun ini tidak dapat digunakan (blacklist). Hubungi pelatih atau admin.', true); return; }
        S.atlet = { id: a.id, ...a.data() }; S.kedudukan = 'atlet';
        S.lengkap = lengkapAtlet(S.atlet);
        // isi email di data pribadi (agar terlihat pelatih) bila belum ada
        getDoc(doc(db, 'anggota', user.uid, 'pribadi', 'data')).then((pp) => { if (pp.exists() && !pp.data().email && S.prof.email) F.updateDoc(pp.ref, { email: S.prof.email }).catch(() => {}); }).catch(() => {});
        const c = await getDoc(doc(db, 'anggota', user.uid, 'persetujuan', 'data')).catch(() => null);
        S.persetujuan = !!(c && c.exists());
      } else S.kedudukan = 'tertunda';
    }
    await muatRef();
    tulisPeta(db, user.uid, S.prof.email || user.email, { nama: S.prof.nama, username: (r === 'admin' || r === 'operator') ? S.prof.nama : undefined });
  } catch (e) { gagal = e; }
  if (gagal) { toast(pesanError(gagal), true); }
  if (S.kedudukan === 'atlet' && S.atlet.status === 'aktif') {
    if (unsubNotif) unsubNotif();
    unsubNotif = onSnapshot(query(collection(db, 'anggota', user.uid, 'notifikasi'), where('dibaca', '==', false)), (s) => setBadge(s.size), () => {});
  }
  hentikanHapus();
  if (S.kedudukan === 'admin') unsubHapus = pantauPenghapusanAdmin();
  if (S.kedudukan === 'pelatih' && S.lengkap) {
    const rl = S.prof.rantingList || [];
    const stop1 = pantauPermintaanPelatih(rl); const stop2 = adalahAspel() ? () => {} : pantauHapusSesi(rl); unsubHapus = () => { stop1(); stop2(); };
    rl.forEach((r) => bersihkanBuktiAbsensi(r));
  }
  pesanAkhir.teks = ''; pesanAkhir.err = false;
  if (/^#\/(masuk|daftar|daftar-pelatih|lupa|keluar)?$/.test(location.hash) || !location.hash) {
    if (location.hash !== berandaPeran()) { location.hash = berandaPeran(); return; } // hashchange memanggil rute()
  }
  rute();
}
async function tolakMasuk(pesan, err) {
  pesanAkhir.teks = pesan; pesanAkhir.err = err;
  await signOut(auth); S.user = null; S.prof = null; S.kedudukan = null; location.hash = '#/masuk'; rute();
}

// penjaga akses: awalan rute -> kedudukan yang boleh
const lengkapAtlet = (a) => a.profilLengkap === true || (a.profilLengkap === undefined && !!a.tglLahir); // data lama yang sudah punya tanggal lahir dianggap lengkap
const AKSES = { p: 'pelatih', a: 'atlet', admin: 'admin', op: 'operator' };

async function rute() {
  const tok = ++tokenRute;
  clearSubs();
  const [p1 = '', p2, p3, p4] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  try {
    if (p1 === 'keluar') {
      const ada = !!S.user;
      if (unsubNotif) { unsubNotif(); unsubNotif = null; }
      hentikanHapus();
      S.user = null; S.prof = null; S.kedudukan = null; S.atlet = null;
      location.hash = '#/';
      if (ada) await signOut(auth);
      return;
    }
    if (!S.user) {
      if (!['masuk', ''].includes(p1) && p1 !== 'x') { if (['daftar', 'daftar-pelatih', 'lupa', 'profil', 'berita', 'poster', 'keanggotaan', ''].includes(p1)) { pesanAkhir.teks = ''; pesanAkhir.err = false; } }
      switch (p1) {
        case 'masuk': return halamanMasuk();
        case 'daftar': return halamanDaftar('atlet');
        case 'daftar-pelatih': return halamanDaftar('pelatih');
        case 'lupa': return halamanLupa();
        case 'profil': return halamanProfilTim();
        case 'berita': return halamanBerita(p2, 'berita');
        case 'poster': return halamanPoster('poster');
        case 'keanggotaan': return halamanKeanggotaan();
        case '': return halamanBeranda();
        default: return halamanMasuk();
      }
    }
    if (S.prof && S.prof.wajibGantiSandi) return halamanGantiSandi();
    if (S.kedudukan === 'tertunda') return halamanTertunda();
    if (S.kedudukan === 'atlet') {
      // status atlet bisa berubah saat sedang masuk (mis. diblacklist pelatih)
      try { const a = await getDoc(doc(db, 'anggota', S.user.uid)); if (tok !== tokenRute) return; if (a.exists()) S.atlet = { id: a.id, ...a.data() }; } catch (e) { /* pakai data lama */ }
      if (S.atlet.status === 'blacklist') return tolakMasuk('Akun ini tidak dapat digunakan (blacklist). Hubungi pelatih atau admin.', true);
      if (S.atlet.status === 'pending') return tolakMasuk('Akun Anda menunggu persetujuan.', false);
      S.lengkap = lengkapAtlet(S.atlet);
      if (!S.lengkap) { if (p1 !== 'a' || p2 !== 'profil') { location.hash = '#/a/profil'; return; } return halamanProfilAtlet(); }
      if (!S.persetujuan) return halamanPersetujuan();
    }
    if (S.kedudukan === 'pelatih' && !S.lengkap) { if (p1 !== 'p' || p2 !== 'profil') { location.hash = '#/p/profil'; return; } return halamanProfilPelatih(); }
    if (tok !== tokenRute) return;
    const butuh = AKSES[p1];
    if (butuh && S.kedudukan !== butuh) { location.hash = berandaPeran(); return; }
    if (!butuh && p1 !== '' && p1 !== 'profil' && p1 !== 'berita' && p1 !== 'poster' && p1 !== 'keanggotaan') { location.hash = berandaPeran(); return; }
    switch (p1) {
      case 'p':
        switch (p2) {
          case 'profil': return halamanProfilPelatih();
          case 'atlet': return halamanAtletPelatih();
          case 'kontingen': return halamanKontingen();
          case 'tes': return p4 || p3 ? (p3 && p4 ? halamanInputTes(p3, p4) : halamanSesiDetail(p3)) : halamanSesi();
          case 'nilai': return p3 ? halamanNilaiDetail(p3) : halamanNilaiDaftar();
          case 'absensi': return p3 === 'rekap' ? halamanRekapAbsensi() : p3 ? halamanAbsensiSesiPelatih(p3) : halamanAbsensiPelatih();
          case 'kas': return halamanKasPelatih();
          case 'inventaris': return halamanInventarisPelatih();
          default: location.hash = '#/p/atlet'; return;
        }
      case 'a':
        switch (p2) {
          case 'profil': return halamanProfilAtlet();
          case 'nilai': return halamanHasilAtlet();
          case 'absensi': return p3 ? halamanAbsensiSesiAtlet(p3) : halamanAbsensiAtlet();
          case 'kas': return halamanKasAtlet();
          case 'inventaris': return halamanInventarisAtlet();
          case 'notif': return halamanNotifAtlet();
          case 'berita': return halamanBerita(p3, 'a/berita');
          case 'poster': return halamanPoster('a/poster');
          default: location.hash = '#/a/nilai'; return;
        }
      case 'admin':
        switch (p2) {
          case 'keanggotaan': return halamanAdminKeanggotaan(p3 || 'siswa');
          case 'norma': return halamanAdminNorma(p3 || 'norma');
          case 'kas': return halamanAdminKas(tampilKas);
          case 'kastim': return halamanKasTim('admin/kastim');
          case 'inventaris': return halamanAdminInventaris();
          case 'ai': return halamanAdminAi();
          case 'web': return halamanAdminWeb();
          default: location.hash = '#/admin/keanggotaan'; return;
        }
      case 'op':
        if (p2 === 'kas') { if (!S.prof.kasTim) { location.hash = berandaPeran(); return; } return halamanKasTim('op/kas'); }
        return p2 === 'poster' ? halamanKelolaPoster() : halamanKelolaBerita();
      case 'profil': return halamanProfilTim();
      case 'berita': return halamanBerita(p2, 'berita');
      case 'poster': return halamanPoster('poster');
      case 'keanggotaan': return halamanKeanggotaan();
      default: return halamanBeranda();
    }
  } catch (e) { toast(pesanError(e), true); }
}
S.rute = rute;
window.addEventListener('hashchange', rute);
void judul; void bersihGrafik; void $;

// ---------------- mulai ----------------
(async () => {
  await muatPublik();
  if (!configured) { halamanMasuk(); return; }
  onAuthStateChanged(auth, async (u) => {
    if (S.sibuk) return;
    if (!u) { S.user = null; S.prof = null; S.kedudukan = null; S.atlet = null; clearSubs(); rute(); return; }
    await mulai(u);
  });
})();
