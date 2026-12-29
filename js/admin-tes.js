// Admin: bank soal, sesi tes tulis/Kraepelin, pemantauan peserta terkunci, dan penilaian otomatis.
import { F, S, $, $$, esc, toast, pesanError, kerangka, judul, db, rd, rc, isi, sub, urutNama, namaRanting, rentang, kini, setJam, tanya, muatXlsx, galatHtml, lencanaKunci, TINGKATAN, nilaiTulis, nilaiKraepelin, tingkatUji, targetTulis, benarManual, skorTulis } from './state.js';
import { centangTingkat, bacaTingkat, isianWaktu, bacaWaktu, hapusIsi } from './admin-absensi.js';
import { optTingkat } from './admin-peserta.js';
import { labelStatus, menit } from './peserta-tes.js';
import { dialogEsai } from './admin-esai.js';
import { pantauHadir } from './hadir.js';

const { doc, collection, getDoc, getDocs, getDocFromServer, setDoc, updateDoc, addDoc, deleteDoc, onSnapshot, serverTimestamp, writeBatch } = F;
const soalRef = (...p) => (p.length ? doc(db, 'ujian_soal', ...p) : collection(db, 'ujian_soal'));

// ---------------- pemantauan (berjalan di semua halaman admin) ----------------
const P = { tes: new Map(), kerja: new Map(), stop: [], stopTes: new Map(), kunci: new Map(), dengar: new Set(), iv: null, proses: new Set() };
const beri = () => { hitungTerkunci(); P.dengar.forEach((f) => f()); };
function hitungTerkunci() {
  S.terkunciPer = { tulis: 0, kraepelin: 0 };
  P.kerja.forEach((m, tid) => { const t = P.tes.get(tid); if (t) m.forEach((k) => { if (k.status === 'terkunci') S.terkunciPer[t.tipe]++; }); });
  lencanaKunci();
}
export function hentikanPantau() { P.stop.forEach((f) => f()); P.stopTes.forEach((f) => f()); clearInterval(P.iv); P.tes.clear(); P.kerja.clear(); P.stop = []; P.stopTes.clear(); P.kunci.clear(); S.terkunciPer = null; }
export async function sinkronJam() { try { const s = Date.now(), r = doc(db, 'ujian_pengaturan', 'jam'); await setDoc(r, { t: serverTimestamp() }); setJam((await getDocFromServer(r)).data().t, s); } catch (e) { toast(pesanError(e), true); } }
export function mulaiPantau() {
  hentikanPantau();
  P.stop.push(onSnapshot(rc('tes'), (s) => {
    P.tes = new Map(s.docs.map((x) => [x.id, isi(x)]));
    P.stopTes.forEach((f, id) => { if (!P.tes.has(id)) { f(); P.stopTes.delete(id); P.kerja.delete(id); } });
    P.tes.forEach((t, id) => {
      if (P.stopTes.has(id) || t.mode === 'manual') return; let awal = true;
      P.stopTes.set(id, onSnapshot(rc('tes', id, 'pengerjaan'), (q) => {
        const lama = P.kerja.get(id); const m = new Map(q.docs.map((x) => [x.id, isi(x)])); P.kerja.set(id, m);
        m.forEach((k, uid) => { if (!awal && k.status === 'terkunci' && (!lama || !lama.get(uid) || lama.get(uid).status !== 'terkunci')) toast(`${k.nama} keluar dari halaman ${t.nama}. Buka menu tes untuk mengizinkan.`, true); });
        awal = false; periksa(id); beri();
      }, (e) => toast(pesanError(e), true)));
    });
    beri();
  }, (e) => toast(pesanError(e), true)));
  P.iv = setInterval(() => P.tes.forEach((t, id) => periksa(id)), 15000);
}
const batasMs = (t, k) => k.mulaiPada.toMillis() + (t.durasiDetik + (k.tambahan || 0)) * 1000;
// Menutup tes yang waktunya habis dan menilai yang sudah selesai. Kunci jawaban tidak pernah dikirim ke peserta.
async function periksa(tid) {
  const t = P.tes.get(tid), m = P.kerja.get(tid); if (!t || !m) return;
  for (const [uid, k] of m) {
    const id = `${tid}/${uid}`; if (P.proses.has(id)) continue;
    const beku = k.status === 'terkunci' && t.tipe === 'tulis'; // waktu tes tulis berhenti selama terkunci
    const habis = ['berjalan', 'diizinkan', 'terkunci'].includes(k.status) && !beku && kini() > batasMs(t, k) + 90000;
    const akhir = ['selesai', 'dihentikan'].includes(k.status);
    if (!habis && !(akhir && !k.dinilai)) continue;
    P.proses.add(id);
    try {
      if (habis) await updateDoc(rd('tes', tid, 'pengerjaan', uid), { status: 'selesai', selesaiPada: serverTimestamp() });
      else {
        let h;
        if (t.tipe === 'tulis') {
          const kk = `${tid}/${k.sabuk}`; if (!P.kunci.has(kk)) P.kunci.set(kk, (await getDoc(rd('tes', tid, 'kunci', k.sabuk))).data().kunci);
          h = nilaiTulis(k.jawaban, P.kunci.get(kk));
        } else { const x = nilaiKraepelin(k.jawaban, `${tid}|${uid}`, t.lajur, t.detikLajur); h = { ...x, lajur: t.lajur, perLajur: t.perLajur || S.ujian.krp.perLajur }; }
        await setDoc(rd('nilai', uid), { [t.tipe]: { ...h, tid } }, { merge: true });
        await updateDoc(rd('tes', tid, 'pengerjaan', uid), { dinilai: true, benar: h.benar });
      }
    } catch (e) { toast(`Penilaian ${k.nama} gagal. ${pesanError(e)}`, true); }
    P.proses.delete(id);
  }
}
async function izinkan(tid, uid) {
  const t = P.tes.get(tid), k = P.kerja.get(tid).get(uid);
  // Tes tulis: lama terkunci dikembalikan ke waktu peserta. Kraepelin: waktu tetap berjalan.
  const ganti = t.tipe === 'tulis' && k.terkunciPada ? Math.max(0, Math.round((kini() - k.terkunciPada.toMillis()) / 1000)) : 0;
  await updateDoc(rd('tes', tid, 'pengerjaan', uid), { status: 'diizinkan', tambahan: (k.tambahan || 0) + ganti, dinilai: false, diperbarui: serverTimestamp() });
}
const dengar = (f) => { P.dengar.add(f); sub(() => P.dengar.delete(f)); f(); };
const tabTulis = (a) => `<div class="tab"><a href="#/admin/tulis" class="${a === 'sesi' ? 'on' : ''}">Sesi tes</a><a href="#/admin/tulis/soal" class="${a === 'pg' ? 'on' : ''}">Soal pilihan ganda</a><a href="#/admin/tulis/esai" class="${a === 'esai' ? 'on' : ''}">Soal esai</a></div>`;

