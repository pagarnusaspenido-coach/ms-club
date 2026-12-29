// Unduhan PDF: rekap global (admin) dan hasil per peserta.
import { S, muatSkrip, namaRanting, tglPanjang, hariIni, KOMPONEN, itemKomponen, targetItem, KATEGORI, tingkatUji, targetTulis, benarManual } from './state.js';
import { nomorPeserta, namaBerkas } from './idcard.js';

export const d1 = (x) => (x == null ? '-' : Number(x).toFixed(1).replace('.', ','));
export async function siap(arah) { await muatSkrip('jspdf.umd.min.js'); await muatSkrip('jspdf.plugin.autotable.min.js'); return new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: arah }); }
export function kop(d, sub) {
  d.setFont('helvetica', 'bold'); d.setFontSize(15); d.text(S.ujian.nama || 'Ujian', 14, 16);
  d.setFont('helvetica', 'normal'); d.setFontSize(10); d.text([sub, S.ujian.tanggal ? tglPanjang(S.ujian.tanggal) : '', S.ujian.lokasi].filter(Boolean).join('  |  '), 14, 22);
}
export const gaya = { theme: 'grid', styles: { fontSize: 9, cellPadding: 1.8 }, headStyles: { fillColor: [18, 49, 92] }, margin: { left: 14, right: 14 } };
export function kaki(d) {
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) { d.setPage(i); d.setFontSize(8); d.text(`Dicetak ${tglPanjang(hariIni())}  |  Halaman ${i} dari ${n}`, 14, d.internal.pageSize.getHeight() - 7); }
}
const KET_KAT = `Kategori: ${KATEGORI.map(([b, k, n]) => `${k} = ${n}${b > 0 ? ` (mulai ${b})` : ''}`).join(', ')}.`;
export async function pdfGlobal(atlet, ranting) {
  const krp = S.ujian.krpAktif;
  const d = await siap('landscape'); kop(d, 'Rekap nilai seluruh peserta');
  const juara = atlet.filter((x) => x.rank === 1 && x.h.ada), rt = ranting.filter((x) => x.rank === 1 && x.rata > 0);
  d.setFont('helvetica', 'bold'); d.setFontSize(11);
  d.text(`Pesilat terbaik: ${juara.map((x) => `${x.nama} (${namaRanting(x.ranting)}), nilai ${d1(x.h.akhir)}`).join('; ') || '-'}`, 14, 31, { maxWidth: 268 });
  d.text(`Ranting terbaik: ${rt.map((x) => `${namaRanting(x.ranting)}, rata-rata ${d1(x.rata)}`).join('; ') || '-'}`, 14, 38, { maxWidth: 268 });
  d.autoTable({ ...gaya, startY: 45, head: [['Peringkat ranting', 'Ranting', 'Peserta dinilai', 'Gugur', 'Rata-rata', 'Pesilat terbaik']],
    body: ranting.map((r) => [r.peserta ? r.rank : '-', namaRanting(r.ranting), r.peserta, r.gugur, r.peserta ? d1(r.rata) : '-', r.terbaik ? `${r.terbaik.nama} (${d1(r.terbaik.h.akhir)})` : '-']) });
  d.autoTable({ ...gaya, startY: d.lastAutoTable.finalY + 8, head: [['Peringkat', 'No.', 'Nama', 'Ranting', 'Sabuk', 'Naik ke', ...KOMPONEN.map(([, n]) => n), 'Nilai akhir', 'Kategori', ...(krp ? ['Kraepelin'] : []), 'Keterangan']],
    body: atlet.map((x) => [x.rank ?? '-', nomorPeserta(x), x.nama, namaRanting(x.ranting), x.sabuk, x.naikKe || '-', ...KOMPONEN.map(([k]) => d1(x.h[k].nilai)), x.gugur ? '-' : d1(x.h.akhir), x.gugur ? '-' : x.h.kategori || '-', ...(krp ? [x.h.krp ? `${x.h.krp.kategori} (${x.h.krp.benar} benar)` : '-'] : []), x.gugur ? 'Gugur' : !x.h.lengkap ? 'Belum lengkap' : 'Lengkap']) });
  d.setFont('helvetica', 'normal'); d.setFontSize(8); d.text(KET_KAT, 14, d.lastAutoTable.finalY + 6);
  kaki(d); d.save(`Rekap-${namaBerkas(S.ujian.nama)}.pdf`);
}
export async function pdfPeserta(p, n, h, gugur) {
  const d = await siap('portrait'); kop(d, 'Hasil ujian peserta');
  d.autoTable({ ...gaya, theme: 'plain', startY: 28, body: [['Nama', p.nama], ['Nomor peserta', nomorPeserta(p)], ['Ranting', namaRanting(p.ranting)], ['Sabuk sekarang', p.sabuk], ['Naik ke', p.naikKe || '-']], columnStyles: { 0: { cellWidth: 40, fontStyle: 'bold' } } });
  const baris = [], j = n.jurus || {};
  for (const [k, nama] of KOMPONEN) {
    let r = '-';
    if (k === 'tulis') r = !n.tulis ? '-' : n.tulis.manual ? `${benarManual(n.tulis)} benar (target ${targetTulis(S.ujian, tingkatUji(p))})` : `${n.tulis.benar} benar dari ${n.tulis.total} soal`;
    else if (k === 'tunggal' || k === 'paket') r = j[k] == null ? '-' : `${j[k]} jurus dari target ${targetItem(S.ujian, tingkatUji(p), 'seni', k)}`;
    else r = itemKomponen(S.ujian, k).map(([id, t]) => `${t}: ${(n[k] || {})[id] ?? '-'} (target ${targetItem(S.ujian, tingkatUji(p), k, id)})`).join('\n');
    baris.push([nama, r, d1(h[k].nilai)]);
  }
  baris.push([{ content: 'Nilai akhir', styles: { fontStyle: 'bold' } }, gugur ? 'Gugur (tidak hadir)' : `Kategori ${h.kategori || '-'}${h.lengkap ? '' : ', sementara karena belum semua dinilai'}`, { content: gugur ? '-' : d1(h.akhir), styles: { fontStyle: 'bold' } }]);
  d.autoTable({ ...gaya, startY: d.lastAutoTable.finalY + 5, head: [['Ujian', 'Rincian', 'Nilai']], body: baris, columnStyles: { 0: { cellWidth: 40 }, 2: { halign: 'right', cellWidth: 25 } } });
  if (S.ujian.krpAktif) d.autoTable({ ...gaya, startY: d.lastAutoTable.finalY + 6, head: [['Tes tambahan', 'Hasil', 'Kategori', 'Keterangan']], body: [h.krp ? ['Kraepelin', `${h.krp.benar} jawaban benar (batas lulus ${h.krp.batas})`, h.krp.kategori, h.krp.lulus ? 'Lulus' : 'Belum lulus'] : ['Kraepelin', '-', '-', 'Belum dikerjakan']] });
  d.setFont('helvetica', 'normal'); d.setFontSize(8); d.text(KET_KAT, 14, d.lastAutoTable.finalY + 6);
  kaki(d); d.save(`Hasil-${namaBerkas(p.nama)}.pdf`);
}
