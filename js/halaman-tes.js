// Sesi tes: daftar sesi, detail sesi (progres per tes), input nilai satu tes untuk semua atlet, dan rekap.
import {
  F, S, $, $$, esc, f1, hariIni, urutNama, toast, pesanError, kerangka, bannerNorma, rantingAktif, pilihRantingHtml, bindRantingPilih, db, namaRanting,
} from './state.js';
import { hitungUmur, cariUsia, poinTes, KATEGORI } from './norms.js';

const { collection, doc, setDoc, addDoc, updateDoc, getDoc, getDocs, query, where, serverTimestamp, deleteField } = F;
const statusDari = (a) => a.status || 'aktif';
const urutSesi = (a, b) => String(b.tanggal).localeCompare(String(a.tanggal));

async function muatSesi(r) {
  const s = await getDocs(query(collection(db, 'tes_sesi'), where('ranting', '==', r)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutSesi);
}
async function muatAtletAktif(r) {
  const s = await getDocs(query(collection(db, 'anggota'), where('ranting', '==', r)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((a) => statusDari(a) === 'aktif').sort(urutNama);
}
// hasil tes satu sesi: dibaca per atlet (aturan keamanan tidak mengizinkan membaca hasil lintas ranting).
async function muatHasilSesi(r, sesiId) {
  const s = await getDocs(query(F.collectionGroup(db, 'hasil_tes'), where('ranting', '==', r)));
  const peta = {};
  s.docs.forEach((d) => { const x = d.data(); if ((x.sesiId || d.id) === sesiId) peta[x.anggotaId] = x; });
  return peta;
}

// ---------------- daftar sesi ----------------
export async function halamanSesi() {
  const r = rantingAktif();
  kerangka(`<h1>Input hasil tes</h1>${bannerNorma()}${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'tes');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = '<div class="ban err">Akun Anda belum ditetapkan ke ranting. Hubungi admin.</div>'; return; }
  try {
    const sesi = await muatSesi(r);
    $('#isi').innerHTML = `<div class="card"><h3>Buat sesi tes baru</h3><form id="fs"><div class="row">
      <div><label>Nama sesi</label><input id="sn" required maxlength="100" placeholder="contoh: Tes Fisik Desember 2026"></div>
      <div><label>Tanggal</label><input id="st" type="date" required value="${hariIni()}" max="${hariIni()}"></div></div>
      <label>Catatan (opsional)</label><input id="sc" maxlength="300"><button>Buat sesi</button></form></div>
      <div class="card"><h3>Daftar sesi ${esc(namaRanting(r))}</h3><table><tr><th>Tanggal</th><th>Sesi</th><th></th></tr>
      ${sesi.map((s) => `<tr><td>${esc(s.tanggal)}</td><td>${esc(s.nama)}</td><td><a class="btn" href="#/tes/${esc(s.id)}" style="display:inline-block;margin:0">Buka</a> <a class="btn" href="#/tes/${esc(s.id)}/rekap" style="display:inline-block;margin:0;background:#1976d2">Rekap</a></td></tr>`).join('') || '<tr><td colspan="3">Belum ada sesi tes.</td></tr>'}</table></div>`;
    $('#fs').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const ref = await addDoc(collection(db, 'tes_sesi'), { nama: $('#sn').value.trim(), tanggal: $('#st').value, ranting: r, catatan: $('#sc').value.trim(), dibuatOleh: F.auth.currentUser.uid, dibuatPada: serverTimestamp() });
        location.hash = `#/tes/${ref.id}`;
      } catch (er) { toast(pesanError(er), true); }
    });
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------------- detail sesi ----------------
export async function halamanSesiDetail(sid) {
  kerangka('<p class="loading">Memuat...</p>', 'tes');
  try {
    const sd = await getDoc(doc(db, 'tes_sesi', sid));
    if (!sd.exists()) { $('#main').innerHTML = '<p>Sesi tidak ditemukan atau akses ditolak. <a href="#/tes">Kembali</a></p>'; return; }
    const sesi = { id: sd.id, ...sd.data() };
    const [atlet, hasil] = await Promise.all([muatAtletAktif(sesi.ranting), muatHasilSesi(sesi.ranting, sid)]);
    const prog = (tid) => atlet.filter((a) => hasil[a.id] && hasil[a.id].nilai && hasil[a.id].nilai[tid] != null).length;
    $('#main').innerHTML = `${bannerNorma()}<p><a href="#/tes">&larr; Daftar sesi</a></p><h1>${esc(sesi.nama)}</h1>
      <p class="muted">${esc(sesi.tanggal)} · ranting ${esc(namaRanting(sesi.ranting))} · ${atlet.length} atlet aktif${sesi.catatan ? ' · ' + esc(sesi.catatan) : ''}</p>
      <p><a class="btn" href="#/tes/${esc(sid)}/rekap" style="display:inline-block;background:#1976d2">Lihat rekap sesi</a></p>
      <h3>Pilih tes untuk diisi (satu tes untuk semua atlet)</h3>
      <div class="grid g3">${S.tes.map((t) => { const n = prog(t.id); const p = atlet.length ? Math.round(n / atlet.length * 100) : 0;
        return `<a class="tile" href="#/tes/${esc(sid)}/${esc(t.id)}"><b>${esc(t.nama)}</b><span class="muted">satuan: ${esc(t.satuan)}${t.sisi ? ', kiri dan kanan' : ''}</span>
          <div class="bar"><i style="width:${p}%"></i></div><span class="muted">${n} dari ${atlet.length} atlet</span></a>`; }).join('')}</div>`;
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------------- input satu tes untuk semua atlet ----------------
export async function halamanInputKomponen(sid, tid) {
  kerangka('<p class="loading">Memuat...</p>', 'tes');
  try {
    const t = S.tes.find((x) => x.id === tid);
    const sd = await getDoc(doc(db, 'tes_sesi', sid));
    if (!t || !sd.exists()) { $('#main').innerHTML = '<p>Sesi atau tes tidak ditemukan. <a href="#/tes">Kembali</a></p>'; return; }
    const sesi = { id: sd.id, ...sd.data() };
    const [atlet, hasil] = await Promise.all([muatAtletAktif(sesi.ranting), muatHasilSesi(sesi.ranting, sid)]);
    const nilaiLama = (a, sisi) => { const h = hasil[a.id]; if (!h) return ''; if (sisi) return h.sisi && h.sisi[t.id] ? h.sisi[t.id][sisi] : ''; return h.nilai && h.nilai[t.id] != null ? h.nilai[t.id] : ''; };
    $('#main').innerHTML = `<p><a href="#/tes/${esc(sid)}">&larr; ${esc(sesi.nama)}</a></p><h1>${esc(t.nama)}</h1>
      <p class="muted">Sesi ${esc(sesi.nama)} (${esc(sesi.tanggal)}). Satuan: ${esc(t.satuan)}${t.arah === 'rendah' ? ' (makin kecil makin baik)' : ''}${t.sisi ? '. Isi kiri dan kanan, nilai penilaian = kiri + kanan' : ''}. Kosongkan jika atlet tidak ikut tes.</p>
      <div class="card"><form id="fi"><table><tr><th>Atlet</th><th>Usia</th><th>${t.sisi ? 'Kiri' : 'Hasil'}</th>${t.sisi ? '<th>Kanan</th>' : ''}<th>Kategori</th></tr>
      ${atlet.map((a) => `<tr data-a="${esc(a.id)}"><td>${esc(a.nama)}</td><td>${hitungUmur(a.tglLahir, sesi.tanggal) ?? '-'}</td>
        <td><input type="number" step="any" min="0" class="n1" value="${esc(nilaiLama(a, t.sisi ? 'kiri' : null))}"></td>
        ${t.sisi ? `<td><input type="number" step="any" min="0" class="n2" value="${esc(nilaiLama(a, 'kanan'))}"></td>` : ''}
        <td class="kat muted">-</td></tr>`).join('') || '<tr><td colspan="5">Belum ada atlet aktif di ranting ini.</td></tr>'}</table>
      <button ${atlet.length ? '' : 'disabled'}>Simpan nilai</button> <span class="muted" id="info"></span></form></div>`;
    const hitungBaris = (tr) => {
      const a = atlet.find((x) => x.id === tr.dataset.a);
      const n1 = $('.n1', tr).value, n2 = t.sisi ? $('.n2', tr).value : null;
      let total = null;
      if (t.sisi) { if (n1 !== '' && n2 !== '') total = Number(n1) + Number(n2); } else if (n1 !== '') total = Number(n1);
      const u = cariUsia(hitungUmur(a.tglLahir, sesi.tanggal), S.usia);
      const cut = u && t.norma ? t.norma[`${u.id}_${a.jk}`] : null;
      const p = total == null ? null : poinTes(total, t, cut);
      $('.kat', tr).innerHTML = total == null ? '-' : p == null ? '<span class="muted">tanpa norma</span>' : `<span class="badge ${KATEGORI[p - 1].kode}">${KATEGORI[p - 1].kode}</span> ${p}`;
      return total;
    };
    $$('tr[data-a]').forEach((tr) => { hitungBaris(tr); $$('input', tr).forEach((i) => i.addEventListener('input', () => hitungBaris(tr))); });
    $('#fi').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.submitter || $('#fi button'); btn.disabled = true;
      const tugas = [];
      let tidakLengkap = 0;
      $$('tr[data-a]').forEach((tr) => {
        const a = atlet.find((x) => x.id === tr.dataset.a);
        const n1 = $('.n1', tr).value, n2 = t.sisi ? $('.n2', tr).value : '';
        const dasar = { anggotaId: a.id, ranting: sesi.ranting, sesiId: sid, tanggal: sesi.tanggal };
        const ref = doc(db, 'anggota', a.id, 'hasil_tes', sid);
        if (t.sisi) {
          if (n1 === '' && n2 === '') { if (hasil[a.id]) tugas.push(() => setDoc(ref, { ...dasar, nilai: { [t.id]: deleteField() }, sisi: { [t.id]: deleteField() } }, { merge: true })); return; }
          if (n1 === '' || n2 === '') { tidakLengkap++; return; }
          tugas.push(() => setDoc(ref, { ...dasar, nilai: { [t.id]: Number(n1) + Number(n2) }, sisi: { [t.id]: { kiri: Number(n1), kanan: Number(n2) } }, dibuatOleh: F.auth.currentUser.uid, diperbarui: serverTimestamp() }, { merge: true }));
        } else {
          if (n1 === '') { if (hasil[a.id]) tugas.push(() => setDoc(ref, { ...dasar, nilai: { [t.id]: deleteField() }, sisi: {} }, { merge: true })); return; }
          tugas.push(() => setDoc(ref, { ...dasar, nilai: { [t.id]: Number(n1) }, sisi: {}, dibuatOleh: F.auth.currentUser.uid, diperbarui: serverTimestamp() }, { merge: true }));
        }
      });
      if (tidakLengkap) { toast(`${tidakLengkap} atlet hanya terisi satu sisi (kiri atau kanan). Lengkapi kedua sisi atau kosongkan keduanya.`, true); btn.disabled = false; return; }
      try {
        // Ditulis satu per satu (bukan batch) agar tiap penulisan diperiksa aturan keamanan secara terpisah.
        for (let i = 0; i < tugas.length; i += 8) await Promise.all(tugas.slice(i, i + 8).map((f) => f()));
        toast(`Nilai tersimpan (${tugas.length} atlet).`);
        location.hash = `#/tes/${sid}`;
      } catch (er) { toast(pesanError(er), true); btn.disabled = false; }
    });
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------------- rekap sesi ----------------
export async function halamanRekap(sid) {
  kerangka('<p class="loading">Memuat...</p>', 'tes');
  try {
    const sd = await getDoc(doc(db, 'tes_sesi', sid));
    if (!sd.exists()) { $('#main').innerHTML = '<p>Sesi tidak ditemukan atau akses ditolak. <a href="#/tes">Kembali</a></p>'; return; }
    const sesi = { id: sd.id, ...sd.data() };
    const [atlet, hasil] = await Promise.all([muatAtletAktif(sesi.ranting), muatHasilSesi(sesi.ranting, sid)]);
    const sel = (a, t) => {
      const h = hasil[a.id]; const v = h && h.nilai ? h.nilai[t.id] : null;
      if (v == null) return '<td>-</td>';
      const u = cariUsia(hitungUmur(a.tglLahir, sesi.tanggal), S.usia);
      const p = poinTes(v, t, u && t.norma ? t.norma[`${u.id}_${a.jk}`] : null);
      return `<td>${esc(f1(v).replace(/\.0$/, ''))} ${p ? `<span class="badge ${KATEGORI[p - 1].kode}">${KATEGORI[p - 1].kode}</span>` : ''}</td>`;
    };
    $('#main').innerHTML = `<p class="no-print"><a href="#/tes/${esc(sid)}">&larr; ${esc(sesi.nama)}</a></p><h1>Rekap: ${esc(sesi.nama)}</h1><p class="muted">${esc(sesi.tanggal)} · ranting ${esc(namaRanting(sesi.ranting))}</p>
      <button class="alt no-print" id="cetak">Cetak / simpan PDF</button>
      <div class="card gulir"><table><tr><th>Atlet</th>${S.tes.map((t) => `<th>${esc(t.nama.replace(/ \(.*$/, '').replace(/, kiri.*$/, ''))}</th>`).join('')}</tr>
      ${atlet.map((a) => `<tr><td>${esc(a.nama)}</td>${S.tes.map((t) => sel(a, t)).join('')}</tr>`).join('') || `<tr><td colspan="${S.tes.length + 1}">Belum ada atlet aktif.</td></tr>`}</table>
      <p class="muted">Tendangan menampilkan jumlah kiri + kanan. Kategori: SK sangat kurang, K kurang, C cukup, B baik, SB sangat baik.</p></div>`;
    $('#cetak').addEventListener('click', () => window.print());
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
void updateDoc;
