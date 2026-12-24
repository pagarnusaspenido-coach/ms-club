// Profil pelatih dan profil atlet (CRUD data diri sendiri, kecuali ranting).
import {
  F, S, $, esc, toast, pesanError, kerangka, db, auth, judul, pasangUnggahFoto, gambarAman, namaRanting, rantingSaya, lencanaStatus, tglJam, hitungUmurIso, tglPanjang, berandaPeran,
} from './state.js';
import { formAtletHtml, bacaFormAtlet, pasangAsuransi, formPelatihHtml, bacaFormPelatih } from './form.js';
import { tulisPeta, klaimNik } from './akun.js';

const { doc, getDoc, setDoc, updateDoc, serverTimestamp } = F;

// ---------------- pelatih ----------------
export async function halamanProfilPelatih() {
  kerangka('<p class="loading">Memuat...</p>', 'p/profil');
  const uid = auth.currentUser.uid;
  try {
    const sn = await getDoc(doc(db, 'pelatih', uid));
    const ada = sn.exists();
    const v = ada ? sn.data() : { nama: S.prof.nama, email: S.prof.email, jk: 'L' };
    const rl = rantingSaya();
    const wajib = S.lengkap === false;
    $('#main').innerHTML = `${judul('Profil pelatih', 'Data diri Anda. Ranting binaan ditetapkan admin.')}
      ${wajib ? '<div class="ban">Selamat datang! Pendaftaran Anda sudah disetujui. <b>Lengkapi biodata Anda dahulu</b> (semua kolom kecuali NIA, termasuk foto). Setelah tersimpan, menu lainnya akan terbuka.</div>' : ''}
      <div class="card"><div class="aksi"><div class="pratinjau" id="pf_prev"></div><div><b>${esc(v.nama)}</b><div class="muted">${esc(v.email || '')}</div>
        <div class="chip">Ranting dibina: <b>${rl.length ? rl.map((r) => esc(namaRanting(r))).join(', ') : 'belum ditetapkan admin'}</b></div></div></div></div>
      <div class="card"><form id="fp" novalidate>${formPelatihHtml('pf', v, { emailBaca: true })}
        <div class="aksi"><button type="submit">Simpan perubahan</button><button type="button" class="alt" id="hapusFoto">Hapus foto</button></div></form></div>`;
    const foto = pasangUnggahFoto('pf_foto', 'pf_prev', v.foto || '', { maxDim: 360, maksChar: 90000 });
    $('#hapusFoto').addEventListener('click', () => { foto.hapus(); toast('Foto dihapus dari formulir. Tekan Simpan untuk menerapkan.'); });
    $('#fp').addEventListener('submit', async (e) => {
      e.preventDefault();
      const h = bacaFormPelatih('pf', { lengkapSemua: wajib }); if (h.error) { toast(h.error, true); return; }
      if (wajib && !foto.ambil()) { toast('Foto wajib diunggah.', true); return; }
      const d = h.data; const btn = $('#fp button[type=submit]'); btn.disabled = true;
      try {
        await klaimNik(db, uid, d.nik, v.nik || ''); // NIK harus unik
        const isi = { nama: d.nama, email: v.email || S.prof.email, nik: d.nik, nia: d.nia, tempatLahir: d.tempatLahir, tglLahir: d.tglLahir, jk: d.jk, noWa: d.noWa, sabuk: d.sabuk, alamat: d.alamat, foto: foto.ambil(), profilLengkap: true, diperbarui: serverTimestamp() };
        if (ada) await updateDoc(doc(db, 'pelatih', uid), isi);
        else await setDoc(doc(db, 'pelatih', uid), { ...isi, rantingMinta: rl.map(namaRanting).join(', '), status: 'pending', dibuatPada: serverTimestamp() });
        if (d.nama !== S.prof.nama) { await updateDoc(doc(db, 'users', uid), { nama: d.nama }); S.prof = { ...S.prof, nama: d.nama }; }
        await tulisPeta(db, uid, S.prof.email, { nama: d.nama, nik: d.nik });
        S.lengkap = true;
        if (wajib) { toast('Biodata lengkap. Selamat bekerja!'); location.hash = '#/p/atlet'; S.rute(); return; }
        toast('Profil tersimpan.'); halamanProfilPelatih();
      } catch (err) { toast(pesanError(err), true); btn.disabled = false; }
    });
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------------- atlet ----------------
export async function halamanProfilAtlet() {
  kerangka('<p class="loading">Memuat...</p>', 'a/profil');
  const a = S.atlet; const uid = auth.currentUser.uid;
  try {
    const [ps, cs, pl] = await Promise.all([getDoc(doc(db, 'anggota', uid, 'pribadi', 'data')), getDoc(doc(db, 'anggota', uid, 'persetujuan', 'data')), getDoc(doc(db, 'statistik_pelatih', a.ranting)).catch(() => null)]);
    // Nama pelatih mengikuti ranting (asisten pelatih/aspel tidak ditampilkan).
    const namaPelatih = pl && pl.exists() && Array.isArray(pl.data().nama) && pl.data().nama.length ? pl.data().nama.join(', ') : 'Belum ditetapkan';
    const p = ps.exists() ? ps.data() : {};
    const v = { ...p, nama: a.nama, tglLahir: a.tglLahir, jk: a.jk, sabuk: a.sabuk, ranting: a.ranting, email: S.prof.email };
    const nonaktif = a.status === 'nonaktif';
    const wajib = S.lengkap === false;
    $('#main').innerHTML = `${judul('Profil saya', 'Kelola data diri Anda. Ranting hanya dapat diubah pelatih atau admin.')}
      ${wajib ? '<div class="ban">Selamat datang! Akun Anda sudah disetujui. <b>Lengkapi biodata Anda dahulu</b> (semua kolom kecuali NIA, termasuk foto). Setelah tersimpan, Anda akan diminta membaca dan menandatangani syarat dan ketentuan.</div>' : ''}
      ${nonaktif ? '<div class="ban">Status akun Anda <b>nonaktif</b>: Anda masih bisa melihat data, tetapi tidak dapat absen, mengunduh hasil, atau menerima saran. Hubungi pelatih untuk mengaktifkan kembali.</div>' : ''}
      <div class="card"><div class="aksi"><div class="pratinjau" id="pf_prev"></div><div><b style="font-size:1.1rem">${esc(a.nama)}</b> ${lencanaStatus(a.status)}
        <div class="muted">Ranting ${esc(namaRanting(a.ranting))} · ${hitungUmurIso(a.tglLahir) ?? '-'} tahun</div>
        <div class="muted">Pelatih: <b>${esc(namaPelatih)}</b></div>
        <div class="muted">${cs.exists() ? 'Surat persetujuan ditandatangani ' + esc(tglJam(cs.data().tanggal)) : ''}</div></div></div></div>
      <div class="card"><label for="pf_pelatih">Nama pelatih</label><input id="pf_pelatih" value="${esc(namaPelatih)}" readonly disabled><div class="muted">Otomatis mengikuti ranting/rayon dan tidak dapat diubah.</div><form id="fp" novalidate>${formAtletHtml('pf', v, { rantingList: S.ranting, kunciRanting: true, emailBaca: true })}
        <div class="aksi"><button type="submit">Simpan perubahan</button><button type="button" class="alt" id="hapusFoto">Hapus foto</button></div>
        <p class="muted">Email tidak dapat diubah di sini. Data pribadi (NIK, alamat, WhatsApp, orang tua, foto) hanya terlihat oleh Anda, pelatih ranting Anda, dan admin.</p></form></div>`;
    const foto = pasangUnggahFoto('pf_foto', 'pf_prev', p.foto || '', { maxDim: 360, maksChar: 90000 });
    pasangAsuransi('pf');
    $('#hapusFoto').addEventListener('click', () => { foto.hapus(); toast('Foto dihapus dari formulir. Tekan Simpan untuk menerapkan.'); });
    $('#fp').addEventListener('submit', async (e) => {
      e.preventDefault();
      const h = bacaFormAtlet('pf', { lengkapSemua: wajib }); if (h.error) { toast(h.error, true); return; }
      if (wajib && !foto.ambil()) { toast('Foto wajib diunggah.', true); return; }
      const d = h.data; const btn = $('#fp button[type=submit]'); btn.disabled = true;
      try {
        await klaimNik(db, uid, d.nik, p.nik || ''); // NIK harus unik
        const dasar = { nama: d.nama, tglLahir: d.tglLahir, jk: d.jk, sabuk: d.sabuk, profilLengkap: true };
        if (Object.keys(dasar).some((k) => (a[k] ?? '') !== dasar[k])) await updateDoc(doc(db, 'anggota', uid), dasar);
        await setDoc(doc(db, 'anggota', uid, 'pribadi', 'data'), {
          nik: d.nik, nia: d.nia, tempatLahir: d.tempatLahir, noWa: d.noWa, tinggi: d.tinggi, berat: d.berat, alamat: d.alamat,
          namaOrtu: d.namaOrtu, noWaOrtu: d.noWaOrtu, asuransi: d.asuransi, foto: foto.ambil(), email: S.prof.email || '', diperbarui: serverTimestamp(),
        });
        if (d.nama !== S.prof.nama) { await updateDoc(doc(db, 'users', uid), { nama: d.nama }); S.prof = { ...S.prof, nama: d.nama }; }
        S.atlet = { ...a, ...dasar };
        await tulisPeta(db, uid, S.prof.email, { nama: d.nama, nik: d.nik });
        S.lengkap = true;
        if (wajib) { toast('Biodata lengkap. Lanjut ke syarat dan ketentuan.'); location.hash = berandaPeran(); S.rute(); return; }
        toast('Profil tersimpan.'); halamanProfilAtlet();
      } catch (err) { toast(pesanError(err), true); btn.disabled = false; }
    });
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
void gambarAman; void tglPanjang;
