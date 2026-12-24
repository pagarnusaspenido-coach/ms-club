// Hapus sesi tes. Pelatih menghapus langsung. Aspel mengajukan, sesi dibekukan sampai pelatih menyetujui (popup) atau menolak.
// Dokumen permintaan memakai id yang sama dengan id sesi (permintaan_hapus_sesi/{sesiId}); status 'menunggu' = sesi dibekukan.
import { F, S, $, esc, toast, pesanError, db, auth, modal, namaRanting, tglPanjang } from './state.js';

const { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, serverTimestamp } = F;
const KOLEKSI = 'permintaan_hapus_sesi';

export const adalahAspel = () => !!(S.prof && S.prof.jabatan === 'aspel');

// Menghapus seluruh nilai atlet pada sesi itu (di ranting-ranting sesi), lalu dokumen sesinya.
export async function hapusSesiPermanen(sid, rantingIds) {
  for (const r of [...new Set(rantingIds || [])]) {
    const at = await getDocs(query(collection(db, 'anggota'), where('ranting', '==', r)));
    const ids = at.docs.map((d) => d.id);
    for (let i = 0; i < ids.length; i += 10) {
      await Promise.all(ids.slice(i, i + 10).map((id) => deleteDoc(doc(db, 'anggota', id, 'hasil_tes', sid))));
    }
  }
  await deleteDoc(doc(db, 'tes_sesi', sid));
}

export const teksPeringatan = (s) => `Sesi <b>${esc(s.keterangan)}</b> (${esc(tglPanjang(s.tanggal))}) akan dihapus. <b>Seluruh nilai tes atlet pada sesi ini ikut hilang</b> dan tidak dapat dikembalikan.`;

// Pelatih: hapus langsung (dengan konfirmasi).
export function konfirmasiHapusLangsung(s, sesudah) {
  const m = modal(`<h2>Hapus sesi tes?</h2><div class="ban err">${teksPeringatan(s)}</div>
    <div class="aksi" style="margin-top:1rem"><button class="bahaya" id="hsYa">Ya, hapus sesi</button><button class="alt" id="hsTidak" type="button">Batal</button></div>`, { lebar: 520 });
  $('#hsTidak', m.kotak).addEventListener('click', m.tutup);
  $('#hsYa', m.kotak).addEventListener('click', async () => {
    const b = $('#hsYa', m.kotak); b.disabled = true; b.textContent = 'Menghapus...';
    try { await hapusSesiPermanen(s.id, s.rantingIds); toast('Sesi dan seluruh nilainya dihapus.'); m.tutup(); sesudah(); }
    catch (e) { toast(pesanError(e), true); b.disabled = false; b.textContent = 'Ya, hapus sesi'; }
  });
}

// Aspel: mengajukan. Sesi langsung dibekukan.
export function konfirmasiAjukan(s, sesudah) {
  const m = modal(`<h2>Ajukan penghapusan sesi?</h2><div class="ban err">${teksPeringatan(s)}</div>
    <p>Aspel tidak dapat menghapus langsung. Permintaan dikirim ke pelatih. Selama menunggu, sesi ini <b>dibekukan</b> dan tidak dapat dimasuki. Bila pelatih menolak, sesi dibuka kembali.</p>
    <div class="aksi" style="margin-top:1rem"><button class="bahaya" id="hsYa">Ajukan ke pelatih</button><button class="alt" id="hsTidak" type="button">Batal</button></div>`, { lebar: 520 });
  $('#hsTidak', m.kotak).addEventListener('click', m.tutup);
  $('#hsYa', m.kotak).addEventListener('click', async () => {
    const b = $('#hsYa', m.kotak); b.disabled = true;
    try {
      const ref = doc(db, KOLEKSI, s.id); const ada = await getDoc(ref);
      if (ada.exists() && ada.data().status === 'ditolak') await updateDoc(ref, { status: 'menunggu', dibuatPada: serverTimestamp() });
      else await setDoc(ref, { sesiId: s.id, keterangan: s.keterangan, tanggal: s.tanggal, rantingIds: s.rantingIds, rantingUtama: s.rantingIds[0], status: 'menunggu', dibuatOleh: auth.currentUser.uid, namaPemohon: (S.prof && S.prof.nama) || '', dibuatPada: serverTimestamp() });
      toast('Permintaan dikirim ke pelatih. Sesi dibekukan.'); m.tutup(); sesudah();
    } catch (e) { toast(pesanError(e), true); b.disabled = false; }
  });
}

