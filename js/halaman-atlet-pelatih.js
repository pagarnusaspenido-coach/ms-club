// Pelatih: daftar atlet ranting, persetujuan pendaftar, status (aktif/nonaktif/blacklist), tambah manual, impor Excel, surat persetujuan.
import {
  F, S, $, $$, esc, toast, pesanError, kerangka, db, auth, judul, hariIni, rantingAktif, pilihRantingHtml, bindRantingPilih, tanpaRanting, modal, namaRanting,
  hitungUmurIso, lencanaStatus, sinkronStatistik, pasangUnggahFoto, gambarAman, muatXlsx, NIK_OK, WA_OK, ubahAsuransi, unduhTeks, tglJam, sub, SABUK,
} from './state.js';
import { formAtletHtml, bacaFormAtlet, pasangAsuransi } from './form.js';
import { buatAkunOrang, emailUntukAtlet, SANDI_AWAL, nikTerpakai } from './akun.js';
import { isiSurat } from './halaman-auth.js';

const { collection, collectionGroup, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, serverTimestamp } = F;

// Membuat akun dan data atlet sekaligus (dipakai tambah manual dan impor Excel).
export async function tambahAtletDenganAkun(d, ranting) {
  const email = emailUntukAtlet(d.email, d.nik);
  if (!email) throw new Error('Email atau NIK diperlukan untuk membuat akun.');
  const uid = await buatAkunOrang({ email, sandi: SANDI_AWAL, nama: d.nama, nik: d.nik });
  await setDoc(doc(db, 'anggota', uid), { nama: d.nama, tglLahir: d.tglLahir, jk: d.jk, ranting, uid, status: 'aktif', sabuk: d.sabuk || '', profilLengkap: true, dibuatOleh: auth.currentUser.uid, dibuatPada: serverTimestamp() });
  await setDoc(doc(db, 'anggota', uid, 'pribadi', 'data'), {
    nik: d.nik, nia: d.nia || '', tempatLahir: d.tempatLahir || '', noWa: d.noWa || '', tinggi: d.tinggi ?? null, berat: d.berat ?? null, alamat: d.alamat || '',
    namaOrtu: d.namaOrtu || '', noWaOrtu: d.noWaOrtu || '', asuransi: d.asuransi || 'TIDAK', foto: d.foto || '', email: email.endsWith('@msclub.invalid') ? '' : email, diperbarui: serverTimestamp(),
  });
  return uid;
}

// Menghapus data atlet yang diblacklist, kecuali biodata (anggota + pribadi) dan surat persetujuan.
export async function bersihkanDataBlacklist(aid, ranting) {
  const hapusKoleksi = async (ref) => { const s = await getDocs(ref); for (const d of s.docs) await deleteDoc(d.ref); };
  await hapusKoleksi(collection(db, 'anggota', aid, 'hasil_tes'));
  await hapusKoleksi(collection(db, 'anggota', aid, 'notifikasi'));
  for (const p of ['catatan_pelatih', 'tampilan_atlet']) { try { await deleteDoc(doc(db, p, aid)); } catch (e) { /* tidak ada */ } }
  const sesi = await getDocs(query(collection(db, 'absensi_sesi'), where('ranting', '==', ranting)));
  for (const s of sesi.docs) { try { await deleteDoc(doc(db, 'absensi_sesi', s.id, 'hadir', aid)); } catch (e) { /* tidak ada */ } }
}

