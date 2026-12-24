// Kas per ranting: pelatih mencatat pemasukan/pengeluaran; atlet hanya melihat kas ranting sendiri.
import {
  F, S, $, $$, esc, toast, pesanError, kerangka, db, auth, judul, hariIni, rantingAktif, pilihRantingHtml, bindRantingPilih, tanpaRanting, namaRanting, rupiah, tglPanjang, modal, sub, ms,
} from './state.js';

const { collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot, query, where, serverTimestamp } = F;
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function ringkasan(list) {
  const masuk = list.filter((x) => x.jenis === 'masuk').reduce((t, x) => t + Number(x.jumlah), 0);
  const keluar = list.filter((x) => x.jenis === 'keluar').reduce((t, x) => t + Number(x.jumlah), 0);
  const perBulan = {};
  list.forEach((x) => { const k = String(x.tanggal).slice(0, 7); perBulan[k] = perBulan[k] || { masuk: 0, keluar: 0 }; perBulan[k][x.jenis] += Number(x.jumlah); });
  return { masuk, keluar, saldo: masuk - keluar, bulan: Object.entries(perBulan).sort((a, b) => b[0].localeCompare(a[0])) };
}
const namaBulan = (ym) => { const [y, m] = ym.split('-'); return `${NAMA_BULAN[Number(m) - 1]} ${y}`; };
const urut = (a, b) => String(b.tanggal).localeCompare(String(a.tanggal)) || ms(b.dibuatPada) - ms(a.dibuatPada);

export function tampilKas(list, ubah) {
  const r = ringkasan(list);
  // saldo berjalan dihitung dari yang terlama
  const asc = [...list].sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)) || ms(a.dibuatPada) - ms(b.dibuatPada));
  let s = 0; const saldoId = {}; asc.forEach((x) => { s += x.jenis === 'masuk' ? Number(x.jumlah) : -Number(x.jumlah); saldoId[x.id] = s; });
  return `<div class="grid g3"><div class="stat"><b>${rupiah(r.masuk)}</b><span>Total pemasukan</span></div><div class="stat" style="background:linear-gradient(135deg,#f97316,#dc2626)"><b>${rupiah(r.keluar)}</b><span>Total pengeluaran</span></div><div class="stat" style="background:linear-gradient(135deg,#16a34a,#0f766e)"><b>${rupiah(r.saldo)}</b><span>Saldo kas</span></div></div><br>
    <div class="grid g2"><div class="card"><h3>Rekap per bulan</h3><div class="gulir"><table><tr><th>Bulan</th><th class="angka">Masuk</th><th class="angka">Keluar</th><th class="angka">Selisih</th></tr>
      ${r.bulan.map(([k, v]) => `<tr><td>${esc(namaBulan(k))}</td><td class="angka">${rupiah(v.masuk)}</td><td class="angka">${rupiah(v.keluar)}</td><td class="angka">${rupiah(v.masuk - v.keluar)}</td></tr>`).join('') || '<tr><td colspan="4">Belum ada catatan.</td></tr>'}</table></div></div>
    <div class="card"><h3>Catatan kas</h3><div class="gulir"><table><tr><th>Tanggal</th><th>Keterangan</th><th class="angka">Masuk</th><th class="angka">Keluar</th><th class="angka">Saldo</th>${ubah ? '<th></th>' : ''}</tr>
      ${[...list].sort(urut).map((x) => `<tr><td>${esc(tglPanjang(x.tanggal))}</td><td>${esc(x.keterangan)}</td><td class="angka">${x.jenis === 'masuk' ? rupiah(x.jumlah) : ''}</td><td class="angka">${x.jenis === 'keluar' ? rupiah(x.jumlah) : ''}</td><td class="angka">${rupiah(saldoId[x.id])}</td>
        ${ubah ? `<td><div class="aksi"><button class="kecil alt eb" data-id="${esc(x.id)}">Ubah</button><button class="kecil bahaya hb" data-id="${esc(x.id)}">Hapus</button></div></td>` : ''}</tr>`).join('') || `<tr><td colspan="${ubah ? 6 : 5}">Belum ada catatan.</td></tr>`}</table></div></div></div>`;
}