// Aspel: membatalkan permintaan sendiri (atau menutup pemberitahuan penolakan).
export async function batalkanAjuan(sid) { await deleteDoc(doc(db, KOLEKSI, sid)); }

// Status permintaan untuk satu sesi (null bila tidak ada).
export async function statusAjuan(sid) {
  try { const d = await getDoc(doc(db, KOLEKSI, sid)); return d.exists() ? d.data() : null; } catch (e) { return null; }
}
export async function sesiBeku(sid) { const a = await statusAjuan(sid); return !!(a && a.status === 'menunggu'); }
// Permintaan milik aspel yang sedang login: { sesiId: data }
export async function ajuanSaya() {
  const out = {};
  try { const s = await getDocs(query(collection(db, KOLEKSI), where('dibuatOleh', '==', auth.currentUser.uid))); s.docs.forEach((d) => { out[d.id] = d.data(); }); } catch (e) { /* abaikan */ }
  return out;
}

// ---------------- pelatih: popup persetujuan ----------------
let popup = null;
export function pantauHapusSesi(rantingList) {
  const batal = [];
  const milikSaya = (x) => (x.rantingIds || []).every((r) => (rantingList || []).includes(r));
  (rantingList || []).forEach((r) => {
    batal.push(onSnapshot(query(collection(db, KOLEKSI), where('rantingUtama', '==', r), where('status', '==', 'menunggu')), (snap) => {
      const d = snap.docs.find((x) => milikSaya(x.data()));
      if (!d) { if (popup && popup.r === r) { popup.tutup(); popup = null; } return; }
      if (popup) return;
      tampil(d, r);
    }, () => {}));
  });
  return () => batal.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } });
}
function tampil(d, r) {
  const x = d.data();
  const m = modal(`<h2>Permintaan hapus sesi tes</h2>
    <div class="ban err">Aspel <b>${esc(x.namaPemohon || '-')}</b> ingin menghapus sesi <b>${esc(x.keterangan)}</b> (${esc(tglPanjang(x.tanggal))}), ranting ${esc((x.rantingIds || []).map(namaRanting).join(', '))}.<br><b>Seluruh nilai tes atlet pada sesi ini akan hilang</b> dan tidak dapat dikembalikan. Sesi sedang dibekukan. Setujui?</div>
    <div class="aksi" style="margin-top:1rem"><button class="bahaya" id="hsSetuju">Ya, hapus sesi</button><button class="alt" id="hsTolak">Tidak, batalkan</button></div>`, { lebar: 560 });
  popup = { r, tutup: m.tutup };
  const selesai = () => { m.tutup(); popup = null; };
  const putus = async (status) => {
    const b1 = $('#hsSetuju', m.kotak), b2 = $('#hsTolak', m.kotak); b1.disabled = true; b2.disabled = true;
    try {
      await updateDoc(doc(db, KOLEKSI, d.id), { status, diputuskanOleh: auth.currentUser.uid, diputuskanPada: serverTimestamp() });
      if (status === 'disetujui') {
        await hapusSesiPermanen(x.sesiId, x.rantingIds);
        await deleteDoc(doc(db, KOLEKSI, d.id));
        toast('Sesi dan seluruh nilainya dihapus.');
      } else toast('Permintaan ditolak. Sesi dibuka kembali.');
      selesai();
    } catch (e) { toast(pesanError(e), true); b1.disabled = false; b2.disabled = false; }
  };
  $('#hsSetuju', m.kotak).addEventListener('click', () => putus('disetujui'));
  $('#hsTolak', m.kotak).addEventListener('click', () => putus('ditolak'));
}
