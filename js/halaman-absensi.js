// Absensi: pelatih membuat sesi dan mengisi kehadiran; atlet mengisi sendiri dalam rentang waktu sesi (izin/sakit wajib foto kamera).
import {
  F, S, $, $$, esc, toast, pesanError, kerangka, db, auth, judul, hariIni, rantingAktif, pilihRantingHtml, bindRantingPilih, tanpaRanting, namaRanting, hariDari, tglPanjang, jam, tglJam, ms,
  muatAtletRanting, ambilFotoKamera, gambarAman, sub, clearSubs, ambilLokasi, htmlLokasi,
} from './state.js';

const { collection, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc, onSnapshot, query, where, serverTimestamp, Timestamp } = F;

export const keadaanSesi = (s, now = Date.now()) => (now < ms(s.mulaiTs) ? 'belum' : now <= ms(s.selesaiTs) ? 'berlangsung' : 'selesai');
const urutMulai = (a, b) => ms(b.mulaiTs) - ms(a.mulaiTs);
const NAMA_STATUS = { present: 'Present', absen: 'Absen', izin: 'Izin', sakit: 'Sakit' };
const WARNA = { present: 'pill-hijau', absen: 'pill-merah', izin: 'pill-kuning', sakit: 'pill-abu' };
const pillStatus = (st) => `<span class="pill ${WARNA[st] || 'pill-abu'}">${esc(NAMA_STATUS[st] || '-')}</span>`;
const infoJam = (s) => `${esc(jam(s.mulaiTs))} - ${esc(jam(s.selesaiTs))}`;
const labelKeadaan = { belum: '<span class="pill pill-abu">Belum mulai</span>', berlangsung: '<span class="pill pill-hijau">Berlangsung</span>', selesai: '<span class="pill pill-abu">Selesai</span>' };

// Pemicu render ulang tepat saat sesi berganti keadaan (tanpa polling berat).
function jadwalkanRefresh(daftarSesi, fn) {
  const now = Date.now(); const titik = [];
  daftarSesi.forEach((s) => { [ms(s.mulaiTs), ms(s.selesaiTs)].forEach((t) => { if (t > now) titik.push(t); }); });
  if (!titik.length) return;
  const tunggu = Math.min(Math.max(Math.min(...titik) - now + 500, 1000), 2147483000);
  const id = setTimeout(fn, tunggu); sub(() => clearTimeout(id));
}