export function halamanAtletPelatih() {
  const r = rantingAktif();
  kerangka(`${judul('Atlet', 'Atlet ranting Anda. Anda dapat menyetujui pendaftar, mengubah status, memindahkan ranting, dan menambah atlet. Biodata hanya dapat diubah atlet sendiri.')}${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'p/atlet');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = tanpaRanting(); return; }
  let terakhirSig = '';
  sub(onSnapshot(query(collection(db, 'anggota'), where('ranting', '==', r)), (s) => {
    const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    const sig = list.map((a) => a.id + a.status + a.jk).join('|');
    if (sig !== terakhirSig) { terakhirSig = sig; sinkronStatistik(r, list); }
    gambar(list);
  }, (e) => { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));

  function gambar(list) {
    const menunggu = list.filter((a) => a.status === 'pending');
    const lain = list.filter((a) => a.status !== 'pending');
    const hitung = (st) => list.filter((a) => a.status === st).length;
    $('#isi').innerHTML = `<div class="grid g4"><div class="stat"><b>${hitung('aktif')}</b><span>Aktif</span></div><div class="stat"><b>${hitung('nonaktif')}</b><span>Nonaktif</span></div><div class="stat"><b>${menunggu.length}</b><span>Menunggu</span></div><div class="stat"><b>${hitung('blacklist')}</b><span>Blacklist</span></div></div><br>
      ${menunggu.length ? `<div class="card"><h3>Menunggu persetujuan (${menunggu.length})</h3><div class="gulir"><table><tr><th>Nama</th><th>Usia</th><th>JK</th><th></th></tr>${menunggu.map((a) => `<tr><td>${esc(a.nama)}</td><td>${hitungUmurIso(a.tglLahir) ?? '-'}</td><td>${esc(a.jk)}</td>
        <td><div class="aksi"><button class="kecil hijau st" data-id="${esc(a.id)}" data-st="aktif">Setujui</button><button class="kecil bahaya st" data-id="${esc(a.id)}" data-st="blacklist">Tolak</button><button class="kecil alt dt" data-id="${esc(a.id)}">Lihat data</button></div></td></tr>`).join('')}</table></div>
        <p class="muted">Periksa dahulu bahwa pendaftar memang anggota ranting ini. Atlet baru bisa masuk setelah Anda setujui.</p></div>` : ''}
      <div class="card"><div class="aksi"><button id="tambah">+ Tambah atlet</button><button class="alt" id="impor">Impor dari Excel</button></div>
        <p class="muted">Akun yang Anda buat langsung aktif. Kata sandi awal ditetapkan sistem dan wajib diganti atlet saat masuk pertama.</p></div>
      <div class="card"><h3>Daftar atlet (${lain.length})</h3><div class="gulir"><table><tr><th>Nama</th><th>Usia</th><th>JK</th><th>Sabuk</th><th>Status</th><th>Ubah status</th><th>Pindah ranting</th><th></th></tr>
      ${lain.map((a) => `<tr><td><b>${esc(a.nama)}</b></td><td>${hitungUmurIso(a.tglLahir) ?? '-'}</td><td>${esc(a.jk)}</td><td>${esc(a.sabuk || '-')}</td><td>${lencanaStatus(a.status)}</td>
        <td><select class="ubahSt" data-id="${esc(a.id)}" data-lama="${esc(a.status)}" style="min-width:120px">${['aktif', 'nonaktif', 'blacklist'].map((x) => `<option value="${x}" ${a.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
        <td><select class="ur" data-id="${esc(a.id)}" style="min-width:130px">${S.ranting.map((x) => `<option value="${esc(x.id)}" ${a.ranting === x.id ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></td>
        <td><div class="aksi"><button class="kecil alt dt" data-id="${esc(a.id)}">Lihat data</button><button class="kecil alt sp" data-id="${esc(a.id)}">Surat</button></div></td></tr>`).join('') || '<tr><td colspan="8">Belum ada atlet.</td></tr>'}</table></div>
        <p class="muted"><b>Nonaktif</b>: atlet masih bisa masuk tetapi hanya melihat (tanpa absen, unduh hasil, dan saran). <b>Blacklist</b>: atlet tidak bisa masuk dan seluruh data tes, catatan, dan absensinya dihapus (biodata tetap tersimpan).</p></div>`;
    $('#tambah').addEventListener('click', () => dialogTambah(r));
    $('#impor').addEventListener('click', () => dialogImpor(r));
    $$('.st').forEach((b) => b.addEventListener('click', () => ubahStatus(b.dataset.id, b.dataset.st, list)));
    $$('.ubahSt').forEach((s) => s.addEventListener('change', async () => { const ok = await ubahStatus(s.dataset.id, s.value, list); if (!ok) s.value = s.dataset.lama; }));
    $$('.ur').forEach((s2) => s2.addEventListener('change', async () => {
      const a = list.find((x) => x.id === s2.dataset.id);
      if (s2.value === a.ranting) return;
      if (!window.confirm(`Pindahkan ${a.nama} ke ${namaRanting(s2.value)}? Setelah pindah, atlet ini tidak lagi tampil di ranting Anda.`)) { s2.value = a.ranting; return; }
      try { await pindahRanting(a.id, s2.value); toast(`${a.nama} dipindahkan ke ${namaRanting(s2.value)}.`); } catch (er) { toast(pesanError(er), true); s2.value = a.ranting; }
    }));
    $$('.dt').forEach((b) => b.addEventListener('click', () => dialogData(list.find((a) => a.id === b.dataset.id))));
    $$('.sp').forEach((b) => b.addEventListener('click', () => dialogSurat(list.find((a) => a.id === b.dataset.id))));
  }
}

// Memindahkan atlet ke ranting lain (hanya field ranting yang berubah).
export async function pindahRanting(id, rantingBaru) {
  await updateDoc(doc(db, 'anggota', id), { ranting: rantingBaru });
}

export async function ubahStatus(id, st, list) {
  const a = list.find((x) => x.id === id);
  if (st === 'blacklist' && !window.confirm(`Blacklist ${a.nama}?\n\nAtlet tidak bisa masuk lagi dan semua data tes, catatan, notifikasi, dan absensinya DIHAPUS. Biodata tetap tersimpan. Tindakan ini tidak dapat dibatalkan.`)) return false;
  try {
    if (st === 'blacklist') await bersihkanDataBlacklist(id, a.ranting);
    await updateDoc(doc(db, 'anggota', id), { status: st });
    toast(`Status ${a.nama}: ${st}.`); return true;
  } catch (e) { toast(pesanError(e), true); return false; }
}

// ---------- tambah manual ----------
function dialogTambah(r) {
  const m = modal(`<h2>Tambah atlet</h2><form id="ft" novalidate>${formAtletHtml('t', { jk: 'L', ranting: r }, { rantingList: S.ranting, kunciRanting: true })}
    <div class="ban">Kata sandi awal: <b>${esc(SANDI_AWAL)}</b>. Atlet wajib menggantinya saat masuk pertama. Jika email kosong, akun dibuat dengan NIK sebagai pengenal masuk.</div>
    <div class="aksi"><button type="submit">Simpan atlet</button><button type="button" class="alt" id="tb">Batal</button></div></form>`, { lebar: 760 });
  const foto = pasangUnggahFoto('t_foto', 't_prev', '', { maxDim: 360, maksChar: 90000 }); pasangAsuransi('t');
  $('#tb', m.kotak).addEventListener('click', m.tutup);
  $('#ft', m.kotak).addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = bacaFormAtlet('t'); if (h.error) { toast(h.error, true); return; }
    const btn = $('button[type=submit]', m.kotak); btn.disabled = true;
    try { await tambahAtletDenganAkun({ ...h.data, foto: foto.ambil() }, r); toast('Atlet ditambahkan dan akunnya aktif.'); m.tutup(); }
    catch (err) { toast(pesanError(err) + (err.uid ? ' (akun terbentuk tetapi data belum lengkap; hubungi admin)' : ''), true); btn.disabled = false; }
  });
}

// ---------- lihat data atlet (hanya baca; biodata hanya dapat diubah atlet sendiri) ----------
export async function dialogData(a) {
  let p = {};
  try { const sn = await getDoc(doc(db, 'anggota', a.id, 'pribadi', 'data')); if (sn.exists()) p = sn.data(); } catch (e) { toast(pesanError(e), true); return; }
  const u = await getDoc(doc(db, 'users', a.id)).catch(() => null);
  const email = p.email || (u && u.exists() ? u.data().email : '');
  const baris = (k, v) => `<tr><th style="width:42%;text-align:left">${esc(k)}</th><td>${v === '' || v == null ? '<span class="muted">belum diisi</span>' : esc(v)}</td></tr>`;
  const m = modal(`<h2>${esc(a.nama)} ${lencanaStatus(a.status)}</h2>
    <div class="ban">Biodata ini hanya dapat diubah oleh atlet yang bersangkutan. Admin dan pelatih hanya dapat mengubah status keanggotaan dan memindahkan ranting.</div>
    <div class="aksi" style="gap:1rem;align-items:flex-start"><div class="pratinjau">${p.foto ? `<img src="${esc(gambarAman(p.foto))}" alt="Foto">` : '<span class="muted">tanpa foto</span>'}</div>
    <div class="gulir" style="flex:1"><table>${baris('Ranting/rayon', namaRanting(a.ranting))}${baris('NIK', p.nik)}${baris('NIA', p.nia)}${baris('Email', email)}${baris('Tempat, tanggal lahir', [p.tempatLahir, a.tglLahir].filter(Boolean).join(', '))}
      ${baris('Jenis kelamin', a.jk === 'L' ? 'Laki-laki' : a.jk === 'P' ? 'Perempuan' : '')}${baris('Tinggi / berat', [p.tinggi ? p.tinggi + ' cm' : '', p.berat ? p.berat + ' kg' : ''].filter(Boolean).join(' / '))}${baris('Tingkat sabuk', a.sabuk)}
      ${baris('No. WhatsApp', p.noWa)}${baris('Alamat domisili', p.alamat)}${baris('Orang tua/wali', p.namaOrtu)}${baris('No. WA orang tua/wali', p.noWaOrtu)}${baris('Asuransi aktif', p.asuransi)}</table></div></div>
    <div class="aksi"><button type="button" class="alt" id="tb">Tutup</button></div>`, { lebar: 760 });
  $('#tb', m.kotak).addEventListener('click', m.tutup);
}

// ---------- surat persetujuan (bisa dicetak/disimpan PDF) ----------
export async function dialogSurat(a) {
  let s;
  try { s = await getDoc(doc(db, 'anggota', a.id, 'persetujuan', 'data')); } catch (e) { toast(pesanError(e), true); return; }
  if (!s.exists()) { toast(`${a.nama} belum menandatangani surat persetujuan (muncul saat masuk pertama).`, true); return; }
  const d = s.data();
  const m = modal(`<div id="cetakArea"><div class="surat" style="max-height:none">${isiSurat({ namaAtlet: d.namaAtlet, namaWali: d.namaWali, ranting: namaRanting(a.ranting), usia: d.usia, penanda: d.penanda })}</div>
    <p><b>Ditandatangani oleh ${d.penanda === 'wali' ? 'orang tua/wali: ' + esc(d.namaWali) : 'atlet: ' + esc(d.namaAtlet)}</b> pada ${esc(tglJam(d.tanggal))}</p>
    <img src="${esc(gambarAman(d.ttd))}" alt="Tanda tangan" style="max-width:320px;border:1px solid #cbd5e1;border-radius:8px;background:#fff"></div>
    <div class="aksi no-print"><button id="cetak">Cetak / simpan PDF</button><button class="alt" id="tb">Tutup</button></div>`, { lebar: 760 });
  $('#tb', m.kotak).addEventListener('click', m.tutup);
  $('#cetak', m.kotak).addEventListener('click', () => { document.body.classList.add('cetak-modal'); window.print(); setTimeout(() => document.body.classList.remove('cetak-modal'), 500); });
}

// ---------- impor Excel ----------
const KOLOM = [
  ['nama', 'Nama Lengkap'], ['nik', 'NIK'], ['nia', 'NIA'], ['email', 'Email'], ['tempatLahir', 'Tempat Lahir'], ['tglLahir', 'Tanggal Lahir'], ['jk', 'Jenis Kelamin'],
  ['tinggi', 'TB (cm)'], ['berat', 'BB (kg)'], ['noWa', 'No WhatsApp'], ['sabuk', 'Tingkat Sabuk'], ['alamat', 'Alamat Domisili'], ['namaOrtu', 'Nama Orang Tua/Wali'],
  ['noWaOrtu', 'No WhatsApp Wali'], ['asuransi', 'Asuransi Kesehatan Aktif'],
];
const ALIAS = {
  nama: ['nama', 'namalengkap'], nik: ['nik'], nia: ['nia'], email: ['email'], tempatLahir: ['tempatlahir'], tglLahir: ['tanggallahir', 'tgllahir'], jk: ['jeniskelamin', 'jk'],
  tinggi: ['tb', 'tbcm', 'tinggibadan', 'tinggi'], berat: ['bb', 'bbkg', 'beratbadan', 'berat'], noWa: ['nowhatsapp', 'whatsapp', 'nowa', 'wa'], sabuk: ['tingkatsabuk', 'sabuk'],
  alamat: ['alamatdomisili', 'alamat'], namaOrtu: ['namaorangtuawali', 'namaorangtua', 'namaortu', 'wali'], noWaOrtu: ['nowhatsappwali', 'nowawali', 'waortu', 'nowhatsappwali'],
  asuransi: ['asuransikesehatanaktif', 'asuransikesehatan', 'asuransi'],
};
const normKolom = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
export function parseTanggal(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  const t = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  let m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (/^\d{5}(\.\d+)?$/.test(t)) { const d = new Date(Date.UTC(1899, 11, 30) + Number(t) * 86400000); return d.toISOString().slice(0, 10); }
  return '';
}
// Nomor di Excel sering kehilangan angka 0 di depan (81234... atau 6281234...). Dinormalkan ke awalan 0.
export function normWa(v) {
  const t = String(v || '').trim(); if (!t) return '';
  const d = t.replace(/[^\d+]/g, '');
  if (/^\+?62/.test(d)) return '0' + d.replace(/^\+?62/, '');
  if (/^8/.test(d)) return '0' + d;
  return t;
}
export function bacaBarisImpor(baris) {
  // baris: objek dengan kunci kolom bebas. Mengembalikan {data, galat[]}
  const peta = {};
  for (const [k, v] of Object.entries(baris)) { const nk = normKolom(k); for (const [f, al] of Object.entries(ALIAS)) if (al.includes(nk) && peta[f] === undefined) peta[f] = v; }
  const g = (k) => String(peta[k] ?? '').trim();
  const galat = [];
  const nama = g('nama'); if (!nama) galat.push('nama kosong');
  const nik = g('nik').replace(/\s/g, ''); if (!NIK_OK(nik)) galat.push('NIK harus 16 digit (format kolom sebagai Teks)');
  const tgl = parseTanggal(peta.tglLahir); if (!tgl) galat.push('tanggal lahir tidak valid (YYYY-MM-DD atau DD/MM/YYYY)');
  const jkRaw = g('jk').toLowerCase(); const jk = /^(l|laki|pria|male)/.test(jkRaw) ? 'L' : /^(p|perempuan|wanita|female)/.test(jkRaw) ? 'P' : ''; if (!jk) galat.push('jenis kelamin harus L atau P');
  const email = g('email').toLowerCase(); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) galat.push('email tidak valid');
  if (!WA_OK(normWa(g('noWa'))) || !WA_OK(normWa(g('noWaOrtu')))) galat.push('nomor WhatsApp tidak valid');
  const tb = g('tinggi') ? Number(g('tinggi').replace(',', '.')) : null, bb = g('berat') ? Number(g('berat').replace(',', '.')) : null;
  if ((tb != null && !(tb >= 30 && tb <= 250)) || (bb != null && !(bb >= 5 && bb <= 250))) galat.push('TB/BB di luar rentang');
  return { data: { nama, nik, nia: g('nia'), email, tempatLahir: g('tempatLahir'), tglLahir: tgl, jk, tinggi: tb, berat: bb, noWa: normWa(g('noWa')), sabuk: g('sabuk'), alamat: g('alamat'), namaOrtu: g('namaOrtu'), noWaOrtu: normWa(g('noWaOrtu')), asuransi: ubahAsuransi(g('asuransi')) }, galat };
}

async function dialogImpor(r) {
  const m = modal(`<h2>Impor atlet dari Excel</h2>
    <ol class="muted" style="padding-left:1.1rem"><li>Unduh format Excel, isi satu atlet per baris (kolom NIK diformat Teks).</li><li>Pilih berkasnya, periksa hasil pemeriksaan.</li><li>Tekan Impor. Setiap atlet dibuatkan akun dengan kata sandi awal <b>${esc(SANDI_AWAL)}</b> dan langsung aktif.</li></ol>
    <div class="aksi"><button class="alt" id="unduh">Unduh format Excel</button><input type="file" id="berkas" accept=".xlsx,.xls,.csv" style="max-width:320px"></div>
    <div id="hasil"></div>`, { lebar: 900 });
  $('#unduh', m.kotak).addEventListener('click', async () => {
    try {
      const X = await muatXlsx();
      const ws = X.utils.aoa_to_sheet([KOLOM.map((k) => k[1]), ['Contoh Atlet', '3512010101100001', '', 'contoh@email.com', 'Situbondo', '2010-05-17', 'L', 150, 42, '081234567890', 'Putih', 'Jl. Contoh No. 1', 'Nama Orang Tua', '081234567891', 'BPJS']]);
      ws['!cols'] = KOLOM.map(() => ({ wch: 20 }));
      for (let rr = 1; rr < 50; rr++) { const c = ws[X.utils.encode_cell({ r: rr, c: 1 })]; if (c) c.t = 's'; }
      const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Atlet');
      const ket = X.utils.aoa_to_sheet([['Petunjuk'], ['Jenis Kelamin: L atau P'], ['Tanggal Lahir: YYYY-MM-DD atau DD/MM/YYYY'], ['NIK: 16 digit, format kolom sebagai Teks'], ['Asuransi: BPJS (otomatis ditulis YA), nama asuransi lain, atau TIDAK'], ['Tingkat sabuk: ' + SABUK.join(', ')], ['Ranting diambil dari pilihan ranting Anda di aplikasi.']]);
      X.utils.book_append_sheet(wb, ket, 'Petunjuk');
      X.writeFile(wb, 'Format-Impor-Atlet-MS-CLUB.xlsx');
    } catch (e) { toast(e.message, true); }
  });
  let baris = [];
  $('#berkas', m.kotak).addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    const box = $('#hasil', m.kotak); box.innerHTML = '<p class="loading">Membaca berkas...</p>';
    try {
      const X = await muatXlsx(); const buf = await f.arrayBuffer();
      const wb = X.read(buf, { type: 'array', cellDates: true, raw: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const js = X.utils.sheet_to_json(ws, { defval: '', raw: false, dateNF: 'yyyy-mm-dd' });
      if (!js.length) { box.innerHTML = '<div class="ban err">Berkas kosong.</div>'; return; }
      if (js.length > 300) { box.innerHTML = '<div class="ban err">Maksimal 300 baris per berkas.</div>'; return; }
      const nikPakai = new Set();
      baris = js.map((b, i) => { const x = bacaBarisImpor(b); if (x.data.nik) { if (nikPakai.has(x.data.nik)) x.galat.push('NIK ganda di berkas'); nikPakai.add(x.data.nik); } return { i: i + 2, ...x }; });
      await Promise.all(baris.filter((b) => !b.galat.length).map(async (b) => { try { if (await nikTerpakai(db, b.data.nik)) b.galat.push('NIK sudah terdaftar pada akun lain (ditolak)'); } catch (e) { /* diperiksa lagi saat impor */ } }));
      const ok = baris.filter((b) => !b.galat.length).length;
      box.innerHTML = `<p><b>${ok}</b> baris siap diimpor, <b>${baris.length - ok}</b> bermasalah.</p><div class="gulir" style="max-height:300px"><table><tr><th>Baris</th><th>Nama</th><th>NIK</th><th>Hasil</th></tr>
        ${baris.map((b) => `<tr><td>${b.i}</td><td>${esc(b.data.nama)}</td><td>${esc(b.data.nik)}</td><td id="h${b.i}">${b.galat.length ? `<span class="sv-err">${esc(b.galat.join('; '))}</span>` : '<span class="sv-ok">siap</span>'}</td></tr>`).join('')}</table></div>
        <div class="aksi"><button id="mulai" ${ok ? '' : 'disabled'}>Impor ${ok} atlet</button><button class="alt" id="tb">Tutup</button></div><div id="prog" class="muted"></div>`;
      $('#tb', m.kotak).addEventListener('click', m.tutup);
      $('#mulai', m.kotak).addEventListener('click', async (e2) => {
        e2.target.disabled = true; let sukses = 0, gagal = 0; const siap = baris.filter((b) => !b.galat.length);
        for (let n = 0; n < siap.length; n++) {
          const b = siap[n]; $('#prog', m.kotak).textContent = `Memproses ${n + 1} dari ${siap.length}...`;
          const sel = $('#h' + b.i, m.kotak);
          try { await tambahAtletDenganAkun(b.data, r); sukses++; sel.innerHTML = '<span class="sv-ok">berhasil</span>'; }
          catch (er) { gagal++; sel.innerHTML = `<span class="sv-err">${esc(pesanError(er))}</span>`; }
        }
        $('#prog', m.kotak).innerHTML = `<b>Selesai:</b> ${sukses} berhasil, ${gagal} gagal.`;
        toast(`Impor selesai: ${sukses} berhasil, ${gagal} gagal.`, gagal > 0);
      });
    } catch (e) { box.innerHTML = `<div class="ban err">${esc(e.message || 'Berkas tidak dapat dibaca.')}</div>`; }
  });
}
void collectionGroup; void hariIni;
