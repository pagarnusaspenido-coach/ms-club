// Daftar atlet, halaman atlet (staf dan atlet sendiri), dan kontingen.
import {
  F, S, $, $$, esc, f1, hariIni, kodeAcak, urutNama, toast, pesanError, sub, kerangka, bannerNorma, gambarRadar, dsRadar, daftarSaran,
  isPelatih, isAdmin, rantingAktif, namaRanting, usiaDini, pilihRantingHtml, bindRantingPilih, db, fns,
} from './state.js';
import { KELOMPOK, hitungProfil, hitungUmur, cariUsia, kategoriDariPoin } from './norms.js';
import { saranAtlet, saranKontingen } from './engine.js';

const { collection, collectionGroup, doc, setDoc, updateDoc, onSnapshot, query, where, serverTimestamp, httpsCallable } = F;
const statusDari = (a) => a.status || 'aktif';
const labelStatus = { aktif: 'aktif', pending: 'menunggu verifikasi', nonaktif: 'nonaktif' };
const adaPelatih = () => isPelatih();

// ---------------- daftar atlet ----------------
export function halamanDaftarAtlet() {
  const r = rantingAktif();
  kerangka(`<h1>Atlet</h1>${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'atlet');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = '<div class="ban err">Akun Anda belum ditetapkan ke ranting. Hubungi admin.</div>'; return; }
  sub(onSnapshot(query(collection(db, 'anggota'), where('ranting', '==', r)), (s) => {
    const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutNama);
    const menunggu = list.filter((a) => statusDari(a) === 'pending');
    const lain = list.filter((a) => statusDari(a) !== 'pending');
    $('#isi').innerHTML = `${menunggu.length ? `<div class="card"><h3>Menunggu verifikasi (${menunggu.length})</h3>
      <table><tr><th>Nama</th><th>Usia</th><th>JK</th><th></th></tr>${menunggu.map((a) => `<tr><td>${esc(a.nama)}</td><td>${hitungUmur(a.tglLahir, hariIni()) ?? '-'}</td><td>${esc(a.jk)}</td>
        <td>${adaPelatih() ? `<button class="vf" data-id="${esc(a.id)}" data-st="aktif">Verifikasi</button> <button class="alt vf" data-id="${esc(a.id)}" data-st="nonaktif">Tolak</button>` : '<span class="muted">menunggu pelatih</span>'}</td></tr>`).join('')}</table>
      <p class="muted">Periksa dahulu bahwa pendaftar memang anggota ranting ini sebelum memverifikasi.</p></div>` : ''}
      <div class="card"><h3>Tambah atlet</h3><form id="fa"><div class="row">
      <div><label>Nama</label><input id="an" required maxlength="80"></div>
      <div><label>Tanggal lahir</label><input id="at" type="date" required max="${hariIni()}"></div>
      <div><label>Jenis kelamin</label><select id="aj"><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></div>
      <div><label>Tingkatan sabuk</label><input id="as" maxlength="30" placeholder="contoh: Polos"></div></div>
      <button>Simpan</button></form></div>
      <div class="card"><table><tr><th>Nama</th><th>Usia</th><th>JK</th><th>Sabuk</th><th>Status</th><th>Kode atlet</th><th>Akun</th>${adaPelatih() ? '<th></th>' : ''}</tr>
      ${lain.map((a) => `<tr><td><a href="#/atlet/${esc(a.id)}">${esc(a.nama)}</a></td><td>${hitungUmur(a.tglLahir, hariIni()) ?? '-'}</td><td>${esc(a.jk)}</td><td>${esc(a.sabuk || '-')}</td><td>${esc(labelStatus[statusDari(a)] || statusDari(a))}</td>
        <td>${a.uid ? '' : `<code>${esc(a.id)}</code>`}</td><td>${a.uid ? 'terhubung' : '-'}</td>
        ${adaPelatih() ? `<td><button class="alt vf" data-id="${esc(a.id)}" data-st="${statusDari(a) === 'aktif' ? 'nonaktif' : 'aktif'}">${statusDari(a) === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="8">Belum ada atlet.</td></tr>'}</table>
      <p class="muted">Atlet bisa mendaftar sendiri (lalu diverifikasi pelatih), atau Anda tambahkan di sini lalu berikan <b>kode atlet</b> agar akunnya bisa dihubungkan. Atlet nonaktif tidak ikut input tes dan kontingen.</p></div>`;
    $('#fa').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await setDoc(doc(db, 'anggota', kodeAcak()), { nama: $('#an').value.trim(), tglLahir: $('#at').value, jk: $('#aj').value, sabuk: $('#as').value.trim(), ranting: r, uid: null, status: 'aktif', dibuatOleh: F.auth.currentUser.uid, dibuatPada: serverTimestamp() });
        toast('Atlet ditambahkan.');
      } catch (err) { toast(pesanError(err), true); }
    });
    $$('.vf').forEach((b) => b.addEventListener('click', async () => {
      try { await updateDoc(doc(db, 'anggota', b.dataset.id), { status: b.dataset.st }); toast('Status diperbarui.'); } catch (err) { toast(pesanError(err), true); }
    }));
  }, (e) => toast(pesanError(e), true)));
}

// ---------------- Gemini ----------------
function payloadGeminiAtlet(a, profil, saran) {
  const terakhir = profil.sesi[0];
  return {
    scope: 'atlet', anggotaId: a.id, ranting: a.ranting, jk: a.jk, usia: terakhir ? terakhir.umur : null,
    kelompok: Object.fromEntries(KELOMPOK.map((k) => [k.id, profil.kelompok[k.id] == null ? null : Math.round(profil.kelompok[k.id] * 100) / 100])),
    akhir: profil.akhir == null ? null : Math.round(profil.akhir * 100) / 100, huruf: profil.huruf, jumlahSesi: profil.jumlahSesi,
    prioritas: saran.prioritas,
  };
}
async function panggilGemini(payload, tombol) {
  tombol.disabled = true; const teks = tombol.textContent; tombol.textContent = 'Meminta Gemini...';
  try {
    await httpsCallable(fns, 'saranGemini')(payload);
    toast('Draf Gemini diterima. Tinjau lalu setujui.');
  } catch (e) {
    toast('Saran Gemini belum tersedia saat ini. Saran Otomatis tetap dapat dipakai. (' + ((e && e.message) || 'error') + ')', true);
  } finally { tombol.disabled = false; tombol.textContent = teks; }
}
function geminiDaftarHtml(list, mode, jalur) {
  if (!list.length) return `<p class="muted">${mode === 'staf' ? 'Belum ada draf Gemini.' : 'Belum ada saran Gemini yang disetujui pelatih.'}</p>`;
  return list.map((g) => `<div class="draf"><span class="badge">${esc(g.status)}</span> <span class="muted">${esc(g.model || '')}</span>
    <div>${esc(g.teks)}</div>${mode === 'staf' && isPelatih() ? `<button class="alt" data-gs="${esc(jalur)}/${esc(g.id)}" data-st="disetujui">Setujui</button> <button class="alt" data-gs="${esc(jalur)}/${esc(g.id)}" data-st="disembunyikan">Sembunyikan</button>` : ''}</div>`).join('');
}
function bindGeminiReview() {
  $$('[data-gs]').forEach((b) => b.addEventListener('click', async () => {
    const [col, id, sid] = b.dataset.gs.split('/');
    try { await updateDoc(doc(db, col, id, 'saran_gemini', sid), { status: b.dataset.st, ditinjauOleh: F.auth.currentUser.uid, ditinjauPada: serverTimestamp() }); toast('Status diperbarui.'); }
    catch (e) { toast(pesanError(e), true); }
  }));
}

// ---------------- halaman atlet ----------------
const angkaAtauNull = (v) => (v === '' || v == null ? null : Number(v));

export function halamanAtlet(aid, mode) {
  kerangka('<p class="loading">Memuat...</p>', mode === 'staf' ? 'atlet' : '');
  const st = { a: null, h: [], cat: null, gem: [], pri: null, tunda: false };
  const err = (e) => toast(pesanError(e), true);
  const bolehPribadi = mode === 'sendiri' || isPelatih();
  const uid = F.auth.currentUser.uid;

  const kartuBiodata = (a) => {
    const p = st.pri || {};
    const pending = statusDari(a) === 'pending';
    const dasarBisaUbah = isPelatih() || (mode === 'sendiri' && pending);
    return `<div class="card no-print"><h3>Biodata</h3><form id="fbio">
      <div class="row">
        <div><label>Nama lengkap</label><input id="b_nama" maxlength="80" required value="${esc(a.nama)}" ${dasarBisaUbah ? '' : 'disabled'}></div>
        <div><label>Tanggal lahir</label><input id="b_tgl" type="date" required value="${esc(a.tglLahir)}" max="${hariIni()}" ${dasarBisaUbah ? '' : 'disabled'}></div>
        <div><label>Jenis kelamin</label><select id="b_jk" ${dasarBisaUbah ? '' : 'disabled'}><option value="L" ${a.jk === 'L' ? 'selected' : ''}>Laki-laki</option><option value="P" ${a.jk === 'P' ? 'selected' : ''}>Perempuan</option></select></div>
        <div><label>Tingkatan sabuk</label><input id="b_sabuk" maxlength="30" value="${esc(a.sabuk || '')}"></div>
      </div>
      <div class="row">
        <div><label>Tempat lahir</label><input id="b_tempat" maxlength="60" value="${esc(p.tempatLahir || '')}"></div>
        <div><label>No. WhatsApp</label><input id="b_wa" maxlength="20" inputmode="tel" value="${esc(p.noWa || '')}"></div>
        <div><label>Tinggi (cm)</label><input id="b_tb" type="number" min="30" max="250" step="any" value="${esc(p.tinggi ?? '')}"></div>
        <div><label>Berat (kg)</label><input id="b_bb" type="number" min="5" max="250" step="any" value="${esc(p.berat ?? '')}"></div>
      </div>
      <div class="row">
        <div><label>Nama orang tua/wali</label><input id="b_ortu" maxlength="80" value="${esc(p.namaOrtu || '')}"></div>
        <div><label>No. WhatsApp orang tua/wali</label><input id="b_waortu" maxlength="20" inputmode="tel" value="${esc(p.noWaOrtu || '')}"></div>
      </div>
      <label>Alamat</label><input id="b_alamat" maxlength="200" value="${esc(p.alamat || '')}">
      <button>Simpan biodata</button>
      <p class="muted">Data pribadi (WhatsApp, alamat, orang tua, tinggi/berat) hanya dapat dilihat atlet ini, pelatih rantingnya, dan admin. Operator dan atlet lain tidak dapat melihatnya. Aplikasi ini sengaja tidak menyimpan NIK dan foto.</p></form></div>`;
  };

  const gambar = () => {
    if (!st.a) return;
    const a = st.a;
    if (mode === 'sendiri' && statusDari(a) === 'pending') {
      $('#main').innerHTML = `<h1>${esc(a.nama)}</h1><div class="ban">Pendaftaran Anda di ranting <b>${esc(namaRanting(a.ranting))}</b> sedang menunggu verifikasi pelatih. Setelah diverifikasi, hasil tes dan saran latihan akan muncul di sini.</div>${kartuBiodata(a)}`;
      ikatBiodata(a); return;
    }
    if (mode === 'sendiri' && statusDari(a) === 'nonaktif') {
      $('#main').innerHTML = `<h1>${esc(a.nama)}</h1><div class="ban err">Akun atlet ini tidak aktif. Hubungi pelatih Anda.</div>`; return;
    }
    const profil = hitungProfil(a, st.h, S.tes, S.usia);
    const u = profil.sesi[0] ? profil.sesi[0].usia : cariUsia(hitungUmur(a.tglLahir, hariIni()), S.usia);
    const saran = saranAtlet(profil, usiaDini(u), S.bank, S.cfg, S.tes);
    const sembunyiOto = mode === 'sendiri' && st.cat && st.cat.sembunyikanOtomatis;
    const sembunyiGem = mode === 'sendiri' && st.cat && st.cat.sembunyikanGemini;
    const terakhir = profil.sesi[0];
    const baris = S.tes.map((t) => {
      const v = terakhir ? terakhir.nilai[t.id] : null; const p = terakhir ? terakhir.poin[t.id] : null; const k = kategoriDariPoin(p);
      const sisi = terakhir && terakhir.sisi[t.id] ? ` <span class="muted">(kiri ${esc(terakhir.sisi[t.id].kiri)}, kanan ${esc(terakhir.sisi[t.id].kanan)})</span>` : '';
      return `<tr><td>${esc(t.nama)}</td><td>${v == null ? '-' : esc(v) + ' ' + esc(t.satuan) + sisi}</td><td>${k ? `<span class="badge ${k.kode}">${k.kode}</span> ${p}` : (v == null ? '-' : '<span class="muted">tanpa norma</span>')}</td></tr>`;
    }).join('');
    // Raport: rata-rata sesi terakhir per tes
    const sesiUrut = [...profil.sesi].reverse();
    const raport = S.tes.map((t) => {
      const rn = profil.rataNilai[t.id]; const kt = profil.kategoriTes[t.id]; const poin = profil.poinTes[t.id];
      return `<tr><td>${esc(t.nama)}</td>${sesiUrut.map((s) => `<td>${s.nilai[t.id] == null ? '-' : esc(s.nilai[t.id])}</td>`).join('')}<td><b>${rn == null ? '-' : f1(rn)}</b></td><td>${kt ? `<span class="badge ${kt}">${kt}</span> ${poin}` : '-'}</td></tr>`;
    }).join('');
    const geminiOk = S.fitur.gemini !== false;
    const nilaiCat = st.cat ? st.cat.teks || '' : '';
    $('#main').innerHTML = `${bannerNorma()}
      ${mode === 'staf' ? '<p class="no-print"><a href="#/atlet">&larr; Daftar atlet</a></p>' : ''}
      <h1>${esc(a.nama)}</h1><p class="muted">${hitungUmur(a.tglLahir, hariIni()) ?? '-'} tahun, ${a.jk === 'L' ? 'laki-laki' : 'perempuan'}${a.sabuk ? ', sabuk ' + esc(a.sabuk) : ''}, ranting ${esc(namaRanting(a.ranting))}${mode === 'staf' && !a.uid ? `, kode atlet <code>${esc(a.id)}</code>` : ''}</p>
      <div class="grid g2"><div class="card"><div><span class="huruf">${esc(profil.huruf)}</span><b>Nilai akhir ${f1(profil.akhir)}</b><div class="muted">rata-rata ${profil.jumlahSesi} sesi terakhir</div></div>
        <canvas id="radar" height="260"></canvas></div>
      <div class="card"><h3>Hasil tes terakhir ${terakhir ? '(' + esc(terakhir.tanggal) + ')' : ''}</h3>
        <table><tr><th>Tes</th><th>Hasil</th><th>Kategori</th></tr>${baris}</table>
        ${mode === 'staf' ? `<a class="btn no-print" href="#/tes" style="display:inline-block">Input tes</a>` : ''}</div></div>
      <div class="card"><h2>Saran Otomatis ${mode === 'sendiri' ? '(latihan mandiri di rumah)' : ''}</h2>
        ${sembunyiOto ? '<p class="muted">Saran disembunyikan oleh pelatih. Tanyakan kepada pelatih Anda.</p>' : daftarSaran(saran)}</div>
      ${st.cat && st.cat.teks && mode === 'sendiri' ? `<div class="card"><h3>Catatan pelatih</h3><p style="white-space:pre-wrap">${esc(st.cat.teks)}</p></div>` : ''}
      ${mode === 'staf' && isPelatih() ? `<div class="card no-print"><h3>Catatan pelatih dan pengaman</h3><form id="fc">
        <label>Catatan untuk atlet</label><textarea id="ct" rows="3" maxlength="1000">${esc(nilaiCat)}</textarea>
        <label><input type="checkbox" id="so" ${st.cat && st.cat.sembunyikanOtomatis ? 'checked' : ''}> Sembunyikan Saran Otomatis dari atlet</label>
        <label><input type="checkbox" id="sg" ${st.cat && st.cat.sembunyikanGemini ? 'checked' : ''}> Sembunyikan saran Gemini dari atlet</label>
        <button>Simpan catatan</button></form></div>` : ''}
      ${(mode === 'staf' && isPelatih()) || (mode === 'sendiri' && st.gem.length && !sembunyiGem) ? `<div class="card no-print"><h2>Saran Gemini</h2>
        ${mode === 'staf' && isPelatih() ? `<button id="bg" ${geminiOk ? '' : 'disabled'}>Saran Gemini</button> ${geminiOk ? '' : '<span class="muted">Fitur dimatikan admin.</span>'} <span class="muted">Data dikirim tanpa nama. Draf perlu Anda tinjau.</span>` : ''}
        ${geminiDaftarHtml(st.gem, mode, 'anggota/' + a.id)}</div>` : ''}
      <div class="card"><div class="row"><h3>Raport: rata-rata ${profil.jumlahSesi} sesi terakhir per tes</h3><div style="text-align:right"><button class="alt no-print" id="cetak">Cetak / simpan PDF</button></div></div>
        <div class="gulir"><table><tr><th>Tes</th>${sesiUrut.map((s) => `<th>${esc(s.tanggal)}</th>`).join('')}<th>Rata-rata</th><th>Kategori</th></tr>${raport}</table></div>
        <p class="muted">Kategori dihitung dari rata-rata nilai memakai norma sesuai usia dan jenis kelamin. ${esc(S.web.namaTim || 'MS CLUB')}.</p></div>
      <div class="card"><h3>Riwayat nilai per kelompok</h3><table><tr><th>Tanggal</th>${KELOMPOK.map((k) => `<th>${esc(k.nama)}</th>`).join('')}</tr>
        ${profil.sesi.map((s) => `<tr><td>${esc(s.tanggal)}</td>${KELOMPOK.map((k) => `<td>${f1(s.kelompok[k.id])}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="7">Belum ada hasil tes.</td></tr>'}</table></div>
      ${bolehPribadi ? kartuBiodata(a) : ''}`;
    gambarRadar('radar', KELOMPOK.map((k) => k.nama), [dsRadar(a.nama, profil.kelompok, '#1f6f54')]);
    $('#cetak').addEventListener('click', () => window.print());
    if (bolehPribadi) ikatBiodata(a);
    if (mode === 'staf') {
      const fc = $('#fc');
      if (fc) fc.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await setDoc(doc(db, 'catatan_pelatih', a.id), { teks: $('#ct').value, sembunyikanOtomatis: $('#so').checked, sembunyikanGemini: $('#sg').checked, ranting: a.ranting, oleh: uid, diperbarui: serverTimestamp() });
          toast('Catatan tersimpan.');
        } catch (er) { err(er); }
      });
      const bg = $('#bg'); if (bg) bg.addEventListener('click', () => panggilGemini(payloadGeminiAtlet(a, profil, saran), bg));
      bindGeminiReview();
    }
  };

  function ikatBiodata(a) {
    const f = $('#fbio'); if (!f) return;
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const pending = statusDari(a) === 'pending';
        const dasarBisaUbah = isPelatih() || (mode === 'sendiri' && pending);
        const ubah = { sabuk: $('#b_sabuk').value.trim() };
        if (dasarBisaUbah) { ubah.nama = $('#b_nama').value.trim(); ubah.tglLahir = $('#b_tgl').value; ubah.jk = $('#b_jk').value; }
        const sama = Object.keys(ubah).every((k) => (a[k] ?? '') === ubah[k]);
        if (!sama) await updateDoc(doc(db, 'anggota', a.id), ubah);
        await setDoc(doc(db, 'anggota', a.id, 'pribadi', 'data'), {
          tempatLahir: $('#b_tempat').value.trim(), noWa: $('#b_wa').value.trim(), namaOrtu: $('#b_ortu').value.trim(), noWaOrtu: $('#b_waortu').value.trim(),
          alamat: $('#b_alamat').value.trim(), tinggi: angkaAtauNull($('#b_tb').value), berat: angkaAtauNull($('#b_bb').value), diperbarui: serverTimestamp(),
        });
        toast('Biodata tersimpan.');
      } catch (er) { err(er); }
    });
  }

  const aman = () => {
    const f = document.activeElement;
    if (f && $('#main').contains(f) && /^(TEXTAREA|INPUT|SELECT)$/.test(f.tagName)) { st.tunda = true; return; }
    st.tunda = false; gambar();
  };
  $('#main').addEventListener('focusout', () => { if (st.tunda) setTimeout(aman, 50); });
  sub(onSnapshot(doc(db, 'anggota', aid), (s) => { st.a = s.exists() ? { id: s.id, ...s.data() } : null; if (!st.a) $('#main').innerHTML = '<p>Atlet tidak ditemukan atau akses ditolak.</p>'; else aman(); }, err));
  sub(onSnapshot(collection(db, 'anggota', aid, 'hasil_tes'), (s) => { st.h = s.docs.map((d) => ({ id: d.id, ...d.data() })); aman(); }, err));
  sub(onSnapshot(doc(db, 'catatan_pelatih', aid), (s) => { st.cat = s.exists() ? s.data() : null; aman(); }, () => { st.cat = null; }));
  if (bolehPribadi) sub(onSnapshot(doc(db, 'anggota', aid, 'pribadi', 'data'), (s) => { st.pri = s.exists() ? s.data() : null; aman(); }, () => { st.pri = null; }));
  const gq = mode === 'sendiri' ? query(collection(db, 'anggota', aid, 'saran_gemini'), where('status', '==', 'disetujui')) : collection(db, 'anggota', aid, 'saran_gemini');
  sub(onSnapshot(gq, (s) => { st.gem = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.dibuatPada?.seconds ?? 0) - (a.dibuatPada?.seconds ?? 0)); aman(); }, () => { st.gem = []; }));
}

// ---------------- kontingen ----------------
export function halamanKontingen() {
  const r = rantingAktif();
  kerangka(`<h1>Kontingen: ${esc(namaRanting(r))}</h1>${bannerNorma()}${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'kontingen');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = '<div class="ban err">Akun Anda belum ditetapkan ke ranting. Hubungi admin.</div>'; return; }
  const st = { ang: [], h: [], gem: [] };
  const err = (e) => toast(pesanError(e), true);
  const gambar = () => {
    const aktif = st.ang.filter((a) => statusDari(a) === 'aktif');
    const profils = aktif.map((a) => ({ a, p: hitungProfil(a, st.h.filter((x) => x.anggotaId === a.id), S.tes, S.usia) }));
    const ada = profils.filter((x) => x.p.sesi.length);
    const saran = saranKontingen(ada.map((x) => x.p), S.bank, S.cfg);
    const rataObj = Object.fromEntries(KELOMPOK.map((k) => [k.id, saran.rata[k.id]]));
    const payload = { scope: 'ranting', ranting: r, jumlahAtlet: ada.length, rata: Object.fromEntries(KELOMPOK.map((k) => [k.id, saran.rata[k.id] == null ? null : Math.round(saran.rata[k.id] * 100) / 100])), bawahCukup: saran.bawah, prioritas: saran.prioritas };
    const geminiOk = S.fitur.gemini !== false;
    $('#isi').innerHTML = `<div class="grid g2"><div class="card"><b>${ada.length} atlet dengan data tes</b> dari ${aktif.length} atlet aktif<canvas id="rk" height="260"></canvas></div>
      <div class="card"><h2>Saran Otomatis: program latihan bersama</h2>${daftarSaran(saran)}</div></div>
      <div class="card"><h3>Nilai tiap atlet</h3><table><tr><th>Atlet</th><th>Nilai</th>${KELOMPOK.map((k) => `<th>${esc(k.nama)}</th>`).join('')}</tr>
        ${profils.map((x) => `<tr><td><a href="#/atlet/${esc(x.a.id)}">${esc(x.a.nama)}</a></td><td>${esc(x.p.huruf)} (${f1(x.p.akhir)})</td>${KELOMPOK.map((k) => `<td>${f1(x.p.kelompok[k.id])}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="8">Belum ada atlet aktif.</td></tr>'}</table></div>
      ${isPelatih() ? `<div class="card"><h2>Saran Gemini untuk kontingen</h2><button id="bg" ${geminiOk && ada.length ? '' : 'disabled'}>Saran Gemini</button> <span class="muted">Hanya berisi rata-rata dan jumlah atlet, tanpa nama.</span>${geminiDaftarHtml(st.gem, 'staf', 'ranting/' + r)}</div>` : ''}`;
    gambarRadar('rk', KELOMPOK.map((k) => k.nama), [dsRadar('Rata-rata ranting', rataObj, '#d9a21b')]);
    const bg = $('#bg'); if (bg) bg.addEventListener('click', () => panggilGemini(payload, bg));
    bindGeminiReview();
  };
  const aman = () => { const f = document.activeElement; if (f && $('#isi') && $('#isi').contains(f) && /^(TEXTAREA|INPUT)$/.test(f.tagName)) return; gambar(); };
  sub(onSnapshot(query(collection(db, 'anggota'), where('ranting', '==', r)), (s) => { st.ang = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutNama); aman(); }, err));
  sub(onSnapshot(query(collectionGroup(db, 'hasil_tes'), where('ranting', '==', r)), (s) => { st.h = s.docs.map((d) => ({ id: d.id, ...d.data() })); aman(); }, err));
  sub(onSnapshot(collection(db, 'ranting', r, 'saran_gemini'), (s) => { st.gem = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.dibuatPada?.seconds ?? 0) - (a.dibuatPada?.seconds ?? 0)); aman(); }, () => { st.gem = []; }));
}
void isAdmin;
