// Inventaris alat per ranting. Pelatih: tambah/ubah/hapus alat dan atur penanggung jawab (PJ). Atlet: melihat dan menekan "Saya bawa". Admin: hanya melihat rekap.
import {
  F, S, $, $$, esc, toast, pesanError, kerangka, db, auth, judul, hariIni, rantingAktif, pilihRantingHtml, bindRantingPilih, tanpaRanting, namaRanting, tglPanjang, modal, sub, ms, rupiah,
} from './state.js';

const { collection, doc, addDoc, updateDoc, deleteDoc, writeBatch, onSnapshot, query, where, serverTimestamp } = F;
const urutBuat = (a, b) => ms(a.dibuatPada) - ms(b.dibuatPada) || String(a.grup || a.id).localeCompare(String(b.grup || b.id)) || (a.urut || 1) - (b.urut || 1) || String(a.nama).localeCompare(String(b.nama));
// Alat yang dibagi ke beberapa orang disimpan sebagai beberapa baris (1/6, 2/6, ...), tiap baris punya PJ dan keterangan sendiri.
const bagianTeks = (x) => ((x.dari || 1) > 1 ? `<b>${x.urut || 1}/${x.dari}</b>` : '<span class="muted">-</span>');
const norm = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
const angka = (n) => Number(n || 0).toLocaleString('id-ID');
const satuanTeks = (x) => `${angka(x.jumlahSatuan)} ${esc(x.satuan || '')}`.trim();
const tglPj = (x) => (x.tanggal ? esc(tglPanjang(x.tanggal)) : '<span class="muted">-</span>');
const KOLOM = '<th>No</th><th>Nama alat</th><th>Bagian</th><th>Keterangan</th><th>Jumlah satuan</th><th>Jumlah /pcs</th><th>PJ</th><th>Tanggal</th>';

function bacaForm(k) {
  const v = (id) => $(id, k).value.trim();
  const d = { nama: v('#in'), keterangan: v('#ik'), jumlahSatuan: Number(v('#is')), satuan: v('#it'), jumlahPcs: Number(v('#ip')) };
  if (!d.nama) return { salah: 'Isi nama alat.' };
  if (!(d.jumlahSatuan >= 0) || !Number.isFinite(d.jumlahSatuan)) return { salah: 'Jumlah satuan harus berupa angka 0 atau lebih.' };
  if (!(d.jumlahPcs >= 0) || !Number.isFinite(d.jumlahPcs)) return { salah: 'Jumlah /pcs harus berupa angka 0 atau lebih.' };
  d.jumlahSatuan = Math.round(d.jumlahSatuan * 100) / 100; d.jumlahPcs = Math.round(d.jumlahPcs);
  const ib = $('#ib', k); const bagi = ib ? Math.round(Number(ib.value || 1)) : 1;
  if (!(bagi >= 1 && bagi <= 50)) return { salah: 'Jumlah bagian harus antara 1 dan 50.' };
  return { d, bagi };
}
const isianAlat = (x = {}, tambah = false) => `<div class="row"><div><label for="in">Nama alat</label><input id="in" maxlength="100" required value="${esc(x.nama || '')}" placeholder="contoh: Cone mangkok"></div>
  <div><label for="ik">Keterangan</label><input id="ik" maxlength="200" value="${esc(x.keterangan || '')}" placeholder="contoh: warna oranye"></div></div>
  <div class="row"><div><label for="is">Jumlah satuan</label><input id="is" type="number" min="0" step="any" inputmode="decimal" required value="${esc(x.jumlahSatuan ?? '')}" placeholder="1"></div>
  <div><label for="it">Satuan</label><input id="it" maxlength="20" value="${esc(x.satuan || '')}" placeholder="set"></div>
  <div><label for="ip">Jumlah /pcs</label><input id="ip" type="number" min="0" step="1" inputmode="numeric" required value="${esc(x.jumlahPcs ?? '')}" placeholder="50"></div></div>
  ${tambah ? `<div class="row"><div><label for="ib">Dibagi ke berapa orang (bagian)</label><input id="ib" type="number" min="1" max="50" step="1" inputmode="numeric" value="1"></div></div>
  <p class="muted">Isi 1 bila alat dibawa satu orang sekaligus (misalnya set cone). Isi 6 bila ada 6 punching pad dan tiap orang membawa 1: dibuat 6 baris bertanda 1/6 sampai 6/6, tiap baris punya PJ sendiri dan keterangannya (warna, ukuran) dapat diubah sendiri-sendiri lewat tombol Ubah.</p>` : ''}`;

