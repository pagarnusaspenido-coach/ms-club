// Admin: keanggotaan (ranting, siswa, pelatih, operator), norma tes dan bank latihan, konfigurasi AI, kelola web.
import {
  F, S, $, $$, esc, fns, sub, hariIni, urutNama, toast, pesanError, kerangka, muatRef, muatPublik, db, auth, judul, namaRanting, hitungUmurIso, lencanaStatus, pasangUnggahFoto, urlAman,
  pasangSandi, kekuatanSandi, emailSintetis, sinkronStatistik, tglJam, gambarAman, modal,
} from './state.js';
import { KELOMPOK, TES_DEFAULT, USIA_DEFAULT, BANK_DEFAULT, buatNormaContoh } from './norms.js';
import { CFG_DEFAULT } from './engine.js';
import { buatAkunOrang, klaimNik, SANDI_PELATIH, emailUntukAtlet } from './akun.js';
import { tanyaGemini, lupakanKunci } from './gemini.js';
import { ajukanHapusAtlet, hapusPelatih, jalankanPermintaan } from './hapus.js';
import { ubahStatus, dialogData, dialogSurat } from './halaman-atlet-pelatih.js';

const { collection, doc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, query, where } = F;

const tabs = (daftar, aktif, dasar) => `<div class="tab">${daftar.map(([k, n]) => `<a href="#/${dasar}/${k}" class="${aktif === k ? 'on' : ''}">${n}</a>`).join('')}</div>`;
const ID_ADMIN_BATAS = { operator: 2 };

