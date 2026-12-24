// Nilai tes (pelatih): peringkat atlet ranting, detail atlet (biodata, radar, rekap kategori), catatan manual atau AI, lalu kirim ke atlet.
import {
  F, S, $, $$, esc, f1, toast, pesanError, kerangka, db, auth, judul, rantingAktif, pilihRantingHtml, bindRantingPilih, tanpaRanting, namaRanting, bannerNorma, gambarRadar, dsRadar, fns,
  muatAtletRanting, muatHasilRanting, hitungUmurIso, hariIni, gambarAman, lencanaStatus, tglJam, usiaDini, teksSaranAtlet, tglPanjang,
} from './state.js';
import { tulisLevel } from './beep.js';
import { KELOMPOK, hitungProfil, cariUsia, hitungUmur } from './norms.js';
import { saranAtlet } from './engine.js';

import { tanyaGemini } from './gemini.js';

const { doc, getDoc, getDocs, setDoc, addDoc, collection, serverTimestamp } = F;

// Tabel rekap rata-rata per tes dengan kategori SK/K/C/B/SB (dipakai pelatih dan atlet).
export function rekapHtml(profil) {
  const sesiUrut = [...profil.sesi].reverse();
  const baris = S.tes.map((t) => {
    const rn = profil.rataNilai[t.id]; const kt = profil.kategoriTes[t.id]; const poin = profil.poinTes[t.id];
    return `<tr><td>${esc(t.nama)}</td>${sesiUrut.map((s) => `<td class="angka">${s.nilai[t.id] == null ? '-' : esc(t.id === 'vo2max' ? tulisLevel(s.nilai[t.id]) : s.nilai[t.id])}</td>`).join('')}<td class="angka"><b>${rn == null ? '-' : esc(t.id === 'vo2max' ? tulisLevel(rn) : Number(rn).toFixed(1).replace(/\.0$/, ''))}</b> <span class="muted">${esc(t.satuan)}</span></td><td>${kt ? `<span class="badge ${kt}">${kt}</span> ${Number(poin).toFixed(1).replace('.', ',').replace(/,0$/, '')}` : '<span class="muted">-</span>'}</td></tr>`;
  }).join('');
  return `<div class="gulir"><table><tr><th>Tes</th>${sesiUrut.map((s) => `<th>${esc(s.tanggal)}</th>`).join('')}<th>Rata-rata</th><th>Kategori</th></tr>${baris}</table></div>
    <p class="muted">Rata-rata angka dihitung dari ${profil.jumlahSesi} sesi terakhir (maks. 6; bila sesi kurang dari 6, dipakai semua sesi yang ada). Tiap angka lebih dulu diubah menjadi poin 1 sampai 5 menurut norma usia dan jenis kelamin, lalu poin dirata-ratakan. Kategori: SK sangat kurang, K kurang, C cukup, B baik, SB sangat baik (dari rata-rata poin yang dibulatkan).</p>`;
}
export const kelompokHtml = (profil) => `<div class="gulir"><table><tr><th>Kelompok</th><th class="angka">Nilai (1-5)</th></tr>${KELOMPOK.map((k) => `<tr><td>${esc(k.nama)}</td><td class="angka">${f1(profil.kelompok[k.id])}</td></tr>`).join('')}</table></div>`;