// ---------------- pelatih ----------------
export function halamanInventarisPelatih() {
  const r = rantingAktif();
  kerangka(`${judul('Inventaris alat', 'Catat alat latihan. Penanggung jawab (PJ) membawa alat bergiliran: atlet menekan "Saya bawa", atau pelatih mengganti nama PJ langsung.')}${pilihRantingHtml()}<div id="isi"></div>`, 'p/inventaris');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = tanpaRanting(); return; }
  let list = [];
  $('#isi').innerHTML = `<div class="card"><h3>Tambah alat (${esc(namaRanting(r))})</h3><form id="fi" novalidate>${isianAlat({}, true)}
    <p class="muted">Contoh: Cone mangkok, jumlah satuan 1, satuan set, jumlah /pcs 50. Kolom PJ dan tanggal terisi otomatis saat atlet menekan "Saya bawa".</p><button type="submit">Simpan alat</button></form></div><div id="tabelInv"><p class="loading">Memuat...</p></div>`;
  $('#fi').addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = bacaForm($('#fi')); if (h.salah) { toast(h.salah, true); return; }
    try {
      if (h.bagi > 1) {
        const b = writeBatch(db); const grup = doc(collection(db, 'inventaris')).id;
        for (let i = 1; i <= h.bagi; i++) b.set(doc(collection(db, 'inventaris')), { ranting: r, ...h.d, grup, urut: i, dari: h.bagi, pj: '', pjId: '', tanggal: '', dibuatPada: serverTimestamp(), diperbarui: serverTimestamp() });
        await b.commit(); toast(`Alat tersimpan dalam ${h.bagi} bagian (1/${h.bagi} sampai ${h.bagi}/${h.bagi}).`);
      } else {
        await addDoc(collection(db, 'inventaris'), { ranting: r, ...h.d, pj: '', pjId: '', tanggal: '', dibuatPada: serverTimestamp(), diperbarui: serverTimestamp() });
        toast('Alat tersimpan.');
      }
      $('#fi').reset(); $('#ib').value = 1;
    } catch (er) { toast(pesanError(er), true); }
  });
  const gambar = () => {
    // Simpan isian PJ yang sedang diketik agar tidak hilang saat data diperbarui atlet.
    const sementara = {}; $$('#tabelInv .pj-in').forEach((i) => { if (i.value !== i.dataset.asli) sementara[i.dataset.id] = i.value; });
    const urut = [...list].sort(urutBuat);
    $('#tabelInv').innerHTML = `<div class="card"><h3>Daftar alat</h3><div class="gulir"><table><tr>${KOLOM}<th>Aksi</th></tr>
      ${urut.map((x, i) => `<tr><td>${i + 1}</td><td><b>${esc(x.nama)}</b></td><td>${bagianTeks(x)}</td><td>${esc(x.keterangan || '')}</td><td>${satuanTeks(x)}</td><td>${angka(x.jumlahPcs)} pcs</td>
        <td><div class="aksi" style="flex-wrap:nowrap"><input class="pj-in" data-id="${esc(x.id)}" data-asli="${esc(x.pj || '')}" maxlength="80" value="${esc(x.pj || '')}" placeholder="nama PJ" aria-label="PJ ${esc(x.nama)}"><button type="button" class="kecil hijau pj-ganti" data-id="${esc(x.id)}" hidden>Ganti</button></div></td>
        <td>${tglPj(x)}</td><td><div class="aksi"><button type="button" class="kecil alt ub" data-id="${esc(x.id)}">Ubah</button><button type="button" class="kecil bahaya hp" data-id="${esc(x.id)}">Hapus</button></div></td></tr>`).join('') || '<tr><td colspan="9">Belum ada alat. Tambahkan alat di atas.</td></tr>'}</table></div></div>`;
    const atur = (inp) => { const b = $(`.pj-ganti[data-id="${inp.dataset.id}"]`); b.hidden = !(inp.value.trim() && inp.value.trim() !== inp.dataset.asli); };
    $$('#tabelInv .pj-in').forEach((inp) => {
      if (sementara[inp.dataset.id] != null) inp.value = sementara[inp.dataset.id];
      atur(inp); inp.addEventListener('input', () => atur(inp));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = $(`.pj-ganti[data-id="${inp.dataset.id}"]`); if (!b.hidden) b.click(); } });
    });
    $$('#tabelInv .pj-ganti').forEach((b) => b.addEventListener('click', async () => {
      const inp = $(`.pj-in[data-id="${b.dataset.id}"]`); const nama = inp.value.trim(); if (!nama) return;
      b.disabled = true;
      try { await updateDoc(doc(db, 'inventaris', b.dataset.id), { pj: nama, pjId: '', tanggal: hariIni(), diperbarui: serverTimestamp() }); toast('PJ diganti.'); } catch (er) { toast(pesanError(er), true); b.disabled = false; }
    }));
    $$('#tabelInv .hp').forEach((b) => b.addEventListener('click', async () => {
      const x = list.find((y) => y.id === b.dataset.id); if (!x) return;
      const saudara = (x.dari || 1) > 1 ? list.filter((y) => y.grup && y.grup === x.grup) : [];
      if (saudara.length > 1) {
        const m = modal(`<h3>Hapus alat</h3><p>"${esc(x.nama)}" dibagi menjadi ${x.dari} bagian. Anda sedang memilih bagian <b>${x.urut}/${x.dari}</b>.</p>
          <div class="aksi"><button class="bahaya" id="h1">Hapus bagian ini saja</button><button class="bahaya alt" id="h2">Hapus semua ${saudara.length} bagian</button><button class="alt" id="h0" type="button">Batal</button></div>`, { lebar: 480 });
        $('#h0', m.kotak).addEventListener('click', m.tutup);
        $('#h1', m.kotak).addEventListener('click', async () => { try { await deleteDoc(doc(db, 'inventaris', x.id)); toast('Bagian dihapus.'); m.tutup(); } catch (er) { toast(pesanError(er), true); } });
        $('#h2', m.kotak).addEventListener('click', async () => { try { const bt = writeBatch(db); saudara.forEach((y) => bt.delete(doc(db, 'inventaris', y.id))); await bt.commit(); toast('Semua bagian dihapus.'); m.tutup(); } catch (er) { toast(pesanError(er), true); } });
        return;
      }
      if (!window.confirm(`Hapus alat "${x.nama}"?`)) return;
      try { await deleteDoc(doc(db, 'inventaris', b.dataset.id)); toast('Alat dihapus.'); } catch (er) { toast(pesanError(er), true); }
    }));
    $$('#tabelInv .ub').forEach((b) => b.addEventListener('click', () => {
      const x = list.find((y) => y.id === b.dataset.id); if (!x) return;
      const m = modal(`<h3>Ubah alat</h3><form id="fe" novalidate>${isianAlat(x)}<div class="aksi"><button type="submit">Simpan</button><button type="button" class="alt" id="eb">Batal</button></div></form>`);
      $('#eb', m.kotak).addEventListener('click', m.tutup);
      $('#fe', m.kotak).addEventListener('submit', async (e) => {
        e.preventDefault(); const h = bacaForm(m.kotak); if (h.salah) { toast(h.salah, true); return; }
        try { await updateDoc(doc(db, 'inventaris', x.id), { ...h.d, diperbarui: serverTimestamp() }); toast('Diperbarui.'); m.tutup(); } catch (er) { toast(pesanError(er), true); }
      });
    }));
  };
  sub(onSnapshot(query(collection(db, 'inventaris'), where('ranting', '==', r)), (s) => { list = s.docs.map((d) => ({ id: d.id, ...d.data() })); gambar(); }, (e) => { $('#tabelInv').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}

// ---------------- atlet ----------------
export function halamanInventarisAtlet() {
  const r = S.atlet.ranting; const uid = auth.currentUser.uid; const namaSaya = S.atlet.nama; const aktif = S.atlet.status === 'aktif';
  kerangka(`${judul('Inventaris alat', `Alat latihan ${esc(namaRanting(r))}. Jika giliran Anda membawa alat, tekan "Saya bawa".`)}<div id="isi"><p class="loading">Memuat...</p></div>`, 'a/inventaris');
  let list = [];
  const gambar = () => {
    const urut = [...list].sort(urutBuat);
    $('#isi').innerHTML = `<div class="card"><div class="gulir"><table><tr>${KOLOM}</tr>
      ${urut.map((x, i) => { const sayaPj = x.pjId === uid || (x.pj && norm(x.pj) === norm(namaSaya));
        return `<tr><td>${i + 1}</td><td><b>${esc(x.nama)}</b></td><td>${bagianTeks(x)}</td><td>${esc(x.keterangan || '')}</td><td>${satuanTeks(x)}</td><td>${angka(x.jumlahPcs)} pcs</td>
        <td><div class="aksi" style="flex-wrap:nowrap"><span>${x.pj ? esc(x.pj) : '<span class="muted">-</span>'}</span>${aktif && !sayaPj ? `<button type="button" class="kecil hijau bawa" data-id="${esc(x.id)}">Saya bawa</button>` : ''}</div></td><td>${tglPj(x)}</td></tr>`; }).join('') || '<tr><td colspan="8">Belum ada alat yang dicatat pelatih.</td></tr>'}</table></div></div>`;
    $$('#isi .bawa').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await updateDoc(doc(db, 'inventaris', b.dataset.id), { pj: namaSaya, pjId: uid, tanggal: hariIni(), diperbarui: serverTimestamp() }); toast('Terima kasih, Anda tercatat sebagai PJ.'); } catch (er) { toast(pesanError(er), true); b.disabled = false; }
    }));
  };
  sub(onSnapshot(query(collection(db, 'inventaris'), where('ranting', '==', r)), (s) => { list = s.docs.map((d) => ({ id: d.id, ...d.data() })); gambar(); }, (e) => { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}

// ---------------- admin: hanya melihat ----------------
const pilihRantingAdmin = (semua) => `<div class="pilih-ranting"><label for="ra">Ranting</label><select id="ra">${semua ? '<option value="">Semua ranting (ringkasan)</option>' : ''}${S.ranting.map((x) => `<option value="${esc(x.id)}">${esc(x.nama || x.id)}</option>`).join('')}</select></div>`;

export function halamanAdminInventaris() {
  kerangka(`${judul('Inventaris alat', 'Rekap inventaris semua ranting. Admin hanya dapat melihat.')}${pilihRantingAdmin(true)}<div id="isi"><p class="loading">Memuat...</p></div>`, 'admin/inventaris');
  let semua = [];
  const gambar = () => {
    const r = $('#ra').value; const urut = semua.filter((x) => !r || x.ranting === r).sort((a, b) => String(a.ranting).localeCompare(String(b.ranting)) || urutBuat(a, b));
    let no = 0; let rantingLalu = null;
    $('#isi').innerHTML = `<div class="card"><div class="gulir"><table><tr><th>No</th>${r ? '' : '<th>Ranting</th>'}<th>Nama alat</th><th>Bagian</th><th>Keterangan</th><th>Jumlah satuan</th><th>Jumlah /pcs</th><th>PJ</th><th>Tanggal</th></tr>
      ${urut.map((x) => { if (x.ranting !== rantingLalu) { no = 0; rantingLalu = x.ranting; } no++;
        return `<tr><td>${no}</td>${r ? '' : `<td>${esc(namaRanting(x.ranting))}</td>`}<td><b>${esc(x.nama)}</b></td><td>${bagianTeks(x)}</td><td>${esc(x.keterangan || '')}</td><td>${satuanTeks(x)}</td><td>${angka(x.jumlahPcs)} pcs</td><td>${x.pj ? esc(x.pj) : '<span class="muted">-</span>'}</td><td>${tglPj(x)}</td></tr>`; }).join('') || `<tr><td colspan="${r ? 8 : 9}">Belum ada data inventaris.</td></tr>`}</table></div></div>`;
  };
  $('#ra').addEventListener('change', gambar);
  sub(onSnapshot(collection(db, 'inventaris'), (s) => { semua = s.docs.map((d) => ({ id: d.id, ...d.data() })); gambar(); }, (e) => { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}

export function halamanAdminKas(tampilKas) {
  kerangka(`${judul('Kas ranting', 'Rekap kas semua ranting. Admin hanya dapat melihat.')}${pilihRantingAdmin(true)}<div id="isi"><p class="loading">Memuat...</p></div>`, 'admin/kas');
  let semua = [];
  const gambar = () => {
    const r = $('#ra').value;
    if (r) { $('#isi').innerHTML = tampilKas(semua.filter((x) => x.ranting === r), false); return; }
    const per = {}; semua.forEach((x) => { const p = per[x.ranting] = per[x.ranting] || { masuk: 0, keluar: 0 }; p[x.jenis] += Number(x.jumlah); });
    const baris = Object.entries(per).sort((a, b) => namaRanting(a[0]).localeCompare(namaRanting(b[0])));
    const tot = baris.reduce((t, [, v]) => ({ masuk: t.masuk + v.masuk, keluar: t.keluar + v.keluar }), { masuk: 0, keluar: 0 });
    $('#isi').innerHTML = `<div class="card"><h3>Ringkasan per ranting</h3><div class="gulir"><table><tr><th>Ranting</th><th class="angka">Pemasukan</th><th class="angka">Pengeluaran</th><th class="angka">Saldo</th></tr>
      ${baris.map(([id, v]) => `<tr><td>${esc(namaRanting(id))}</td><td class="angka">${rupiah(v.masuk)}</td><td class="angka">${rupiah(v.keluar)}</td><td class="angka"><b>${rupiah(v.masuk - v.keluar)}</b></td></tr>`).join('') || '<tr><td colspan="4">Belum ada catatan kas.</td></tr>'}
      ${baris.length ? `<tr><td><b>Jumlah</b></td><td class="angka"><b>${rupiah(tot.masuk)}</b></td><td class="angka"><b>${rupiah(tot.keluar)}</b></td><td class="angka"><b>${rupiah(tot.masuk - tot.keluar)}</b></td></tr>` : ''}</table></div><p class="muted">Pilih satu ranting di atas untuk melihat rekap per bulan dan catatan lengkapnya.</p></div>`;
  };
  $('#ra').addEventListener('change', gambar);
  sub(onSnapshot(collection(db, 'kas'), (s) => { semua = s.docs.map((d) => ({ id: d.id, ...d.data() })); gambar(); }, (e) => { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}
