// Penghapusan data atlet/pelatih oleh admin (dengan persetujuan pelatih) dan pembersihan otomatis bukti izin/sakit setelah 30 hari.
import { F, S, $, esc, toast, pesanError, db, auth, hariIni, modal, kunciLogin, namaRanting, sinkronStatistik, ms } from './state.js';
import { bersihkanDataBlacklist } from './halaman-atlet-pelatih.js';

const { collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, where, serverTimestamp } = F;
const HARI30 = 30 * 86400000;

// ---------------- admin: mengajukan penghapusan atlet ----------------
// terpilih: [{id, nama, ranting}]. Dibuat satu permintaan per ranting agar tiap pelatih menyetujui atlet rantingnya sendiri.
export async function ajukanHapusAtlet(terpilih) {
  const kelompok = {};
  terpilih.forEach((a) => { (kelompok[a.ranting] = kelompok[a.ranting] || []).push({ id: a.id, nama: a.nama }); });
  const ada = await getDocs(query(collection(db, 'permintaan_hapus'), where('status', '==', 'menunggu')));
  const sudah = new Set(ada.docs.flatMap((d) => (d.data().daftar || []).map((x) => x.id)));
  const hasil = { dibuat: 0, lewat: [], tanpaPelatih: [] };
  for (const [r, daftar] of Object.entries(kelompok)) {
    const baru = daftar.filter((x) => !sudah.has(x.id));
    hasil.lewat.push(...daftar.filter((x) => sudah.has(x.id)).map((x) => x.nama));
    if (!baru.length) continue;
    const sp = await getDoc(doc(db, 'statistik_pelatih', r)).catch(() => null);
    if (!sp || !sp.exists() || !(sp.data().nama || []).length) { hasil.tanpaPelatih.push(namaRanting(r)); continue; }
    await addDoc(collection(db, 'permintaan_hapus'), { jenis: 'atlet', ranting: r, daftar: baru, status: 'menunggu', dibuatOleh: auth.currentUser.uid, dibuatPada: serverTimestamp() });
    hasil.dibuat++;
  }
  return hasil;
}

// ---------------- admin: menjalankan penghapusan yang sudah disetujui ----------------
const sedangDiproses = new Set();
async function hapusKunciPeta(jenis, nilai, uid) {
  if (!nilai) return;
  try { const ref = doc(db, 'login_map', await kunciLogin(jenis, nilai)); const d = await getDoc(ref); if (d.exists() && d.data().uid === uid) await deleteDoc(ref); } catch (e) { /* abaikan */ }
}
async function hapusKunciNik(nik, uid) {
  if (!nik) return;
  try { const ref = doc(db, 'nik_terdaftar', await kunciLogin('k', nik)); const d = await getDoc(ref); if (d.exists() && d.data().uid === uid) await deleteDoc(ref); } catch (e) { /* abaikan */ }
}
async function tandaiAkunDihapus(uid) { await setDoc(doc(db, 'akun_dihapus', uid), { tgl: hariIni() }); }

export async function hapusSatuAtlet(id, rantingReq) {
  const [a, p, u] = await Promise.all([getDoc(doc(db, 'anggota', id)), getDoc(doc(db, 'anggota', id, 'pribadi', 'data')), getDoc(doc(db, 'users', id))]);
  const ranting = a.exists() ? a.data().ranting : rantingReq;
  await tandaiAkunDihapus(id); // agar akun login ikut terhapus saat pemiliknya masuk berikutnya
  await bersihkanDataBlacklist(id, ranting); // hasil tes, notifikasi, catatan, kehadiran
  for (const sub of ['pribadi', 'persetujuan']) { try { await deleteDoc(doc(db, 'anggota', id, sub, 'data')); } catch (e) { /* tidak ada */ } }
  const email = u.exists() ? u.data().email : '';
  await hapusKunciPeta('e', email, id); await hapusKunciPeta('m', a.exists() ? a.data().nama : '', id); await hapusKunciPeta('n', p.exists() ? p.data().nik : '', id);
  await hapusKunciNik(p.exists() ? p.data().nik : '', id);
  if (a.exists()) await deleteDoc(doc(db, 'anggota', id));
  if (u.exists()) await deleteDoc(doc(db, 'users', id));
}

export async function jalankanPermintaan(reqDoc) {
  if (sedangDiproses.has(reqDoc.id)) return null;
  sedangDiproses.add(reqDoc.id);
  const r = reqDoc.data(); let sukses = 0; const gagal = [];
  try {
    for (const x of r.daftar || []) {
      try { await hapusSatuAtlet(x.id, r.ranting); sukses++; } catch (e) { gagal.push(`${x.nama}: ${pesanError(e)}`); }
    }
    if (!gagal.length) await updateDoc(doc(db, 'permintaan_hapus', reqDoc.id), { status: 'selesai', selesaiPada: serverTimestamp() });
    try { const s = await getDocs(query(collection(db, 'anggota'), where('ranting', '==', r.ranting))); await sinkronStatistik(r.ranting, s.docs.map((d) => ({ id: d.id, ...d.data() }))); } catch (e) { /* abaikan */ }
  } finally { sedangDiproses.delete(reqDoc.id); }
  return { sukses, gagal, ranting: r.ranting };
}

// Dipasang untuk admin: setiap permintaan yang sudah disetujui pelatih langsung dijalankan.
export function pantauPenghapusanAdmin() {
  return onSnapshot(query(collection(db, 'permintaan_hapus'), where('status', '==', 'disetujui')), async (snap) => {
    for (const d of snap.docs) {
      const h = await jalankanPermintaan(d);
      if (!h) continue;
      toast(h.gagal.length ? `Penghapusan ${namaRanting(h.ranting)} sebagian gagal: ${h.gagal[0]}` : `${h.sukses} atlet ${namaRanting(h.ranting)} dihapus beserta akunnya.`, h.gagal.length > 0);
    }
  }, () => {});
}

