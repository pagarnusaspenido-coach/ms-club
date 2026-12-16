// Halaman admin: ranting, pengguna, norma, bank latihan, pengaturan, ranking, statistik.
import {
  F, S, $, $$, esc, f1, hariIni, urutNama, toast, pesanError, kerangka, muatRef, db, namaRanting,
} from './state.js';
import { KELOMPOK, TES_DEFAULT, USIA_DEFAULT, BANK_DEFAULT, buatNormaContoh, hitungProfil } from './norms.js';
import { CFG_DEFAULT } from './engine.js';

const { collection, collectionGroup, doc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } = F;
const statusDari = (a) => a.status || 'aktif';

export async function halamanAdmin(tab) {
  const tabs = [['ranting', 'Ranting'], ['pengguna', 'Pengguna'], ['ranking', 'Ranking'], ['statistik', 'Statistik'], ['norma', 'Norma'], ['bank', 'Bank latihan'], ['pengaturan', 'Pengaturan']];
  kerangka(`<h1>Admin</h1><p>${tabs.map(([k, n]) => `<a href="#/admin/${k}" class="btn ${tab === k ? '' : 'alt'}" style="display:inline-block;margin-right:.3rem;${tab === k ? '' : 'color:var(--hijau);background:#fff;border:1px solid var(--hijau)'}">${n}</a>`).join('')}</p><div id="isi"><p class="loading">Memuat...</p></div>`, 'admin');
  const isi = $('#isi');
  const tolakJikaBelumMuat = () => { if (!S.seeded) { isi.innerHTML = '<div class="ban">Muat data contoh dulu di tab Pengaturan agar norma dan bank latihan tersimpan di database.</div>'; return true; } return false; };
  try {
    if (tab === 'ranting') {
      const gambar = () => {
        isi.innerHTML = `<div class="card"><h3>Tambah ranting</h3><form id="fr"><div class="row"><div><label>Nama ranting</label><input id="rn" required maxlength="80"></div>
          <div><label>Lokasi (opsional)</label><input id="rl" maxlength="150"></div></div><button>Tambah</button></form></div>
          <div class="card"><table><tr><th>Nama</th><th>Lokasi</th><th>ID</th><th></th></tr>${S.ranting.map((r) => `<tr><td>${esc(r.nama)}</td><td>${esc(r.lokasi || '-')}</td><td><code>${esc(r.id)}</code></td><td><button class="alt ed" data-id="${esc(r.id)}">Ubah</button></td></tr>`).join('') || '<tr><td colspan="4">Belum ada ranting.</td></tr>'}</table></div>`;
        $('#fr').addEventListener('submit', async (e) => { e.preventDefault(); try { await addDoc(collection(db, 'ranting'), { nama: $('#rn').value.trim(), lokasi: $('#rl').value.trim() }); await muatRef(); toast('Ranting ditambahkan.'); gambar(); } catch (er) { toast(pesanError(er), true); } });
        $$('.ed').forEach((b) => b.addEventListener('click', async () => {
          const r = S.ranting.find((x) => x.id === b.dataset.id);
          const nama = prompt('Nama ranting:', r.nama); if (nama == null || !nama.trim()) return;
          const lok = prompt('Lokasi:', r.lokasi || ''); if (lok == null) return;
          try { await updateDoc(doc(db, 'ranting', r.id), { nama: nama.trim(), lokasi: lok.trim() }); await muatRef(); toast('Tersimpan.'); gambar(); } catch (er) { toast(pesanError(er), true); }
        }));
      };
      gambar();
    } else if (tab === 'pengguna') {
      const s = await getDocs(collection(db, 'users'));
      const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutNama);
      isi.innerHTML = `<div class="card"><table><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Ranting yang dipegang (pelatih/operator)</th><th></th></tr>${list.map((u) => `<tr data-u="${esc(u.id)}"><td>${esc(u.nama)}</td><td>${esc(u.email)}</td>
        <td><select class="pr">${['anggota', 'operator', 'pelatih', 'admin'].map((x) => `<option ${u.role === x ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
        <td>${S.ranting.map((r) => `<label style="font-weight:400;display:inline-block;margin-right:.7rem"><input type="checkbox" class="pg" value="${esc(r.id)}" ${Array.isArray(u.rantingList) && u.rantingList.includes(r.id) ? 'checked' : ''}> ${esc(r.nama)}</label>`).join('') || '<span class="muted">Buat ranting dulu.</span>'}</td>
        <td><button class="alt sv">Simpan</button></td></tr>`).join('')}</table>
        <p class="muted">Pelatih dan operator wajib memegang minimal satu ranting (boleh lebih dari satu). Admin tidak dibatasi ranting. Akun pengurus dibuat dengan cara: calon pengurus mendaftar lebih dulu di aplikasi, lalu admin mengubah perannya di sini. Atlet yang mendaftar sendiri tidak perlu diatur di sini.</p></div>`;
      $$('.sv', isi).forEach((b) => b.addEventListener('click', async () => {
        const tr = b.closest('tr'); const rl = $('.pr', tr).value; const rg = $$('.pg', tr).filter((c) => c.checked).map((c) => c.value);
        if (['pelatih', 'operator'].includes(rl) && !rg.length) { toast('Pelatih dan operator harus memegang minimal satu ranting.', true); return; }
        try { await updateDoc(doc(db, 'users', tr.dataset.u), { role: rl, rantingList: ['pelatih', 'operator'].includes(rl) ? rg : [] }); toast('Tersimpan.'); } catch (e) { toast(pesanError(e), true); }
      }));
    } else if (tab === 'ranking') {
      const [sa, sh] = await Promise.all([getDocs(collection(db, 'anggota')), getDocs(collectionGroup(db, 'hasil_tes'))]);
      const atlet = sa.docs.map((d) => ({ id: d.id, ...d.data() })).filter((a) => statusDari(a) === 'aktif');
      const hasil = {}; sh.docs.forEach((d) => { const x = d.data(); (hasil[x.anggotaId] = hasil[x.anggotaId] || []).push({ id: d.id, ...x }); });
      const baris = atlet.map((a) => ({ a, p: hitungProfil(a, hasil[a.id] || [], S.tes, S.usia) })).filter((x) => x.p.sesi.length);
      const gambar = (flt = '') => {
        const tampil = baris.filter((x) => !flt || x.a.ranting === flt).sort((x, y) => (y.p.akhir ?? -1) - (x.p.akhir ?? -1));
        isi.innerHTML = `<div class="card"><label>Ranting</label><select id="fl"><option value="">Semua ranting</option>${S.ranting.map((r) => `<option value="${esc(r.id)}" ${r.id === flt ? 'selected' : ''}>${esc(r.nama)}</option>`).join('')}</select>
          <table><tr><th>#</th><th>Atlet</th><th>Ranting</th><th>Nilai</th>${KELOMPOK.map((k) => `<th>${esc(k.nama)}</th>`).join('')}</tr>
          ${tampil.map((x, i) => `<tr><td>${i + 1}</td><td><a href="#/atlet/${esc(x.a.id)}">${esc(x.a.nama)}</a></td><td>${esc(namaRanting(x.a.ranting))}</td><td><b>${esc(x.p.huruf)}</b> (${f1(x.p.akhir)})</td>${KELOMPOK.map((k) => `<td>${f1(x.p.kelompok[k.id])}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="10">Belum ada atlet dengan data tes.</td></tr>'}</table>
          <p class="muted">Hanya atlet aktif yang punya hasil tes. Nilai dari rata-rata sesi terakhir (maksimal 6).</p></div>`;
        $('#fl').addEventListener('change', () => gambar($('#fl').value));
      };
      gambar();
    } else if (tab === 'statistik') {
      const [sa, su, ss, sh] = await Promise.all([getDocs(collection(db, 'anggota')), getDocs(collection(db, 'users')), getDocs(collection(db, 'tes_sesi')), getDocs(collectionGroup(db, 'hasil_tes'))]);
      const atlet = sa.docs.map((d) => d.data()); const users = su.docs.map((d) => d.data());
      const sesi = ss.docs.map((d) => d.data()); const hasil = sh.docs.map((d) => d.data());
      const aktif = atlet.filter((a) => statusDari(a) === 'aktif');
      const pelatihList = users.filter((u) => u.role === 'pelatih');
      const baris = S.ranting.map((r) => {
        const ak = aktif.filter((a) => a.ranting === r.id);
        return { r, aktif: ak.length, l: ak.filter((a) => a.jk === 'L').length, p: ak.filter((a) => a.jk === 'P').length,
          pending: atlet.filter((a) => a.ranting === r.id && statusDari(a) === 'pending').length,
          sesi: sesi.filter((s) => s.ranting === r.id).length, hasil: hasil.filter((h) => h.ranting === r.id).length,
          pelatih: pelatihList.filter((u) => Array.isArray(u.rantingList) && u.rantingList.includes(r.id)).map((u) => u.nama).join(', ') || '-' };
      });
      isi.innerHTML = `<div class="grid g3"><div class="card"><b>${S.ranting.length}</b><br>ranting</div><div class="card"><b>${pelatihList.length}</b><br>pelatih</div><div class="card"><b>${aktif.length}</b><br>atlet aktif</div></div>
        <div class="card"><table><tr><th>Ranting</th><th>Pelatih</th><th>Atlet aktif</th><th>Putra</th><th>Putri</th><th>Menunggu</th><th>Sesi tes</th><th>Hasil tes</th></tr>
        ${baris.map((b) => `<tr><td>${esc(b.r.nama)}</td><td>${esc(b.pelatih)}</td><td>${b.aktif}</td><td>${b.l}</td><td>${b.p}</td><td>${b.pending}</td><td>${b.sesi}</td><td>${b.hasil}</td></tr>`).join('') || '<tr><td colspan="8">Belum ada ranting.</td></tr>'}</table></div>
        <div class="card"><h3>Halaman Keanggotaan (publik)</h3><p class="muted">Halaman Keanggotaan menampilkan jumlah saja (ranting, pelatih, atlet aktif), tanpa nama. Tekan tombol ini untuk memperbarui angkanya.</p>
        <button id="pb">Perbarui angka halaman Keanggotaan</button></div>`;
      $('#pb').addEventListener('click', async () => {
        try { await setDoc(doc(db, 'statistik', 'publik'), { ranting: S.ranting.length, pelatih: pelatihList.length, anggota: aktif.length, diperbarui: serverTimestamp() }); toast('Angka Keanggotaan diperbarui.'); } catch (e) { toast(pesanError(e), true); }
      });
    } else if (tab === 'norma') {
      if (tolakJikaBelumMuat()) return;
      const gambar = (ti = S.tes[0].id, ui = S.usia[0].id, jk = 'L') => {
        const t = S.tes.find((x) => x.id === ti); const cut = (t.norma && t.norma[`${ui}_${jk}`]) || ['', '', '', ''];
        const label = t.arah === 'tinggi' ? ['K mulai dari', 'C mulai dari', 'B mulai dari', 'SB mulai dari'] : ['SB paling lambat/kecil', 'B paling', 'C paling', 'K paling'];
        isi.innerHTML = `<div class="card"><h3>Edit norma</h3><div class="row"><div><label>Tes</label><select id="nt">${S.tes.map((x) => `<option value="${esc(x.id)}" ${x.id === ti ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></div>
          <div><label>Kelompok usia</label><select id="nu">${S.usia.map((x) => `<option value="${esc(x.id)}" ${x.id === ui ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></div>
          <div><label>Jenis kelamin</label><select id="nj"><option value="L" ${jk === 'L' ? 'selected' : ''}>Laki-laki</option><option value="P" ${jk === 'P' ? 'selected' : ''}>Perempuan</option></select></div></div>
          <p class="muted">${t.arah === 'tinggi' ? 'Makin besar makin baik: isi batas bawah kategori Kurang, Cukup, Baik, Sangat Baik (naik).' : 'Makin kecil makin baik: isi batas atas kategori Sangat Baik, Baik, Cukup, Kurang (naik). Di atas batas terakhir = Sangat Kurang.'} Satuan: ${esc(t.satuan)}.</p>
          <form id="fn"><div class="row">${cut.map((c, i) => `<div><label>${label[i]}</label><input type="number" step="any" id="c${i}" required value="${esc(c)}"></div>`).join('')}</div><button>Simpan norma</button></form></div>`;
        const ganti = () => gambar($('#nt').value, $('#nu').value, $('#nj').value);
        ['nt', 'nu', 'nj'].forEach((id) => $('#' + id).addEventListener('change', ganti));
        $('#fn').addEventListener('submit', async (e) => {
          e.preventDefault();
          const arr = [0, 1, 2, 3].map((i) => Number($('#c' + i).value));
          if (arr.some((x, i) => i && x <= arr[i - 1])) { toast('Angka harus naik (setiap batas lebih besar dari sebelumnya).', true); return; }
          try {
            await setDoc(doc(db, 'norma_tes', ti), { norma: { [`${ui}_${jk}`]: arr } }, { merge: true });
            t.norma = { ...(t.norma || {}), [`${ui}_${jk}`]: arr }; toast('Norma tersimpan.');
          } catch (er) { toast(pesanError(er), true); }
        });
      };
      gambar();
    } else if (tab === 'bank') {
      if (tolakJikaBelumMuat()) return;
      const gambar = () => {
        isi.innerHTML = `<div class="card"><h3>Tambah latihan</h3><form id="fb"><div class="row"><div><label>Kelompok</label><select id="bk">${KELOMPOK.map((k) => `<option value="${k.id}">${k.nama}</option>`).join('')}</select></div>
          <div><label>Nama latihan</label><input id="bn" required maxlength="100"></div><div><label>Takaran</label><input id="bd" required maxlength="120"></div></div>
          <label><input type="checkbox" id="bu"> Untuk usia dini (bentuk permainan)</label><label><input type="checkbox" id="bb"> Cocok untuk latihan bersama</label><button>Tambah</button></form></div>
          <div class="card"><table><tr><th>Kelompok</th><th>Latihan</th><th>Takaran</th><th>Dini</th><th>Bersama</th><th></th></tr>${S.bank.map((b) => `<tr><td>${esc(KELOMPOK.find((k) => k.id === b.kelompok)?.nama)}</td><td>${esc(b.nama)}</td><td>${esc(b.dosis)}</td><td>${b.untukUsiaDini ? 'ya' : ''}</td><td>${b.bersama ? 'ya' : ''}</td><td><button class="bahaya hp" data-id="${esc(b.id)}">Hapus</button></td></tr>`).join('')}</table></div>`;
        $('#fb').addEventListener('submit', async (e) => { e.preventDefault(); try { await addDoc(collection(db, 'bank_latihan'), { kelompok: $('#bk').value, nama: $('#bn').value.trim(), dosis: $('#bd').value.trim(), untukUsiaDini: $('#bu').checked, bersama: $('#bb').checked }); await muatRef(); toast('Ditambahkan.'); gambar(); } catch (er) { toast(pesanError(er), true); } });
        isi.querySelectorAll('.hp').forEach((b) => b.addEventListener('click', async () => { if (!confirm('Hapus latihan ini?')) return; try { await deleteDoc(doc(db, 'bank_latihan', b.dataset.id)); await muatRef(); gambar(); } catch (er) { toast(pesanError(er), true); } }));
      };
      gambar();
    } else {
      isi.innerHTML = `<div class="card"><h3>Muat data contoh</h3><p>Menyimpan 12 tes beserta norma <b>contoh</b>, kelompok usia contoh, dan bank latihan contoh ke database. ${S.seeded ? '<b>Data sudah ada; menekan tombol ini akan menimpa norma, usia, dan ambang.</b>' : ''}</p><button id="sd" class="${S.seeded ? 'bahaya' : ''}">Muat data contoh</button></div>
        <div class="card"><h3>Ambang Saran Otomatis dan Gemini</h3><form id="fp"><div class="row">
          <div><label>Prioritas jika di bawah</label><input id="p1" type="number" step="0.1" value="${S.cfg.prioritas}"></div>
          <div><label>Baik jika sekurangnya</label><input id="p2" type="number" step="0.1" value="${S.cfg.baik}"></div>
          <div><label>Profil tidak seimbang jika selisih</label><input id="p3" type="number" step="0.1" value="${S.cfg.seimbang}"></div>
          <div><label>Naik/turun jika berubah</label><input id="p4" type="number" step="0.1" value="${S.cfg.perkembangan}"></div></div>
          <label><input type="checkbox" id="g1" ${S.fitur.gemini !== false ? 'checked' : ''}> Aktifkan tombol Saran Gemini</label>
          <label>Nama model Gemini</label><input id="g2" value="${esc(S.fitur.model || '')}" placeholder="contoh: gemini-2.5-flash">
          <button>Simpan pengaturan</button></form></div>`;
      $('#sd').addEventListener('click', async () => {
        if (S.seeded && !confirm('Ini menimpa norma, kelompok usia, dan ambang. Lanjutkan?')) return;
        try {
          const b = writeBatch(db);
          TES_DEFAULT.forEach((t, i) => { const { base, ...meta } = t; b.set(doc(db, 'norma_tes', t.id), { ...meta, urutan: i, norma: buatNormaContoh(t, USIA_DEFAULT) }); });
          if (S.seeded) S.tes.filter((x) => !TES_DEFAULT.some((d) => d.id === x.id)).forEach((x) => b.delete(doc(db, 'norma_tes', x.id)));
          if (!S.seeded) BANK_DEFAULT.forEach((x) => b.set(doc(collection(db, 'bank_latihan')), x));
          b.set(doc(db, 'pengaturan', 'umum'), { kelompokUsia: USIA_DEFAULT, ambang: CFG_DEFAULT });
          b.set(doc(db, 'pengaturan', 'fitur'), { gemini: true, model: S.fitur.model || 'gemini-2.5-flash' }, { merge: true });
          await b.commit(); await muatRef(); toast('Data contoh dimuat.'); S.rute();
        } catch (e) { toast(pesanError(e), true); }
      });
      $('#fp').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const ambang = { ...S.cfg, prioritas: Number($('#p1').value), baik: Number($('#p2').value), seimbang: Number($('#p3').value), perkembangan: Number($('#p4').value) };
          await setDoc(doc(db, 'pengaturan', 'umum'), { kelompokUsia: S.usia, ambang }, { merge: true });
          await setDoc(doc(db, 'pengaturan', 'fitur'), { gemini: $('#g1').checked, model: $('#g2').value.trim() }, { merge: true });
          await muatRef(); toast('Pengaturan tersimpan.');
        } catch (er) { toast(pesanError(er), true); }
      });
    }
  } catch (e) { isi.innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

