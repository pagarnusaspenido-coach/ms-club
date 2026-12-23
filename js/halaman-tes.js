// Input tes (pelatih): buat sesi (satu atau beberapa ranting), daftar sesi dengan persentase, menu tes, dan input nilai dengan stopwatch dan simpan otomatis.
import {
  F, S, $, $$, esc, toast, pesanError, kerangka, db, auth, judul, hariIni, rantingSaya, namaRanting, bannerNorma, muatAtletRanting, muatHasilRanting, tglPanjang, ms, batas30, kedaluwarsa, lencanaStatus,
} from './state.js';
import { hitungUmur, cariUsia, poinTes, KATEGORI } from './norms.js';
import { adalahAspel, konfirmasiHapusLangsung, konfirmasiAjukan, batalkanAjuan, sesiBeku, ajuanSaya } from './hapus-sesi.js';

const { collection, doc, setDoc, addDoc, getDoc, getDocs, query, where, serverTimestamp, deleteField } = F;
const urutSesi = (a, b) => String(b.tanggal).localeCompare(String(a.tanggal)) || ms(b.dibuatPada) - ms(a.dibuatPada);
const sisaHari = (sesi) => Math.max(0, Math.ceil((batas30(sesi) - Date.now()) / 86400000));
const rantingTeks = (s) => (s.rantingIds || []).map(namaRanting).join(', ');

// Persentase kelengkapan: sel terisi / (atlet aktif x jumlah tes), digabung untuk semua ranting sesi.
function persen(sesi, cache) {
  let isi = 0, total = 0;
  for (const rid of sesi.rantingIds || []) {
    const c = cache[rid]; if (!c) continue;
    const aktif = c.atlet.filter((a) => a.status === 'aktif');
    total += aktif.length * S.tes.length;
    for (const a of aktif) { const h = c.hasil.find((x) => x.anggotaId === a.id && (x.sesiId || x.id) === sesi.id); if (h && h.nilai) isi += S.tes.filter((t) => h.nilai[t.id] != null).length; }
  }
  return total ? Math.round((isi / total) * 100) : 0;
}
async function muatCache(rantingIds) {
  const cache = {};
  await Promise.all([...new Set(rantingIds)].map(async (r) => { const [atlet, hasil] = await Promise.all([muatAtletRanting(r), muatHasilRanting(r)]); cache[r] = { atlet, hasil }; }));
  return cache;
}
const pill = (p) => `<span class="pill ${p >= 100 ? 'pill-hijau' : 'pill-merah'}" title="Indikator kelengkapan nilai">${p}%</span>`;

