// Tes beep (Leger 20 m shuttle run): pemutar audio di browser (tanpa file, tanpa timer) dan format nilai "level.balikan" (contoh 5.4).
// Kecepatan awal 8,5 km/jam, naik 0,5 km/jam tiap level. Jumlah balikan per level mengikuti tabel Leger.
export const BEEP_BALIKAN = [7, 8, 8, 9, 9, 10, 10, 11, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15, 16, 16, 17];
export const kecepatanLevel = (l) => 8.5 + 0.5 * (l - 1);
export const jedaBalikan = (l) => 72 / kecepatanLevel(l); // detik untuk 20 m

// "5.4" -> 5.4 (level 5 balikan 4). Balikan 1-9 = angka desimal; balikan 10 ke atas disimpan sebagai level + 0.9 + (b-9)/100 agar urutannya tetap benar.
export function bacaLevel(teks) {
  const m = String(teks).trim().replace(',', '.').match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const l = Number(m[1]); const b = m[2] == null ? 0 : Number(m[2]);
  if (l < 1) return null;
  if (b > 20) return null;
  return b <= 9 ? Math.round((l + b / 10) * 100) / 100 : Math.round((l + 0.9 + (b - 9) / 100) * 100) / 100;
}
export function tulisLevel(v) {
  if (v == null || v === '' || !Number.isFinite(Number(v))) return '';
  const n = Number(v); const l = Math.floor(n + 1e-9); const f = n - l;
  const b = f > 0.905 ? 9 + Math.round((f - 0.9) * 100) : Math.round(f * 10);
  return b ? `${l}.${b}` : `${l}`;
}

