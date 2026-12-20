// Rekap kehadiran atlet untuk penilaian keaktifan: dihitung per semester atau rentang bulan yang dipilih pelatih.
import {
  F, S, $, $$, esc, toast, pesanError, kerangka, db, judul, hariIni, rantingAktif, pilihRantingHtml, bindRantingPilih, tanpaRanting, namaRanting, tglPanjang, ms,
  muatAtletRanting, muatXlsx,
} from './state.js';
import { keadaanSesi } from './halaman-absensi.js';

const { collection, getDocs, query, where } = F;
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const dua = (n) => String(n).padStart(2, '0');
const labelBulan = (ym) => { const [y, m] = ym.split('-').map(Number); return `${NAMA_BULAN[m - 1]} ${y}`; };
const isoLokal = (d) => `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
const daftarBulan = (dari, sampai) => { const out = []; let [y, m] = dari.split('-').map(Number); const [y2, m2] = sampai.split('-').map(Number); while (y < y2 || (y === y2 && m <= m2)) { out.push(`${y}-${dua(m)}`); m++; if (m > 12) { m = 1; y++; } if (out.length > 36) break; } return out; };
// Batas predikat keaktifan (persen present dari seluruh sesi). Ubah di sini bila sekolah memakai batas lain.
export const PREDIKAT = [[90, 'Sangat aktif'], [75, 'Aktif'], [50, 'Cukup aktif'], [0, 'Kurang aktif']];
export const predikatAktif = (p) => (PREDIKAT.find((x) => p >= x[0]) || PREDIKAT[PREDIKAT.length - 1])[1];

// Hitung rekap. sesi = daftar sesi selesai di rentang; hadirMap[sesiId][atletId] = status. Atlet yang tidak mengisi dihitung Absen,
// kecuali sesi itu terjadi sebelum atlet bergabung (tidak dihitung).
export function hitungRekap(atlet, sesi, hadirMap, bulanList) {
  return atlet.map((a) => {
    const gabung = a.dibuatPada && ms(a.dibuatPada) ? isoLokal(new Date(ms(a.dibuatPada))) : null;
    const t = { present: 0, izin: 0, sakit: 0, absen: 0 }; const perBulan = {}; bulanList.forEach((b) => { perBulan[b] = { present: 0, izin: 0, sakit: 0, absen: 0 }; });
    sesi.forEach((s) => {
      const rec = (hadirMap[s.id] || {})[a.id];
      if (!rec && gabung && s.tanggal < gabung) return;
      const st = rec && ['present', 'izin', 'sakit', 'absen'].includes(rec) ? rec : 'absen';
      t[st]++; const bl = String(s.tanggal).slice(0, 7); if (perBulan[bl]) perBulan[bl][st]++;
    });
    const total = t.present + t.izin + t.sakit + t.absen;
    const persen = total ? Math.round((t.present / total) * 1000) / 10 : null;
    return { a, ...t, total, persen, perBulan };
  });
}

export async function halamanRekapAbsensi() {
  const r = rantingAktif();
  kerangka(`<p><a href="#/p/absensi">&larr; Absensi</a></p>${judul('Rekap kehadiran', 'Hitung present, izin, sakit, dan absen atlet untuk penilaian keaktifan semester.')}${pilihRantingHtml()}<div id="isi"></div>`, 'p/absensi');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = tanpaRanting(); return; }
  const now = new Date(); const th = now.getFullYear(); const bl = now.getMonth() + 1;
  const awal = bl >= 7 ? `${th}-07` : `${th}-01`; const akhir = bl >= 7 ? `${th}-12` : `${th}-06`;
  $('#isi').innerHTML = `<div class="card"><h3>Pilih periode (${esc(namaRanting(r))})</h3>
    <div class="row"><div><label for="rd">Dari bulan</label><input id="rd" type="month" value="${awal}"></div><div><label for="rs">Sampai bulan</label><input id="rs" type="month" value="${akhir}"></div></div>
    <div class="aksi" style="margin:.5rem 0;flex-wrap:wrap"><span class="muted">Pilih cepat tahun</span> <select id="rth" style="max-width:110px">${[th - 2, th - 1, th, th + 1].map((y) => `<option ${y === th ? 'selected' : ''}>${y}</option>`).join('')}</select>
      <button type="button" class="alt kecil" data-p="7-12">Semester ganjil (Jul-Des)</button><button type="button" class="alt kecil" data-p="1-6">Semester genap (Jan-Jun)</button>
      <button type="button" class="alt kecil" data-p="7-9">Tengah ganjil (Jul-Sep)</button><button type="button" class="alt kecil" data-p="1-3">Tengah genap (Jan-Mar)</button></div>
    <button type="button" id="rHitung">Hitung rekap</button></div><div id="hasil"></div>`;
  $$('[data-p]').forEach((b) => b.addEventListener('click', () => { const [a, z] = b.dataset.p.split('-').map(Number); const y = $('#rth').value; $('#rd').value = `${y}-${dua(a)}`; $('#rs').value = `${y}-${dua(z)}`; hitung(); }));
  $('#rHitung').addEventListener('click', hitung);

  async function hitung() {
    const dari = $('#rd').value, sampai = $('#rs').value;
    if (!dari || !sampai) { toast('Isi bulan awal dan bulan akhir.', true); return; }
    if (dari > sampai) { toast('Bulan awal tidak boleh lebih besar dari bulan akhir.', true); return; }
    const bulanList = daftarBulan(dari, sampai);
    $('#hasil').innerHTML = '<p class="loading">Menghitung...</p>';
    try {
      const [atletSemua, sn] = await Promise.all([muatAtletRanting(r), getDocs(query(collection(db, 'absensi_sesi'), where('ranting', '==', r)))]);
      const atlet = atletSemua.filter((a) => a.status === 'aktif');
      const sesi = sn.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => String(s.tanggal).slice(0, 7) >= dari && String(s.tanggal).slice(0, 7) <= sampai && keadaanSesi(s) === 'selesai').sort((x, y) => String(x.tanggal).localeCompare(String(y.tanggal)));
      const hadirMap = {};
      for (let i = 0; i < sesi.length; i += 10) {
        await Promise.all(sesi.slice(i, i + 10).map(async (s) => { const h = await getDocs(collection(db, 'absensi_sesi', s.id, 'hadir')); hadirMap[s.id] = {}; h.docs.forEach((d) => { hadirMap[s.id][d.id] = d.data().status; }); }));
      }
      const rekap = hitungRekap(atlet, sesi, hadirMap, bulanList);
      const jmlBulan = {}; bulanList.forEach((b) => { jmlBulan[b] = sesi.filter((s) => String(s.tanggal).slice(0, 7) === b).length; });
      const periode = `${labelBulan(dari)} - ${labelBulan(sampai)}`;
      const pct = (x) => (x.persen == null ? '-' : `${String(x.persen).replace('.', ',')}%`);
      $('#hasil').innerHTML = `<div class="card"><h3>Rekap ${esc(periode)}</h3>
        <p class="muted">${sesi.length} sesi latihan yang sudah selesai dihitung. Atlet yang tidak mengisi dihitung Absen. Sesi sebelum atlet bergabung tidak dihitung. % Hadir = present dibagi seluruh sesi. Keaktifan: Sangat aktif 90% ke atas, Aktif 75-89%, Cukup 50-74%, Kurang di bawah 50%.</p>
        <div class="aksi no-print"><button type="button" class="alt" id="rXls">Unduh Excel</button><button type="button" class="alt" id="rCetak">Cetak</button></div>
        <div class="gulir"><table><tr><th>No</th><th>Nama</th><th>Sesi</th><th>Present</th><th>Izin</th><th>Sakit</th><th>Absen</th><th>% Hadir</th><th>Keaktifan</th></tr>
        ${rekap.map((x, i) => `<tr><td>${i + 1}</td><td><b>${esc(x.a.nama)}</b></td><td>${x.total}</td><td>${x.present}</td><td>${x.izin}</td><td>${x.sakit}</td><td>${x.absen}</td><td>${pct(x)}</td><td>${x.persen == null ? '-' : esc(predikatAktif(x.persen))}</td></tr>`).join('') || '<tr><td colspan="9">Belum ada atlet aktif.</td></tr>'}</table></div></div>
        <div class="card"><h3>Rincian per bulan</h3><p class="muted">Tiap sel: Present / Izin / Sakit / Absen. Angka di kepala kolom = jumlah sesi bulan itu.</p>
        <div class="gulir"><table><tr><th>Nama</th>${bulanList.map((b) => `<th>${esc(labelBulan(b))} (${jmlBulan[b]})</th>`).join('')}</tr>
        ${rekap.map((x) => `<tr><td><b>${esc(x.a.nama)}</b></td>${bulanList.map((b) => { const p = x.perBulan[b]; return `<td>${p.present} / ${p.izin} / ${p.sakit} / ${p.absen}</td>`; }).join('')}</tr>`).join('')}</table></div></div>`;
      $('#rCetak').addEventListener('click', () => window.print());
      $('#rXls').addEventListener('click', async () => {
        try {
          const X = await muatXlsx();
          const ws1 = X.utils.aoa_to_sheet([[`Rekap kehadiran ${namaRanting(r)}`], [`Periode: ${periode}`, `Sesi dihitung: ${sesi.length}`], [],
            ['No', 'Nama', 'Sesi', 'Present', 'Izin', 'Sakit', 'Absen', '% Hadir', 'Keaktifan'],
            ...rekap.map((x, i) => [i + 1, x.a.nama, x.total, x.present, x.izin, x.sakit, x.absen, x.persen == null ? '' : x.persen, x.persen == null ? '' : predikatAktif(x.persen)])]);
          ws1['!cols'] = [{ wch: 5 }, { wch: 30 }, { wch: 8 }, { wch: 9 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 9 }, { wch: 14 }];
          const ws2 = X.utils.aoa_to_sheet([['Nama', ...bulanList.flatMap((b) => [`${labelBulan(b)} Present`, 'Izin', 'Sakit', 'Absen'])],
            ...rekap.map((x) => [x.a.nama, ...bulanList.flatMap((b) => { const p = x.perBulan[b]; return [p.present, p.izin, p.sakit, p.absen]; })])]);
          const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws1, 'Rekap'); X.utils.book_append_sheet(wb, ws2, 'Per bulan');
          X.writeFile(wb, `Rekap-Kehadiran-${dari}-sampai-${sampai}.xlsx`);
        } catch (e) { toast(e.message, true); }
      });
    } catch (e) { $('#hasil').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
  }
  void hariIni; void tglPanjang;
}
