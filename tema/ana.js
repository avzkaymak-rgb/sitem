// Ana sayfa: günün içeriği, duruma göre arama ve yasal faiz hesabı.
// Günün kararı: her gün sıradaki gösterilir.
const KARARLAR = [
{s:"Nafaka artışı karar tarihinden mi, kesinleşme tarihinden mi başlar?",o:"Yargıtay, artışın başlangıcında davacının talebiyle bağlı kalınması gerektiğini belirterek hükmü bu yönden bozdu.",d:"2. Hukuk Dairesi",e:"2026/5699",k:"2026/7062",t:"23.06.2026",u:"ygt-2hd-2026-5699e-2026-7062k"},
{s:"Yatta çalışan işçiye Deniz İş Kanunu mu, İş Kanunu mu uygulanır?",o:"Geminin bayrağı ve çalışan gemiadamı sayısı belirlenir; uygulanacak kanun her çalışma dönemi için ayrı değerlendirilir.",d:"9. Hukuk Dairesi",e:"2026/1076",k:"2026/3232",t:"15.04.2026",u:"ygt-9hd-2026-1076e-2026-3232k"},
{s:"Fazla çalışmanın ücrete dahil olduğu yazan hüküm ne kadar geçerli?",o:"Bu tür hükümlere sınırlı değer verilir. Yerleşik uygulamaya göre geçerlilik yılda 270 saatle sınırlıdır.",d:"9. Hukuk Dairesi",e:"2025/7581",k:"2025/9065",t:"24.11.2025",u:"ygt-9hd-2025-7581e-2025-9065k"},
{s:"12 saatlik gece vardiyasında fazla mesai nasıl hesaplanır?",o:"Ara dinlenmesi düşüldükten sonra gece çalışmasının 7,5 saati aşan bölümü, haftalık süreye bakılmaksızın fazla çalışmadır.",d:"9. Hukuk Dairesi",e:"2017/26762",k:"2017/19556",t:"30.11.2017",u:"ygt-9hd-2017-26762e-2017-19556k"},
{s:"Yoksulluk nafakasına gelecek yıllar için hangi oranda artış uygulanır?",o:"Her yıl yarı oranında artış öngören hüküm, bir tarafı zenginleştirip diğerini fakirleştirebilecek nitelikte görüldü.",d:"2. Hukuk Dairesi",e:"2024/6004",k:"2025/2090",t:"27.02.2025",u:"ygt-2hd-2024-6004e-2025-2090k"},
{s:"Adli tatilde biten süre hangi günden itibaren bir hafta uzar?",o:"Bir haftalık ek süre, adli tatilin bittiği 31 Ağustos’u izleyen 1 Eylül’den itibaren başlar.",d:"2. Hukuk Dairesi",e:"2022/11190",k:"2023/2418",t:"17.05.2023",u:"ygt-2hd-2022-11190e-2023-2418k"},
{s:"Bordroda sembolik fazla mesai varsa işçi daha fazlasını ispatlayabilir mi?",o:"Tahakkuk göstermelikse, işçi tanıkla daha fazla çalıştığını kanıtladığında fark ücret hesaplanır.",d:"9. Hukuk Dairesi",e:"2017/5183",k:"2017/10623",t:"15.06.2017",u:"ygt-9hd-2017-5183e-2017-10623k"},
{s:"Uzun süre haber alınamaması gaiplik kararı için tek başına yeter mi?",o:"Yetmez. Kişinin ölümü hakkında kuvvetli olasılık bulunması da aranır.",d:"8. Hukuk Dairesi",e:"2018/9579",k:"2018/12418",t:"10.05.2018",u:"ygt-8hd-2018-9579e-2018-12418k"}];
const GUNUN_YAZISI = [
["Anlaşmalı boşanma nasıl yapılır?","Bir yıl şartı, protokolün yazılması, duruşma, kesinleşme ve anlaşmadan dönme. Örnek protokol yazının içinde.","anlasmali-bosanma","Aile hukuku"],
["Kira tespit davası ne zaman açılır?","Beş yıl kuralı, ihtar şartı, arabuluculuk ve kira uyarlama davasından farkı. Dilekçe örnekleri yazının içinde.","kira-tespit-davasi","Kira hukuku"],
["İşe iade davası hangi şartlarda açılır?","30 işçi ve 6 ay şartı, bir aylık süre, zorunlu arabuluculuk ve ispat. Süre hesaplayıcı yazının içinde.","ise-iade-davasi","İş hukuku"],
["Çekişmeli boşanmada süreç nasıl işler?","Kusur ve ispat, dava ve cevap dilekçesi, tedbir nafakası, tazminat ve istinaf. Örnek dilekçeler yazının içinde.","cekismeli-bosanma","Aile hukuku"],
["Nafaka ödenmezse ne olur?","İcra takibi ve haciz, tazyik hapsi, birikmiş nafaka ve on yıllık zamanaşımı.","nafakanin-odenmemesi","Aile hukuku"],
["Kiracı sözleşme bitmeden çıkarsa ne öder?","Makul süre, tazminat, depozitonun iadesi ve yeni kiracı önerilmesi.","kiracinin-erken-cikmasi","Kira hukuku"],
["Kıdem tazminatını kimler alabilir?","Alma şartları, giydirilmiş ücret, tavan, faiz ve zamanaşımı. Hesaplama aracı yazının içinde.","kidem-tazminati","İş hukuku"]];
const GUNUN_MADDESI = [
["Sözleşmeyle kararlaştırılan kira artışı, önceki kira yılındaki on iki aylık ortalama TÜFE değişimini geçemez.","Türk Borçlar Kanunu m.344","6098-turk-borclar-kanunu"],
["Adli tatil her yıl 20 Temmuz’da başlar, 31 Ağustos’ta sona erer.","Hukuk Muhakemeleri Kanunu m.102","6100-hukuk-muhakemeleri-kanunu"],
["Miras üç ay içinde reddolunabilir.","Türk Medeni Kanunu m.606","4721-turk-medeni-kanunu"],
["Anlaşmalı boşanma için evlilik en az bir yıl sürmüş olmalıdır.","Türk Medeni Kanunu m.166","4721-turk-medeni-kanunu"],
["İşe iade isteyen işçi bir ay içinde arabulucuya başvurmalıdır.","İş Kanunu m.20","4857-is-kanunu"]];
// Durumlar: ziyaretçinin kendi sözü -> önce bilinmesi gereken, makale, kanun, karar, hesap.
// k: hepsi geçmesi gereken kelime kökleri; birden çok yazım için ayrı diziler. r: [tür, başlık, ek, adres]
const DURUMLAR = [
{k:[["kiraci","cikm"],["kiraci","tahliye"],["kiraci","cikar"],["tahliye","taahhu"]],o:"Yazılı tahliye taahhüdü varsa, taahhüt edilen tarihten itibaren bir ay içinde icraya başvurulur veya dava açılır.",m:["Türk Borçlar Kanunu m.352","6098-turk-borclar-kanunu/madde-352"],r:[["Makale","Kiracı tahliyesi","Kira hukuku","/kiraci-tahliyesi/"],["Karar","Kira sözleşmesi yenilenirken aynı gün verilen tahliye taahhüdü geçerli midir?","6. HD 2015/5363","/kararlar/ygt-6hd-2015-5363e-2016-1143k/"],["Hesaplama","Bir aylık süre ve tahliye takvimi","","/tahliye-taahhutnamesi/#tool-taahhut"]]},
{k:[["fazla","mesai"],["fazla","calism"],["mesai","oden"]],o:"Fazla mesai alacağı da ücret alacağıdır ve beş yıllık zamanaşımına tabidir.",m:["İş Kanunu m.32","4857-is-kanunu/madde-32"],r:[["Makale","Fazla mesai ücreti","İş hukuku","/fazla-mesai-ucreti/"],["Karar","Bordroda sembolik fazla mesai varsa işçi daha fazlasını tanıkla ispatlayabilir mi?","9. HD 2017/5183","/kararlar/ygt-9hd-2017-5183e-2017-10623k/"],["Hesaplama","Fazla çalışma ücreti","","/hesaplama/#fazla"]]},
{k:[["isten","cikar"],["isten","atil"],["ise","iade"]],o:"İşe iade isteyen işçi, fesih bildiriminin tebliğinden itibaren bir ay içinde arabulucuya başvurmak zorundadır.",m:["İş Kanunu m.20","4857-is-kanunu/madde-20"],r:[["Makale","İşe iade davası","İş hukuku","/ise-iade-davasi/"],["Rehber","İşten çıktım veya çıkarıldım","","/rehber/isten-cikarildim/"],["Karar","Fesihten kısa süre sonra başka işe giren işçinin boşta geçen süre ücreti azaltılabilir mi?","9. HD 2015/7518","/kararlar/ygt-9hd-2015-7518e-2015-14659k/"],["Hesaplama","Kıdem tazminatı","","/hesaplama/#kidem"]]},
{k:[["nafaka","odenm"],["nafaka","odem"],["nafaka","alam"]],o:"Nafaka borcunu ödemeyen kişi hakkında, alacaklının şikayeti üzerine üç aya kadar tazyik hapsine karar verilir.",m:["İcra ve İflas Kanunu m.344","2004-icra-ve-iflas-kanunu/madde-344"],r:[["Makale","Nafaka ödenmezse ne olur?","Aile hukuku","/nafakanin-odenmemesi/"],["Karar","Nafaka şikayetinde şikayetçi mazeretsiz duruşmaya gelmezse ne olur?","19. CD 2016/9690","/kararlar/ygt-19cd-2016-9690e-2017-2605k/"],["Hesaplama","Tazyik hapsi için şikayet süresi","","/tazyik-hapsi/#tool-sikayet"]]},
{k:[["anlas","bosan"]],o:"Anlaşmalı boşanma için evliliğin en az bir yıl sürmüş olması gerekir.",m:["Türk Medeni Kanunu m.166","4721-turk-medeni-kanunu/madde-166"],r:[["Makale","Anlaşmalı boşanma davası","Aile hukuku","/anlasmali-bosanma/"],["Makale","Boşanma protokolü örneği","Aile hukuku","/bosanma-protokolu-ornegi/"],["Karar","Anlaşmalı boşanmada “eşya talebim yoktur” diyen eş mal rejiminin tasfiyesini isteyebilir mi?","8. HD 2015/22210","/kararlar/ygt-8hd-2015-22210e-2017-17561k/"],["Hesaplama","Anlaşmalı boşanmaya uygun muyum?","","/anlasmali-bosanma/#tool-uygunluk"]]},
{k:[["zam","kira"],["zam","sahib"],["kira","artis"]],o:"Sözleşmeyle kararlaştırılan kira artışı, önceki kira yılındaki on iki aylık ortalama TÜFE değişimini geçemez.",m:["Türk Borçlar Kanunu m.344","6098-turk-borclar-kanunu/madde-344"],r:[["Makale","Ev sahibi ne kadar zam yapabilir?","Kira hukuku","/ev-sahibi-ne-kadar-zam-yapabilir/"],["Karar","Yıllık artış şartı olan 10 yıllık sözleşmede süre bitmeden kira tespiti davası açılabilir mi?","6. HD 2014/13828","/kararlar/ygt-6hd-2014-13828e-2015-2161k/"],["Hesaplama","Kira artışı","","/hesaplama/#kira"]]},
{k:[["maas","odenm"],["maas","alam"],["maas","yatm"],["ucret","odenm"]],o:"Ücreti, ödeme gününden itibaren yirmi gün içinde mücbir bir neden olmadan ödenmeyen işçi çalışmaktan kaçınabilir.",m:["İş Kanunu m.34","4857-is-kanunu/madde-34"],r:[["Makale","Ödenmeyen maaş ve ücret alacağı","İş hukuku","/odenmeyen-maas-ucret-alacagi/"],["Karar","Ücreti ödenmeyen işçinin iş görmeme hakkı ne zaman sona erer?","22. HD 2016/10711","/kararlar/ygt-22hd-2016-10711e-2016-13024k/"],["Hesaplama","Ödenmeyen maaş","","/odenmeyen-maas-ucret-alacagi/#tool-odenmeyen-ucret"]]},
{k:[["miras","borc"],["miras","red"]],o:"Miras üç ay içinde reddolunabilir.",m:["Türk Medeni Kanunu m.606","4721-turk-medeni-kanunu/madde-606"],r:[["Karar","Mirası red süresinin son günü pazara denk gelirse süre ne zaman biter?","14. HD 2015/5916","/kararlar/ygt-14hd-2015-5916e-2016-132k/"],["Hesaplama","Süre hesabı","","/hesaplama/#sure"]]}
];