export function halamanKasPelatih() {
  const r = rantingAktif();
  kerangka(`${judul('Kas', 'Catat pemasukan dan pengeluaran kas ranting. Hanya pelatih yang dapat mengubah; atlet hanya melihat.')}<div class="aksi"><button type="button" class="alt" id="infoKasTim">Info kas team</button></div>${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'p/kas');
  bindRantingPilih();
  $('#infoKasTim').addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const s = await F.getDocs(collection(db, 'kas_tim'));
      const m = modal(`<h2>Info kas team</h2><p class="muted">Transparansi kas tim MS CLUB (hanya dapat dilihat).</p>${tampilKas(s.docs.map((d) => ({ id: d.id, ...d.data() })), false)}<div class="aksi"><button type="button" class="alt" id="tb">Tutup</button></div>`, { lebar: 980 });
      $('#tb', m.kotak).addEventListener('click', m.tutup);
    } catch (er) { toast(pesanError(er), true); }
    b.disabled = false;
  });
  if (!r) { $('#isi').innerHTML = tanpaRanting(); return; }
  let list = [];
  $('#isi').innerHTML = `<div class="card"><h3>Tambah catatan kas ${esc(namaRanting(r))}</h3><form id="fk" novalidate><div class="row">
      <div><label for="kt">Tanggal</label><input id="kt" type="date" required value="${hariIni()}"></div>
      <div><label for="kj">Jenis</label><select id="kj"><option value="masuk">Pemasukan</option><option value="keluar">Pengeluaran</option></select></div>
      <div><label for="kn">Jumlah (Rp)</label><input id="kn" type="number" min="1" step="1" inputmode="numeric" required></div></div>
      <label for="kk">Keterangan</label><input id="kk" maxlength="200" required placeholder="contoh: iuran bulanan, beli perlengkapan"><button type="submit">Simpan</button></form></div><div id="tabelKas"><p class="loading">Memuat...</p></div>`;
  $('#fk').addEventListener('submit', async (e) => {
    e.preventDefault();
    const jumlah = Math.round(Number($('#kn').value)); const ket = $('#kk').value.trim();
    if (!(jumlah > 0)) { toast('Jumlah harus lebih dari 0.', true); return; }
    if (!ket) { toast('Isi keterangan.', true); return; }
    try {
      await addDoc(collection(db, 'kas'), { ranting: r, tanggal: $('#kt').value, jenis: $('#kj').value, jumlah, keterangan: ket, oleh: auth.currentUser.uid, dibuatPada: serverTimestamp() });
      $('#kn').value = ''; $('#kk').value = ''; toast('Catatan kas tersimpan.');
    } catch (er) { toast(pesanError(er), true); }
  });
  const gambar = () => {
    $('#tabelKas').innerHTML = tampilKas(list, true);
    $$('#tabelKas .hb').forEach((b) => b.addEventListener('click', async () => { if (!window.confirm('Hapus catatan kas ini?')) return; try { await deleteDoc(doc(db, 'kas', b.dataset.id)); toast('Dihapus.'); } catch (er) { toast(pesanError(er), true); } }));
    $$('#tabelKas .eb').forEach((b) => b.addEventListener('click', () => {
      const x = list.find((y) => y.id === b.dataset.id);
      const m = modal(`<h3>Ubah catatan kas</h3><form id="fe" novalidate><div class="row"><div><label>Tanggal</label><input id="et" type="date" value="${esc(x.tanggal)}"></div>
        <div><label>Jenis</label><select id="ej"><option value="masuk" ${x.jenis === 'masuk' ? 'selected' : ''}>Pemasukan</option><option value="keluar" ${x.jenis === 'keluar' ? 'selected' : ''}>Pengeluaran</option></select></div>
        <div><label>Jumlah (Rp)</label><input id="en" type="number" min="1" value="${esc(x.jumlah)}"></div></div><label>Keterangan</label><input id="ek" maxlength="200" value="${esc(x.keterangan)}">
        <div class="aksi"><button type="submit">Simpan</button><button type="button" class="alt" id="eb">Batal</button></div></form>`);
      $('#eb', m.kotak).addEventListener('click', m.tutup);
      $('#fe', m.kotak).addEventListener('submit', async (e) => {
        e.preventDefault(); const jumlah = Math.round(Number($('#en', m.kotak).value));
        if (!(jumlah > 0) || !$('#ek', m.kotak).value.trim()) { toast('Jumlah dan keterangan wajib diisi.', true); return; }
        try { await updateDoc(doc(db, 'kas', x.id), { tanggal: $('#et', m.kotak).value, jenis: $('#ej', m.kotak).value, jumlah, keterangan: $('#ek', m.kotak).value.trim() }); toast('Diperbarui.'); m.tutup(); } catch (er) { toast(pesanError(er), true); }
      });
    }));
  };
  sub(onSnapshot(query(collection(db, 'kas'), where('ranting', '==', r)), (s) => { list = s.docs.map((d) => ({ id: d.id, ...d.data() })); gambar(); }, (e) => { $('#tabelKas').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}

export function halamanKasAtlet() {
  const r = S.atlet.ranting;
  kerangka(`${judul('Kas ranting', `Catatan kas ${esc(namaRanting(r))} (hanya dapat dilihat).`)}<div id="isi"><p class="loading">Memuat...</p></div>`, 'a/kas');
  sub(onSnapshot(query(collection(db, 'kas'), where('ranting', '==', r)), (s) => {
    $('#isi').innerHTML = tampilKas(s.docs.map((d) => ({ id: d.id, ...d.data() })), false);
  }, (e) => { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}

// Kas team (kas tersendiri milik tim MS CLUB, di luar kas ranting). Dikelola admin dan operator yang diberi akses (kasTim).
export function halamanKasTim(menu) {
  kerangka(`${judul('Kas team', 'Kas tim MS CLUB, terpisah dari kas ranting. Dikelola admin dan operator yang diberi akses.')}<div id="isi"></div>`, menu);
  let list = [];
  $('#isi').innerHTML = `<div class="card"><h3>Tambah catatan kas team</h3><form id="fk" novalidate><div class="row">
      <div><label for="kt">Tanggal</label><input id="kt" type="date" required value="${hariIni()}"></div>
      <div><label for="kj">Jenis</label><select id="kj"><option value="masuk">Pemasukan</option><option value="keluar">Pengeluaran</option></select></div>
      <div><label for="kn">Jumlah (Rp)</label><input id="kn" type="number" min="1" step="1" inputmode="numeric" required></div></div>
      <label for="kk">Keterangan</label><input id="kk" maxlength="200" required placeholder="contoh: dana sponsor, biaya pendaftaran kejuaraan"><button type="submit">Simpan</button></form></div><div id="tabelKas"><p class="loading">Memuat...</p></div>`;
  $('#fk').addEventListener('submit', async (e) => {
    e.preventDefault();
    const jumlah = Math.round(Number($('#kn').value)); const ket = $('#kk').value.trim();
    if (!(jumlah > 0)) { toast('Jumlah harus lebih dari 0.', true); return; }
    if (!ket) { toast('Isi keterangan.', true); return; }
    try {
      await addDoc(collection(db, 'kas_tim'), { tanggal: $('#kt').value, jenis: $('#kj').value, jumlah, keterangan: ket, oleh: auth.currentUser.uid, dibuatPada: serverTimestamp() });
      $('#kn').value = ''; $('#kk').value = ''; toast('Catatan kas team tersimpan.');
    } catch (er) { toast(pesanError(er), true); }
  });
  const gambar = () => {
    $('#tabelKas').innerHTML = tampilKas(list, true);
    $$('#tabelKas .hb').forEach((b) => b.addEventListener('click', async () => { if (!window.confirm('Hapus catatan kas team ini?')) return; try { await deleteDoc(doc(db, 'kas_tim', b.dataset.id)); toast('Dihapus.'); } catch (er) { toast(pesanError(er), true); } }));
    $$('#tabelKas .eb').forEach((b) => b.addEventListener('click', () => {
      const x = list.find((y) => y.id === b.dataset.id);
      const m = modal(`<h3>Ubah catatan kas team</h3><form id="fe" novalidate><div class="row"><div><label>Tanggal</label><input id="et" type="date" value="${esc(x.tanggal)}"></div>
        <div><label>Jenis</label><select id="ej"><option value="masuk" ${x.jenis === 'masuk' ? 'selected' : ''}>Pemasukan</option><option value="keluar" ${x.jenis === 'keluar' ? 'selected' : ''}>Pengeluaran</option></select></div>
        <div><label>Jumlah (Rp)</label><input id="en" type="number" min="1" value="${esc(x.jumlah)}"></div></div><label>Keterangan</label><input id="ek" maxlength="200" value="${esc(x.keterangan)}">
        <div class="aksi"><button type="submit">Simpan</button><button type="button" class="alt" id="eb">Batal</button></div></form>`);
      $('#eb', m.kotak).addEventListener('click', m.tutup);
      $('#fe', m.kotak).addEventListener('submit', async (e) => {
        e.preventDefault(); const jumlah = Math.round(Number($('#en', m.kotak).value));
        if (!(jumlah > 0) || !$('#ek', m.kotak).value.trim()) { toast('Jumlah dan keterangan wajib diisi.', true); return; }
        try { await updateDoc(doc(db, 'kas_tim', x.id), { tanggal: $('#et', m.kotak).value, jenis: $('#ej', m.kotak).value, jumlah, keterangan: $('#ek', m.kotak).value.trim() }); toast('Diperbarui.'); m.tutup(); } catch (er) { toast(pesanError(er), true); }
      });
    }));
  };
  sub(onSnapshot(collection(db, 'kas_tim'), (s) => { list = s.docs.map((d) => ({ id: d.id, ...d.data() })); gambar(); }, (e) => { $('#tabelKas').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}
