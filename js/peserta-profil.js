// Peserta: profil + ID card, serta nilai dan rekap miliknya sendiri.
import { F, S, $, esc, toast, pesanError, kerangka, judul, rd, isi, namaRanting, tglPanjang, gambarAman, galatHtml, KOMPONEN, itemKomponen, skorItem, targetItem, lencanaKat, hitungNilai, halanganSertifikat, muatUjian, tingkatUji, targetTulis, benarManual } from './state.js';
import { unduhKartu, nomorPeserta } from './idcard.js';
import { pdfPeserta, d1 } from './pdf.js';
import { dialogSandi } from './halaman-auth.js';
import { hadirSaya, absensiPertama } from './hadir.js';
import { unduhSertifikat } from './sertifikat.js';

const { getDoc } = F;

export async function halamanProfil() {
  kerangka('<p class="loading">Memuat...</p>', 'a/profil');
  try {
    const [ps, pr] = await Promise.all([getDoc(rd('peserta', S.peserta.id)), getDoc(rd('peserta', S.peserta.id, 'bio', 'foto'))]);
    if (!ps.exists()) { S.peserta = null; S.rute(); return; }
    const p = S.peserta = isi(ps), foto = pr.exists() ? pr.data().foto || '' : '', u = S.ujian;
    $('#main').innerHTML = `${judul('Profil peserta', `${esc(u.nama)}${u.tanggal ? ' · ' + tglPanjang(u.tanggal) : ''}${u.lokasi ? ' · ' + esc(u.lokasi) : ''}`)}
      <div class="grid g2"><div class="card profil">${gambarAman(foto) ? `<img class="foto" src="${gambarAman(foto)}" alt="Foto ${esc(p.nama)}">` : ''}
        <dl class="data"><dt>Nama</dt><dd>${esc(p.nama)}</dd><dt>Nomor peserta</dt><dd>${p.nomor ? nomorPeserta(p) : 'Diberikan setelah lunas'}</dd><dt>Ranting</dt><dd>${esc(namaRanting(p.ranting))}</dd><dt>Sabuk sekarang</dt><dd>${esc(p.sabuk)}</dd><dt>Naik ke</dt><dd>${esc(p.naikKe || '-')}</dd></dl></div>
      <div class="card"><h2>Pembayaran dan ID card</h2><p><span class="pill ${p.lunas ? 'pill-hijau' : 'pill-kuning'}">${p.lunas ? 'Sudah bayar' : 'Belum bayar'}</span></p>
        <p>${p.lunas ? 'ID card siap diunduh. Cetak dan bawa saat ujian.' : 'ID card bisa diunduh setelah panitia menandai pembayaran Anda.'}</p>
        <button id="uk" ${p.lunas ? '' : 'disabled'}>Unduh ID card</button></div></div>
      ${foto ? '' : '<div class="ban">Foto belum ada. Minta panitia menambahkannya supaya muncul di ID card.</div>'}
      ${S.prof.role === 'peserta' ? '<div class="card"><h2>Kata sandi</h2><p>Kata sandi awal sama untuk semua peserta. Ganti supaya orang lain tidak bisa masuk memakai nama Anda.</p><button class="alt" id="gs">Ganti kata sandi</button></div>' : ''}`;
    if ($('#gs')) $('#gs').onclick = dialogSandi;
    $('#uk').addEventListener('click', async (e) => { e.target.disabled = true; try { await unduhKartu(p, foto); } catch (er) { toast(pesanError(er), true); } e.target.disabled = false; });
  } catch (e) { $('#main').innerHTML = galatHtml(e); }
}

