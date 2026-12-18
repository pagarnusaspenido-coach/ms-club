import * as N from '../js/norms.js';
import * as E from '../js/engine.js';
let ok=0,bad=0; const eq=(a,b,m)=>{ if(JSON.stringify(a)===JSON.stringify(b)) ok++; else {bad++; console.log('FAIL',m,JSON.stringify(a),'!=',JSON.stringify(b));}};
const tes=N.tesLengkapDefault(); const usia=N.USIA_DEFAULT;
const t=(id)=>tes.find(x=>x.id===id);
// poin tinggi
const cut=[10,20,30,40];
eq([9,10,19.9,20,30,39,40,99].map(v=>N.poinTes(v,{arah:'tinggi'},cut)),[1,2,2,3,4,4,5,5],'tinggi');
const c2=[3.4,3.7,4.0,4.4];
eq([3.0,3.4,3.5,3.7,4.0,4.4,4.5].map(v=>N.poinTes(v,{arah:'rendah'},c2)),[5,5,4,4,3,2,1],'rendah');
eq(N.poinTes('',t('push_up'),cut),null,'kosong'); eq(N.poinTes(5,t('push_up'),null),null,'tanpa norma');
eq(N.hitungUmur('2010-06-15','2024-06-14'),13,'umur-1'); eq(N.hitungUmur('2010-06-15','2024-06-15'),14,'umur');
eq(N.cariUsia(14,usia).id,'pra_remaja','usia'); eq(N.cariUsia(3,usia),null,'usia luar');
eq([4.5,3.5,2.5,1.5,1,0,null].map(N.hurufDari),['A','B','C','D','E','-','-'],'huruf');
// profil
const ang={tglLahir:'2008-01-01',jk:'L'}; // 18 tahun di 2026
const mk=(tgl,v,sisi)=>({id:tgl,tanggal:tgl,nilai:v,sisi:sisi||{}});
const h=[
 mk('2026-01-01',{push_up:99,sit_up:99,plank:300,wall_squat:300,vo2max:20,sprint_20m:2.5,illinois:12,sit_reach:40,split:1,td:99,ts:99,tt:99}),
];
let p=N.hitungProfil(ang,h,tes,usia);
console.log('maks?',p.akhir,p.huruf,p.kelompok);
eq(p.huruf,'A','semua maks -> A');
// campuran: lemah di kelincahan
const h2=[mk('2026-02-01',{push_up:30,sit_up:35,plank:60,wall_squat:45,vo2max:7,sprint_20m:4.0,illinois:40,sit_reach:30,split:5,td:30,ts:30,tt:30},{td:{kiri:20,kanan:10}}),
          mk('2026-01-01',{push_up:30,sit_up:35,plank:60,wall_squat:45,vo2max:7,sprint_20m:4.0,illinois:40,sit_reach:5,split:35,td:30,ts:30,tt:30})];
p=N.hitungProfil(ang,h2,tes,usia);
console.log(p.kelompok,p.akhir,p.huruf);
const s=E.saranAtlet(p,false,N.BANK_DEFAULT,null,tes);
console.log(s.ringkasan.map(r=>r.teks).join('\n')); console.log(s.latihan.map(l=>l.kelompok+': '+l.nama)); 
eq(s.ringkasan[0].teks.startsWith('Prioritas latihan: kecepatan'),true,'prioritas kecepatan');
eq(s.ringkasan.some(r=>r.jenis==='sisi'&&/kiri|kanan/.test(r.teks)),true,'sisi');
eq(s.ringkasan.some(r=>r.jenis==='naik'),true,'naik kelenturan');
eq(s.latihan.length,3,'3 latihan');
// usia dini
const kid={tglLahir:'2018-03-01',jk:'P'};
const pk=N.hitungProfil(kid,[mk('2026-02-01',{push_up:4,sit_up:6,sprint_20m:5.5,sit_reach:2})],tes,usia);
const sk=E.saranAtlet(pk,true,N.BANK_DEFAULT,null,tes);
console.log(pk.umur,pk.kelompok,sk.latihan.map(l=>l.nama));
eq(sk.latihan.every(l=>l.untukUsiaDini),true,'game untuk usia dini');
// kontingen
const sc=E.saranKontingen([p,pk],N.BANK_DEFAULT);
console.log(sc.ringkasan.map(r=>r.teks),sc.latihan.map(l=>l.nama));
eq(E.saranKontingen([],N.BANK_DEFAULT).latihan.length,0,'kontingen kosong');
eq(E.saranAtlet(N.hitungProfil(ang,[],tes,usia),false,N.BANK_DEFAULT,null,tes).latihan.length,0,'atlet kosong');

// --- aturan sama dengan PHP: rata-ratakan nilai mentah dulu, baru jadi poin ---
{
  const a2={tglLahir:'2008-01-01',jk:'L'};
  // push_up: 15 dan 35 -> rata-rata 25 (norma contoh dewasa L: 10,20,30,40 dikali 1.05) -> poin 3 ; kalau poin dirata-rata: (2+4)/2=3 juga, jadi pakai nilai yang bedakan
  const hh=[mk('2026-03-01',{plank:20}),mk('2026-02-01',{plank:100})];
  const pp=N.hitungProfil(a2,hh,tes,usia);
  eq(pp.rataNilai.plank,60,'rata-rata nilai mentah');
  eq(pp.poinTes.plank,N.poinTes(60,t('plank'),t('plank').norma['dewasa_L']),'poin dari rata-rata');
  eq(Object.keys(pp.kategoriTes).includes('plank'),true,'kategori tes');
  // nilai akhir = rata-rata poin semua tes (bukan rata-rata kelompok)
  const sem=Object.values(pp.poinTes); eq(pp.akhir,sem.reduce((x,y)=>x+y,0)/sem.length,'akhir = rata-rata poin tes');
  // maksimal 6 sesi
  const banyak=Array.from({length:9},(_,i)=>mk('2026-0'+(i+1)+'-01',{plank:10+i}));
  eq(N.hitungProfil(a2,banyak,tes,usia).jumlahSesi,6,'maks 6 sesi');
  // satu tes boleh masuk beberapa kelompok (kaitkan push_up ke kekuatan dan daya tahan)
  const pu=N.hitungProfil(a2,[mk('2026-03-01',{push_up:99})],tes,usia);
  eq(pu.kelompok.kekuatan!=null && pu.kelompok.dayatahan!=null,true,'tes masuk dua kelompok');
  // tendangan masuk tiga kelompok
  const tk=N.hitungProfil(a2,[mk('2026-03-01',{td:99})],tes,usia);
  eq(['dayaledak','kecepatan','kelincahan'].every(k=>tk.kelompok[k]!=null),true,'tendangan di tiga kelompok');
}
console.log('ok',ok,'bad',bad); process.exit(bad?1:0);
