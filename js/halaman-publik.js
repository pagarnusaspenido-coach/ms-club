// Halaman publik: beranda, profil, berita, keanggotaan (otomatis), dan kelola berita (operator).
import {
  F, S, $, $$, esc, sub, toast, pesanError, kerangka, db, auth, judul, tgl, logoUrl, charts, urlAman, ms,
} from './state.js';

import { muatBerita, kartuBerita, halamanBerita, halamanKelolaBerita, isiPosterBeranda } from './halaman-berita.js';

export { halamanBerita, halamanKelolaBerita };
const { collection, onSnapshot, doc, getDoc, getDocs } = F;
const paragraf = (s) => `<div class="konten-artikel">${esc(s)}</div>`;

// ---------- keanggotaan (data diambil otomatis dari database) ----------
// Pemantauan langsung (real-time): setiap perubahan angka/pelatih/ranting di database langsung memperbarui tampilan tanpa muat ulang.
function hitungKeanggotaan(rantingList, st, pl) {
  const baris = rantingList.map((r) => ({ id: r.id, nama: r.nama, lokasi: r.lokasi || '', pelatih: (pl[r.id] && pl[r.id].nama) || [], L: (st[r.id] && st[r.id].aktifL) || 0, P: (st[r.id] && st[r.id].aktifP) || 0 }));
  const jmlPelatih = new Set(baris.flatMap((b) => b.pelatih)).size;
  return { baris, totalL: baris.reduce((t, b) => t + b.L, 0), totalP: baris.reduce((t, b) => t + b.P, 0), jmlPelatih };
}
function pantauKeanggotaan(sesudah, galat) {
  const st = {}, pl = {}; let rl = S.ranting.slice(); let siap = 0;
  const tampil = () => { if (siap >= 3) sesudah(hitungKeanggotaan(rl, st, pl)); };
  const awal = () => { siap = Math.min(3, siap + 1); tampil(); };
  let a1 = false, a2 = false, a3 = false;
  const tandai = (n) => { if (n === 1 && !a1) { a1 = true; awal(); } if (n === 2 && !a2) { a2 = true; awal(); } if (n === 3 && !a3) { a3 = true; awal(); } };
  sub(onSnapshot(collection(db, 'statistik'), (q) => { Object.keys(st).forEach((k) => delete st[k]); q.docs.forEach((d) => { st[d.id] = d.data(); }); tandai(1); tampil(); }, galat));
  sub(onSnapshot(collection(db, 'statistik_pelatih'), (q) => { Object.keys(pl).forEach((k) => delete pl[k]); q.docs.forEach((d) => { pl[d.id] = d.data(); }); tandai(2); tampil(); }, galat));
  sub(onSnapshot(collection(db, 'ranting'), (q) => { rl = q.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => String(x.nama).localeCompare(String(y.nama))); S.ranting = rl; tandai(3); tampil(); }, galat));
}
function grafikKeanggotaan(k) {
  if (typeof Chart === 'undefined') return;
  const label = k.baris.map((b) => b.nama);
  const buat = (id, cfg) => { if (!document.getElementById(id)) return; if (charts[id]) charts[id].destroy(); charts[id] = new Chart(document.getElementById(id), cfg); };
  buat('gBar', { type: 'bar', data: { labels: label, datasets: [{ label: 'Putra (L)', data: k.baris.map((b) => b.L), backgroundColor: '#2563eb', borderRadius: 6 }, { label: 'Putri (P)', data: k.baris.map((b) => b.P), backgroundColor: '#ec4899', borderRadius: 6 }] },
    options: { responsive: true, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: 'bottom' } } } });
  buat('gDonat', { type: 'doughnut', data: { labels: ['Putra (L)', 'Putri (P)'], datasets: [{ data: [k.totalL, k.totalP], backgroundColor: ['#2563eb', '#ec4899'], borderWidth: 2, borderColor: '#fff' }] }, options: { responsive: true, plugins: { legend: { position: 'bottom' } }, cutout: '62%' } });
}
const tabelKeanggotaan = (k) => `<div class="gulir"><table><tr><th>Ranting/Rayon</th><th>Pelatih pembina</th><th class="angka">Putra</th><th class="angka">Putri</th><th class="angka">Total</th></tr>
  ${k.baris.map((b) => `<tr><td><b>${esc(b.nama)}</b>${b.lokasi ? `<div class="muted">${esc(b.lokasi)}</div>` : ''}</td><td>${b.pelatih.length ? b.pelatih.map(esc).join(', ') : '<span class="muted">-</span>'}</td><td class="angka">${b.L}</td><td class="angka">${b.P}</td><td class="angka"><b>${b.L + b.P}</b></td></tr>`).join('') || '<tr><td colspan="5">Belum ada ranting.</td></tr>'}
  <tr><td colspan="2"><b>Jumlah</b></td><td class="angka"><b>${k.totalL}</b></td><td class="angka"><b>${k.totalP}</b></td><td class="angka"><b>${k.totalL + k.totalP}</b></td></tr></table></div>`;