export async function halamanNilaiSaya() {
  kerangka('<p class="loading">Memuat...</p>', 'a/nilai');
  try {
    const uid = S.peserta.id;
    const [ns, { gugur, sesi }, up] = await Promise.all([getDoc(rd('nilai', uid)), hadirSaya(), getDoc(rd('peserta', uid)), muatUjian()]);
    if (up.exists()) S.peserta = isi(up);
    const p = S.peserta, u = S.ujian, n = ns.exists() ? ns.data() : {}, h = hitungNilai(n, u, tingkatUji(p));
    const hal = halanganSertifikat(p, h, gugur, u);
    const j = n.jurus || {}, brs = (t, v, nilai) => `<tr><td>${t}</td><td class="angka">${v}</td><td class="angka">${d1(nilai)}</td></tr>`;
    const rinci = (k) => (k === 'tulis' ? (n.tulis ? brs('Jawaban benar', n.tulis.manual ? `${benarManual(n.tulis)} / ${targetTulis(u, tingkatUji(p))}` : `${n.tulis.benar} dari ${n.tulis.total}`, h.tulis.nilai) : '')
      : k === 'tunggal' || k === 'paket' ? (j[k] == null ? '' : brs('Jurus benar', `${j[k]} dari target ${targetItem(u, tingkatUji(p), 'seni', k)}`, h[k].nilai))
        : itemKomponen(u, k).map(([id, t]) => { const v = (n[k] || {})[id]; return brs(t, `${v ?? '-'} / ${targetItem(u, tingkatUji(p), k, id)}`, skorItem(u, tingkatUji(p), k, id, v)); }).join(''));
    $('#main').innerHTML = `${judul('Nilai dan rekap', 'Nilai diisi panitia dan hanya bisa dilihat di sini.')}
      <div class="card ringkas"><div><span class="muted">Nilai akhir</span><b class="besar">${gugur ? '-' : h.ada ? d1(h.akhir) : '-'}</b></div>
        <p>${gugur ? '<span class="pill pill-merah">Gugur</span> Anda tidak tercatat hadir pada sesi absensi.' : !h.ada ? 'Belum ada nilai yang masuk.' : `Kategori ${lencanaKat(h.kategori)} ${h.lengkap ? 'Semua ujian sudah dinilai.' : 'Nilai sementara, ujian yang belum dinilai masih dihitung 0.'}`}</p>
        <button id="up" ${h.ada ? '' : 'disabled'}>Unduh hasil (PDF)</button></div>
      <div class="card baris"><div><h2>Sertifikat</h2><p>${hal ? esc(hal) : 'Selamat, Anda lulus. Sertifikat siap diunduh.'}</p></div><button id="us" ${hal ? 'disabled' : ''}>Unduh sertifikat</button></div>
      <div class="grid g2">${KOMPONEN.map(([k, t]) => `<div class="card"><h2>${t} <span class="nilai-kanan">${d1(h[k].nilai)}</span></h2>${rinci(k) ? `<table><thead><tr><th>Ujian</th><th class="angka">Hasil</th><th class="angka">Nilai</th></tr></thead><tbody>${rinci(k)}</tbody></table>` : '<p class="muted">Belum ada nilai.</p>'}</div>`).join('')}${u.krpAktif ? `<div class="card"><h2>Kraepelin <span class="nilai-kanan">${lencanaKat(h.krp && h.krp.kategori)}</span></h2>${h.krp ? `<p>${h.krp.benar} jawaban benar. Batas lulus ${h.krp.batas}: <b>${h.krp.lulus ? 'lulus' : 'belum lulus'}</b>.</p>` : '<p class="muted">Belum ada hasil.</p>'}<p class="muted">Tes tambahan, tidak dihitung dalam nilai akhir.</p></div>` : ''}</div>`;
    $('#us').addEventListener('click', async (e) => { e.target.disabled = true; try { await unduhSertifikat(p, h.kategori, absensiPertama(sesi)); } catch (er) { toast(pesanError(er), true); } e.target.disabled = false; });
    $('#up').addEventListener('click', async (e) => { e.target.disabled = true; try { await pdfPeserta(p, n, h, gugur); } catch (er) { toast(pesanError(er), true); } e.target.disabled = false; });
  } catch (e) { $('#main').innerHTML = galatHtml(e); }
}