// Panel "keluar dari halaman tes" dengan tombol izinkan/tidak.
function panelTerkunci(tipe, tid) {
  const el = $('#kunci'); if (!el) return; const ds = [];
  P.kerja.forEach((m, id) => { const t = P.tes.get(id); if (t && t.tipe === tipe && (!tid || tid === id)) m.forEach((k, uid) => { if (k.status === 'terkunci') ds.push({ t, k, uid }); }); });
  el.innerHTML = ds.length ? `<div class="card peringatan" role="alert"><h2>Keluar dari halaman tes (${ds.length})</h2>${ds.map(({ t, k, uid }) => `<div class="baris butir"><div><b>${esc(k.nama)}</b><div class="muted">${esc(namaRanting(k.ranting))} · naik ke ${esc(k.sabuk)} · ${esc(t.nama)} · keluar ${k.keluar} dari ${S.ujian.batasKeluar} kali</div></div><div class="aksi"><button class="hijau kecil" data-izin="1" data-t="${t.id}" data-u="${esc(uid)}">Izinkan</button><button class="bahaya kecil" data-henti="1" data-t="${t.id}" data-u="${esc(uid)}">Tidak, hentikan</button></div></div>`).join('')}</div>` : '';
}
function pasangAksi() {
  $('#main').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-t]'); if (!b) return; const { t, u } = b.dataset, k = P.kerja.get(t) && P.kerja.get(t).get(u); if (!k) return;
    try {
      if (b.dataset.izin) { b.disabled = true; await izinkan(t, u); }
      else if (b.dataset.henti) { if (await tanya(`<h3>Hentikan tes ${esc(k.nama)}?</h3><p>Jawaban yang sudah diisi tetap dinilai.</p>`, 'Hentikan tes', 'bahaya')) await updateDoc(rd('tes', t, 'pengerjaan', u), { status: 'dihentikan', ...(k.status === 'berjalan' ? { terkunciPada: serverTimestamp() } : {}), diperbarui: serverTimestamp() }); }
      else if (b.dataset.ulang && await tanya(`<h3>Hapus pengerjaan ${esc(k.nama)}?</h3><p>Jawaban dan nilai tes ini dihapus. Peserta bisa mengerjakan dari awal selama sesi masih dibuka.</p>`, 'Hapus pengerjaan', 'bahaya')) {
        await setDoc(rd('nilai', u), { [P.tes.get(t).tipe]: null }, { merge: true }); await deleteDoc(rd('tes', t, 'pengerjaan', u));
      }
    } catch (er) { toast(pesanError(er), true); b.disabled = false; }
  });
}