// ---------------- admin: menghapus pelatih yang sudah dicabut ----------------
export async function hapusPelatih(uid) {
  const [u, p] = await Promise.all([getDoc(doc(db, 'users', uid)), getDoc(doc(db, 'pelatih', uid))]);
  if (u.exists() && (u.data().role === 'pelatih' || (u.data().rantingList || []).length)) throw new Error('Pelatih ini masih memegang peran atau ranting. Cabut dulu peran pelatihnya.');
  await tandaiAkunDihapus(uid);
  const email = u.exists() ? u.data().email : (p.exists() ? p.data().email : '');
  const nama = u.exists() ? u.data().nama : (p.exists() ? p.data().nama : '');
  await hapusKunciPeta('e', email, uid); await hapusKunciPeta('m', nama, uid);
  if (p.exists()) { await hapusKunciPeta('n', p.data().nik, uid); await hapusKunciNik(p.data().nik, uid); await deleteDoc(doc(db, 'pelatih', uid)); }
  if (u.exists()) await deleteDoc(doc(db, 'users', uid));
}

// ---------------- pelatih: popup persetujuan ----------------
let popupTerbuka = null;
export function pantauPermintaanPelatih(rantingList) {
  const batal = [];
  (rantingList || []).forEach((r) => {
    batal.push(onSnapshot(query(collection(db, 'permintaan_hapus'), where('ranting', '==', r), where('status', '==', 'menunggu')), (snap) => {
      const d = snap.docs[0]; if (!d) { if (popupTerbuka && popupTerbuka.id === 'x' + r) { popupTerbuka.tutup(); popupTerbuka = null; } return; }
      if (popupTerbuka) return;
      tampilPopup(d, r);
    }, () => {}));
  });
  return () => batal.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } });
}
function tampilPopup(d, r) {
  const x = d.data(); const daftar = x.daftar || [];
  const m = modal(`<h2>Permintaan penghapusan data atlet</h2>
    <div class="ban err">Admin ingin menghapus data <b>${daftar.length} atlet</b> dari ranting <b>${esc(namaRanting(r))}</b>. Seluruh datanya (biodata, hasil tes, absensi, catatan) dan akun login atlet akan dihapus permanen. Setujui?</div>
    <details><summary><b>Lihat detail</b> (daftar atlet yang akan dihapus)</summary><ol style="margin:.5rem 0 0 1.2rem">${daftar.map((a) => `<li>${esc(a.nama)}</li>`).join('')}</ol></details>
    <div class="aksi" style="margin-top:1rem"><button class="bahaya" id="pSetuju">Setuju, hapus</button><button class="alt" id="pTolak">Tidak setuju</button><button class="alt" id="pNanti" type="button">Nanti</button></div>`, { lebar: 560 });
  popupTerbuka = { id: 'x' + r, tutup: m.tutup };
  const selesai = () => { m.tutup(); popupTerbuka = null; };
  $('#pNanti', m.kotak).addEventListener('click', () => { selesai(); });
  const putus = async (status) => {
    if (status === 'disetujui' && !window.confirm(`Yakin menyetujui penghapusan ${daftar.length} atlet? Tindakan ini tidak dapat dibatalkan.`)) return;
    try { await updateDoc(doc(db, 'permintaan_hapus', d.id), { status, diputuskanOleh: auth.currentUser.uid, diputuskanPada: serverTimestamp() }); toast(status === 'disetujui' ? 'Anda menyetujui. Admin akan menjalankan penghapusan.' : 'Permintaan ditolak. Data tidak dihapus.'); selesai(); }
    catch (e) { toast(pesanError(e), true); }
  };
  $('#pSetuju', m.kotak).addEventListener('click', () => putus('disetujui'));
  $('#pTolak', m.kotak).addEventListener('click', () => putus('ditolak'));
}

// ---------------- pembersihan bukti izin/sakit > 30 hari ----------------
// Hanya keterangan, alasan, dan foto yang dikosongkan; status (present/izin/sakit/absen) tetap tersimpan.
// Dijalankan di browser pelatih (paling sering sekali per hari per ranting) karena aplikasi tidak memakai server terjadwal.
export async function bersihkanBuktiAbsensi(r) {
  const kunci = 'msclub_bersih_' + r;
  try { if (localStorage.getItem(kunci) === hariIni()) return 0; } catch (e) { /* abaikan */ }
  let n = 0;
  try {
    const sesi = await getDocs(query(collection(db, 'absensi_sesi'), where('ranting', '==', r)));
    const batas = Date.now() - HARI30 - 3600000;
    for (const s of sesi.docs) {
      const x = s.data(); if (x.bersih || ms(x.selesaiTs) > batas) continue;
      const h = await getDocs(collection(db, 'absensi_sesi', s.id, 'hadir'));
      for (const e of h.docs) { const y = e.data(); if (y.foto || y.alasan || y.keterangan || y.lokasi) { await updateDoc(e.ref, { keterangan: '', alasan: '', foto: '', lokasi: '' }); n++; } }
      await updateDoc(s.ref, { bersih: true });
    }
    try { localStorage.setItem(kunci, hariIni()); } catch (e) { /* abaikan */ }
  } catch (e) { /* dicoba lagi lain waktu */ }
  return n;
}
void S;