const kartuStat = (k) => `<div class="grid g4"><div class="stat"><b>${k.baris.length}</b><span>Ranting/rayon</span></div><div class="stat"><b>${k.jmlPelatih}</b><span>Pelatih</span></div><div class="stat"><b>${k.totalL + k.totalP}</b><span>Siswa aktif</span></div><div class="stat"><b>${k.totalL} L / ${k.totalP} P</b><span>Putra / putri</span></div></div>`;

export async function halamanKeanggotaan() {
  kerangka(`${judul('Keanggotaan', 'Data otomatis dari database: jumlah ranting, pelatih, dan siswa. Tanpa nama atau data pribadi siswa.')}<div id="isi"><p class="loading">Memuat...</p></div>`, 'keanggotaan');
  try {
    pantauKeanggotaan((k) => {
    $('#isi').innerHTML = `${kartuStat(k)}<br><div class="grid g2"><div class="card"><h3>Siswa per ranting</h3><canvas id="gBar" height="240"></canvas></div><div class="card"><h3>Komposisi putra dan putri</h3><canvas id="gDonat" height="240"></canvas></div></div>
      <div class="card"><h3>Rincian per ranting</h3>${tabelKeanggotaan(k)}</div>`;
    grafikKeanggotaan(k);
    }, (e) => { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; });
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------- beranda ----------
export async function halamanBeranda() {
  kerangka(`<section class="hero"><img class="besar" src="${esc(logoUrl())}" alt="Logo"><h1>${esc(S.web.namaTim || 'MS CLUB')}</h1>
    <p>${esc(String(S.web.profil || 'Sistem evaluasi performa biomotorik atlet pencak silat: tes terukur, radar kemampuan, dan saran latihan.').slice(0, 220))}</p>
    ${S.user ? '' : '<div class="aksi" style="justify-content:center"><a class="btn" href="#/masuk">Masuk</a><a class="btn alt" href="#/daftar" style="background:transparent;color:#fff;border-color:#fff">Daftar atlet</a></div>'}</section>
    <div id="ringkas"></div><div id="ps"></div><h2>Berita terbaru</h2><div id="bt"><p class="loading">Memuat...</p></div>`, '');
  isiPosterBeranda($('#ps'));
  try { pantauKeanggotaan((k) => { const el = $('#ringkas'); if (el) el.innerHTML = kartuStat(k) + '<p style="text-align:center"><a href="#/keanggotaan">Lihat data keanggotaan lengkap &rarr;</a></p>'; }, () => { /* bagian tambahan */ }); } catch (e) { /* bagian tambahan */ }
  try { const b = await muatBerita(3); $('#bt').innerHTML = b.map((x) => kartuBerita(x, 'berita')).join('') || '<p class="muted">Belum ada berita.</p>'; }
  catch (e) { $('#bt').innerHTML = '<p class="muted">Berita belum dapat dimuat.</p>'; }
}

export function halamanProfilTim() {
  kerangka(`<div class="card"><div class="aksi" style="gap:1rem"><img class="avatar" src="${esc(logoUrl())}" alt="Logo" style="border-radius:18px"><h1 style="margin:0">Profil ${esc(S.web.namaTim || 'MS CLUB')}</h1></div><hr>
    ${S.web.profil ? paragraf(S.web.profil) : '<p class="muted">Profil belum diatur oleh admin.</p>'}
    ${S.web.alamat ? `<p><b>Alamat:</b> ${esc(S.web.alamat)}</p>` : ''}${S.web.kontak ? `<p><b>Kontak:</b> ${esc(S.web.kontak)}</p>` : ''}</div>`, 'profil');
}

void ms; void urlAman; void auth;