// ---------------- sesi tes ----------------
export function adminTes(tipe) {
  const tulis = tipe === 'tulis';
  kerangka(`${judul(tulis ? 'Tes tulis' : 'Kraepelin', tulis ? 'Setiap peserta hanya menerima soal sesuai tingkatan "naik ke".' : 'Tes tambahan berbasis waktu. Hasilnya terpisah dari nilai akhir.')}${tulis ? tabTulis('sesi') : ''}<div id="kunci"></div>
    <div class="grid g2"><div class="card"><h2>Buat sesi tes</h2><form id="fs"><label for="nm">Nama sesi</label><input id="nm" maxlength="80" value="${tulis ? 'Tes tulis' : 'Tes Kraepelin'}">${tulis ? '<fieldset><legend>Cara penilaian</legend><label class="centang"><input type="radio" name="md" value="online" checked> Online: dikerjakan peserta dan dinilai otomatis</label><label class="centang"><input type="radio" name="md" value="manual"> Manual: admin mengisi jumlah jawaban benar</label></fieldset>' : ''}${isianWaktu()}
      ${tulis ? '<div id="kdr"><label for="dr">Lama mengerjakan (menit)</label><input id="dr" type="number" min="1" max="300" value="30"></div>' : '<div class="row"><div><label for="lj">Jumlah lajur</label><input id="lj" type="number" min="1" max="60" value="${S.ujian.krp.lajur}"></div><div><label for="dl">Detik per lajur</label><input id="dl" type="number" min="5" max="120" value="${S.ujian.krp.detik}"></div></div><p class="muted" id="tot"></p>'}
      ${centangTingkat(tulis ? [] : TINGKATAN)}${tulis ? '<p class="muted" id="cek">Menghitung soal...</p>' : ''}<button>Buat sesi tes</button></form></div>
    <div class="card"><h2>Daftar sesi</h2><div id="isi"></div></div></div>`, `admin/${tipe}`);
  pasangAksi(); let soal = null, esai = [];
  if (tulis) getDocs(soalRef()).then((s) => {
    const semua = s.docs.map(isi); soal = semua.filter((q) => q.jenis !== 'esai').sort((a, b) => (a.urut || 0) - (b.urut || 0)); esai = semua.filter((q) => q.jenis === 'esai').sort((a, b) => (a.urut || 0) - (b.urut || 0)); if (!$('#cek')) return;
    $$('input[name=tk]').forEach((c) => { const n = soal.filter((q) => q.sabuk === c.value).length; c.dataset.n = n; c.parentElement.append(` (${n} soal)`); });
    const mode = () => { const man = $('input[name=md]:checked').value === 'manual'; $('#kdr').hidden = man; $$('input[name=tk]').forEach((c) => { c.disabled = !man && !Number(c.dataset.n); if (c.disabled) c.checked = false; }); $('#cek').hidden = man; }; $$('input[name=md]').forEach((r) => { r.onchange = mode; }); mode();
    $('#cek').innerHTML = soal.length ? `${esai.length} soal esai ikut ditampilkan setelah pilihan ganda.` + ' ' + 'Tingkatan tanpa soal tidak bisa dipilih. Soal disalin saat sesi dibuat, jadi perubahan bank soal sesudahnya tidak mengubah sesi ini.' : 'Bank soal masih kosong. <a href="#/admin/tulis/soal">Tambahkan soal dahulu</a>.';
  }).catch((e) => toast(pesanError(e), true));
  else { const tot = () => { const d = $('#lj').value * $('#dl').value; $('#tot').textContent = `Lama tes ${menit(d)}.`; }; $('#lj').oninput = tot; $('#dl').oninput = tot; tot(); }
  $('#isi').addEventListener('click', (e) => { if (e.target.dataset.hapus) hapusSesi(tipe, e.target.dataset.hapus); });
  $('#fs').addEventListener('submit', async (e) => {
    e.preventDefault(); const b = $('#fs button');
    try {
      const w = bacaWaktu(), sabuk = bacaTingkat(), nama = $('#nm').value.trim(); if (!nama || !sabuk.length) throw new Error('Isi nama sesi dan pilih minimal satu tingkatan.');
      const btch = writeBatch(db), ref = doc(rc('tes')); const data = { tipe, nama, ...w, sabuk, dibuatPada: serverTimestamp() };
      if (tulis && $('input[name=md]:checked').value === 'manual') Object.assign(data, { mode: 'manual', durasiDetik: 0 });
      else if (tulis) {
        const m = Number($('#dr').value); if (!Number.isInteger(m) || m < 1 || m > 300) throw new Error('Lama mengerjakan 1 sampai 300 menit.'); if (!soal) throw new Error('Bank soal belum selesai dimuat.');
        data.durasiDetik = m * 60; data.mode = 'online'; data.jumlahSoal = {}; data.esai = esai.filter((q) => !q.sabuk || sabuk.includes(q.sabuk)).map((q) => ({ soal: q.soal, sabuk: q.sabuk || '' }));
        for (const s of sabuk) {
          const q = soal.filter((x) => x.sabuk === s); if (!q.length) throw new Error(`Belum ada soal untuk tingkatan ${s}.`); data.jumlahSoal[s] = q.length;
          btch.set(rd('tes', ref.id, 'paket', s), { soal: q.map((x) => ({ soal: x.soal, opsi: x.opsi })) }); btch.set(rd('tes', ref.id, 'kunci', s), { kunci: q.map((x) => x.benar) });
        }
      } else {
        const l = Number($('#lj').value), d = Number($('#dl').value); if (!Number.isInteger(l) || !Number.isInteger(d) || l < 1 || l > 60 || d < 5 || d > 120) throw new Error('Jumlah lajur 1 sampai 60, detik per lajur 5 sampai 120.');
        Object.assign(data, { lajur: l, detikLajur: d, durasiDetik: l * d, perLajur: S.ujian.krp.perLajur });
      }
      b.disabled = true; btch.set(ref, data); await btch.commit(); toast(data.mode === 'manual' ? 'Sesi dibuat. Tekan Buka untuk mengisi nilai.' : 'Sesi dibuat dan muncul di halaman peserta.');
    } catch (er) { toast(pesanError(er), true); }
    b.disabled = false;
  });
  dengar(() => {
    if (!$('#isi')) return; panelTerkunci(tipe);
    const ds = [...P.tes.values()].filter((t) => t.tipe === tipe).sort((a, b) => b.mulai.toMillis() - a.mulai.toMillis());
    $('#isi').innerHTML = ds.map((t) => { const m = [...(P.kerja.get(t.id) || new Map()).values()]; const man = t.mode === 'manual'; return `<div class="baris butir"><div><b>${esc(t.nama)}</b>${man ? ' <span class="pill pill-abu">Manual</span>' : ''}<div class="muted">${rentang(t)}${man ? '' : ` · ${menit(t.durasiDetik)}`}<br>${t.sabuk.length === TINGKATAN.length ? 'Semua tingkatan' : t.sabuk.map(esc).join(', ')}${man ? '' : `<br>${m.length} mulai, ${m.filter((k) => ['selesai', 'dihentikan'].includes(k.status)).length} selesai`}</div></div><div class="aksi"><a class="btn kecil" href="#/admin/${tipe}/${t.id}">Buka</a><button class="kecil alt" data-hapus="${t.id}">Hapus</button></div></div>`; }).join('') || '<p class="muted">Belum ada sesi.</p>';
  });
}
// Menghapus sesi berikut seluruh nilai yang berasal dari sesi itu.
async function hapusSesi(tipe, tid) {
  if (!await tanya('<h3>Hapus sesi tes ini?</h3><p>Jawaban dan <b>semua nilai dari sesi ini</b> ikut hilang dari rekap.</p>', 'Hapus sesi dan nilainya', 'bahaya')) return;
  try {
    const n = (await getDocs(rc('nilai'))).docs.filter((x) => (x.data()[tipe] || {}).tid === tid);
    await hapusIsi(rd('tes', tid), ['paket', 'kunci', 'pengerjaan', 'esai'].map((c) => rc('tes', tid, c)));
    for (let i = 0; i < n.length; i += 400) { const b = writeBatch(db); n.slice(i, i + 400).forEach((x) => b.update(x.ref, { [tipe]: null })); await b.commit(); }
    toast('Sesi dan nilainya dihapus.'); if (location.hash !== `#/admin/${tipe}`) location.hash = `#/admin/${tipe}`;
  } catch (e) { toast(pesanError(e), true); }
}
// Tes tulis di kertas: admin mengetik nilainya.
async function nilaiManual(t) {
  kerangka(`${judul(t.nama, `Nilai manual · ${rentang(t)}`)}<p><a href="#/admin/tulis">Kembali ke daftar sesi</a></p><div class="card"><p>Isi jumlah jawaban benar, nilainya dihitung otomatis. Target jumlah benar diatur di Pengaturan, Tes tulis. <span id="gg"></span></p><input id="q" type="search" placeholder="Cari nama" aria-label="Cari nama"><div class="gulir mt"><table class="tabel-tes"><thead><tr><th>No.</th><th>Nama</th><th>Asal ranting</th><th>Naik ke</th><th>Jumlah benar</th><th class="angka">Nilai</th></tr></thead><tbody id="tb"><tr><td colspan="6">Memuat...</td></tr></tbody></table></div><button class="bahaya kecil" id="hps">Hapus sesi ini</button></div>`, 'admin/tulis');
  $('#hps').onclick = () => hapusSesi('tulis', t.id);
  let semua = null, n = new Map(); const beres = new Set(); // penanda hijau tetap ada walau tabel digambar ulang
  const nilaiTeks = (v, tk) => { const x = skorTulis(S.ujian, tk, v); return x === null ? '-' : x.toFixed(1).replace('.', ','); };
  const cari = () => $$('#tb tr[data-nm]').forEach((r) => { r.hidden = !r.dataset.nm.includes($('#q').value.trim().toLowerCase()); });
  const gambar = () => {
    if (!semua || !hd.siap() || !$('#tb') || $('#tb').contains(document.activeElement)) return; const ds = semua.filter((p) => !hd.gugur(p)), h = semua.length - ds.length; $('#gg').textContent = h ? `${h} peserta tidak ditampilkan karena tidak hadir.` : '';
    $('#tb').innerHTML = ds.map((p, i) => { const v = n.get(p.id), sini = v && v.tid === t.id; return `<tr data-id="${esc(p.id)}" data-nm="${esc(p.nama.toLowerCase())}"><td>${i + 1}</td><td class="nm">${esc(p.nama)}</td><td>${esc(namaRanting(p.ranting))}</td><td>${esc(p.naikKe || '-')}</td><td><input type="number" inputmode="decimal" min="0" max="${targetTulis(S.ujian, tingkatUji(p))}" step="1" data-tk="${esc(tingkatUji(p))}" class="${beres.has(p.id) ? 'simpan' : ''}" value="${sini ? benarManual(v) ?? '' : ''}" aria-label="Jumlah benar ${esc(p.nama)}"><small class="muted target">${v && !sini ? 'sudah ada nilai dari sesi lain' : `dari ${targetTulis(S.ujian, tingkatUji(p))}`}</small></td><td class="angka na"><b>${sini ? nilaiTeks(v, tingkatUji(p)) : '-'}</b></td></tr>`; }).join('') || '<tr><td colspan="6">Belum ada peserta untuk tingkatan ini.</td></tr>'; cari();
  };
  const hd = pantauHadir(gambar), gagal = (e) => toast(pesanError(e), true);
  sub(onSnapshot(rc('peserta'), (s) => { semua = s.docs.map(isi).filter((p) => t.sabuk.includes(tingkatUji(p))).sort(urutNama); gambar(); }, gagal));
  sub(onSnapshot(rc('nilai'), (s) => { n = new Map(s.docs.map((x) => [x.id, x.data().tulis])); gambar(); }, gagal));
  $('#q').oninput = cari;
  $('#tb').addEventListener('change', async (e) => {
    const i = e.target, v = i.value === '' ? null : Number(i.value); i.classList.remove('simpan', 'salah'); const mx = Number(i.max); if (v !== null && !(Number.isInteger(v) && v >= 0 && v <= mx)) { i.classList.add('salah'); toast(`Isi jumlah benar 0 sampai ${mx}. Bila soalnya lebih banyak, ubah target di Pengaturan, Tes tulis.`, true); return; }
    const isian = v === null ? null : { manual: true, benar: v, tid: t.id }; $('.na b', i.closest('tr')).textContent = nilaiTeks(isian, i.dataset.tk);
    const id = i.closest('tr').dataset.id; beres.add(id);
    try { await setDoc(rd('nilai', id), { tulis: isian && { ...isian, skor: null } }, { merge: true }); i.classList.add('simpan'); } catch (er) { beres.delete(id); i.classList.add('salah'); toast('Belum tersimpan. ' + pesanError(er), true); }
  });
  $('#tb').addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const b = e.target.closest('tr').nextElementSibling, n = b && $('input', b); if (n) n.focus(); else e.target.blur(); });
}
export async function adminTesDetail(tipe, tid) {
  if (tipe === 'tulis') { const d = await getDoc(rd('tes', tid)); if (!d.exists()) { location.hash = '#/admin/tulis'; return; } if (d.data().mode === 'manual') { await nilaiManual(isi(d)); return; } }
  kerangka(`<div id="kepala"></div><p><a href="#/admin/${tipe}">Kembali ke daftar sesi</a></p><div id="kunci"></div><div class="card"><div class="gulir"><table><thead><tr><th>Nama</th><th>Ranting</th><th>Naik ke</th><th>Status</th><th class="angka">Keluar</th><th class="angka">Dijawab</th><th class="angka">Benar</th><th></th></tr></thead><tbody id="tb"></tbody></table></div><button class="bahaya kecil" id="hps">Hapus sesi ini</button></div>`, `admin/${tipe}`);
  pasangAksi(); const jawab = (k) => (tipe === 'tulis' ? Object.keys(k.jawaban || {}).length : Object.values(k.jawaban || {}).join('').length);
  dengar(() => {
    const t = P.tes.get(tid); if (!$('#tb')) return; if (!t) { $('#kepala').innerHTML = judul('Memuat...'); return; }
    $('#kepala').innerHTML = judul(t.nama, rentang(t)); panelTerkunci(tipe, tid);
    $('#tb').innerHTML = [...(P.kerja.get(tid) || new Map()).values()].sort(urutNama).map((k) => `<tr><td>${esc(k.nama)}</td><td>${esc(namaRanting(k.ranting))}</td><td>${esc(k.sabuk)}</td><td>${labelStatus(k.status)}</td><td class="angka">${k.keluar}</td><td class="angka">${jawab(k)}</td><td class="angka">${k.dinilai ? k.benar ?? '-' : '-'}</td><td><div class="aksi">${k.status === 'dihentikan' && kini() < batasMs(t, k) + (t.tipe === 'tulis' && k.terkunciPada ? kini() - k.terkunciPada.toMillis() : 0) ? `<button class="kecil alt" data-izin="1" data-t="${tid}" data-u="${esc(k.id)}">Buka lagi</button>` : ''}${k.status === 'berjalan' ? `<button class="kecil alt" data-henti="1" data-t="${tid}" data-u="${esc(k.id)}">Hentikan</button>` : ''}${t.esai && t.esai.length ? `<button class="kecil alt" data-esai="${esc(k.id)}">Esai</button>` : ''}<button class="kecil alt" data-ulang="1" data-t="${tid}" data-u="${esc(k.id)}">Hapus</button></div></td></tr>`).join('') || '<tr><td colspan="8">Belum ada peserta yang mulai.</td></tr>';
  });
  $('#hps').onclick = () => hapusSesi(tipe, tid);
  $('#tb').addEventListener('click', (e) => { const u = e.target.dataset.esai; if (u) dialogEsai(P.tes.get(tid), P.kerja.get(tid).get(u)); });
}
// ---------------- bank soal ----------------
const HURUF = ['A', 'B', 'C', 'D'];
export function periksaSoal({ sabuk, soal, opsi, benar }) {
  const o = opsi.map((x) => String(x ?? '').trim()); while (o.length && !o[o.length - 1]) o.pop();
  const tk = TINGKATAN.find((t) => t.toLowerCase() === String(sabuk || '').trim().toLowerCase()), b = String(benar || '').trim().toUpperCase(), s = String(soal ?? '').trim();
  if (!tk) return { salah: `tingkatan "${sabuk || ''}" tidak dikenal` }; if (!s) return { salah: 'soal kosong' };
  if (o.length < 2 || o.some((x) => !x)) return { salah: 'isi pilihan A, B, C berurutan (minimal dua)' }; if (!HURUF.slice(0, o.length).includes(b)) return { salah: 'jawaban benar belum ditandai atau pilihannya kosong' };
  return { data: { sabuk: tk, soal: s.slice(0, 2000), opsi: o.map((x) => x.slice(0, 500)), benar: b } };
}
export function adminSoal(jenis) {
  if (jenis === 'esai') { adminEsai(); return; }
  let ds = [], ubah = null;
  kerangka(`${judul('Tes tulis', 'Pilih tingkatan dahulu, lalu tambahkan soalnya.')}${tabTulis('pg')}<div class="card"><label for="tks">Untuk peserta yang naik ke</label><select id="tks">${optTingkat('Dasar', '')}</select></div>
    <div class="grid g2"><div class="card"><h2 id="jf">Tambah soal</h2><form id="fq"><label for="so">Soal</label><textarea id="so" rows="3" maxlength="2000"></textarea><p class="muted">Tulis pilihan, lalu tandai jawaban yang benar. Pilihan D boleh kosong.</p>
      ${HURUF.map((h) => `<div class="isian-opsi"><b>${h}</b><input id="o${h}" maxlength="500" aria-label="Pilihan ${h}"><label><input type="radio" name="bn" value="${h}"> Benar</label></div>`).join('')}<div class="aksi"><button>Simpan soal</button><button type="button" class="alt" id="batal" hidden>Batal ubah</button></div></form></div>
    <div class="card"><h2>Impor dari Excel</h2><p>Kolom: <b>Tingkatan, Soal, A, B, C, D, Jawaban</b>. Tingkatan diisi tujuan "naik ke" peserta. Kolom Jawaban diisi huruf A, B, C, atau D.</p><div class="aksi"><button class="alt" id="tpl">Unduh contoh Excel</button></div><label for="fx">Pilih berkas Excel</label><input id="fx" type="file" accept=".xlsx,.xls,.csv"><div id="hx"></div></div></div>
    <div class="card"><h2 id="jd"></h2><div id="isi"></div></div>`, 'admin/tulis');
  const kosongkan = () => { ubah = null; $('#fq').reset(); $('#jf').textContent = 'Tambah soal'; $('#batal').hidden = true; };
  const gambar = () => { const t = $('#tks').value, q = ds.filter((x) => x.sabuk === t); $('#jd').textContent = `Soal untuk naik ke ${t} (${q.length})`; $('#isi').innerHTML = q.map((x, i) => `<div class="butir"><b>${i + 1}. ${esc(x.soal)}</b><ol type="A">${x.opsi.map((o, k) => `<li class="${HURUF[k] === x.benar ? 'benar' : ''}">${esc(o)}${HURUF[k] === x.benar ? ' (benar)' : ''}</li>`).join('')}</ol><div class="aksi"><button class="kecil alt" data-ub="${x.id}">Ubah</button><button class="kecil alt" data-hp="${x.id}">Hapus</button></div></div>`).join('') || '<p class="muted">Belum ada soal untuk tingkatan ini.</p>'; };
  $('#tks').onchange = gambar; $('#batal').onclick = kosongkan;
  $('#fq').addEventListener('submit', async (e) => {
    e.preventDefault(); const r = $('input[name=bn]:checked'), h = periksaSoal({ sabuk: $('#tks').value, soal: $('#so').value, opsi: HURUF.map((x) => $('#o' + x).value), benar: r && r.value });
    if (h.salah) { toast(`Periksa isian: ${h.salah}.`, true); return; } const b = $('#fq button'); b.disabled = true;
    try { if (ubah) await updateDoc(soalRef(ubah), h.data); else await addDoc(soalRef(), { ...h.data, urut: Date.now() }); kosongkan(); toast('Soal tersimpan.'); $('#so').focus(); } catch (er) { toast(pesanError(er), true); } b.disabled = false;
  });
  $('#isi').addEventListener('click', async (e) => {
    const { ub, hp } = e.target.dataset;
    if (ub) { const x = ds.find((q) => q.id === ub); ubah = ub; $('#so').value = x.soal; HURUF.forEach((h, i) => { $('#o' + h).value = x.opsi[i] || ''; }); $(`input[name=bn][value=${x.benar}]`).checked = true; $('#jf').textContent = 'Ubah soal'; $('#batal').hidden = false; $('#jf').scrollIntoView({ block: 'center' }); }
    if (hp && await tanya('<h3>Hapus soal ini?</h3>', 'Hapus soal', 'bahaya')) { try { await deleteDoc(soalRef(hp)); if (ubah === hp) kosongkan(); } catch (er) { toast(pesanError(er), true); } }
  });
  $('#tpl').onclick = async () => { try { const X = await muatXlsx(), w = X.utils.book_new(), s = X.utils.aoa_to_sheet([['Tingkatan', 'Soal', 'A', 'B', 'C', 'D', 'Jawaban'], ['Dasar', 'Contoh: berapa hasil 2 + 3?', '4', '5', '6', '', 'B']]); s['!cols'] = [{ wch: 12 }, { wch: 60 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 10 }]; X.utils.book_append_sheet(w, s, 'Soal'); X.writeFile(w, 'Contoh-Soal-Ujian.xlsx'); } catch (e) { toast(pesanError(e), true); } };
  $('#fx').addEventListener('change', async () => {
    const f = $('#fx').files[0]; if (!f) return; const el = $('#hx');
    try {
      const X = await muatXlsx(), w = X.read(await f.arrayBuffer()), r = X.utils.sheet_to_json(w.Sheets[w.SheetNames[0]], { defval: '', raw: false }), baik = [], salah = [];
      r.forEach((x, i) => { const k = {}; Object.keys(x).forEach((n) => { k[n.trim().toLowerCase()] = x[n]; }); if (!Object.values(k).some((v) => String(v).trim())) return; const h = periksaSoal({ sabuk: k.tingkatan, soal: k.soal, opsi: [k.a, k.b, k.c, k.d], benar: k.jawaban }); if (h.salah) salah.push(`Baris ${i + 2}: ${h.salah}`); else baik.push(h.data); });
      el.innerHTML = `<p><b>${baik.length} soal siap diimpor.</b>${salah.length ? ` ${salah.length} baris dilewati:` : ''}</p>${salah.length ? `<ul class="muted">${salah.slice(0, 20).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}${baik.length ? '<button id="im">Impor soal</button>' : ''}`;
      if (baik.length) $('#im').onclick = async () => { $('#im').disabled = true; try { const t0 = Date.now(); for (let i = 0; i < baik.length; i += 400) { const b = writeBatch(db); baik.slice(i, i + 400).forEach((q, j) => b.set(doc(soalRef()), { ...q, urut: t0 + i + j })); await b.commit(); } toast(`${baik.length} soal diimpor.`); el.innerHTML = ''; $('#fx').value = ''; } catch (er) { toast(pesanError(er), true); $('#im').disabled = false; } };
    } catch (er) { el.innerHTML = `<div class="ban err">Berkas tidak bisa dibaca. ${esc(pesanError(er))}</div>`; }
  });
  sub(onSnapshot(soalRef(), (s) => { ds = s.docs.map(isi).filter((x) => x.jenis !== 'esai').sort((a, b) => (a.urut || 0) - (b.urut || 0)); gambar(); }, (e) => { $('#isi').innerHTML = galatHtml(e); }));
}

// Soal esai: tentang sikap dan karakter, tidak dinilai benar-salah.
const ESAI_CONTOH = ['Kamu melihat temanmu diejek dan dijauhi teman-teman lain. Apa yang kamu lakukan?', 'Ceritakan saat kamu gagal atau kalah. Apa yang kamu rasakan dan apa yang kamu lakukan sesudahnya?', 'Pelatih menegurmu di depan teman-teman, padahal menurutmu kamu tidak salah. Bagaimana sikapmu?', 'Kamu punya kemampuan silat, lalu ada orang yang menantangmu berkelahi di luar latihan. Apa yang kamu lakukan?', 'Apa yang membuatmu semangat ikut latihan, dan apa yang kadang membuatmu malas atau malu?'];
function adminEsai() {
  let ds = [], ubah = null;
  kerangka(`${judul('Tes tulis', 'Soal esai tampil setelah pilihan ganda dikirim dan tidak memengaruhi nilai.')}${tabTulis('esai')}<div class="grid g2"><div class="card"><h2 id="jf">Tambah soal esai</h2><form id="fe"><label for="se">Pertanyaan</label><textarea id="se" rows="4" maxlength="1000"></textarea><label for="ts">Untuk peserta yang naik ke</label><select id="ts">${optTingkat('', 'Semua tingkatan')}</select><div class="aksi"><button>Simpan soal</button><button type="button" class="alt" id="batal" hidden>Batal ubah</button></div></form></div>
    <div class="card"><h2>Daftar soal esai</h2><div id="isi"></div></div></div>`, 'admin/tulis');
  const kosong = () => { ubah = null; $('#fe').reset(); $('#jf').textContent = 'Tambah soal esai'; $('#batal').hidden = true; }; $('#batal').onclick = kosong;
  $('#fe').addEventListener('submit', async (e) => { e.preventDefault(); const soal = $('#se').value.trim(); if (!soal) { toast('Isi pertanyaannya.', true); return; } if (!ubah && ds.length >= 20) { toast('Maksimal 20 soal esai.', true); return; } try { const d = { jenis: 'esai', soal, sabuk: $('#ts').value }; if (ubah) await updateDoc(soalRef(ubah), d); else await addDoc(soalRef(), { ...d, urut: Date.now() }); kosong(); toast('Soal esai tersimpan.'); } catch (er) { toast(pesanError(er), true); } });
  $('#isi').addEventListener('click', async (e) => {
    const { ub, hp, contoh } = e.target.dataset;
    try {
      if (contoh) { const b = writeBatch(db), t = Date.now(); ESAI_CONTOH.forEach((soal, i) => b.set(doc(soalRef()), { jenis: 'esai', soal, sabuk: '', urut: t + i })); await b.commit(); }
      if (ub) { const x = ds.find((q) => q.id === ub); ubah = ub; $('#se').value = x.soal; $('#ts').value = x.sabuk || ''; $('#jf').textContent = 'Ubah soal esai'; $('#batal').hidden = false; $('#se').focus(); }
      if (hp && await tanya('<h3>Hapus soal esai ini?</h3>', 'Hapus soal', 'bahaya')) { await deleteDoc(soalRef(hp)); if (ubah === hp) kosong(); }
    } catch (er) { toast(pesanError(er), true); }
  });
  sub(onSnapshot(soalRef(), (s) => { ds = s.docs.map(isi).filter((x) => x.jenis === 'esai').sort((a, b) => (a.urut || 0) - (b.urut || 0)); $('#isi').innerHTML = ds.map((x, i) => `<div class="butir"><b>${i + 1}. ${esc(x.soal)}</b><div class="muted">${x.sabuk ? esc(x.sabuk) : 'Semua tingkatan'}</div><div class="aksi"><button class="kecil alt" data-ub="${x.id}">Ubah</button><button class="kecil alt" data-hp="${x.id}">Hapus</button></div></div>`).join('') || '<p>Belum ada soal esai.</p><button data-contoh="1">Pakai 5 soal contoh</button>'; }, (e) => { $('#isi').innerHTML = galatHtml(e); }));
}