// =================== KEANGGOTAAN ===================
export async function halamanAdminKeanggotaan(sub = 'siswa') {
  kerangka(`${judul('Keanggotaan', 'Administrasi siswa, pelatih, dan operator.')}${tabs([['siswa', 'Siswa'], ['pelatih', 'Pelatih'], ['operator', 'Operator'], ['ranting', 'Ranting'], ['hapus', 'Penghapusan']], sub, 'admin/keanggotaan')}<div id="isi"><p class="loading">Memuat...</p></div>`, 'admin/keanggotaan');
  try {
    if (sub === 'ranting') return await tabRanting();
    if (sub === 'pelatih') return await tabPelatih();
    if (sub === 'operator') return await tabOperator();
    if (sub === 'hapus') return await tabHapus();
    return await tabSiswa();
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

async function tabRanting() {
  const isi = $('#isi');
  const gambar = () => {
    isi.innerHTML = `<div class="card"><h3>Tambah ranting/rayon</h3><form id="fr" novalidate><div class="row"><div><label for="rn">Nama ranting</label><input id="rn" required maxlength="80"></div><div><label for="rl">Lokasi (opsional)</label><input id="rl" maxlength="150"></div></div><button type="submit">Tambah</button></form></div>
      <div class="card"><div class="gulir"><table><tr><th>Nama</th><th>Lokasi</th><th></th></tr>${S.ranting.map((r) => `<tr><td><b>${esc(r.nama)}</b></td><td>${esc(r.lokasi || '-')}</td><td><button class="kecil alt ed" data-id="${esc(r.id)}">Ubah</button></td></tr>`).join('') || '<tr><td colspan="3">Belum ada ranting.</td></tr>'}</table></div></div>`;
    $('#fr').addEventListener('submit', async (e) => { e.preventDefault(); try { await addDoc(collection(db, 'ranting'), { nama: $('#rn').value.trim(), lokasi: $('#rl').value.trim() }); await muatPublik(); toast('Ranting ditambahkan.'); gambar(); } catch (er) { toast(pesanError(er), true); } });
    $$('.ed', isi).forEach((b) => b.addEventListener('click', async () => {
      const r = S.ranting.find((x) => x.id === b.dataset.id);
      const nama = window.prompt('Nama ranting:', r.nama); if (nama == null || !nama.trim()) return;
      const lok = window.prompt('Lokasi:', r.lokasi || ''); if (lok == null) return;
      try { await updateDoc(doc(db, 'ranting', r.id), { nama: nama.trim(), lokasi: lok.trim() }); await muatPublik(); toast('Tersimpan.'); gambar(); } catch (er) { toast(pesanError(er), true); }
    }));
  };
  gambar();
}

// menulis ulang statistik publik semua ranting dari data anggota
async function sinkronSemua(list) {
  for (const r of S.ranting) await sinkronStatistik(r.id, list.filter((a) => a.ranting === r.id));
}

async function tabSiswa() {
  const isi = $('#isi');
  const sn = await getDocs(collection(db, 'anggota'));
  let list = sn.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutNama);
  sinkronSemua(list); // angka halaman publik otomatis disamakan dengan data sebenarnya setiap tab ini dibuka
  const f = { ranting: '', status: '', q: '' };
  const pilih = new Set();
  const gambar = () => {
    const t = list.filter((a) => (!f.ranting || a.ranting === f.ranting) && (!f.status || a.status === f.status) && (!f.q || String(a.nama).toLowerCase().includes(f.q.toLowerCase())));
    const hit = (s) => list.filter((a) => a.status === s).length;
    isi.innerHTML = `<div class="grid g4"><div class="stat"><b>${hit('aktif')}</b><span>Aktif</span></div><div class="stat"><b>${hit('pending')}</b><span>Menunggu</span></div><div class="stat"><b>${hit('nonaktif')}</b><span>Nonaktif</span></div><div class="stat"><b>${hit('blacklist')}</b><span>Blacklist</span></div></div><br>
      <div class="card"><div class="row"><div><label for="fq">Cari nama</label><input id="fq" value="${esc(f.q)}"></div><div><label for="fr">Ranting</label><select id="fr"><option value="">Semua</option>${S.ranting.map((r) => `<option value="${esc(r.id)}" ${f.ranting === r.id ? 'selected' : ''}>${esc(r.nama)}</option>`).join('')}</select></div>
        <div><label for="fs">Status</label><select id="fs"><option value="">Semua</option>${['pending', 'aktif', 'nonaktif', 'blacklist'].map((x) => `<option ${f.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
      <div class="gulir" style="margin-top:.6rem"><table><tr><th></th><th>Nama</th><th>Ranting</th><th>Usia</th><th>JK</th><th>Status</th><th>Ubah status</th><th>Pindah ranting</th><th></th></tr>
      ${t.slice(0, 200).map((a) => `<tr><td><input type="checkbox" class="pc" data-id="${esc(a.id)}" ${pilih.has(a.id) ? 'checked' : ''} aria-label="Pilih ${esc(a.nama)}"></td><td><b>${esc(a.nama)}</b></td><td>${esc(namaRanting(a.ranting))}</td><td>${hitungUmurIso(a.tglLahir) ?? '-'}</td><td>${esc(a.jk)}</td><td>${lencanaStatus(a.status)}</td>
        <td><select class="us" data-id="${esc(a.id)}" data-lama="${esc(a.status)}">${['pending', 'aktif', 'nonaktif', 'blacklist'].map((x) => `<option ${a.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
        <td><select class="ur" data-id="${esc(a.id)}">${S.ranting.map((r) => `<option value="${esc(r.id)}" ${a.ranting === r.id ? 'selected' : ''}>${esc(r.nama)}</option>`).join('')}</select></td>
        <td><div class="aksi"><button class="kecil alt dt" data-id="${esc(a.id)}">Lihat data</button><button class="kecil alt sp" data-id="${esc(a.id)}">Surat</button></div></td></tr>`).join('') || '<tr><td colspan="9">Tidak ada data.</td></tr>'}</table></div>
      <div class="aksi"><button class="bahaya" id="ajuHapus" ${pilih.size ? '' : 'disabled'}>Ajukan penghapusan (${pilih.size} dipilih)</button></div>
      <p class="muted">Penghapusan atlet tidak langsung berjalan: pelatih ranting yang bersangkutan akan menerima permintaan dan harus menyetujuinya lebih dulu.</p>
      ${t.length > 200 ? `<p class="muted">Menampilkan 200 dari ${t.length}. Persempit pencarian.</p>` : ''}<div class="aksi"><button class="alt" id="sk">Perbarui angka halaman Keanggotaan</button><button class="alt" id="kn">Daftarkan NIK yang sudah ada</button></div>
      <p class="muted">Mengubah ranting atlet tidak memindahkan hasil tes lamanya; hasil tes tetap tercatat pada ranting saat tes dilakukan.</p></div>`;
    $('#fq').addEventListener('input', (e) => { f.q = e.target.value; const pos = e.target.selectionStart; gambar(); const el = $('#fq'); el.focus(); el.setSelectionRange(pos, pos); });
    $('#fr').addEventListener('change', (e) => { f.ranting = e.target.value; gambar(); });
    $('#fs').addEventListener('change', (e) => { f.status = e.target.value; gambar(); });
    $$('.us', isi).forEach((s) => s.addEventListener('change', async () => {
      const ok = await ubahStatus(s.dataset.id, s.value, list);
      if (!ok) { s.value = s.dataset.lama; return; }
      list = list.map((a) => (a.id === s.dataset.id ? { ...a, status: s.value } : a)); await sinkronSemua(list); gambar();
    }));
    $$('.ur', isi).forEach((s) => s.addEventListener('change', async () => {
      const a = list.find((x) => x.id === s.dataset.id); if (s.value === a.ranting) return;
      if (!window.confirm(`Pindahkan ${a.nama} ke ${namaRanting(s.value)}?`)) { s.value = a.ranting; return; }
      try { await updateDoc(doc(db, 'anggota', a.id), { ranting: s.value }); list = list.map((x) => (x.id === a.id ? { ...x, ranting: s.value } : x)); await sinkronSemua(list); toast('Ranting diperbarui.'); gambar(); } catch (er) { toast(pesanError(er), true); s.value = a.ranting; }
    }));
    $$('.dt', isi).forEach((b) => b.addEventListener('click', () => dialogData(list.find((a) => a.id === b.dataset.id))));
    $$('.sp', isi).forEach((b) => b.addEventListener('click', () => dialogSurat(list.find((a) => a.id === b.dataset.id))));
    $('#sk').addEventListener('click', async () => { await sinkronSemua(list); toast('Angka Keanggotaan diperbarui.'); });
    $$('.pc', isi).forEach((c) => c.addEventListener('change', () => { if (c.checked) pilih.add(c.dataset.id); else pilih.delete(c.dataset.id); const b = $('#ajuHapus'); b.disabled = !pilih.size; b.textContent = `Ajukan penghapusan (${pilih.size} dipilih)`; }));
    $('#ajuHapus').addEventListener('click', async () => {
      const dipilih = list.filter((a) => pilih.has(a.id)); if (!dipilih.length) return;
      if (!window.confirm(`Ajukan penghapusan ${dipilih.length} atlet?\n\n${dipilih.slice(0, 15).map((a) => '- ' + a.nama).join('\n')}${dipilih.length > 15 ? '\n...' : ''}\n\nPermintaan dikirim ke pelatih ranting masing-masing. Data baru dihapus setelah pelatih menyetujui.`)) return;
      try {
        const h = await ajukanHapusAtlet(dipilih);
        const info = [];
        if (h.dibuat) info.push(`${h.dibuat} permintaan terkirim ke pelatih (lihat tab Penghapusan).`);
        if (h.lewat.length) info.push(`${h.lewat.length} atlet sudah dalam permintaan lain.`);
        if (h.tanpaPelatih.length) info.push(`Ranting tanpa pelatih (tidak bisa diproses): ${h.tanpaPelatih.join(', ')}.`);
        toast(info.join(' ') || 'Tidak ada permintaan baru.', !h.dibuat); if (h.dibuat) { pilih.clear(); gambar(); }
      } catch (er) { toast(pesanError(er), true); }
    });
    // Data lama (sebelum ada pemeriksaan NIK ganda) didaftarkan agar ikut terlindungi. NIK yang bentrok dilaporkan.
    $('#kn').addEventListener('click', async (e) => {
      e.target.disabled = true; let ok = 0; const bentrok = [];
      try {
        const orang = list.map((a) => ({ uid: a.id, nama: a.nama, ref: doc(db, 'anggota', a.id, 'pribadi', 'data') }));
        const ps = await getDocs(collection(db, 'pelatih')); ps.docs.forEach((d) => orang.push({ uid: d.id, nama: d.data().nama + ' (pelatih)', nikLangsung: d.data().nik }));
        for (const o of orang) {
          let nik = o.nikLangsung; if (!nik && o.ref) { const sn = await F.getDoc(o.ref); nik = sn.exists() ? sn.data().nik : ''; }
          if (!nik) continue;
          try { await klaimNik(db, o.uid, nik); ok++; } catch (er) { if (er.code === 'nik-ganda') bentrok.push(o.nama); else throw er; }
        }
        toast(`NIK terdaftar: ${ok}.${bentrok.length ? ' NIK bentrok (dipakai akun lain): ' + bentrok.join(', ') : ''}`, bentrok.length > 0);
      } catch (er) { toast(pesanError(er), true); }
      e.target.disabled = false;
    });
  };
  gambar();
}

// menulis ulang daftar nama pelatih per ranting untuk halaman Keanggotaan publik
async function sinkronPelatih(usersList) {
  const pel = usersList.filter((u) => u.role === 'pelatih' && u.jabatan !== 'aspel'); // aspel tidak ditampilkan
  for (const r of S.ranting) {
    const nama = pel.filter((u) => Array.isArray(u.rantingList) && u.rantingList.includes(r.id)).map((u) => u.nama).sort();
    await setDoc(doc(db, 'statistik_pelatih', r.id), { nama, diperbarui: serverTimestamp() });
  }
}

// Admin menambah pelatih secara manual: akun dibuat dengan sandi bawaan, langsung aktif, ranting dan jabatan langsung ditetapkan.
function dialogTambahPelatih(cek, users, muatUlang) {
  const m = modal(`<h2>Tambah pelatih</h2>
    <p class="muted">Pelatih langsung aktif. Masuk dengan nama lengkap, NIK, atau email, memakai kata sandi awal <b>${esc(SANDI_PELATIH)}</b>, lalu diminta membuat kata sandi baru. Kolom lain (foto, tempat dan tanggal lahir, sabuk, alamat) dilengkapi pelatih sendiri setelah masuk.</p>
    <form id="ftp" novalidate>
      <div class="row"><div><label for="tp_nama">Nama lengkap</label><input id="tp_nama" maxlength="80" required></div>
      <div><label for="tp_nik">NIK (16 digit)</label><input id="tp_nik" inputmode="numeric" maxlength="16" required></div></div>
      <div class="row"><div><label for="tp_email">Email (boleh kosong)</label><input id="tp_email" type="email" maxlength="120"></div>
      <div><label for="tp_wa">No. WhatsApp (boleh kosong)</label><input id="tp_wa" inputmode="tel" maxlength="20"></div>
      <div><label for="tp_nia">NIA (boleh kosong)</label><input id="tp_nia" maxlength="30"></div></div>
      <label>Ranting binaan</label><div id="tp_ranting">${cek('baru')}</div>
      <label for="tp_jb">Jabatan</label><select id="tp_jb"><option value="">Pelatih (nama tampil di profil atlet)</option><option value="aspel">Aspel (asisten pelatih, nama tidak tampil)</option></select>
      <p class="muted">Bila email kosong, akun dibuat dengan NIK sebagai pengenal masuk.</p>
      <div class="aksi"><button type="submit">Tambahkan pelatih</button><button type="button" class="alt" id="tp_batal">Batal</button></div>
    </form>`, { lebar: 640 });
  $('#tp_batal', m.kotak).addEventListener('click', m.tutup);
  $('#ftp', m.kotak).addEventListener('submit', async (e) => {
    e.preventDefault();
    const g = (k) => $('#tp_' + k, m.kotak).value.trim();
    const nama = g('nama'), nik = g('nik'), emailIsi = g('email').toLowerCase(), wa = g('wa'), nia = g('nia'), jb = g('jb');
    const rl = $$('.pg', m.kotak).filter((c) => c.checked).map((c) => c.value);
    if (!nama) { toast('Nama lengkap wajib diisi.', true); return; }
    if (!/^\d{16}$/.test(nik)) { toast('NIK harus 16 digit angka.', true); return; }
    if (emailIsi && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailIsi)) { toast('Email tidak valid.', true); return; }
    if (wa && !/^[0-9+][0-9 \-]{7,18}$/.test(wa)) { toast('Nomor WhatsApp tidak valid.', true); return; }
    if (!rl.length) { toast('Pilih minimal satu ranting binaan.', true); return; }
    const email = emailUntukAtlet(emailIsi, nik);
    if (users.some((u) => String(u.email).toLowerCase() === email)) { toast('Email atau NIK ini sudah dipakai akun lain.', true); return; }
    const btn = $('#ftp button[type=submit]', m.kotak); btn.disabled = true; S.sibuk = true;
    let uid = null;
    try {
      uid = await buatAkunOrang({
        email, sandi: SANDI_PELATIH, nama, nik, wajibGanti: true,
        sesudah: async (k, id) => setDoc(doc(k.db, 'pelatih', id), {
          nama, email: emailIsi, nik, nia, noWa: wa, tempatLahir: '', tglLahir: '', jk: 'L', sabuk: '', alamat: '', foto: '',
          rantingMinta: rl.map(namaRanting).join(', ').slice(0, 100), status: 'pending', profilLengkap: false, dibuatPada: serverTimestamp(), diperbarui: serverTimestamp(),
        }),
      });
      await updateDoc(doc(db, 'users', uid), { role: 'pelatih', jabatan: jb, rantingList: rl });
      await updateDoc(doc(db, 'pelatih', uid), { status: 'aktif' });
      m.tutup(); toast(`Pelatih ${nama} ditambahkan dan langsung aktif. Kata sandi awal: ${SANDI_PELATIH}.`);
      await muatUlang();
    } catch (er) {
      toast(er && er.uid ? `Akun terbuat tetapi pengaturan belum selesai: ${pesanError(er)}. Cek daftar "Menunggu persetujuan" lalu setujui manual.` : pesanError(er), true);
      btn.disabled = false;
    } finally { S.sibuk = false; }
  });
}

async function tabPelatih() {
  const isi = $('#isi');
  const [us, ps] = await Promise.all([getDocs(collection(db, 'users')), getDocs(collection(db, 'pelatih'))]);
  let users = us.docs.map((d) => ({ id: d.id, ...d.data() }));
  sinkronPelatih(users).catch(() => {}); // daftar pelatih publik otomatis disamakan
  const pelatih = ps.docs.map((d) => ({ id: d.id, ...d.data() }));
  const cek = (id, pilih = []) => S.ranting.map((r) => `<label style="display:inline-block;margin:.1rem .8rem .1rem 0;font-weight:500"><input type="checkbox" class="pg" value="${esc(r.id)}" ${pilih.includes(r.id) ? 'checked' : ''}> ${esc(r.nama)}</label>`).join('') || '<span class="muted">Buat ranting dulu.</span>';
  const menunggu = pelatih.filter((p) => p.status === 'pending');
  const aktif = users.filter((u) => u.role === 'pelatih').sort(urutNama);
  isi.innerHTML = `<div class="card"><div class="aksi"><button id="tambahPel">+ Tambah pelatih</button></div><p class="muted">Pelatih yang ditambahkan admin langsung aktif tanpa persetujuan. Kata sandi awalnya <b>${esc(SANDI_PELATIH)}</b> (huruf kecil semua, tanpa spasi) dan wajib diganti saat masuk pertama. Pelatih yang mendaftar sendiri tetap menunggu persetujuan di bawah.</p></div>${menunggu.length ? `<div class="card"><h3>Menunggu persetujuan (${menunggu.length})</h3>${menunggu.map((p) => `<div class="card" data-p="${esc(p.id)}" style="box-shadow:none"><div class="aksi" style="gap:1rem"><div class="pratinjau">${p.foto ? `<img src="${esc(gambarAman(p.foto))}" alt="">` : '<span class="muted">tanpa foto</span>'}</div>
        <div><b>${esc(p.nama)}</b><div class="muted">${esc(p.email)}</div><div class="muted">Biodata lengkap diisi pelatih saat pertama kali masuk setelah disetujui.</div></div></div>
        <label>Tetapkan ranting binaan</label><div>${cek(p.id)}</div><label for="jb_${esc(p.id)}">Jabatan</label><select class="jb" id="jb_${esc(p.id)}"><option value="">Pelatih (nama tampil di profil atlet)</option><option value="aspel">Aspel (asisten pelatih, nama tidak tampil)</option></select><div class="aksi"><button class="kecil hijau setuju">Setujui sebagai pelatih</button><button class="kecil bahaya alt tolak">Tolak</button></div></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Pelatih dan aspel aktif (${aktif.length})</h3>${aktif.map((u) => `<div class="card" data-u="${esc(u.id)}" style="box-shadow:none"><b>${esc(u.nama)}</b> ${u.jabatan === 'aspel' ? '<span class="pill pill-kuning">Aspel</span>' : ''} <span class="muted">${esc(String(u.email).endsWith('@msclub.invalid') ? 'masuk dengan NIK' : u.email)}</span><div>${cek(u.id, u.rantingList || [])}</div>
      <label>Jabatan</label><select class="jb"><option value="" ${u.jabatan === 'aspel' ? '' : 'selected'}>Pelatih (nama tampil di profil atlet)</option><option value="aspel" ${u.jabatan === 'aspel' ? 'selected' : ''}>Aspel (asisten pelatih, nama tidak tampil)</option></select>
      <div class="aksi"><button class="kecil simpan">Simpan ranting dan jabatan</button><button class="kecil alt lihatP">Lihat detail</button><button class="kecil bahaya alt cabut">Cabut peran pelatih</button></div></div>`).join('') || '<p class="muted">Belum ada pelatih aktif.</p>'}</div>
    ${(() => { const mantan = pelatih.filter((p) => ['nonaktif', 'ditolak'].includes(p.status) && !(users.find((u) => u.id === p.id && u.role === 'pelatih'))); return mantan.length ? `<div class="card"><h3>Mantan pelatih (${mantan.length})</h3><p class="muted">Pelatih yang sudah dicabut atau ditolak dan tidak terikat ranting. Hapus data dan akunnya bila sudah tidak diperlukan.</p>${mantan.map((p) => `<div class="aksi" style="justify-content:space-between;border-bottom:1px solid var(--garis);padding:.4rem 0"><span><b>${esc(p.nama)}</b> <span class="muted">${esc(p.email || '')} · ${esc(p.status)}</span></span><button class="kecil bahaya hpl" data-id="${esc(p.id)}" data-nama="${esc(p.nama)}">Hapus data dan akun</button></div>`).join('')}</div>` : ''; })()}
    <p class="muted">Pelatih tidak dapat mengubah ranting sendiri. Ranting yang ditetapkan di sini menentukan atlet dan data yang dapat dikelola pelatih.</p>`;
  $('#tambahPel', isi).addEventListener('click', () => dialogTambahPelatih(cek, users, muatUlangDaftar));
  $$('.hpl', isi).forEach((b) => b.addEventListener('click', async () => {
    if (!window.confirm(`Hapus seluruh data dan akun login ${b.dataset.nama}? Tindakan ini tidak dapat dibatalkan.`)) return;
    b.disabled = true;
    try { await hapusPelatih(b.dataset.id); toast('Data pelatih dihapus. Akun login ikut terhapus begitu pemiliknya membuka halaman masuk satu kali (atau hapus di Firebase Console).'); await sinkronPelatih(users.filter((u) => u.id !== b.dataset.id)); halamanAdminKeanggotaan('pelatih'); }
    catch (er) { toast(pesanError(er), true); b.disabled = false; }
  }));
  const ambil = (el) => $$('.pg', el).filter((c) => c.checked).map((c) => c.value);
  const muatUlang = async () => { await sinkronPelatih(users); halamanAdminKeanggotaan('pelatih'); };
  const muatUlangDaftar = async () => { try { const u2 = await getDocs(collection(db, 'users')); await sinkronPelatih(u2.docs.map((d) => ({ id: d.id, ...d.data() }))); } catch (e) { /* daftar publik disamakan lain kali */ } halamanAdminKeanggotaan('pelatih'); };
  $$('[data-p]', isi).forEach((el) => {
    $('.setuju', el).addEventListener('click', async () => {
      const rl = ambil(el); if (!rl.length) { toast('Pilih minimal satu ranting.', true); return; }
      try {
        const jb = $('.jb', el).value;
        await updateDoc(doc(db, 'users', el.dataset.p), { role: 'pelatih', jabatan: jb, rantingList: rl });
        await updateDoc(doc(db, 'pelatih', el.dataset.p), { status: 'aktif' });
        users = users.map((u) => (u.id === el.dataset.p ? { ...u, role: 'pelatih', jabatan: jb, rantingList: rl } : u)); toast(jb === 'aspel' ? 'Disetujui sebagai Aspel.' : 'Pelatih disetujui.'); await muatUlang();
      } catch (er) { toast(pesanError(er), true); }
    });
    $('.tolak', el).addEventListener('click', async () => { if (!window.confirm('Tolak pendaftaran pelatih ini?')) return; try { await updateDoc(doc(db, 'pelatih', el.dataset.p), { status: 'ditolak' }); toast('Ditolak.'); halamanAdminKeanggotaan('pelatih'); } catch (er) { toast(pesanError(er), true); } });
  });
  $$('[data-u]', isi).forEach((el) => {
    $('.simpan', el).addEventListener('click', async () => {
      const rl = ambil(el); if (!rl.length) { toast('Pelatih harus memegang minimal satu ranting.', true); return; }
      const jb = $('.jb', el).value;
      try { await updateDoc(doc(db, 'users', el.dataset.u), { rantingList: rl, jabatan: jb }); users = users.map((u) => (u.id === el.dataset.u ? { ...u, rantingList: rl, jabatan: jb } : u)); toast('Tersimpan.'); await muatUlang(); } catch (er) { toast(pesanError(er), true); }
    });
    $('.lihatP', el).addEventListener('click', () => {
      const u = users.find((x) => x.id === el.dataset.u) || {}; const p = pelatih.find((x) => x.id === el.dataset.u) || {};
      const baris = (k, v) => `<tr><th style="width:42%;text-align:left">${esc(k)}</th><td>${v === '' || v == null ? '<span class="muted">belum diisi</span>' : esc(v)}</td></tr>`;
      const rl = (u.rantingList || []).map(namaRanting).join(', ');
      const m = modal(`<h2>${esc(p.nama || u.nama)} ${u.jabatan === 'aspel' ? '<span class="pill pill-kuning">Aspel</span>' : ''}</h2>
        ${p.profilLengkap ? '' : '<div class="ban">Pelatih ini belum melengkapi biodatanya.</div>'}
        <div class="aksi" style="gap:1rem;align-items:flex-start"><div class="pratinjau">${p.foto ? `<img src="${esc(gambarAman(p.foto))}" alt="Foto">` : '<span class="muted">tanpa foto</span>'}</div>
        <div class="gulir" style="flex:1"><table>${baris('Ranting dibina', rl)}${baris('Jabatan', u.jabatan === 'aspel' ? 'Aspel (asisten pelatih)' : 'Pelatih')}${baris('NIK', p.nik)}${baris('NIA', p.nia)}${baris('Email', p.email || u.email)}
        ${baris('Tempat, tanggal lahir', [p.tempatLahir, p.tglLahir].filter(Boolean).join(', '))}${baris('Jenis kelamin', p.jk === 'L' ? 'Laki-laki' : p.jk === 'P' ? 'Perempuan' : '')}${baris('Tingkat sabuk', p.sabuk)}${baris('No. WhatsApp', p.noWa)}${baris('Alamat domisili', p.alamat)}</table></div></div>
        <div class="aksi"><button type="button" class="alt" id="tb">Tutup</button></div>`, { lebar: 760 });
      $('#tb', m.kotak).addEventListener('click', m.tutup);
    });
    $('.cabut', el).addEventListener('click', async () => {
      if (!window.confirm('Cabut peran pelatih? Akun kembali menjadi akun biasa tanpa akses ranting.')) return;
      try { await updateDoc(doc(db, 'users', el.dataset.u), { role: 'anggota', jabatan: '', rantingList: [] }); await updateDoc(doc(db, 'pelatih', el.dataset.u), { status: 'nonaktif' }).catch(() => {}); users = users.map((u) => (u.id === el.dataset.u ? { ...u, role: 'anggota', rantingList: [] } : u)); toast('Peran dicabut.'); await muatUlang(); } catch (er) { toast(pesanError(er), true); }
    });
  });
}

// Daftar permintaan penghapusan atlet dan penghapusan pelatih yang sudah dicabut.
async function tabHapus() {
  const isi = $('#isi');
  const LABEL = { menunggu: '<span class="pill pill-kuning">Menunggu pelatih</span>', disetujui: '<span class="pill pill-hijau">Disetujui, diproses</span>', ditolak: '<span class="pill pill-merah">Ditolak pelatih</span>', selesai: '<span class="pill pill-abu">Selesai</span>', dibatalkan: '<span class="pill pill-abu">Dibatalkan</span>' };
  const gambar = (docs) => {
    const urut = docs.slice().sort((a, b) => (b.data().dibuatPada ? b.data().dibuatPada.toMillis() : 0) - (a.data().dibuatPada ? a.data().dibuatPada.toMillis() : 0));
    isi.innerHTML = `<div class="card"><h3>Permintaan penghapusan atlet</h3><div class="gulir"><table><tr><th>Tanggal</th><th>Ranting</th><th>Atlet</th><th>Status</th><th></th></tr>
      ${urut.map((d) => { const x = d.data(); return `<tr><td>${esc(tglJam(x.dibuatPada))}</td><td>${esc(namaRanting(x.ranting))}</td>
        <td><details><summary>${(x.daftar || []).length} atlet</summary><ol style="margin:.3rem 0 0 1.1rem">${(x.daftar || []).map((a) => `<li>${esc(a.nama)}</li>`).join('')}</ol></details></td><td>${LABEL[x.status] || esc(x.status)}</td>
        <td><div class="aksi">${x.status === 'disetujui' ? `<button class="kecil jl" data-id="${esc(d.id)}">Jalankan sekarang</button>` : ''}${['menunggu', 'ditolak'].includes(x.status) ? `<button class="kecil alt bt" data-id="${esc(d.id)}">Batalkan</button>` : ''}${['selesai', 'ditolak', 'dibatalkan'].includes(x.status) ? `<button class="kecil alt hr" data-id="${esc(d.id)}">Hapus riwayat</button>` : ''}</div></td></tr>`; }).join('') || '<tr><td colspan="5">Belum ada permintaan.</td></tr>'}</table></div>
      <p class="muted">Alur: admin memilih atlet di tab Siswa, pelatih ranting menerima popup dan menyetujui, lalu data atlet dan akun loginnya dihapus otomatis saat halaman admin terbuka. Email login atlet dilepaskan (dapat dipakai mendaftar lagi) begitu atlet itu membuka halaman masuk satu kali; atau hapus langsung di Firebase Console, Authentication.</p></div>`;
    $$('.bt', isi).forEach((b) => b.addEventListener('click', async () => { try { await updateDoc(doc(db, 'permintaan_hapus', b.dataset.id), { status: 'dibatalkan' }); toast('Permintaan dibatalkan.'); } catch (e) { toast(pesanError(e), true); } }));
    $$('.hr', isi).forEach((b) => b.addEventListener('click', async () => { try { await deleteDoc(doc(db, 'permintaan_hapus', b.dataset.id)); } catch (e) { toast(pesanError(e), true); } }));
    $$('.jl', isi).forEach((b) => b.addEventListener('click', async () => { const d = docs.find((x) => x.id === b.dataset.id); b.disabled = true; try { const h = await jalankanPermintaan(d); if (h) toast(h.gagal.length ? 'Sebagian gagal: ' + h.gagal[0] : `${h.sukses} atlet dihapus.`, h.gagal.length > 0); } catch (e) { toast(pesanError(e), true); } finally { b.disabled = false; } }));
  };
  sub(F.onSnapshot(collection(db, 'permintaan_hapus'), (s) => gambar(s.docs), (e) => { isi.innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}

async function tabOperator() {
  const isi = $('#isi');
  const us = await getDocs(query(collection(db, 'users'), where('role', 'in', ['operator', 'admin'])));
  const semua = us.docs.map((d) => ({ id: d.id, ...d.data() }));
  const ops = semua.filter((u) => u.role === 'operator'); const adm = semua.filter((u) => u.role === 'admin');
  isi.innerHTML = `<div class="grid g2"><div class="card"><h3>Admin</h3>${adm.map((u) => `<p><b>${esc(u.nama)}</b> <span class="muted">${esc(u.email)}</span></p>`).join('') || '<p class="muted">-</p>'}<p class="muted">Hanya ada satu admin. Akun admin dibuat sekali lewat Firebase Console.</p></div>
    <div class="card"><h3>Operator (${ops.length} dari ${ID_ADMIN_BATAS.operator})</h3>${ops.map((u) => `<div class="aksi" style="justify-content:space-between;border-bottom:1px solid var(--garis);padding:.4rem 0"><span><b>${esc(u.nama)}</b> <span class="muted">${esc(u.email)}</span></span><span class="aksi"><label style="display:inline-flex;gap:.3rem;align-items:center;font-weight:500;margin:0"><input type="checkbox" class="kt" data-id="${esc(u.id)}" ${u.kasTim ? 'checked' : ''}> Kelola kas team</label><button class="kecil bahaya alt cabut" data-id="${esc(u.id)}">Cabut</button></span></div>`).join('') || '<p class="muted">Belum ada operator.</p>'}<p class="muted">Centang "Kelola kas team" pada operator yang boleh mengelola kas team (misalnya Operator 1). Operator lain hanya mengelola berita dan poster.</p></div></div>
    <div class="card"><h3>Tambah operator</h3>${ops.length >= ID_ADMIN_BATAS.operator ? '<div class="ban">Batas 2 operator tercapai. Cabut salah satu untuk menambah yang baru.</div>' : `<form id="fo" novalidate>
      <div class="row"><div><label for="on">Nama pengguna (untuk masuk)</label><input id="on" required maxlength="40" placeholder="contoh: operator2" autocapitalize="none"></div><div><label for="op">Kata sandi</label><input id="op" type="password" autocomplete="new-password" required></div></div>
      <button type="submit">Buat akun operator</button><p class="muted">Operator masuk dengan nama pengguna dan kata sandi ini. Operator mengelola berita dan poster; akses kas team diatur lewat centang di daftar operator.</p></form>`}</div>`;
  const fo = $('#fo');
  if (fo) {
    pasangSandi('op');
    fo.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nama = $('#on').value.trim(), pw = $('#op').value;
      if (nama.length < 3 || !/^[A-Za-z0-9_.-]+$/.test(nama)) { toast('Nama pengguna 3+ karakter: huruf, angka, titik, garis bawah, atau strip.', true); return; }
      if (!kekuatanSandi(pw).ok) { toast('Kata sandi terlalu lemah.', true); return; }
      const btn = $('#fo button[type=submit]'); btn.disabled = true;
      try {
        const uid = await buatAkunOrang({ email: emailSintetis(nama), sandi: pw, nama, username: nama, wajibGanti: false });
        await updateDoc(doc(db, 'users', uid), { role: 'operator', rantingList: [] });
        toast('Operator dibuat.'); halamanAdminKeanggotaan('operator');
      } catch (er) { toast(pesanError(er) + (er.uid ? ' (akun terbentuk; atur perannya di Firebase Console)' : ''), true); btn.disabled = false; }
    });
  }
  $$('.kt', isi).forEach((c) => c.addEventListener('change', async () => { try { await updateDoc(doc(db, 'users', c.dataset.id), { kasTim: c.checked }); toast(c.checked ? 'Operator ini kini dapat mengelola kas team.' : 'Akses kas team dicabut.'); } catch (er) { toast(pesanError(er), true); c.checked = !c.checked; } }));
  $$('.cabut', isi).forEach((b) => b.addEventListener('click', async () => { if (!window.confirm('Cabut peran operator?')) return; try { await updateDoc(doc(db, 'users', b.dataset.id), { role: 'anggota', kasTim: false }); toast('Dicabut.'); halamanAdminKeanggotaan('operator'); } catch (er) { toast(pesanError(er), true); } }));
}

// =================== NORMA TES ===================
export async function halamanAdminNorma(sub = 'norma') {
  kerangka(`${judul('Norma tes', 'Norma, kelompok usia, dan bank latihan yang dipakai untuk menghitung kategori dan saran.')}${tabs([['norma', 'Norma'], ['bank', 'Bank latihan'], ['contoh', 'Data contoh']], sub, 'admin/norma')}<div id="isi"><p class="loading">Memuat...</p></div>`, 'admin/norma');
  const isi = $('#isi');
  const perluData = () => { if (!S.seeded) { isi.innerHTML = '<div class="ban">Muat data contoh dulu di tab <a href="#/admin/norma/contoh">Data contoh</a> agar norma dan bank latihan tersimpan di database.</div>'; return true; } return false; };
  try {
    if (sub === 'bank') {
      if (perluData()) return;
      const gambar = () => {
        isi.innerHTML = `<div class="card"><h3>Tambah latihan</h3><form id="fb" novalidate><div class="row"><div><label>Kelompok</label><select id="bk">${KELOMPOK.map((k) => `<option value="${k.id}">${k.nama}</option>`).join('')}</select></div>
          <div><label>Nama latihan</label><input id="bn" required maxlength="100"></div><div><label>Takaran</label><input id="bd" required maxlength="120"></div></div>
          <label><input type="checkbox" id="bu"> Untuk usia dini (bentuk permainan)</label><label><input type="checkbox" id="bb"> Cocok untuk latihan bersama</label><button type="submit">Tambah</button></form></div>
          <div class="card"><div class="gulir"><table><tr><th>Kelompok</th><th>Latihan</th><th>Takaran</th><th>Dini</th><th>Bersama</th><th></th></tr>${S.bank.map((b) => `<tr><td>${esc(KELOMPOK.find((k) => k.id === b.kelompok)?.nama)}</td><td>${esc(b.nama)}</td><td>${esc(b.dosis)}</td><td>${b.untukUsiaDini ? 'ya' : ''}</td><td>${b.bersama ? 'ya' : ''}</td><td><button class="kecil bahaya hp" data-id="${esc(b.id)}">Hapus</button></td></tr>`).join('')}</table></div></div>`;
        $('#fb').addEventListener('submit', async (e) => { e.preventDefault(); try { await addDoc(collection(db, 'bank_latihan'), { kelompok: $('#bk').value, nama: $('#bn').value.trim(), dosis: $('#bd').value.trim(), untukUsiaDini: $('#bu').checked, bersama: $('#bb').checked }); await muatRef(); toast('Ditambahkan.'); gambar(); } catch (er) { toast(pesanError(er), true); } });
        $$('.hp', isi).forEach((b) => b.addEventListener('click', async () => { if (!window.confirm('Hapus latihan ini?')) return; try { await deleteDoc(doc(db, 'bank_latihan', b.dataset.id)); await muatRef(); gambar(); } catch (er) { toast(pesanError(er), true); } }));
      };
      gambar();
    } else if (sub === 'contoh') {
      isi.innerHTML = `<div class="card"><h3>Muat data contoh</h3><p>Menyimpan 12 tes beserta norma <b>contoh</b>, kelompok usia contoh, dan bank latihan contoh ke database. Norma dan bank ini hanya contoh; <b>ganti dengan norma resmi</b> sebelum dipakai untuk penilaian sebenarnya. ${S.seeded ? '<b>Data sudah ada; menekan tombol ini akan menimpa norma, usia, dan ambang.</b>' : ''}</p><button id="sd" class="${S.seeded ? 'bahaya' : ''}">Muat data contoh</button></div>`;
      $('#sd').addEventListener('click', async () => {
        if (S.seeded && !window.confirm('Ini menimpa norma, kelompok usia, dan ambang. Lanjutkan?')) return;
        try {
          const b = writeBatch(db);
          TES_DEFAULT.forEach((t, i) => { const { base, ...meta } = t; b.set(doc(db, 'norma_tes', t.id), { ...meta, urutan: i, norma: buatNormaContoh(t, USIA_DEFAULT) }); });
          if (S.seeded) S.tes.filter((x) => !TES_DEFAULT.some((d) => d.id === x.id)).forEach((x) => b.delete(doc(db, 'norma_tes', x.id)));
          if (!S.seeded) BANK_DEFAULT.forEach((x) => b.set(doc(collection(db, 'bank_latihan')), x));
          b.set(doc(db, 'pengaturan', 'umum'), { kelompokUsia: USIA_DEFAULT, ambang: CFG_DEFAULT });
          b.set(doc(db, 'pengaturan', 'fitur'), { gemini: true, model: S.fitur.model || 'gemini-3.5-flash-lite' }, { merge: true });
          await b.commit(); await muatRef(); toast('Data contoh dimuat.'); halamanAdminNorma('norma');
        } catch (e) { toast(pesanError(e), true); }
      });
    } else {
      if (perluData()) return;
      const gambar = (ti = S.tes[0].id, ui = S.usia[0].id, jk = 'L') => {
        const t = S.tes.find((x) => x.id === ti); const cut = (t.norma && t.norma[`${ui}_${jk}`]) || ['', '', '', ''];
        const label = t.arah === 'tinggi' ? ['K mulai dari', 'C mulai dari', 'B mulai dari', 'SB mulai dari'] : ['SB paling lambat/kecil', 'B paling', 'C paling', 'K paling'];
        isi.innerHTML = `<div class="card"><h3>Edit norma</h3><div class="row"><div><label for="nt">Tes</label><select id="nt">${S.tes.map((x) => `<option value="${esc(x.id)}" ${x.id === ti ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></div>
          <div><label for="nu">Kelompok usia</label><select id="nu">${S.usia.map((x) => `<option value="${esc(x.id)}" ${x.id === ui ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></div>
          <div><label for="nj">Jenis kelamin</label><select id="nj"><option value="L" ${jk === 'L' ? 'selected' : ''}>Laki-laki</option><option value="P" ${jk === 'P' ? 'selected' : ''}>Perempuan</option></select></div></div>
          <p class="muted">${t.arah === 'tinggi' ? 'Makin besar makin baik: isi batas bawah kategori Kurang, Cukup, Baik, Sangat Baik (naik).' : 'Makin kecil makin baik: isi batas atas kategori Sangat Baik, Baik, Cukup, Kurang (naik). Di atas batas terakhir = Sangat Kurang.'} Satuan: ${esc(t.satuan)}.</p>
          <form id="fn" novalidate><div class="row">${cut.map((c, i) => `<div><label for="c${i}">${label[i]}</label><input type="number" step="any" id="c${i}" required value="${esc(c)}"></div>`).join('')}</div><button type="submit">Simpan norma</button></form></div>`;
        ['nt', 'nu', 'nj'].forEach((id) => $('#' + id).addEventListener('change', () => gambar($('#nt').value, $('#nu').value, $('#nj').value)));
        $('#fn').addEventListener('submit', async (e) => {
          e.preventDefault();
          const arr = [0, 1, 2, 3].map((i) => Number($('#c' + i).value));
          if (arr.some((x, i) => Number.isNaN(x) || (i && x <= arr[i - 1]))) { toast('Angka harus terisi dan naik (setiap batas lebih besar dari sebelumnya).', true); return; }
          try { await setDoc(doc(db, 'norma_tes', ti), { norma: { [`${ui}_${jk}`]: arr } }, { merge: true }); t.norma = { ...(t.norma || {}), [`${ui}_${jk}`]: arr }; toast('Norma tersimpan.'); } catch (er) { toast(pesanError(er), true); }
        });
      };
      gambar();
    }
  } catch (e) { isi.innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// =================== KONFIGURASI AI ===================
export function halamanAdminAi() {
  kerangka(`${judul('Konfigurasi AI', 'Pengaturan saran latihan otomatis dan Gemini.')}<div id="isi"></div>`, 'admin/ai');
  $('#isi').innerHTML = `<div class="card"><h3>Gemini</h3><form id="fp" novalidate>
    <label><input type="checkbox" id="g1" ${S.fitur.gemini !== false ? 'checked' : ''}> Aktifkan tombol AI (Gemini) untuk pelatih</label>
    <label for="g2">Nama model Gemini</label><input id="g2" value="${esc(S.fitur.model || '')}" placeholder="contoh: gemini-3.5-flash-lite">
    <h3 style="margin-top:1.2rem">Ambang saran otomatis</h3><div class="row">
      <div><label for="p1">Prioritas jika nilai di bawah</label><input id="p1" type="number" step="0.1" value="${S.cfg.prioritas}"></div>
      <div><label for="p2">Dianggap baik jika sekurangnya</label><input id="p2" type="number" step="0.1" value="${S.cfg.baik}"></div>
      <div><label for="p3">Tidak seimbang jika selisih</label><input id="p3" type="number" step="0.1" value="${S.cfg.seimbang}"></div>
      <div><label for="p4">Naik/turun jika berubah</label><input id="p4" type="number" step="0.1" value="${S.cfg.perkembangan}"></div></div>
    <button type="submit">Simpan pengaturan</button></form></div>
    <div class="card"><h3>Kunci API Gemini</h3>
      <p id="stKunci" class="muted">Memeriksa status kunci...</p>
      <form id="fk" novalidate><label for="k1">Tempel kunci API Gemini</label><input id="k1" type="password" autocomplete="off" maxlength="200" placeholder="AIza...">
        <div class="aksi"><button type="submit">Simpan kunci</button><button type="button" class="alt" id="kUji">Uji sambungan</button><button type="button" class="bahaya alt" id="kHapus">Hapus kunci</button></div></form>
      <details style="margin-top:.8rem"><summary><b>Cara mendapat kunci</b></summary><ol class="muted"><li>Buka <b>aistudio.google.com/apikey</b>, masuk dengan akun Google, lalu tekan <b>Create API key</b>.</li><li>Salin kunci, tempel di kolom di atas, tekan <b>Simpan kunci</b>.</li><li>Tekan <b>Uji sambungan</b>. Jika berhasil, tombol AI di halaman pelatih siap dipakai.</li><li>(Disarankan) Di console.cloud.google.com, menu <b>APIs &amp; Services &gt; Credentials</b>, buka kunci tersebut, pada <i>Application restrictions</i> pilih <b>Websites</b>, lalu tambahkan <code>https://pagarnusaspenido-coach.github.io/*</code>.</li></ol>
      <p class="muted">Kunci disimpan di database dan hanya dapat dibaca oleh admin dan pelatih yang sudah login (bukan pengunjung umum). Kunci tidak ada di file GitHub. Yang dikirim ke Gemini hanya angka tanpa nama atau identitas. Tidak perlu Cloud Functions atau paket Blaze. Saran keamanan: buat kunci tanpa mengaktifkan penagihan (billing) agar tidak mungkin ada tagihan, dan batasi kunci hanya untuk situs Anda (lihat petunjuk di bawah).</p></details></div>`;
  const tampilStatus = () => { $('#stKunci').innerHTML = S.fitur.kunciTerpasang ? `Status: <b style="color:#16a34a">kunci terpasang</b> (berakhiran ${esc(S.fitur.kunciAkhir || '????')}${S.fitur.kunciTgl ? ', diperbarui ' + esc(S.fitur.kunciTgl) : ''}).` : 'Status: <b style="color:#dc2626">kunci belum dipasang</b>. Tombol AI belum bisa dipakai.'; };
  tampilStatus();
  $('#fk').addEventListener('submit', async (e) => {
    e.preventDefault();
    const k = $('#k1').value.trim();
    if (k.length < 20 || /\s/.test(k)) { toast('Kunci tidak valid. Salin ulang kunci API dari Google AI Studio.', true); return; }
    try {
      await setDoc(doc(db, 'rahasia', 'gemini'), { kunci: k, diperbarui: serverTimestamp() });
      await setDoc(doc(db, 'pengaturan', 'fitur'), { kunciTerpasang: true, kunciAkhir: k.slice(-4), kunciTgl: hariIni() }, { merge: true });
      S.fitur = { ...S.fitur, kunciTerpasang: true, kunciAkhir: k.slice(-4), kunciTgl: hariIni() }; $('#k1').value = ''; tampilStatus(); toast('Kunci tersimpan. Tekan Uji sambungan untuk memastikan.');
    } catch (er) { toast(pesanError(er), true); }
  });
  $('#kUji').addEventListener('click', async () => {
    const b = $('#kUji'); b.disabled = true; b.textContent = 'Menguji...';
    try { lupakanKunci(); const r = await tanyaGemini({ scope: 'uji' }); toast('Sambungan Gemini berhasil (model ' + (r.data.model || '-') + ').'); }
    catch (er) { toast('Uji gagal: ' + ((er && er.message) || 'kesalahan') + ' ', true); }
    b.disabled = false; b.textContent = 'Uji sambungan';
  });
  $('#kHapus').addEventListener('click', async () => {
    if (!window.confirm('Hapus kunci Gemini? Tombol AI tidak akan berfungsi sampai kunci baru dipasang.')) return;
    try {
      await deleteDoc(doc(db, 'rahasia', 'gemini'));
      await setDoc(doc(db, 'pengaturan', 'fitur'), { kunciTerpasang: false, kunciAkhir: '', kunciTgl: '' }, { merge: true });
      S.fitur = { ...S.fitur, kunciTerpasang: false }; tampilStatus(); toast('Kunci dihapus.');
    } catch (er) { toast(pesanError(er), true); }
  });
  $('#fp').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const ambang = { ...S.cfg, prioritas: Number($('#p1').value), baik: Number($('#p2').value), seimbang: Number($('#p3').value), perkembangan: Number($('#p4').value) };
      await setDoc(doc(db, 'pengaturan', 'umum'), { kelompokUsia: S.usia, ambang }, { merge: true });
      await setDoc(doc(db, 'pengaturan', 'fitur'), { gemini: $('#g1').checked, model: $('#g2').value.trim() }, { merge: true });
      await muatRef(); toast('Pengaturan tersimpan.');
    } catch (er) { toast(pesanError(er), true); }
  });
}

// =================== KELOLA WEB ===================
export function halamanAdminWeb() {
  kerangka(`${judul('Kelola web', 'Profil tim (bio), logo, footer, dan tautan media sosial.')}<div id="isi"></div>`, 'admin/web');
  const w = S.web;
  $('#isi').innerHTML = `<div class="card"><form id="fw" novalidate>
    <div class="foto-kotak"><div class="pratinjau persegi" id="lg_prev"></div><div><label for="lg_foto">Logo MS CLUB (PNG/JPG dari perangkat)</label><input type="file" id="lg_foto" accept="image/png,image/jpeg"><div class="muted">Logo tampil di setiap navbar sebelum nama tim. Otomatis dikecilkan.</div></div></div>
    <div class="row"><div><label for="w_nama">Nama tim</label><input id="w_nama" maxlength="80" value="${esc(w.namaTim)}"></div><div><label for="w_kontak">Kontak</label><input id="w_kontak" maxlength="100" value="${esc(w.kontak || '')}"></div></div>
    <label for="w_profil">Profil/bio tim</label><textarea id="w_profil" rows="6" maxlength="5000">${esc(w.profil)}</textarea>
    <label for="w_alamat">Alamat</label><input id="w_alamat" maxlength="300" value="${esc(w.alamat || '')}">
    <label for="w_foot">Teks footer</label><input id="w_foot" maxlength="500" value="${esc(w.footer)}">
    <div class="row"><div><label for="w_ig">Instagram (https://...)</label><input id="w_ig" maxlength="200" value="${esc(w.instagram)}"></div><div><label for="w_fb">Facebook (https://...)</label><input id="w_fb" maxlength="200" value="${esc(w.facebook)}"></div><div><label for="w_yt">YouTube (https://...)</label><input id="w_yt" maxlength="200" value="${esc(w.youtube)}"></div></div>
    <button type="submit">Simpan</button></form></div>`;
  const logo = pasangUnggahFoto('lg_foto', 'lg_prev', w.logo || '', { maxDim: 256, maksChar: 85000, png: true });
  $('#fw').addEventListener('submit', async (e) => {
    e.preventDefault();
    const baru = { namaTim: $('#w_nama').value.trim() || 'MS CLUB', profil: $('#w_profil').value, footer: $('#w_foot').value.trim(), instagram: urlAman($('#w_ig').value), facebook: urlAman($('#w_fb').value), youtube: urlAman($('#w_yt').value), logo: logo.ambil(), alamat: $('#w_alamat').value.trim(), kontak: $('#w_kontak').value.trim() };
    try { await setDoc(doc(db, 'pengaturan_web', 'utama'), baru); S.web = { ...S.web, ...baru }; toast('Tersimpan.'); halamanAdminWeb(); } catch (er) { toast(pesanError(er), true); }
  });
}
void hariIni; void auth; void tglJam;
