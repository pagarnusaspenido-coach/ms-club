// Admin: input nilai fisik, teknik, dan seni. Setiap kotak tersimpan otomatis.
import { F, S, $, esc, toast, pesanError, kerangka, judul, rd, rc, isi, sub, urutNama, namaRanting, itemKomponen, targetItem, skorItem, BIDANG, galatHtml, tingkatUji, batasIsi } from './state.js';
import { saringHtml, saring } from './admin-peserta.js';
import { d1 } from './pdf.js';
import { pantauHadir } from './hadir.js';

const { setDoc, onSnapshot } = F;
const KET = { fisik: 'Isi hasil hitungan sebenarnya, boleh melebihi target. Nilainya paling tinggi 100. Target mengikuti tingkatan "naik ke".', teknik: 'Isi jumlah teknik yang bisa diperagakan dengan benar. Boleh melebihi target, nilainya paling tinggi 100. Target mengikuti tingkatan "naik ke".', seni: 'Isi jumlah jurus yang benar, boleh melebihi target. Seni tunggal paling banyak 14, jurus paket 9.' };

export function adminNilai(k) {
  const item = itemKomponen(S.ujian, k), kb = BIDANG[k]; let ps = null, nl = null; const beres = new Set(); // penanda hijau tetap ada walau tabel digambar ulang
  kerangka(`${judul({ fisik: 'Fisik', teknik: 'Teknik', seni: 'Seni' }[k], KET[k])}
    ${k === 'fisik' ? '<div class="stopwatch"><span class="waktu" id="sw">01:00</span><button id="swm">Mulai 1 menit</button><button id="swr" class="alt">Ulang</button></div>' : ''}
    <div class="card">${saringHtml()}<p id="gg" class="muted"></p><div class="gulir"><table class="tabel-tes"><thead><tr><th>Nama</th>${item.map(([, t]) => `<th>${t}</th>`).join('')}<th class="angka">Nilai</th></tr></thead><tbody id="tb"><tr><td colspan="${item.length + 2}">Memuat...</td></tr></tbody></table></div></div>`, `admin/${k}`);
  const skor = (p, id) => skorItem(S.ujian, tingkatUji(p), k, id, ((nl.get(p.id) || {})[kb] || {})[id]);
  // Seni tunggal dan jurus paket punya bobot sendiri, jadi nilainya ditampilkan terpisah.
  const nilaiBaris = (p) => { const s = item.map(([id]) => skor(p, id)); return k === 'seni' ? s.map(d1).join(' / ') : s.some((x) => x !== null) ? d1(s.reduce((a, x) => a + (x ?? 0), 0) / s.length) : '-'; };
  const gambar = () => {
    if (!ps || !nl || !hd.siap() || !$('#tb')) return; const ikut = ps.filter((p) => !hd.gugur(p)), n0 = ps.length - ikut.length; $('#gg').textContent = n0 ? `${n0} peserta tidak ditampilkan karena tidak hadir.` : '';
    $('#tb').innerHTML = saring(ikut).map((p) => { const n = (nl.get(p.id) || {})[kb] || {}; return `<tr data-id="${esc(p.id)}"><td class="nm">${esc(p.nama)}<div class="muted">${esc(namaRanting(p.ranting))} · naik ke ${esc(tingkatUji(p))}${p.lunas ? '' : ' · belum bayar'}</div></td>${item.map(([id, t]) => `<td><input type="number" inputmode="decimal" min="0" max="${batasIsi(k, id)}" step="any" data-k="${id}" class="${beres.has(`${p.id}|${id}`) ? 'simpan' : ''}" value="${n[id] ?? ''}" aria-label="${t} ${esc(p.nama)}"><small class="muted target">target ${targetItem(S.ujian, tingkatUji(p), k, id)}</small></td>`).join('')}<td class="angka na"><b>${nilaiBaris(p)}</b></td></tr>`; }).join('') || `<tr><td colspan="${item.length + 2}">Tidak ada peserta.</td></tr>`;
  };
  const aman = () => { // saat admin mengetik, tabel tidak digambar ulang; hanya kolom Nilai yang disegarkan
    const tb = $('#tb'); if (!tb) return; if (!tb.contains(document.activeElement)) { gambar(); return; }
    if (ps && nl) tb.querySelectorAll('tr[data-id]').forEach((tr) => { const p = ps.find((x) => x.id === tr.dataset.id); if (p) $('.na b', tr).textContent = nilaiBaris(p); });
  };
  const hd = pantauHadir(aman);
  ['q', 'fr', 'ft'].forEach((i) => $('#' + i).addEventListener('input', gambar));
  $('#tb').addEventListener('change', async (e) => {
    const i = e.target, tr = i.closest('tr'), v = i.value === '' ? null : Number(i.value);
    if (v !== null && (!Number.isFinite(v) || v < 0 || v > Number(i.max))) { i.classList.add('salah'); toast(`Isi angka 0 sampai ${i.max}.`, true); return; }
    i.classList.remove('salah', 'simpan'); const id = tr.dataset.id;
    const n = nl.get(id) || {}; nl.set(id, { ...n, [kb]: { ...(n[kb] || {}), [i.dataset.k]: v } }); $('.na b', tr).textContent = nilaiBaris(ps.find((p) => p.id === id));
    const kunci = `${id}|${i.dataset.k}`; beres.add(kunci);
    try { await setDoc(rd('nilai', id), { [kb]: { [i.dataset.k]: v } }, { merge: true }); i.classList.add('simpan'); } catch (er) { beres.delete(kunci); i.classList.add('salah'); toast('Belum tersimpan. ' + pesanError(er), true); }
  });
  // Enter pindah ke peserta berikutnya di kolom yang sama.
  $('#tb').addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const b = e.target.closest('tr').nextElementSibling, n = b && $(`[data-k="${e.target.dataset.k}"]`, b); if (n) n.focus(); else e.target.blur(); });
  sub(onSnapshot(rc('peserta'), (s) => { ps = s.docs.map(isi).sort(urutNama); aman(); }, (e) => { $('#main').innerHTML = galatHtml(e); }));
  sub(onSnapshot(rc('nilai'), (s) => { nl = new Map(s.docs.map((x) => [x.id, x.data()])); aman(); }, (e) => { $('#main').innerHTML = galatHtml(e); }));
  if (k === 'fisik') pasangStopwatch();
}
function bunyi(f = 880, ms = 500) { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(); o.frequency.value = f; o.connect(a.destination); o.start(); o.stop(a.currentTime + ms / 1000); o.onended = () => a.close(); } catch (e) { /* tanpa suara */ } }
function pasangStopwatch() {
  let akhir = 0, iv = null; const tampil = (d) => { $('#sw').textContent = `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`; };
  const stop = () => { clearInterval(iv); iv = null; if ($('#swm')) $('#swm').disabled = false; }; sub(stop);
  $('#swm').onclick = () => { bunyi(660, 250); akhir = Date.now() + 60000; $('#swm').disabled = true; iv = setInterval(() => { const s = Math.ceil((akhir - Date.now()) / 1000); if (s <= 0) { tampil(0); bunyi(880, 1200); stop(); } else tampil(s); }, 200); };
  $('#swr').onclick = () => { stop(); tampil(60); };
}