const $ = id => document.getElementById(id);
const bugun = new Date(), gunNo = Math.floor(Date.UTC(bugun.getFullYear(), bugun.getMonth(), bugun.getDate()) / 864e5);
const gunun = l => l[gunNo % l.length];
const sade = s => s.toLocaleLowerCase("tr").replace(/[ıçğöşüâîû]/g, h => "icgosuaiu"["ıçğöşüâîû".indexOf(h)]).replace(/[^a-z0-9]+/g, " ").trim();

// Günün içeriği
const Y = gunun(GUNUN_YAZISI), K = gunun(KARARLAR), M = gunun(GUNUN_MADDESI);
$("tarih").textContent = bugun.toLocaleDateString("tr", {day: "numeric", month: "long", year: "numeric"});
$("yb").textContent = Y[0]; $("yo").textContent = Y[1]; $("yu").href = `/${Y[2]}/`;
$("ks").textContent = K.s; $("kk").textContent = `Yargıtay ${K.d}, E. ${K.e}, K. ${K.k}`; $("ku").href = `/kararlar/${K.u}/`;
$("ms").textContent = M[0]; $("mk").textContent = M[1]; $("mu").href = `/mevzuat/${M[2]}/madde-${M[1].split("m.")[1]}/`;

// Arama: önce duruma bakar, sonra bütün makale, karar, kanun ve araç başlıklarında arar.
const kutu = $("q"), sonuc = $("sonuclar"), ornek = $("ornekler");
const DOLGU = new Set("ve ile bir mi ne nasil icin de da ki nedir hangi beni benim bana istiyor istiyorum istiyoruz".split(" "));
let dizin = null, secili = -1;
const yukle = () => dizin ??= fetch("/arama/oneri.json").then(r => r.json()).then(l => dizin = l.map(([t, b, u, e]) => ({t, b, u, e, a: " " + sade(b + " " + e)}))).catch(() => dizin = []);
const satir = ([tur, b, ek, u]) => { const a = document.createElement("a"); a.className = "s"; a.href = u; for (const [e, m] of [["i", tur], ["b", b], ["span", ek]]) { const x = document.createElement(e); x.textContent = m; a.append(x); } return a; };
async function ciz() {
  const yazi = kutu.value.trim(), kel = sade(yazi).split(" ").filter(k => k && !DOLGU.has(k));
  secili = -1; ornek.hidden = !!kel.length; sonuc.hidden = !kel.length;
  if (!kel.length) return;
  const durum = DURUMLAR.find(d => d.k.some(kok => kok.every(x => kel.some(w => w.startsWith(x))))), par = [];
  if (durum) {
    const d = document.createElement("div"), k = document.createElement("small"), p = document.createElement("p"), m = document.createElement("small"), a = document.createElement("a");
    d.className = "once"; k.textContent = "Önce bunu bilin"; p.textContent = durum.o; a.textContent = durum.m[0]; a.href = `/mevzuat/${durum.m[1]}/`; m.append(a); d.append(k, p, m); par.push(d, ...durum.r.map(satir));
  } else {
    await yukle(); if (kutu.value.trim() !== yazi) return;
    const kok = kel.map(k => " " + (k.length > 5 ? k.slice(0, Math.max(5, k.length - 3)) : k));
    const uygun = dizin.filter(x => kok.every(k => x.a.includes(k))).sort((x, y) => y.a.startsWith(kok[0]) - x.a.startsWith(kok[0]) || x.a.length - y.a.length);
    for (const [t, n] of [["Makale", 3], ["Hesaplama", 1], ["Kanun", 1], ["Karar", 2]]) par.push(...uygun.filter(x => x.t === t).slice(0, n).map(x => satir([x.t, x.b, x.e, x.u])));
  }
  const t = document.createElement("a"); t.className = "tum"; t.href = "/arama/?q=" + encodeURIComponent(yazi); t.textContent = `“${yazi}” için bütün sonuçlar`;
  sonuc.replaceChildren(...par, t);
}
kutu.addEventListener("focus", yukle, {once: true});
kutu.addEventListener("input", ciz);
kutu.addEventListener("keydown", e => {
  const s = [...sonuc.querySelectorAll(".s,.tum")];
  if (e.key === "Escape") { kutu.value = ""; return ciz(); }
  if (sonuc.hidden || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
  e.preventDefault(); secili = (secili + (e.key === "ArrowDown" ? 1 : -1) + s.length) % s.length; s.forEach((a, i) => a.classList.toggle("on", i === secili));
});
$("ara").addEventListener("submit", e => { const a = sonuc.querySelector(".on"); if (a) { e.preventDefault(); a.click(); } });
ornek.addEventListener("click", e => { if (e.target.tagName === "BUTTON" ) { kutu.value = e.target.textContent; kutu.focus(); ciz(); } });
if (kutu.value) ciz();

// Yasal faiz oranları: oran değişirse yalnızca bu listeye yeni satır eklenir.
const ORANLAR = [["2024-06-01", 24], ["2026-07-31", 31]];
const gun = s => Date.parse(s + "T00:00:00Z") / 864e5;
const tl = n => n.toLocaleString("tr", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const kisa = g => new Date(g * 864e5).toLocaleDateString("tr", {timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric"});
const hesapla = () => {
  const t = parseFloat($("tutar").value.replace(/\./g, "").replace(",", ".")), b = $("bas").value ? gun($("bas").value) : NaN;
  if (!(t > 0) || !(b >= gun(ORANLAR[0][0])) || b >= gunNo) { $("sonuc").innerHTML = `<p class="not">Tutarı ve 01.06.2024 ile bugün arasında bir başlangıç tarihi girin. Daha eski tarihler ayrıntılı hesapta.</p>`; return; }
  const d = ORANLAR.map(([s, o], i) => { const x = Math.max(b, gun(s)), y = Math.min(gunNo, ORANLAR[i + 1] ? gun(ORANLAR[i + 1][0]) : Infinity); return {x, y, n: y - x, o, f: t * o / 100 * (y - x) / 365}; }).filter(p => p.n > 0);
  $("sonuc").innerHTML = d.map(p => `<div class="don"><span>${kisa(p.x)} – ${kisa(p.y - 1)}, ${p.n} gün, %${p.o}</span><span>${tl(p.f)}</span></div>`).join("") + `<div class="top"><span>Toplam faiz</span><b>${tl(d.reduce((a, p) => a + p.f, 0))} TL</b></div>`;
};
const yerel = new Date(gunNo * 864e5).toISOString().slice(0, 10); $("bas").max = yerel;
$("tutar").addEventListener("input", hesapla); $("bas").addEventListener("input", hesapla);
$("tutar").addEventListener("blur", e => { const t = parseFloat(e.target.value.replace(/\./g, "").replace(",", ".")); if (t > 0) e.target.value = t.toLocaleString("tr"); });
hesapla();