// Pemutar audio. wadah = elemen DOM berisi tombol; mengembalikan fungsi berhenti.
export function pasangPemutar(wadah) {
  const $ = (s) => wadah.querySelector(s);
  let ctx = null, master = null, timer = null, kunci = null, jalan = false, jeda = false;
  let tL = 0, tB = 0, awalL = 1;
  let acara = [], L = 1, S = 0, tAwal = 0, tBerikut = 0, selesai = false;
  const bip = (t, f, dur, vol = 0.9) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.setValueAtTime(vol, t + dur - 0.03); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  };
  const ucap = (teks) => {
    try { const c = $('#bpSuara'); if (!c || !c.checked || !window.speechSynthesis) return; window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(teks); u.lang = 'id-ID'; u.rate = 0.95; window.speechSynthesis.speak(u); } catch (e) { /* suara tambahan, abaikan jika gagal */ }
  };
  const tampil = (l, b, info) => {
    tL = l; tB = b;
    if (!b) ucap(`Level ${l}`);
    $('#bpSkor').textContent = b ? `Level ${l} · balikan ${b}` : `Level ${l} · siap lari`;
    $('#bpInfo').textContent = info || `${kecepatanLevel(l).toFixed(1).replace('.', ',')} km/jam · ${BEEP_BALIKAN[l - 1] || '-'} balikan per level`;
  };
  const jadwalkan = () => {
    if (!ctx || selesai) return;
    while (tAwal + (S + 1) * jedaBalikan(L) < ctx.currentTime + 2) {
      S++; const t = tAwal + S * jedaBalikan(L); const maks = BEEP_BALIKAN[L - 1] || 20;
      if (S >= maks) {
        if (L >= BEEP_BALIKAN.length) { bip(t, 1500, 0.8); acara.push({ t, fn: () => { tampil(L, S, 'Level terakhir selesai'); } }); selesai = true; return; }
        [0, 0.17, 0.34].forEach((d) => bip(t + d, 1400, 0.12));
        const lv = L; acara.push({ t, fn: () => tampil(lv + 1, 0) });
        tAwal = t; L++; S = 0;
      } else { bip(t, 1000, 0.15); const lv = L, sv = S; acara.push({ t, fn: () => tampil(lv, sv) }); }
    }
  };
  const detak = () => { if (!ctx || jeda) return; jadwalkan(); while (acara.length && acara[0].t <= ctx.currentTime) acara.shift().fn(); };
  const berhenti = () => {
    clearInterval(timer); timer = null; jalan = false; jeda = false; acara = [];
    if (ctx) { try { ctx.close(); } catch (e) { /* abaikan */ } ctx = null; }
    if (kunci) { try { kunci.release(); } catch (e) { /* abaikan */ } kunci = null; }
    const b = $('#bpMulai'); if (b) { b.textContent = '▶ Putar'; b.className = 'hijau'; }
    const j = $('#bpJeda'); if (j) j.disabled = true;
  };
  const mulai = async () => {
    if (jalan) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { $('#bpInfo').textContent = 'Browser ini tidak mendukung audio.'; return; }
    ctx = new Ctx(); master = ctx.createGain(); master.gain.value = Number($('#bpVol').value); master.connect(ctx.destination);
    try { await ctx.resume(); } catch (e) { /* abaikan */ }
    try { if (navigator.wakeLock) kunci = await navigator.wakeLock.request('screen'); } catch (e) { kunci = null; }
    L = Math.max(1, Math.min(BEEP_BALIKAN.length, Number($('#bpAwal').value) || 1)); awalL = L; tL = 0; tB = 0; S = 0; selesai = false; acara = [];
    const t0 = ctx.currentTime + 0.4;
    [0, 1, 2].forEach((i) => { bip(t0 + i, 600, 0.25, 0.7); const n = 3 - i; acara.push({ t: t0 + i, fn: () => { $('#bpSkor').textContent = `Bersiap... ${n}`; } }); });
    tAwal = t0 + 3; acara.push({ t: tAwal, fn: () => tampil(L, 0) });
    bip(tAwal, 1400, 0.4);
    jalan = true; jeda = false; timer = setInterval(detak, 80); detak();
    $('#bpMulai').textContent = '■ Berhenti'; $('#bpMulai').className = 'bahaya'; $('#bpJeda').disabled = false; $('#bpJeda').textContent = 'Jeda';
  };
  $('#bpMulai').addEventListener('click', () => { if (jalan) { const l = $('#bpSkor').textContent; berhenti(); $('#bpSkor').textContent = `Dihentikan: ${l}`; } else mulai(); });
  $('#bpJeda').addEventListener('click', async () => {
    if (!jalan || !ctx) return;
    if (!jeda) { await ctx.suspend(); jeda = true; $('#bpJeda').textContent = 'Lanjut'; }
    else { await ctx.resume(); jeda = false; $('#bpJeda').textContent = 'Jeda'; }
  });
  $('#bpVol').addEventListener('input', () => { if (master) master.gain.value = Number($('#bpVol').value); });
  $('#bpCoba').addEventListener('click', () => {
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const c = new Ctx(); const g = c.createGain(); g.gain.value = Number($('#bpVol').value); g.connect(c.destination);
    const o = c.createOscillator(); o.frequency.value = 1000; o.connect(g); o.start(); o.stop(c.currentTime + 0.3); setTimeout(() => c.close(), 600); ucap('Level lima');
  });
  // Nilai yang sedang tampil, mis. "2.4". Setelah tiga beep (balikan 0) atlet yang berhenti berarti menyelesaikan level sebelumnya.
  berhenti.nilai = () => {
    if (!tL) return null;
    if (tB > 0) return `${tL}.${tB}`;
    if (tL <= awalL) return null;
    return `${tL - 1}.${BEEP_BALIKAN[tL - 2]}`;
  };
  return berhenti;
}

export const htmlPemutar = () => `<div class="card beep" id="beep" style="margin-bottom:.8rem">
  <b>Audio tes beep</b> <span class="muted">(putar langsung, tanpa timer)</span>
  <div id="bpSkor" style="font-size:1.6rem;font-weight:700;margin:.4rem 0">Level 1 · siap lari</div>
  <div id="bpInfo" class="muted" style="margin-bottom:.5rem">8,5 km/jam · 7 balikan per level</div>
  <div class="aksi" style="flex-wrap:wrap;gap:.5rem;align-items:center">
    <label>Mulai dari level <select id="bpAwal">${BEEP_BALIKAN.map((_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('')}</select></label>
    <button type="button" id="bpMulai" class="hijau">▶ Putar</button>
    <button type="button" id="bpJeda" class="alt" disabled>Jeda</button>
    <label>Volume <input type="range" id="bpVol" min="0.1" max="1" step="0.1" value="0.8"></label>
    <label><input type="checkbox" id="bpSuara" checked> Suara "Level ..."</label>
    <button type="button" id="bpCoba" class="alt">Coba suara</button>
  </div>
  <p class="muted" style="margin:.5rem 0 0">Satu beep = tiba di garis seberang (jarak 20 m). Tiga beep cepat = naik level. Saat atlet berhenti, tekan tombol <b>Catat</b> di baris atlet itu. Nilai level.balikan yang tampil di atas (misalnya <b>5.4</b>) terisi otomatis.</p></div>`;