// ---------------- daftar sesi + buat sesi ----------------
export async function halamanSesi() {
  kerangka(`${judul('Input tes', 'Buat sesi tes, lalu isi nilai tiap atlet. Sesi dapat diisi sampai 30 hari sejak dibuat.')}${bannerNorma()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'p/tes');
  const rl = rantingSaya();
  if (!rl.length) { $('#isi').innerHTML = '<div class="ban err">Akun Anda belum ditetapkan ke ranting. Hubungi admin.</div>'; return; }
  try {
    const sn = await getDocs(query(collection(db, 'tes_sesi'), where('pembuat', '==', auth.currentUser.uid)));
    const sesi = sn.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutSesi);
    const cache = await muatCache(sesi.flatMap((s) => s.rantingIds || []));
    const aspel = adalahAspel(); const ajuan = aspel ? await ajuanSaya() : {};
    $('#isi').innerHTML = `<div class="card"><h3>Buat sesi tes</h3><form id="fs" novalidate>
      <div class="row"><div><label for="st">Tanggal tes</label><input id="st" type="date" required value="${hariIni()}" max="${hariIni()}"></div>
      <div><label for="sk">Keterangan</label><input id="sk" required maxlength="200" placeholder="contoh: Tes fisik Desember 2026"></div></div>
      <label>Ranting yang ikut</label><div class="aksi">${rl.map((r) => `<label style="display:flex;align-items:center;margin:0;font-weight:500"><input type="checkbox" class="rc" value="${esc(r)}" ${rl.length === 1 ? 'checked' : ''}> ${esc(namaRanting(r))}</label>`).join('')}</div>
      <button type="submit">Buat sesi</button></form></div>
      <div class="card"><h3>Daftar sesi</h3><div class="gulir"><table><tr><th>Tanggal</th><th>Ranting</th><th>Keterangan</th><th>Aksi</th><th>Persentase</th></tr>
      ${sesi.map((s) => { const exp = kedaluwarsa(s); const aj = ajuan[s.id]; const beku = aj && aj.status === 'menunggu'; const ditolak = aj && aj.status === 'ditolak';
        const aksi = beku ? '<span class="pill pill-merah" title="Menunggu persetujuan pelatih">Dibekukan</span> <button class="kecil alt" data-aksi="batal" data-id="' + esc(s.id) + '">Batalkan permintaan</button><div class="muted">Menunggu persetujuan pelatih untuk dihapus.</div>'
          : (exp ? '<button class="kecil alt" disabled title="Lewat 30 hari">Kedaluwarsa</button> <a class="btn kecil alt" href="#/p/tes/' + esc(s.id) + '">Lihat</a>' : `<a class="btn kecil" href="#/p/tes/${esc(s.id)}">Mulai tes</a> <span class="muted">${sisaHari(s)} hari lagi</span>`)
            + ` <button class="kecil bahaya" data-aksi="${aspel ? 'ajukan' : 'hapus'}" data-id="${esc(s.id)}">${aspel ? 'Ajukan hapus' : 'Hapus'}</button>`
            + (ditolak ? '<div class="muted" style="color:#b3322f">Permintaan hapus ditolak pelatih.</div>' : '');
        return `<tr><td>${esc(s.tanggal)}</td><td>${esc(rantingTeks(s))}</td><td>${esc(s.keterangan)}</td>
        <td>${aksi}</td>
        <td>${pill(persen(s, cache))}</td></tr>`; }).join('') || '<tr><td colspan="5">Belum ada sesi tes.</td></tr>'}</table></div>
      <p class="muted">Persentase hanya indikator: merah bila belum 100%, hijau bila seluruh nilai atlet aktif sudah terisi. Setelah 30 hari sejak sesi dibuat, nilai tidak dapat ditambah atau diubah.</p></div>`;
    $('#isi').addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-aksi]'); if (!b) return;
      const sd = sesi.find((x) => x.id === b.dataset.id); if (!sd) return;
      if (b.dataset.aksi === 'hapus') konfirmasiHapusLangsung(sd, halamanSesi);
      else if (b.dataset.aksi === 'ajukan') konfirmasiAjukan(sd, halamanSesi);
      else if (b.dataset.aksi === 'batal') { try { await batalkanAjuan(sd.id); toast('Permintaan dibatalkan. Sesi dibuka kembali.'); halamanSesi(); } catch (er) { toast(pesanError(er), true); } }
    });
    $('#fs').addEventListener('submit', async (e) => {
      e.preventDefault();
      const dipilih = $$('.rc').filter((c) => c.checked).map((c) => c.value);
      if (!dipilih.length) { toast('Pilih minimal satu ranting.', true); return; }
      if (!$('#sk').value.trim()) { toast('Isi keterangan sesi.', true); return; }
      const btn = $('#fs button'); btn.disabled = true;
      try {
        const ref = await addDoc(collection(db, 'tes_sesi'), { tanggal: $('#st').value, keterangan: $('#sk').value.trim(), rantingIds: dipilih, pembuat: auth.currentUser.uid, dibuatPada: serverTimestamp() });
        toast('Sesi dibuat.'); location.hash = `#/p/tes/${ref.id}`;
      } catch (er) { toast(pesanError(er), true); btn.disabled = false; }
    });
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

async function muatSesiDoc(sid) {
  const sd = await getDoc(doc(db, 'tes_sesi', sid));
  return sd.exists() ? { id: sd.id, ...sd.data() } : null;
}

