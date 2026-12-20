// Kontingen: pilih ranting, jadwal latihan (tidak boleh kosong), radar biomotor ranting, jumlah L/P, dan saran latihan bersama (Gemini).
import {
  F, S, $, $$, esc, toast, pesanError, kerangka, db, auth, judul, rantingAktif, pilihRantingHtml, bindRantingPilih, tanpaRanting, namaRanting, bannerNorma, gambarRadar, dsRadar,
  muatAtletRanting, muatHasilRanting, daftarSaran, fns, HARI, hariIni,
} from './state.js';
import { KELOMPOK, hitungProfil } from './norms.js';
import { saranKontingen } from './engine.js';

import { tanyaGemini } from './gemini.js';

const { doc, getDoc, setDoc, serverTimestamp } = F;
const URUT_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

const menit = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + m; };
export const durasiMenit = (it) => Math.max(0, menit(it.selesai) - menit(it.mulai));
export const ringkasJadwal = (items) => (items || []).map((i) => `${i.hari} ${i.mulai}-${i.selesai}`).join(', ');

export async function halamanKontingen() {
  const r = rantingAktif();
  kerangka(`${judul('Kontingen', 'Kekuatan satu ranting, jadwal latihan, dan saran latihan bersama.')}${bannerNorma()}${pilihRantingHtml('Pilih ranting')}<div id="isi"><p class="loading">Memuat...</p></div>`, 'p/kontingen');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = tanpaRanting(); return; }
  try {
    const [atlet, hasil, jd] = await Promise.all([muatAtletRanting(r), muatHasilRanting(r), getDoc(doc(db, 'jadwal_latihan', r))]);
    let tersimpan = jd.exists();
    let items = jd.exists() && Array.isArray(jd.data().items) ? jd.data().items.map((x) => ({ ...x })) : [];
    const aktif = atlet.filter((a) => a.status === 'aktif');
    const profils = aktif.map((a) => ({ a, p: hitungProfil(a, hasil.filter((x) => x.anggotaId === a.id), S.tes, S.usia) }));
    const ada = profils.filter((x) => x.p.sesi.length);
    const saran = saranKontingen(ada.map((x) => x.p), S.bank, S.cfg);
    const rataObj = Object.fromEntries(KELOMPOK.map((k) => [k.id, saran.rata[k.id]]));
    const L = aktif.filter((a) => a.jk === 'L').length, P = aktif.filter((a) => a.jk === 'P').length;
    const geminiOk = S.fitur.gemini !== false;

    $('#isi').innerHTML = `<div class="grid g4"><div class="stat"><b>${aktif.length}</b><span>Atlet aktif</span></div><div class="stat"><b>${L}</b><span>Putra (L)</span></div><div class="stat"><b>${P}</b><span>Putri (P)</span></div><div class="stat"><b>${ada.length}</b><span>Punya data tes</span></div></div><br>
      <div class="grid g2"><div class="card"><h3>Radar biomotor ${esc(namaRanting(r))}</h3><canvas id="rk" height="280"></canvas><p class="muted">Rata-rata kelompok kemampuan atlet aktif (skala 1-5).</p></div>
      <div class="card"><h3>Jadwal latihan</h3><p class="muted">Jadwal tidak boleh kosong. Dipakai untuk menyesuaikan saran latihan bersama.</p><div id="jd"></div>
        <div class="aksi"><button class="alt kecil" id="tj">+ Tambah hari</button><button id="sj">Simpan jadwal</button></div><div id="tot" class="muted"></div></div></div>
      <div class="card"><h3>Saran latihan bersama</h3>
        <div class="aksi"><button id="bg" ${geminiOk ? '' : 'disabled'}>Buat saran latihan dengan AI (Gemini)</button><span class="muted">${geminiOk ? 'Data dikirim tanpa nama atau identitas.' : 'Fitur dimatikan admin.'}</span></div>
        <div id="ai"></div><hr><h3>Saran otomatis (aturan)</h3>${daftarSaran(saran)}</div>
      <div class="card"><h3>Nilai atlet</h3><div class="gulir"><table><tr><th>Atlet</th><th>Nilai</th>${KELOMPOK.map((k) => `<th class="angka">${esc(k.nama)}</th>`).join('')}</tr>
        ${profils.map((x) => `<tr><td>${esc(x.a.nama)}</td><td><b>${esc(x.p.huruf)}</b> (${x.p.akhir == null ? '-' : x.p.akhir.toFixed(1)})</td>${KELOMPOK.map((k) => `<td class="angka">${x.p.kelompok[k.id] == null ? '-' : x.p.kelompok[k.id].toFixed(1)}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="8">Belum ada atlet aktif.</td></tr>'}</table></div></div>`;
    gambarRadar('rk', KELOMPOK.map((k) => k.nama), [dsRadar('Rata-rata ranting', rataObj, '#2563eb')]);

    const gambarJadwal = () => {
      $('#jd').innerHTML = items.length ? items.map((it, i) => `<div class="row" data-i="${i}" style="align-items:end;margin-bottom:.4rem">
        <div><label>Hari</label><select class="jh">${URUT_HARI.map((h) => `<option ${it.hari === h ? 'selected' : ''}>${h}</option>`).join('')}</select></div>
        <div><label>Mulai</label><input type="time" class="jm" value="${esc(it.mulai)}"></div><div><label>Selesai</label><input type="time" class="js" value="${esc(it.selesai)}"></div>
        <div><label>Lokasi</label><input class="jl" maxlength="80" value="${esc(it.lokasi || '')}"></div>
        <div style="flex:0 0 auto;min-width:0"><button class="bahaya kecil hp" data-i="${i}" ${items.length < 2 ? 'disabled title="Jadwal tidak boleh kosong"' : ''}>Hapus</button></div></div>`).join('')
        : '<p class="muted">Belum ada jadwal. Tambahkan minimal satu hari latihan.</p>';
      $$('.hp').forEach((b) => b.addEventListener('click', () => { baca(); items.splice(Number(b.dataset.i), 1); gambarJadwal(); }));
      hitungTotal();
    };
    const baca = () => { $$('#jd .row[data-i]').forEach((row) => { const i = Number(row.dataset.i); items[i] = { hari: $('.jh', row).value, mulai: $('.jm', row).value, selesai: $('.js', row).value, lokasi: $('.jl', row).value.trim() }; }); };
    const hitungTotal = () => { const tot = items.reduce((t, it) => t + durasiMenit(it), 0); $('#tot').textContent = items.length ? `Total latihan ${items.length} kali per minggu, sekitar ${(tot / 60).toFixed(1)} jam.` : ''; };
    $('#tj').addEventListener('click', () => { baca(); items.push({ hari: 'Senin', mulai: '16:00', selesai: '18:00', lokasi: '' }); gambarJadwal(); });
    $('#jd').addEventListener('change', () => { baca(); hitungTotal(); });
    $('#sj').addEventListener('click', async () => {
      baca();
      if (!items.length) { toast('Jadwal tidak boleh kosong. Tambahkan minimal satu hari.', true); return; }
      if (items.some((it) => !it.mulai || !it.selesai || durasiMenit(it) <= 0)) { toast('Jam selesai harus lebih besar dari jam mulai.', true); return; }
      items.sort((a, b) => URUT_HARI.indexOf(a.hari) - URUT_HARI.indexOf(b.hari) || a.mulai.localeCompare(b.mulai));
      try { await setDoc(doc(db, 'jadwal_latihan', r), { items, diperbarui: serverTimestamp(), oleh: auth.currentUser.uid }); tersimpan = true; toast('Jadwal tersimpan.'); gambarJadwal(); } catch (e) { toast(pesanError(e), true); }
    });
    gambarJadwal();

    $('#bg').addEventListener('click', async () => {
      baca();
      if (!items.length || !tersimpan) { toast('Simpan jadwal latihan dulu (tidak boleh kosong) sebelum meminta saran AI.', true); return; }
      if (!ada.length) { toast('Belum ada data tes di ranting ini.', true); return; }
      const btn = $('#bg'); btn.disabled = true; const lama = btn.textContent; btn.textContent = 'Meminta AI...';
      const total = items.reduce((t, it) => t + durasiMenit(it), 0);
      const payload = {
        scope: 'ranting', ranting: r, jumlahAtlet: ada.length, jumlahL: L, jumlahP: P,
        rata: Object.fromEntries(KELOMPOK.map((k) => [k.id, saran.rata[k.id] == null ? null : Math.round(saran.rata[k.id] * 100) / 100])), bawahCukup: saran.bawah, prioritas: saran.prioritas,
        jadwal: items.map((i) => ({ hari: i.hari, menit: durasiMenit(i) })), menitPerMinggu: total,
      };
      try {
        const res = await tanyaGemini(payload);
        $('#ai').innerHTML = `<label>Hasil AI (boleh disunting, periksa keamanannya)</label><textarea id="aiTeks" rows="12">${esc(res.data.teks)}</textarea><p class="muted">Model: ${esc(res.data.model || '-')}. Hasil ini tidak disimpan otomatis; salin bila diperlukan.</p>`;
        toast('Saran AI diterima. Tinjau sebelum dipakai.');
      } catch (e) { toast('Saran AI belum tersedia: ' + ((e && e.message) || 'kesalahan') + '. Saran otomatis tetap bisa dipakai.', true); }
      btn.disabled = false; btn.textContent = lama;
    });
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
void HARI; void hariIni;