// ---------------- daftar peringkat ----------------
export async function halamanNilaiDaftar() {
  const r = rantingAktif();
  kerangka(`${judul('Nilai tes', 'Atlet ranting diurutkan dari rata-rata nilai tertinggi. Klik nama untuk melihat detail.')}${bannerNorma()}${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'p/nilai');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = tanpaRanting(); return; }
  try {
    const [atlet, hasil] = await Promise.all([muatAtletRanting(r), muatHasilRanting(r)]);
    const aktif = atlet.filter((a) => a.status === 'aktif');
    const baris = aktif.map((a) => ({ a, p: hitungProfil(a, hasil.filter((x) => x.anggotaId === a.id), S.tes, S.usia) }))
      .sort((x, y) => (y.p.akhir ?? -1) - (x.p.akhir ?? -1) || String(x.a.nama).localeCompare(String(y.a.nama)));
    $('#isi').innerHTML = `<div class="card"><div class="gulir"><table><tr><th>#</th><th>Atlet</th><th>Usia</th><th class="angka">Rata-rata</th><th>Huruf</th><th class="angka">Sesi</th>${KELOMPOK.map((k) => `<th class="angka">${esc(k.nama)}</th>`).join('')}</tr>
      ${baris.map((x, i) => `<tr><td>${x.p.akhir == null ? '-' : i + 1}</td><td><a href="#/p/nilai/${esc(x.a.id)}"><b>${esc(x.a.nama)}</b></a></td><td>${hitungUmurIso(x.a.tglLahir) ?? '-'}</td>
        <td class="angka"><b>${f1(x.p.akhir)}</b></td><td>${x.p.akhir == null ? '-' : `<b>${esc(x.p.huruf)}</b>`}</td><td class="angka">${x.p.jumlahSesi}</td>${KELOMPOK.map((k) => `<td class="angka">${f1(x.p.kelompok[k.id])}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="12">Belum ada atlet aktif.</td></tr>'}</table></div></div>`;
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------------- detail atlet ----------------
export async function halamanNilaiDetail(aid) {
  kerangka('<p class="loading">Memuat...</p>', 'p/nilai');
  try {
    const [as, ps, hs, cs, ns] = await Promise.all([
      getDoc(doc(db, 'anggota', aid)), getDoc(doc(db, 'anggota', aid, 'pribadi', 'data')), getDocs(collection(db, 'anggota', aid, 'hasil_tes')),
      getDoc(doc(db, 'catatan_pelatih', aid)).catch(() => null), getDocs(collection(db, 'anggota', aid, 'notifikasi')).catch(() => ({ docs: [] })),
    ]);
    if (!as.exists()) { $('#main').innerHTML = '<p>Atlet tidak ditemukan atau akses ditolak. <a href="#/p/nilai">Kembali</a></p>'; return; }
    const a = { id: as.id, ...as.data() }; const p = ps.exists() ? ps.data() : {};
    const hasil = hs.docs.map((d) => ({ id: d.id, ...d.data() }));
    const profil = hitungProfil(a, hasil, S.tes, S.usia);
    const u = profil.sesi[0] ? profil.sesi[0].usia : cariUsia(hitungUmur(a.tglLahir, hariIni()), S.usia);
    const saran = saranAtlet(profil, usiaDini(u), S.bank, S.cfg, S.tes);
    const kirim = ns.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => (y.dibuatPada?.seconds ?? 0) - (x.dibuatPada?.seconds ?? 0));
    const draf = cs && cs.exists() ? cs.data().teks || '' : '';
    const geminiOk = S.fitur.gemini !== false;
    $('#main').innerHTML = `<p><a href="#/p/nilai">&larr; Nilai tes</a></p>
      <div class="card"><div class="aksi" style="gap:1rem"><div class="pratinjau">${p.foto ? `<img src="${esc(gambarAman(p.foto))}" alt="Foto">` : '<span class="muted">tanpa foto</span>'}</div>
        <div><h2 style="margin:0">${esc(a.nama)} ${lencanaStatus(a.status)}</h2><div class="muted">${hitungUmurIso(a.tglLahir) ?? '-'} tahun · ${a.jk === 'L' ? 'laki-laki' : 'perempuan'} · sabuk ${esc(a.sabuk || '-')} · ranting ${esc(namaRanting(a.ranting))}</div>
        <div class="muted">TB ${esc(p.tinggi ?? '-')} cm · BB ${esc(p.berat ?? '-')} kg · lahir ${esc(p.tempatLahir || '-')}, ${esc(tglPanjang(a.tglLahir))} · asuransi ${esc(p.asuransi || '-')}</div></div></div></div>
      <div class="grid g2"><div class="card"><div><span class="huruf">${profil.akhir == null ? '-' : esc(profil.huruf)}</span><b>Nilai akhir ${f1(profil.akhir)}</b></div><canvas id="radar" height="270"></canvas></div>
        <div class="card"><h3>Nilai per kelompok</h3>${kelompokHtml(profil)}<h3>Rekap rata-rata per tes</h3><p class="muted">Lihat tabel lengkap di bawah.</p></div></div>
      <div class="card"><h3>Rekap rata-rata per tes</h3>${rekapHtml(profil)}</div>
      <div class="card"><h3>Catatan untuk atlet</h3>
        ${a.status !== 'aktif' ? `<div class="ban">Atlet berstatus <b>${esc(a.status)}</b>${a.status === 'nonaktif' ? ': atlet tidak menerima saran/notifikasi.' : '.'}</div>` : ''}
        <label for="cat">Catatan (tulis manual atau minta bantuan AI)</label><textarea id="cat" rows="12" maxlength="6000" placeholder="Tulis catatan, program latihan mandiri, pola makan, istirahat, dan hal yang perlu dihindari...">${esc(draf)}</textarea>
        <div class="aksi"><button id="ai" ${geminiOk ? '' : 'disabled'}>Buat catatan dengan AI</button><button class="alt" id="oto">Isi dari saran otomatis</button><button class="alt" id="draf">Simpan draf</button><button class="hijau" id="kirim" ${a.status === 'blacklist' ? 'disabled' : ''}>Kirim ke atlet</button></div>
        <p class="muted">AI menyusun program latihan mandiri harian, saran makan dan istirahat, serta hal yang perlu dihindari, memakai angka tanpa nama. <b>Periksa dulu keamanannya</b> sebelum menekan Kirim; atlet hanya melihat catatan yang sudah dikirim.</p></div>
      ${kirim.length ? `<div class="card"><h3>Catatan terkirim</h3>${kirim.slice(0, 5).map((n) => `<div class="draf"><div class="muted">${esc(tglJam(n.dibuatPada))} · ${n.dibaca ? 'sudah dibaca' : 'belum dibaca'}</div>${esc(n.teks)}</div>`).join('')}</div>` : ''}`;
    gambarRadar('radar', KELOMPOK.map((k) => k.nama), [dsRadar(a.nama, profil.kelompok, '#2563eb')]);
    const simpanDraf = async () => { await setDoc(doc(db, 'catatan_pelatih', aid), { teks: $('#cat').value, ranting: a.ranting, oleh: auth.currentUser.uid, diperbarui: serverTimestamp() }); };
    $('#draf').addEventListener('click', async () => { try { await simpanDraf(); toast('Draf tersimpan.'); } catch (e) { toast(pesanError(e), true); } });
    $('#oto').addEventListener('click', () => { if ($('#cat').value.trim() && !window.confirm('Ganti isi catatan dengan saran otomatis?')) return; $('#cat').value = teksSaranAtlet(saran); });
    $('#ai').addEventListener('click', async () => {
      if (!profil.sesi.length) { toast('Atlet belum punya data tes.', true); return; }
      if ($('#cat').value.trim() && !window.confirm('Ganti isi catatan dengan hasil AI?')) return;
      const btn = $('#ai'); btn.disabled = true; const lama = btn.textContent; btn.textContent = 'Meminta AI...';
      const payload = {
        scope: 'atlet', anggotaId: aid, ranting: a.ranting, jk: a.jk, usia: profil.sesi[0] ? profil.sesi[0].umur : hitungUmurIso(a.tglLahir),
        tinggi: p.tinggi ?? null, berat: p.berat ?? null,
        kelompok: Object.fromEntries(KELOMPOK.map((k) => [k.id, profil.kelompok[k.id] == null ? null : Math.round(profil.kelompok[k.id] * 100) / 100])),
        akhir: profil.akhir == null ? null : Math.round(profil.akhir * 100) / 100, huruf: profil.huruf, jumlahSesi: profil.jumlahSesi, prioritas: saran.prioritas,
      };
      try {
        const res = await tanyaGemini(payload);
        $('#cat').value = res.data.teks; toast('Hasil AI masuk ke kotak catatan. Periksa lalu tekan Kirim.');
      } catch (e) { toast('AI belum tersedia: ' + ((e && e.message) || 'kesalahan') + '. Gunakan saran otomatis atau tulis manual.', true); }
      btn.disabled = false; btn.textContent = lama;
    });
    $('#kirim').addEventListener('click', async () => {
      const teks = $('#cat').value.trim(); if (!teks) { toast('Catatan masih kosong.', true); return; }
      if (!window.confirm(`Kirim catatan ini ke ${a.nama}? Pastikan isinya sudah diperiksa dan aman.`)) return;
      const btn = $('#kirim'); btn.disabled = true;
      try {
        await simpanDraf();
        await addDoc(collection(db, 'anggota', aid, 'notifikasi'), { jenis: 'catatan', judul: 'Catatan dari pelatih', teks, dibuatPada: serverTimestamp(), dibaca: false, oleh: auth.currentUser.uid });
        toast(a.status === 'aktif' ? 'Catatan terkirim ke atlet.' : 'Catatan tersimpan, tetapi atlet nonaktif tidak akan melihatnya.');
        halamanNilaiDetail(aid);
      } catch (e) { toast(pesanError(e), true); btn.disabled = false; }
    });
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
void tglPanjang;