// ---------------- menu tes dalam sesi ----------------
export async function halamanSesiDetail(sid) {
  kerangka('<p class="loading">Memuat...</p>', 'p/tes');
  try {
    const sesi = await muatSesiDoc(sid);
    if (!sesi) { $('#main').innerHTML = '<p>Sesi tidak ditemukan atau akses ditolak. <a href="#/p/tes">Kembali</a></p>'; return; }
    if (await sesiBeku(sid)) { $('#main').innerHTML = `<p><a href="#/p/tes">&larr; Daftar sesi</a></p>${judul(sesi.keterangan, 'Sesi dibekukan')}<div class="ban err">Sesi ini dibekukan karena sedang menunggu persetujuan pelatih untuk dihapus. Sesi tidak dapat dimasuki sampai ada keputusan.</div>`; return; }
    const cache = await muatCache(sesi.rantingIds || []);
    const exp = kedaluwarsa(sesi);
    const totalAtlet = (sesi.rantingIds || []).reduce((t, r) => t + cache[r].atlet.filter((a) => a.status === 'aktif').length, 0);
    const terisi = (tid) => (sesi.rantingIds || []).reduce((t, r) => t + cache[r].atlet.filter((a) => a.status === 'aktif').filter((a) => { const h = cache[r].hasil.find((x) => x.anggotaId === a.id && (x.sesiId || x.id) === sid); return h && h.nilai && h.nilai[tid] != null; }).length, 0);
    $('#main').innerHTML = `<p><a href="#/p/tes">&larr; Daftar sesi</a></p>${judul(sesi.keterangan, `${esc(tglPanjang(sesi.tanggal))} · ${esc(rantingTeks(sesi))} · ${totalAtlet} atlet aktif`)}
      ${exp ? '<div class="ban err">Sesi ini sudah lewat 30 hari: hanya dapat dilihat, tidak dapat ditambah atau diubah.</div>' : `<div class="ban">Sesi dapat diisi ${sisaHari(sesi)} hari lagi (sampai ${esc(new Date(batas30(sesi)).toLocaleDateString('id-ID'))}).</div>`}
      <div class="card"><b>Kelengkapan keseluruhan</b> ${pill(persen(sesi, cache))}</div>
      <h3>Pilih tes</h3><div class="grid g3">${S.tes.map((t) => { const n = terisi(t.id); const p = totalAtlet ? Math.round(n / totalAtlet * 100) : 0;
        return `<a class="tile" href="#/p/tes/${esc(sid)}/${esc(t.id)}"><b>${esc(t.nama)}</b><span class="muted">satuan: ${esc(t.satuan)}${t.sisi ? ', kiri + kanan' : ''}</span>
          <div class="bar ${p >= 100 ? 'phijau' : 'pmerah'}"><i style="width:${p}%"></i></div><span class="muted">${n} dari ${totalAtlet} atlet (${p}%)</span></a>`; }).join('')}</div>`;
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------------- input nilai satu tes ----------------
const fmtWaktu = (msw) => { const t = Math.floor(msw / 10); const cs = t % 100, s = Math.floor(t / 100) % 60, m = Math.floor(t / 6000); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`; };

import { htmlPemutar, pasangPemutar, bacaLevel, tulisLevel } from './beep.js';

export async function halamanInputTes(sid, tid) {
  kerangka('<p class="loading">Memuat...</p>', 'p/tes');
  let tick = null; let pending = 0;
  const bersih = () => { if (tick) clearInterval(tick); window.onbeforeunload = null; };
  S.subs.push(bersih);
  try {
    const t = S.tes.find((x) => x.id === tid); const sesi = await muatSesiDoc(sid);
    if (!t || !sesi) { $('#main').innerHTML = '<p>Sesi atau tes tidak ditemukan. <a href="#/p/tes">Kembali</a></p>'; return; }
    if (await sesiBeku(sid)) { $('#main').innerHTML = `<p><a href="#/p/tes">&larr; Daftar sesi</a></p><div class="ban err">Sesi dibekukan karena menunggu persetujuan pelatih untuk dihapus. Nilai tidak dapat diisi.</div>`; return; }
    const exp = kedaluwarsa(sesi);
    const isBeep = t.id === 'vo2max';
    const hitungKali = t.satuan === 'kali'; // push up, sit up, tendangan: stopwatch hanya penunjuk waktu, hasil diisi manual
    const pakaiSw = !isBeep && t.satuan !== 'cm'; // stopwatch tampil di atas tabel
    const tombolIsi = pakaiSw && !hitungKali; // tombol isi dari stopwatch hanya untuk tes berwaktu
    let pemutar = null;
    const rids = sesi.rantingIds || [];
    let rAktif = rids.includes(S.rantingTes) ? S.rantingTes : rids[0];
    const cache = await muatCache(rids);
    const hasilDari = (r, aid) => cache[r].hasil.find((x) => x.anggotaId === aid && (x.sesiId || x.id) === sid);
    let dipilih = null;
    let wMulai = 0, wBerjalan = false, wAkum = 0;

    $('#main').innerHTML = `<p><a href="#/p/tes/${esc(sid)}">&larr; ${esc(sesi.keterangan)}</a></p>${judul(t.nama, `Sesi ${esc(tglPanjang(sesi.tanggal))}. Satuan: ${isBeep ? 'level.balikan, contoh 5.4' : esc(t.satuan)}${t.arah === 'rendah' ? ' (makin kecil makin baik)' : ''}${t.sisi ? '. Isi kiri dan kanan; nilai = kiri + kanan' : ''}. Nilai tersimpan otomatis.`)}
      ${exp ? '<div class="ban err">Sesi sudah lewat 30 hari: nilai hanya dapat dilihat.</div>' : ''}
      ${rids.length > 1 ? `<div class="tab" id="tabR">${rids.map((r) => `<a href="javascript:void(0)" data-r="${esc(r)}" class="${r === rAktif ? 'on' : ''}">${esc(namaRanting(r))}</a>`).join('')}</div>` : `<p class="chip">Ranting: <b>${esc(namaRanting(rAktif))}</b></p>`}
      ${isBeep ? htmlPemutar() + '<span id="aktifNama" class="muted"></span>' : ''}
      ${pakaiSw ? `<div class="stopwatch" id="sw"><span class="waktu" id="wk">00:00.00</span><button id="wMulai" class="hijau">Mulai</button><button id="wReset" class="alt">Reset</button><span class="aktif-nama" id="aktifNama">${hitungKali ? 'Stopwatch untuk menghitung waktu tes. Isi jumlah hasil atlet secara manual pada tabel.' : 'Pilih baris atlet untuk mulai mengisi.'}</span></div>` : (isBeep ? '' : '<p class="muted" id="aktifNama">Isi jumlah hasil atlet secara manual.</p>')}
      <div class="card" style="margin-top:.8rem"><div id="tabelBox"></div></div>`;

    const gambarTabel = () => {
      const aktif = cache[rAktif].atlet.filter((a) => a.status === 'aktif');
      $('#tabelBox').innerHTML = `<div class="gulir"><table class="tabel-tes"><tr><th></th><th>Atlet</th><th>${t.sisi ? 'Kiri' : 'Hasil'}</th>${t.sisi ? '<th>Kanan</th>' : ''}<th>Kategori</th></tr>
        ${aktif.map((a) => { const h = hasilDari(rAktif, a.id); const s = h && h.sisi && h.sisi[t.id]; const v = h && h.nilai ? h.nilai[t.id] : null;
          const v1 = t.sisi ? (s ? s.kiri : '') : isBeep ? tulisLevel(v) : (v ?? ''); const v2 = t.sisi ? (s ? s.kanan : '') : '';
          return `<tr data-a="${esc(a.id)}" class="${dipilih === a.id ? 'dipilih' : ''}"><td class="sv"><span class="svi sv-ok">${v != null ? '✓' : ''}</span></td><td class="nm">${esc(a.nama)}<div class="muted">${hitungUmur(a.tglLahir, sesi.tanggal) ?? '-'} th · ${esc(a.jk)}</div></td>
          <td><div class="aksi" style="flex-wrap:nowrap"><input type="${isBeep ? 'text' : 'number'}" ${isBeep ? 'placeholder="5.4"' : 'step="any" min="0"'} inputmode="decimal" class="n1" value="${esc(v1)}" ${exp ? 'disabled' : ''} aria-label="${esc(a.nama)} ${t.sisi ? 'kiri' : 'hasil'}">${exp ? '' : isBeep ? '<button type="button" class="hijau catat-beep" title="Isi dengan level.balikan yang sedang tampil">Catat</button>' : tombolIsi ? `<button type="button" class="alt btn-isi pakai" data-w="n1" title="Isi dari stopwatch">⏱</button>` : ''}</div></td>
          ${t.sisi ? `<td><div class="aksi" style="flex-wrap:nowrap"><input type="number" step="any" min="0" inputmode="decimal" class="n2" value="${esc(v2)}" ${exp ? 'disabled' : ''} aria-label="${esc(a.nama)} kanan">${exp || !tombolIsi ? '' : `<button type="button" class="alt btn-isi pakai" data-w="n2">⏱</button>`}</div></td>` : ''}
          <td class="kat muted">-</td></tr>`; }).join('') || `<tr><td colspan="5">Belum ada atlet aktif di ranting ini.</td></tr>`}</table></div>`;
      $$('#tabelBox tr[data-a]').forEach((tr) => { hitungKat(tr); ikat(tr); });
    };

    const nilaiBaris = (tr) => {
      const n1 = $('.n1', tr).value.trim(), n2 = t.sisi ? $('.n2', tr).value.trim() : '';
      const angkaOk = (x) => x !== '' && Number.isFinite(Number(x)) && Number(x) >= 0 && Number(x) <= 100000;
      if (isBeep) { if (n1 === '') return { kosong: true }; const lv = bacaLevel(n1); return lv == null ? { salah: true } : { total: lv }; }
      if (!t.sisi) return n1 === '' ? { kosong: true } : angkaOk(n1) ? { total: Number(n1) } : { salah: true };
      if (n1 === '' && n2 === '') return { kosong: true };
      if (n1 === '' || n2 === '') return { setengah: true };
      return angkaOk(n1) && angkaOk(n2) ? { total: Number(n1) + Number(n2), kiri: Number(n1), kanan: Number(n2) } : { salah: true };
    };
    const hitungKat = (tr) => {
      const a = cache[rAktif].atlet.find((x) => x.id === tr.dataset.a); const n = nilaiBaris(tr); const el = $('.kat', tr);
      if (n.total == null) { el.textContent = '-'; return; }
      const u = cariUsia(hitungUmur(a.tglLahir, sesi.tanggal), S.usia);
      const p = poinTes(n.total, t, u && t.norma ? t.norma[`${u.id}_${a.jk}`] : null);
      el.innerHTML = p == null ? '<span class="muted">tanpa norma</span>' : `<span class="badge ${KATEGORI[p - 1].kode}">${KATEGORI[p - 1].kode}</span> ${p}`;
    };
    const tandai = (tr, simbol, kelas) => { const e = $('.svi', tr); e.textContent = simbol; e.className = 'svi ' + kelas; };
    const simpan = async (tr) => {
      if (exp) return;
      const a = cache[rAktif].atlet.find((x) => x.id === tr.dataset.a); const n = nilaiBaris(tr);
      if (n.salah) { tandai(tr, '!', 'sv-err'); toast(isBeep ? 'Format salah. Tulis level.balikan, contoh 5.4.' : 'Nilai tidak valid (harus angka 0 atau lebih).', true); return; }
      if (n.setengah) { tandai(tr, '…', 'sv-load'); return; }
      const ref = doc(db, 'anggota', a.id, 'hasil_tes', sid); const lama = hasilDari(rAktif, a.id);
      const dasar = { anggotaId: a.id, ranting: rAktif, sesiId: sid, tanggal: sesi.tanggal };
      pending++; window.onbeforeunload = () => 'Masih ada nilai yang sedang disimpan.'; tandai(tr, '…', 'sv-load');
      try {
        if (n.kosong) {
          if (lama && lama.nilai && lama.nilai[t.id] != null) {
            await setDoc(ref, { ...dasar, nilai: { [t.id]: deleteField() }, sisi: { [t.id]: deleteField() }, diperbarui: serverTimestamp() }, { merge: true });
            delete lama.nilai[t.id]; if (lama.sisi) delete lama.sisi[t.id];
          }
          tandai(tr, '', 'sv-ok');
        } else {
          await setDoc(ref, { ...dasar, nilai: { [t.id]: n.total }, sisi: t.sisi ? { [t.id]: { kiri: n.kiri, kanan: n.kanan } } : {}, dibuatOleh: auth.currentUser.uid, diperbarui: serverTimestamp() }, { merge: true });
          let h = lama; if (!h) { h = { id: sid, ...dasar, nilai: {}, sisi: {} }; cache[rAktif].hasil.push(h); }
          h.nilai = h.nilai || {}; h.nilai[t.id] = n.total; if (t.sisi) { h.sisi = h.sisi || {}; h.sisi[t.id] = { kiri: n.kiri, kanan: n.kanan }; }
          tandai(tr, '✓', 'sv-ok');
          $('#aktifNama').textContent = `Tersimpan: ${a.nama} = ${isBeep ? tulisLevel(n.total) : n.total} ${t.satuan}`;
        }
      } catch (er) { tandai(tr, '!', 'sv-err'); toast(`Gagal menyimpan ${a.nama}: ${pesanError(er)}`, true); }
      pending--; if (!pending) window.onbeforeunload = null;
    };
    const pilihBaris = (tr) => {
      dipilih = tr.dataset.a; $$('#tabelBox tr[data-a]').forEach((x) => x.classList.toggle('dipilih', x === tr));
      const a = cache[rAktif].atlet.find((x) => x.id === dipilih); $('#aktifNama').innerHTML = `Mengisi: <b>${esc(a.nama)}</b>`;
    };
    const ikat = (tr) => {
      let tunda = null;
      $$('input', tr).forEach((inp) => {
        inp.addEventListener('focus', () => pilihBaris(tr));
        inp.addEventListener('input', () => { hitungKat(tr); clearTimeout(tunda); tunda = setTimeout(() => simpan(tr), 800); });
        inp.addEventListener('change', () => { clearTimeout(tunda); hitungKat(tr); simpan(tr); });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); const next = tr.nextElementSibling; if (next && next.dataset.a) $('input', next).focus(); } });
      });
      $('td.nm', tr).addEventListener('click', () => pilihBaris(tr));
      $$('.catat-beep', tr).forEach((b) => b.addEventListener('click', () => {
        pilihBaris(tr); const v = pemutar && pemutar.nilai ? pemutar.nilai() : null;
        if (!v) { toast('Putar audio dulu, lalu tekan Catat setelah atlet mulai berlari.', true); return; }
        const inp = $('.n1', tr); inp.value = v; hitungKat(tr); simpan(tr);
      }));
      $$('.pakai', tr).forEach((b) => b.addEventListener('click', () => {
        pilihBaris(tr); const nilai = (wAkum + (wBerjalan ? performance.now() - wMulai : 0)) / 1000;
        if (nilai <= 0) { toast('Stopwatch belum berjalan.', true); return; }
        const inp = $('.' + b.dataset.w, tr); inp.value = (Math.round(nilai * 100) / 100).toString(); hitungKat(tr); simpan(tr);
      }));
    };
    gambarTabel();

    if (isBeep) { pemutar = pasangPemutar($('#beep')); S.subs.push(pemutar); }
    // stopwatch
    const tampil = () => { if (!$('#wk')) return; $('#wk').textContent = fmtWaktu(wAkum + (wBerjalan ? performance.now() - wMulai : 0)); };
    if (pakaiSw) $('#wMulai').addEventListener('click', () => {
      if (wBerjalan) { wAkum += performance.now() - wMulai; wBerjalan = false; $('#wMulai').textContent = 'Lanjut'; $('#wMulai').className = 'hijau'; }
      else { wMulai = performance.now(); wBerjalan = true; $('#wMulai').textContent = 'Berhenti'; $('#wMulai').className = 'bahaya'; }
      tampil();
    });
    if (pakaiSw) $('#wReset').addEventListener('click', () => { wBerjalan = false; wAkum = 0; $('#wMulai').textContent = 'Mulai'; $('#wMulai').className = 'hijau'; tampil(); });
    tick = setInterval(tampil, 50);

    const tabR = $('#tabR');
    if (tabR) tabR.addEventListener('click', (e) => { const a = e.target.closest('a[data-r]'); if (!a) return; rAktif = a.dataset.r; S.rantingTes = rAktif; dipilih = null; $$('#tabR a').forEach((x) => x.classList.toggle('on', x === a)); gambarTabel(); });
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
void lencanaStatus;