// ---------------- pelatih: daftar sesi ----------------
export async function halamanAbsensiPelatih() {
  const r = rantingAktif();
  kerangka(`${judul('Absensi', 'Buat sesi absensi latihan. Tombol Lihat hanya aktif selama jam sesi berlangsung.')}${pilihRantingHtml()}<p><a class="btn hijau" href="#/p/absensi/rekap">Rekap kehadiran per semester / rentang bulan</a></p><div id="isi"><p class="loading">Memuat...</p></div>`, 'p/absensi');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = tanpaRanting(); return; }
  const gambar = (sesi, ringkas) => {
    $('#isi').innerHTML = `<div class="card"><h3>Buat sesi absensi (${esc(namaRanting(r))})</h3><form id="fs" novalidate><div class="row">
      <div><label for="at">Tanggal</label><input id="at" type="date" required value="${hariIni()}"></div><div><label>Hari</label><input id="ah" readonly value="${esc(hariDari(hariIni()))}"></div>
      <div><label for="am">Jam mulai</label><input id="am" type="time" required value="16:00"></div><div><label for="ae">Jam berakhir</label><input id="ae" type="time" required value="18:00"></div></div>
      <button type="submit">Buat sesi</button></form></div>
      <div class="card"><h3>Daftar sesi</h3><div class="gulir"><table><tr><th>Hari</th><th>Tanggal</th><th>Jam</th><th>Status</th><th>Hadir</th><th>Aksi</th></tr>
      ${sesi.map((s) => { const k = keadaanSesi(s); const rg = ringkas[s.id] || {};
        return `<tr><td>${esc(s.hari)}</td><td>${esc(tglPanjang(s.tanggal))}</td><td>${infoJam(s)}</td><td>${labelKeadaan[k]}</td>
        <td class="muted">${k === 'belum' ? '-' : `P ${rg.present || 0} · I ${rg.izin || 0} · S ${rg.sakit || 0}`}</td>
        <td><div class="aksi">${k === 'berlangsung' ? `<a class="btn kecil" href="#/p/absensi/${esc(s.id)}">Lihat</a>` : k === 'belum' ? '<button class="kecil" disabled>Lihat</button>' : `<a class="btn kecil alt" href="#/p/absensi/${esc(s.id)}">Rekap</a>`}
        <button class="kecil bahaya alt hp" data-id="${esc(s.id)}">Hapus</button></div></td></tr>`; }).join('') || '<tr><td colspan="6">Belum ada sesi absensi.</td></tr>'}</table></div>
      <p class="muted">Setelah jam berakhir, absensi tidak dapat diubah (hanya dilihat). Atlet yang tidak mengisi dihitung Absen. P = present, I = izin, S = sakit.</p></div>`;
    $('#at').addEventListener('change', () => { $('#ah').value = $('#at').value ? hariDari($('#at').value) : ''; });
    $('#fs').addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = $('#at').value, m = $('#am').value, en = $('#ae').value;
      if (!t || !m || !en) { toast('Lengkapi tanggal dan jam.', true); return; }
      const mulai = new Date(`${t}T${m}`), selesai = new Date(`${t}T${en}`);
      if (!(selesai > mulai)) { toast('Jam berakhir harus lebih besar dari jam mulai.', true); return; }
      const btn = $('#fs button'); btn.disabled = true;
      try {
        await addDoc(collection(db, 'absensi_sesi'), { ranting: r, hari: hariDari(t), tanggal: t, mulaiTs: Timestamp.fromDate(mulai), selesaiTs: Timestamp.fromDate(selesai), pembuat: auth.currentUser.uid, dibuatPada: serverTimestamp() });
        toast('Sesi absensi dibuat.'); muat();
      } catch (er) { toast(pesanError(er), true); btn.disabled = false; }
    });
    $$('.hp').forEach((b) => b.addEventListener('click', async () => {
      if (!window.confirm('Hapus sesi absensi ini beserta catatannya?')) return;
      try { const h = await getDocs(collection(db, 'absensi_sesi', b.dataset.id, 'hadir')); for (const d of h.docs) await deleteDoc(d.ref); await deleteDoc(doc(db, 'absensi_sesi', b.dataset.id)); toast('Sesi dihapus.'); muat(); } catch (er) { toast(pesanError(er), true); }
    }));
    jadwalkanRefresh(sesi, () => gambar(sesi, ringkas));
  };
  async function muat() {
    try {
      const sn = await getDocs(query(collection(db, 'absensi_sesi'), where('ranting', '==', r)));
      const sesi = sn.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutMulai).slice(0, 30);
      const ringkas = {};
      await Promise.all(sesi.map(async (s) => { const h = await getDocs(collection(db, 'absensi_sesi', s.id, 'hadir')); const c = {}; h.docs.forEach((d) => { const st = d.data().status; c[st] = (c[st] || 0) + 1; }); ringkas[s.id] = c; }));
      gambar(sesi, ringkas);
    } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
  }
  muat();
}

