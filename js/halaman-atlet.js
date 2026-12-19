// Halaman atlet: hasil nilai (rata-rata, per sesi, rekap, radar, catatan pelatih, PDF) dan notifikasi.
import {
  F, S, $, $$, esc, f1, toast, pesanError, kerangka, db, auth, judul, gambarRadar, dsRadar, namaRanting, bannerNorma, tglJam, tglPanjang, sub, hitungUmurIso, gambarAman,
} from './state.js';
import { KELOMPOK, hitungProfil } from './norms.js';
import { rekapHtml, kelompokHtml } from './halaman-nilai.js';

const { collection, doc, getDoc, getDocs, updateDoc, onSnapshot } = F;

export async function halamanHasilAtlet() {
  kerangka('<p class="loading">Memuat...</p>', 'a/nilai');
  const a = S.atlet; const uid = auth.currentUser.uid; const nonaktif = a.status === 'nonaktif';
  try {
    const [hs, ps, ns] = await Promise.all([
      getDocs(collection(db, 'anggota', uid, 'hasil_tes')), getDoc(doc(db, 'anggota', uid, 'pribadi', 'data')).catch(() => null),
      nonaktif ? Promise.resolve({ docs: [] }) : getDocs(collection(db, 'anggota', uid, 'notifikasi')).catch(() => ({ docs: [] })),
    ]);
    const hasil = hs.docs.map((d) => ({ id: d.id, ...d.data() }));
    const p = ps && ps.exists() ? ps.data() : {};
    const profil = hitungProfil(a, hasil, S.tes, S.usia);
    const catatan = ns.docs.map((d) => ({ id: d.id, ...d.data() })).filter((n) => n.jenis === 'catatan').sort((x, y) => (y.dibuatPada?.seconds ?? 0) - (x.dibuatPada?.seconds ?? 0));
    const perSesi = profil.sesi.map((s) => { const v = Object.values(s.poin); return { ...s, akhir: v.length ? v.reduce((x, y) => x + y, 0) / v.length : null }; });
    $('#main').innerHTML = `${judul('Hasil nilai', 'Hasil tes biomotorik Anda.')}${bannerNorma()}
      ${nonaktif ? '<div class="ban">Akun nonaktif: Anda dapat melihat hasil, tetapi tidak dapat mengunduh PDF atau menerima saran. Hubungi pelatih.</div>' : ''}
      <div class="card" id="area"><div class="aksi" style="gap:1rem"><div class="pratinjau">${p.foto ? `<img src="${esc(gambarAman(p.foto))}" alt="Foto">` : '<span class="muted">tanpa foto</span>'}</div>
        <div><h2 style="margin:0">${esc(a.nama)}</h2><div class="muted">${hitungUmurIso(a.tglLahir) ?? '-'} tahun · ${a.jk === 'L' ? 'laki-laki' : 'perempuan'} · sabuk ${esc(a.sabuk || '-')} · ranting ${esc(namaRanting(a.ranting))}</div>
        <div class="muted">TB ${esc(p.tinggi ?? '-')} cm · BB ${esc(p.berat ?? '-')} kg</div></div>
        <div style="margin-left:auto"><button id="pdf" class="no-print" ${nonaktif || !profil.sesi.length ? 'disabled' : ''}>Unduh PDF</button></div></div></div>
      <div class="grid g2"><div class="card"><div><span class="huruf">${profil.akhir == null ? '-' : esc(profil.huruf)}</span><b>Nilai akhir ${f1(profil.akhir)}</b><div class="muted">rata-rata ${profil.jumlahSesi} sesi tes terakhir</div></div><canvas id="radar" height="270"></canvas></div>
        <div class="card"><h3>Nilai per kelompok</h3>${kelompokHtml(profil)}</div></div>
      <div class="card"><h3>Hasil per sesi tes</h3><div class="gulir"><table><tr><th>Tanggal</th><th class="angka">Nilai sesi</th>${KELOMPOK.map((k) => `<th class="angka">${esc(k.nama)}</th>`).join('')}</tr>
        ${perSesi.map((s) => `<tr><td>${esc(tglPanjang(s.tanggal))}</td><td class="angka"><b>${f1(s.akhir)}</b></td>${KELOMPOK.map((k) => `<td class="angka">${f1(s.kelompok[k.id])}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="8">Belum ada hasil tes.</td></tr>'}</table></div></div>
      <div class="card"><h3>Rekap rata-rata per tes</h3>${rekapHtml(profil)}</div>
      <div class="card"><h3>Catatan pelatih</h3>${catatan.length ? catatan.slice(0, 3).map((n, i) => `<div class="draf">${i === 0 ? '<span class="pill pill-hijau">Terbaru</span> ' : ''}<span class="muted">${esc(tglJam(n.dibuatPada))}</span><div style="margin-top:.4rem">${esc(n.teks)}</div></div>`).join('') + '<p><a href="#/a/notif">Lihat semua notifikasi</a></p>' : `<p class="muted">${nonaktif ? 'Tidak tersedia untuk akun nonaktif.' : 'Belum ada catatan dari pelatih.'}</p>`}</div>`;
    gambarRadar('radar', KELOMPOK.map((k) => k.nama), [dsRadar(a.nama, profil.kelompok, '#2563eb')]);
    $('#pdf').addEventListener('click', () => { document.title = `Hasil-${a.nama}`; window.print(); });
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

export function halamanNotifAtlet() {
  kerangka(`${judul('Notifikasi', 'Catatan dan saran dari pelatih Anda.')}<div id="isi"><p class="loading">Memuat...</p></div>`, 'a/notif');
  const a = S.atlet; const uid = auth.currentUser.uid;
  if (a.status !== 'aktif') { $('#isi').innerHTML = '<div class="ban">Akun nonaktif tidak menerima notifikasi atau saran. Hubungi pelatih.</div>'; return; }
  sub(onSnapshot(collection(db, 'anggota', uid, 'notifikasi'), (s) => {
    const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => (y.dibuatPada?.seconds ?? 0) - (x.dibuatPada?.seconds ?? 0));
    $('#isi').innerHTML = list.map((n) => `<div class="card ${n.dibaca ? '' : 'hover'}" style="${n.dibaca ? '' : 'border-left:4px solid #2563eb'}"><div class="aksi"><b>${esc(n.judul || 'Pesan')}</b> ${n.dibaca ? '' : '<span class="pill pill-kuning">Baru</span>'}<span class="muted" style="margin-left:auto">${esc(tglJam(n.dibuatPada))}</span></div>
      <div class="konten-artikel" style="margin-top:.5rem">${esc(n.teks)}</div>${n.dibaca ? '' : `<button class="kecil alt tb" data-id="${esc(n.id)}">Tandai sudah dibaca</button>`}</div>`).join('') || '<div class="card"><p class="muted">Belum ada notifikasi.</p></div>';
    $$('.tb').forEach((b) => b.addEventListener('click', () => updateDoc(doc(db, 'anggota', uid, 'notifikasi', b.dataset.id), { dibaca: true }).catch((e) => toast(pesanError(e), true))));
    // otomatis tandai dibaca setelah tampil
    list.filter((n) => !n.dibaca).forEach((n) => setTimeout(() => updateDoc(doc(db, 'anggota', uid, 'notifikasi', n.id), { dibaca: true }).catch(() => {}), 2500));
  }, (e) => { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }));
}