// ---------------- pelatih: mengisi/melihat satu sesi ----------------
export async function halamanAbsensiSesiPelatih(sid) {
  kerangka('<p class="loading">Memuat...</p>', 'p/absensi');
  try {
    const sd = await getDoc(doc(db, 'absensi_sesi', sid));
    if (!sd.exists()) { $('#main').innerHTML = '<p>Sesi tidak ditemukan. <a href="#/p/absensi">Kembali</a></p>'; return; }
    const sesi = { id: sd.id, ...sd.data() };
    if (keadaanSesi(sesi) === 'belum') { $('#main').innerHTML = `<p><a href="#/p/absensi">&larr; Absensi</a></p><div class="ban">Sesi ini belum dimulai (mulai ${esc(tglJam(sesi.mulaiTs))}). Tombol Lihat baru terbuka saat jam sesi.</div>`; return; }
    const atlet = (await muatAtletRanting(sesi.ranting)).filter((a) => a.status === 'aktif');
    let hadir = {};
    const gambar = () => {
      const k = keadaanSesi(sesi); const buka = k === 'berlangsung';
      const st = (a) => (hadir[a.id] ? hadir[a.id].status : (k === 'selesai' ? 'absen' : null));
      const hitung = (x) => atlet.filter((a) => st(a) === x).length;
      $('#main').innerHTML = `<p><a href="#/p/absensi">&larr; Absensi</a></p>${judul(`Absensi ${esc(sesi.hari)}, ${esc(tglPanjang(sesi.tanggal))}`, `${esc(namaRanting(sesi.ranting))} · ${infoJam(sesi)} · ${labelKeadaan[k]}`)}
        ${buka ? '<div class="ban">Pilih status tiap atlet. Izin dan sakit memerlukan keterangan, alasan, dan foto dari kamera.</div>' : '<div class="ban">Jam sesi sudah berakhir: absensi hanya dapat dilihat, tidak dapat diubah.</div>'}
        <div class="grid g4"><div class="stat"><b>${hitung('present')}</b><span>Present</span></div><div class="stat"><b>${hitung('izin')}</b><span>Izin</span></div><div class="stat"><b>${hitung('sakit')}</b><span>Sakit</span></div><div class="stat"><b>${hitung('absen')}</b><span>Absen</span></div></div><br>
        <div class="card"><div class="gulir"><table><tr><th>Atlet</th><th>Status</th><th>Keterangan</th></tr>${atlet.map((a) => { const h = hadir[a.id]; const s = st(a);
          return `<tr data-a="${esc(a.id)}"><td><b>${esc(a.nama)}</b></td><td>${buka ? `<div class="sw">${['present', 'absen', 'izin', 'sakit'].map((x) => `<button type="button" data-s="${x}" class="${s === x ? 'on-' + x : ''}">${NAMA_STATUS[x]}</button>`).join('')}</div>` : (s ? pillStatus(s) : '-')}</td>
          <td class="muted">${h && (h.status === 'izin' || h.status === 'sakit') ? (h.keterangan || h.alasan || h.foto ? `${esc(h.keterangan)}: ${esc(h.alasan)} ${h.foto ? `<a href="javascript:void(0)" class="lf">foto</a>` : ''}${h.lokasi ? `<div>${htmlLokasi(h.lokasi)}</div>` : (h.oleh === 'atlet' && h.foto ? '<div>lokasi tidak terekam</div>' : '')}` : 'bukti sudah dihapus otomatis (lebih dari 30 hari)') : (h ? esc(h.oleh === 'atlet' ? 'diisi atlet ' + jam(h.waktu) : 'diisi pelatih') : (k === 'selesai' ? 'tidak mengisi' : ''))}</td></tr>`; }).join('') || '<tr><td colspan="3">Belum ada atlet aktif.</td></tr>'}</table></div></div>`;
      $$('#main tr[data-a]').forEach((tr) => {
        const aid = tr.dataset.a; const a = atlet.find((x) => x.id === aid);
        $$('.sw button', tr).forEach((b) => b.addEventListener('click', () => setStatus(a, b.dataset.s)));
        const lf = $('.lf', tr); if (lf) lf.addEventListener('click', () => lihatFoto(hadir[aid]));
      });
    };
    const lihatFoto = (h) => { const m = window.__modalFoto; void m; const w = document.createElement('div'); w.className = 'modal-lap'; w.innerHTML = `<div class="modal" style="max-width:520px"><img src="${esc(gambarAman(h.foto))}" style="width:100%;border-radius:12px" alt="Foto bukti"><p>${esc(h.keterangan)}: ${esc(h.alasan)}</p>${h.lokasi ? `<p>${htmlLokasi(h.lokasi)}</p>` : ''}<button class="alt">Tutup</button></div>`; document.body.appendChild(w); w.addEventListener('click', (e) => { if (e.target === w || e.target.tagName === 'BUTTON') w.remove(); }); };
    const setStatus = async (a, status) => {
      if (keadaanSesi(sesi) !== 'berlangsung') { toast('Jam sesi sudah berakhir.', true); gambar(); return; }
      let data = { status, keterangan: '', alasan: '', foto: '' };
      if (status === 'izin' || status === 'sakit') {
        const lama = hadir[a.id] && hadir[a.id].status === status ? hadir[a.id] : {};
        const d = await dialogAlasan(a.nama, status, lama); if (!d) return; data = { status, ...d };
      }
      try { await setDoc(doc(db, 'absensi_sesi', sid, 'hadir', a.id), { ...data, oleh: 'pelatih', waktu: serverTimestamp() }); }
      catch (e) { toast(pesanError(e), true); }
    };
    sub(onSnapshot(collection(db, 'absensi_sesi', sid, 'hadir'), (s) => { hadir = {}; s.docs.forEach((d) => { hadir[d.id] = d.data(); }); gambar(); }, (e) => toast(pesanError(e), true)));
    jadwalkanRefresh([sesi], gambar);
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// Dialog keterangan + alasan + foto kamera. Mengembalikan {keterangan, alasan, foto} atau null.
function dialogAlasan(nama, status, lama = {}) {
  return new Promise((res) => {
    const lap = document.createElement('div'); lap.className = 'modal-lap';
    lap.innerHTML = `<div class="modal" style="max-width:520px"><h3>${esc(NAMA_STATUS[status])}: ${esc(nama)}</h3>
      <label for="dk">Keterangan singkat</label><input id="dk" maxlength="300" value="${esc(lama.keterangan || '')}" placeholder="${status === 'sakit' ? 'contoh: demam' : 'contoh: acara keluarga'}">
      <label for="da">Alasan yang jelas</label><textarea id="da" rows="3" maxlength="500">${esc(lama.alasan || '')}</textarea>
      <label>Foto bukti (diambil langsung dari kamera)</label><div id="dp" class="muted">${lama.foto ? `<img class="foto-absen" src="${esc(gambarAman(lama.foto))}" alt="Foto">` : 'belum ada foto'}</div>
      <div class="aksi"><button type="button" class="alt" id="df">Ambil foto</button></div>
      <div class="aksi"><button type="button" id="dok">Simpan</button><button type="button" class="alt" id="db">Batal</button></div></div>`;
    document.body.appendChild(lap); let foto = lama.foto || '';
    const tutup = (v) => { lap.remove(); res(v); };
    lap.querySelector('#db').addEventListener('click', () => tutup(null));
    lap.querySelector('#df').addEventListener('click', async () => { try { foto = await ambilFotoKamera(); lap.querySelector('#dp').innerHTML = `<img class="foto-absen" src="${esc(gambarAman(foto))}" alt="Foto">`; } catch (e) { toast(e.message, true); } });
    lap.querySelector('#dok').addEventListener('click', () => {
      const keterangan = lap.querySelector('#dk').value.trim(), alasan = lap.querySelector('#da').value.trim();
      if (!keterangan || !alasan) { toast('Keterangan dan alasan wajib diisi.', true); return; }
      if (!foto) { toast('Foto dari kamera wajib diambil.', true); return; }
      tutup({ keterangan, alasan, foto });
    });
  });
}

// ---------------- atlet: daftar sesi ----------------
export async function halamanAbsensiAtlet() {
  kerangka(`${judul('Absensi', 'Isi kehadiran saat sesi latihan berlangsung.')}<div id="isi"><p class="loading">Memuat...</p></div>`, 'a/absensi');
  const a = S.atlet; const uid = auth.currentUser.uid;
  try {
    const sn = await getDocs(query(collection(db, 'absensi_sesi'), where('ranting', '==', a.ranting)));
    const sesi = sn.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutMulai).slice(0, 40);
    const rec = {};
    await Promise.all(sesi.map(async (s) => { try { const h = await getDoc(doc(db, 'absensi_sesi', s.id, 'hadir', uid)); if (h.exists()) rec[s.id] = h.data(); } catch (e) { /* abaikan */ } }));
    const gambar = () => {
      const nonaktif = a.status === 'nonaktif';
      $('#isi').innerHTML = `${nonaktif ? '<div class="ban">Akun nonaktif: Anda hanya dapat melihat, tidak dapat absen.</div>' : ''}<div class="card"><div class="gulir"><table><tr><th>Hari</th><th>Tanggal</th><th>Jam</th><th>Absensi</th></tr>
        ${sesi.map((s) => { const k = keadaanSesi(s); const r = rec[s.id]; let tombol;
          if (r) tombol = `<a class="btn kecil hijau" href="#/a/absensi/${esc(s.id)}">Selesai</a> ${pillStatus(r.status)}`;
          else if (k === 'selesai') tombol = '<b style="color:#dc2626">Absen</b>';
          else if (k === 'belum' || nonaktif) tombol = `<button class="kecil" disabled>${nonaktif ? 'Nonaktif' : 'Belum dibuka'}</button>`;
          else tombol = `<a class="btn kecil" href="#/a/absensi/${esc(s.id)}">Lihat</a>`;
          return `<tr><td>${esc(s.hari)}</td><td>${esc(tglPanjang(s.tanggal))}</td><td>${infoJam(s)}</td><td>${tombol}</td></tr>`; }).join('') || '<tr><td colspan="4">Belum ada sesi absensi.</td></tr>'}</table></div>
        <p class="muted">Tombol <b>Lihat</b> aktif hanya selama jam sesi. Jika jam berakhir dan Anda belum mengisi, tercatat <b style="color:#dc2626">Absen</b>.</p></div>`;
      jadwalkanRefresh(sesi, gambar);
    };
    gambar();
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------------- atlet: mengisi satu sesi ----------------
export async function halamanAbsensiSesiAtlet(sid) {
  kerangka('<p class="loading">Memuat...</p>', 'a/absensi');
  const a = S.atlet; const uid = auth.currentUser.uid;
  try {
    const [sd, hd] = await Promise.all([getDoc(doc(db, 'absensi_sesi', sid)), getDoc(doc(db, 'absensi_sesi', sid, 'hadir', uid)).catch(() => null)]);
    if (!sd.exists() || sd.data().ranting !== a.ranting) { $('#main').innerHTML = '<p>Sesi tidak ditemukan. <a href="#/a/absensi">Kembali</a></p>'; return; }
    const sesi = { id: sd.id, ...sd.data() }; const rec = hd && hd.exists() ? hd.data() : null;
    const k = keadaanSesi(sesi);
    const kepala = `<p><a href="#/a/absensi">&larr; Absensi</a></p>${judul(`Absensi ${esc(sesi.hari)}, ${esc(tglPanjang(sesi.tanggal))}`, `${esc(namaRanting(sesi.ranting))} · ${infoJam(sesi)} · ${labelKeadaan[k]}`)}`;
    if (rec) {
      $('#main').innerHTML = `${kepala}<div class="card"><p><b>${esc(a.nama)}</b></p><p>Status: ${pillStatus(rec.status)} <span class="muted">dikirim ${esc(tglJam(rec.waktu))}</span></p>
        ${rec.status !== 'present' && rec.status !== 'absen' ? `<p>${rec.keterangan || rec.alasan ? esc(rec.keterangan) + ': ' + esc(rec.alasan) : '<span class="muted">Bukti sudah dihapus otomatis (lebih dari 30 hari).</span>'}</p>${rec.foto ? `<img class="foto-absen" src="${esc(gambarAman(rec.foto))}" alt="Foto bukti">` : ''}${rec.lokasi ? `<p>${htmlLokasi(rec.lokasi)}</p>` : ''}` : ''}<div class="sukses">Absensi sudah terkirim dan tidak dapat diubah.</div></div>`; return;
    }
    if (a.status !== 'aktif') { $('#main').innerHTML = `${kepala}<div class="ban">Akun nonaktif tidak dapat absen.</div>`; return; }
    if (k !== 'berlangsung') { $('#main').innerHTML = `${kepala}<div class="ban err">${k === 'belum' ? 'Sesi belum dimulai.' : 'Jam sesi sudah berakhir. Absensi tercatat Absen.'}</div>`; return; }
    $('#main').innerHTML = `${kepala}<div class="card"><p>Nama: <b>${esc(a.nama)}</b></p><form id="fa" novalidate>
      <div class="pilihan-absen"><label><input type="radio" name="st" value="present" checked> Present</label><label><input type="radio" name="st" value="izin"> Izin</label><label><input type="radio" name="st" value="sakit"> Sakit</label></div>
      <div id="ex" style="display:none"><label for="xk">Keterangan singkat</label><input id="xk" maxlength="300"><label for="xa">Alasan yang jelas</label><textarea id="xa" rows="3" maxlength="500"></textarea>
        <label>Foto bukti (langsung dari kamera, bukan galeri)</label><div id="xp" class="muted">belum ada foto</div><div class="aksi"><button type="button" class="alt" id="xf">Ambil foto dengan kamera</button></div>
        <p id="xl" class="muted">Saat foto diambil, lokasi HP Anda ikut direkam sebagai bukti (izinkan lokasi bila browser bertanya). Lokasi hanya dilihat pelatih dan dihapus otomatis setelah 30 hari.</p></div>
      <button type="submit" style="width:100%">Kirim absensi</button><p class="muted">Setelah dikirim tidak dapat diubah.</p></form></div>`;
    let foto = '', lokasi = '';
    const atur = () => { $('#ex').style.display = $('input[name=st]:checked').value === 'present' ? 'none' : ''; };
    $$('input[name=st]').forEach((i) => i.addEventListener('change', atur));
    $('#xf').addEventListener('click', async () => {
      const lok = ambilLokasi(); $('#xl').textContent = 'Membaca lokasi...';
      try { foto = await ambilFotoKamera(); $('#xp').innerHTML = `<img class="foto-absen" src="${esc(gambarAman(foto))}" alt="Foto">`; } catch (e) { toast(e.message, true); }
      const hs = await lok; lokasi = hs.lokasi;
      $('#xl').innerHTML = lokasi ? `✅ Lokasi terekam (akurasi sekitar ${esc(String(lokasi.split(',')[2] || '?'))} m). ${htmlLokasi(lokasi)}` : `⚠️ ${esc(hs.pesan)} Absensi tetap dapat dikirim, tetapi pelatih tidak melihat lokasi.`;
    });
    $('#fa').addEventListener('submit', async (e) => {
      e.preventDefault();
      const status = $('input[name=st]:checked').value; const data = { status, keterangan: '', alasan: '', foto: '' };
      if (status !== 'present') {
        data.keterangan = $('#xk').value.trim(); data.alasan = $('#xa').value.trim(); data.foto = foto; data.lokasi = lokasi;
        if (!data.keterangan || !data.alasan) { toast('Keterangan dan alasan wajib diisi.', true); return; }
        if (!foto) { toast('Foto dari kamera wajib diambil.', true); return; }
      }
      if (keadaanSesi(sesi) !== 'berlangsung') { toast('Jam sesi sudah berakhir.', true); return; }
      const btn = $('#fa button[type=submit]'); btn.disabled = true;
      try { await setDoc(doc(db, 'absensi_sesi', sid, 'hadir', uid), { ...data, oleh: 'atlet', waktu: serverTimestamp() }); toast('Absensi terkirim.'); location.hash = '#/a/absensi'; }
      catch (er) { toast(pesanError(er) + ' (periksa jam HP Anda sudah sesuai)', true); btn.disabled = false; }
    });
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
void jam; void clearSubs;
