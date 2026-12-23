/* Belge modelinden pdfmake belge tanımı üretir ve PDF'e çevirir. Metin seçilebilir kalır (resim değil).
   Times New Roman yerine Tinos, Arial yerine Arimo, Calibri yerine Carlito kullanılır; üçü de satır ve harf
   genişliği bakımından özgün yazı tipleriyle uyumludur (metrik uyumlu). */
(function (kok) {
  'use strict';
  const M = (typeof module !== 'undefined' && module.exports) ? require('./model.js') : kok.BelgeModel;

  const AILE = ['Tinos', 'Arimo', 'Carlito'];
  const STIL = ['Regular', 'Bold', 'Italic', 'BoldItalic'];
  let fontYuklendi = null;

  function fontlariYukle(taban) {
    if (fontYuklendi) return fontYuklendi;
    fontYuklendi = (async () => {
      const vfs = {};
      const isler = [];
      for (const a of AILE) for (const s of STIL) {
        const ad = a + '-' + s + '.ttf';
        isler.push(fetch(taban + ad).then(r => { if (!r.ok) throw new Error('Yazı tipi yüklenemedi: ' + ad); return r.arrayBuffer(); }).then(b => { vfs[ad] = base64(b); }));
      }
      await Promise.all(isler);
      const fonts = {};
      for (const a of AILE) fonts[a] = { normal: a + '-Regular.ttf', bold: a + '-Bold.ttf', italics: a + '-Italic.ttf', bolditalics: a + '-BoldItalic.ttf' };
      return { vfs, fonts };
    })();
    fontYuklendi.catch(() => { fontYuklendi = null; });
    return fontYuklendi;
  }

  function base64(buf) {
    const b = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function metinGenisligi(metin, boyut, kalin) {
    // Yaklaşık genişlik; yalnızca sekme durağı seçmek için kullanılır
    let g = 0;
    for (const ch of metin) {
      if (/[A-ZÇĞİÖŞÜ]/.test(ch)) g += 0.68;
      else if (/[il.,:;'|!ıI]/.test(ch)) g += 0.28;
      else if (ch === ' ') g += 0.25;
      else if (/[mwMW]/.test(ch)) g += 0.78;
      else g += 0.48;
    }
    return g * (boyut || 12) * (kalin ? 1.06 : 1);
  }

  function kosu(x) {
    const o = { text: x.metin, font: M.pdfFont(x.font), fontSize: x.boyut || 12 };
    if (x.kalin) o.bold = true;
    if (x.italik) o.italics = true;
    if (x.alti) o.decoration = 'underline';
    if (x.renk) o.color = x.renk;
    if (x.zemin) o.background = x.zemin;
    return o;
  }

  const HIZA = { sol: 'left', orta: 'center', sag: 'right', iki: 'justify' };

  function paragraf(p, genislik) {
    const temel = p.parcalar.find(x => x.tur === 'metin') || { font: p.varsayilanFont, boyut: p.varsayilanBoyut || 12 };
    const temelBoyut = temel.boyut || 12;
    const parcalar = p.parcalar.map(x => x.tur === 'alan' ? Object.assign({}, x, { tur: 'metin', metin: x.alan === 'SAYFA' ? '{{SAYFA}}' : '{{TOPLAM}}' }) : x);
    if (p.liste) parcalar.unshift({ tur: 'metin', metin: p.liste.etiket, font: temel.font, boyut: temelBoyut }, { tur: 'sekme' });
    const resimler = parcalar.filter(x => x.tur === 'resim');
    const metinler = parcalar.filter(x => x.tur !== 'resim');

    // İlk satırın ve sonraki satırların sol başlangıcı
    let ilkX, digerX;
    if (p.asili) { ilkX = p.solGir; digerX = p.solGir + p.asili; }
    else { ilkX = p.solGir + (p.ilkSatir || 0); digerX = p.solGir; }
    ilkX = Math.max(0, ilkX); digerX = Math.max(0, digerX);
    const margin = [digerX, p.once || 0, Math.max(0, p.sagGir), p.sonra || 0];
    const lineHeight = p.satir && p.satir > 0 ? p.satir : 1;
    const out = [];
    for (const r of resimler) {
      out.push({ image: 'data:' + r.mime + ';base64,' + r.veri, width: r.gen, height: r.yuk, alignment: HIZA[p.hiza] === 'justify' ? 'left' : HIZA[p.hiza], margin: [margin[0], 0, margin[2], 0] });
    }
    const sekmeVar = metinler.some(x => x.tur === 'sekme');
    const bosMu = !metinler.some(x => x.tur === 'metin' && x.metin);

    if (!sekmeVar) {
      const text = metinler.map(x => x.tur === 'metin' ? kosu(x) : x.tur === 'satirSonu' ? { text: '\n', fontSize: temelBoyut } : null).filter(Boolean);
      if (bosMu && resimler.length) { out[out.length - 1].margin = [ilkX, margin[1], margin[2], margin[3]]; return out; }
      const o = { text: bosMu ? [{ text: ' ', fontSize: temelBoyut, font: M.pdfFont(temel.font) }] : text, alignment: HIZA[p.hiza] || 'left', lineHeight, margin };
      if (ilkX !== digerX) o.leadingIndent = ilkX - digerX;
      out.push(o);
      return out;
    }

    // Sekmeli paragraf: sekmelerle bölünen parçalar sütunlara yerleşir. Son sütun kalan genişliği alır,
    // böylece "DAVACI<sekme>: ..." gibi satırlarda alt satırlar değer sütununun hizasından devam eder.
    const bolumler = [[]];
    for (const x of metinler) { if (x.tur === 'sekme') bolumler.push([]); else bolumler[bolumler.length - 1].push(x); }
    const duraklar = p.sekmeler.filter(t => t.konum > 0).map(t => ({ konum: t.konum, hiza: t.hiza }));
    const durakEkle = k => { if (!duraklar.some(t => Math.abs(t.konum - k) < 1)) duraklar.push({ konum: k, hiza: 'sol' }); };
    if (p.asili) durakEkle(p.solGir + p.asili);
    if (ilkX < digerX) durakEkle(digerX);
    duraklar.sort((x, y) => x.konum - y.konum);
    const toplam = genislik - Math.max(0, p.sagGir);
    const basKonum = ilkX;
    // Her bölümün başlangıç noktası: sola hizalı durakta durağın kendisi, sağa hizalıda metnin durakta bitmesi için durak eksi metin genişliği
    const yer = [];
    let oncekiSon = ilkX;
    bolumler.forEach((bol, i) => {
      const g = bol.reduce((t, x) => t + (x.tur === 'metin' ? metinGenisligi(x.metin, x.boyut || temelBoyut, x.kalin) : 0), 0);
      if (i === 0) { yer.push({ bas: ilkX, g, hiza: 'sol' }); oncekiSon = ilkX + g; return; }
      let d = duraklar.find(t => t.konum > oncekiSon + 0.5);
      if (!d) d = { konum: (Math.floor(oncekiSon / 36) + 1) * 36, hiza: 'sol' }; // varsayılan sekme aralığı 0,5 inç
      const dk = Math.min(d.konum, toplam);
      let bas;
      // Metin durağa sığmıyorsa sağa/ortaya hizalı durak sola hizalı gibi davranır
      if ((d.hiza === 'sag' || d.hiza === 'ondalik') && dk - g - 3 < oncekiSon) d = { konum: oncekiSon, hiza: 'sol' };
      else if (d.hiza === 'orta' && dk - g / 2 - 2 < oncekiSon) d = { konum: oncekiSon, hiza: 'sol' };
      if (d.hiza === 'sol' && d.konum === oncekiSon) { yer.push({ bas: oncekiSon, g, hiza: 'sol', durak: oncekiSon }); oncekiSon += g; return; }
      if (d.hiza === 'sag' || d.hiza === 'ondalik') bas = Math.max(oncekiSon, dk - g - 3);
      else if (d.hiza === 'orta') bas = Math.max(oncekiSon, dk - g / 2 - 2);
      else bas = Math.min(dk, toplam - 20);
      yer.push({ bas, g, hiza: d.hiza, durak: dk });
      oncekiSon = d.hiza === 'sag' || d.hiza === 'ondalik' ? dk : bas + g;
    });
    const sutunlar = bolumler.map((bol, i) => {
      const text = bol.map(x => x.tur === 'metin' ? kosu(x) : { text: '\n', fontSize: temelBoyut });
      const y = yer[i];
      const sonMu = i === bolumler.length - 1;
      const sutun = { text: text.length ? text : ' ' };
      if (y.hiza === 'sag' || y.hiza === 'ondalik') sutun.alignment = 'right';
      else if (y.hiza === 'orta') sutun.alignment = 'center';
      else if (sonMu) sutun.alignment = HIZA[p.hiza] || 'left';
      if (sonMu) sutun.width = (y.hiza === 'sag' || y.hiza === 'ondalik' || y.hiza === 'orta') ? Math.max(1, (y.hiza === 'orta' ? y.g + 4 : y.durak - y.bas)) : '*';
      else sutun.width = Math.max(1, yer[i + 1].bas - y.bas);
      return sutun;
    });
    const o = { columns: sutunlar, columnGap: 0, lineHeight, margin: [basKonum, margin[1], margin[2], margin[3]] };
    out.push(o);
    return out;
  }

  function tablo(t, genislik) {
    const n = t.sutunlar.length;
    const top = t.sutunlar.reduce((a, b) => a + b, 0);
    const olcek = top > genislik ? genislik / top : 1;
    const widths = t.sutunlar.map(w => Math.max(8, w * olcek - 10.8));
    // pdfmake gövdesi: her satırda tam n hücre; birleşen hücreler için boş yer tutucu
    const dolu = t.satirlar.map(() => new Array(n).fill(false));
    const body = t.satirlar.map(() => new Array(n).fill(null));
    t.satirlar.forEach((s, ri) => {
      let c = 0;
      for (const h of s.hucreler) {
        if (h.birlesik) continue;
        while (c < n && dolu[ri][c]) c++;
        if (c >= n) break;
        const yay = Math.min(h.yay || 1, n - c), dy = Math.min(h.dikeyYay || 1, t.satirlar.length - ri);
        const hucreGen = widths.slice(c, c + yay).reduce((a, b) => a + b, 0) + (yay - 1) * 10.8;
        const kn = h.kenar || { u: true, s: true, a: true, l: true };
        const hucre = { stack: bloklar(h.bloklar, hucreGen), border: [kn.l, kn.u, kn.s, kn.a] };
        const rk = h.kenarRenk || '#000000';
        hucre.borderColor = [rk, rk, rk, rk];
        if (h.dolgu) hucre.fillColor = h.dolgu;
        if (yay > 1) hucre.colSpan = yay;
        if (dy > 1) hucre.rowSpan = dy;
        body[ri][c] = hucre;
        for (let i = 0; i < dy; i++) for (let j = 0; j < yay; j++) { if (i || j) { dolu[ri + i][c + j] = true; body[ri + i][c + j] = {}; } }
        dolu[ri][c] = true;
        c += yay;
      }
    });
    for (const r of body) for (let i = 0; i < n; i++) if (!r[i]) r[i] = { text: '', border: [false, false, false, false] };
    return {
      table: { widths, body, dontBreakRows: false },
      layout: {
        hLineWidth: () => 0.5, vLineWidth: () => 0.5,
        paddingLeft: () => 5.4, paddingRight: () => 5.4, paddingTop: () => 1, paddingBottom: () => 1
      },
      margin: [0, 2, 0, 2]
    };
  }

  function bloklar(liste, genislik) {
    const out = [];
    let sayfaSonu = false;
    for (const b of liste) {
      if (b.tur === 'sayfaSonu') { sayfaSonu = true; continue; }
      const parca = b.tur === 'p' ? paragraf(b, genislik) : b.tur === 'tablo' ? [tablo(b, genislik)] : [];
      if (sayfaSonu && parca.length) { parca[0].pageBreak = 'before'; sayfaSonu = false; }
      out.push(...parca);
    }
    return out;
  }

  function kopya(bloklar, sayfa, toplam) {
    return JSON.parse(JSON.stringify(bloklar).replace(/\{\{SAYFA\}\}/g, String(sayfa)).replace(/\{\{TOPLAM\}\}/g, String(toplam)));
  }

  function tanim(belge, baslik) {
    const s = belge.sayfa;
    const genislik = s.gen - s.sol - s.sag;
    const ust = bloklar(belge.ustBilgi, genislik);
    const alt = bloklar(belge.altBilgi.filter(b => !(b.tur === 'p' && !b.parcalar.length && !b.liste)), genislik);
    const def = {
      pageSize: { width: s.gen, height: s.yuk },
      pageMargins: [s.sol, s.ust, s.sag, s.alt],
      info: { title: baslik || 'Belge', producer: 'Belge araçları (tarayıcıda)', creator: 'Belge araçları (tarayıcıda)' },
      defaultStyle: { font: 'Tinos', fontSize: 12 },
      content: bloklar(belge.govde, genislik)
    };
    if (ust.length) {
      def.header = (sayfa, toplam) => sayfa >= (belge.ustBilgiBaslangic || 1) ? { stack: kopya(ust, sayfa, toplam), margin: [s.sol, s.ustBilgiPay || 20, s.sag, 0] } : null;
    }
    if (alt.length || belge.sayfaNo) {
      def.footer = (sayfa, toplam) => {
        const st = kopya(alt, sayfa, toplam);
        if (belge.sayfaNo) {
          const sn = belge.sayfaNo;
          st.push({ text: (sn.onEk || '') + sayfa + ' ' + (sn.ayrac || '/') + ' ' + toplam, alignment: 'center', font: M.pdfFont(sn.font), fontSize: sn.boyut || 11, bold: !!sn.kalin, italics: !!sn.italik, color: sn.renk || '#000000' });
        }
        return { stack: st, margin: [s.sol, Math.max(4, s.alt - (s.altBilgiPay || 20) - 14), s.sag, 0] };
      };
    }
    return def;
  }

  async function yaz(belge, baslik, fontTaban) {
    const { vfs, fonts } = await fontlariYukle(fontTaban || 'fonts/');
    const def = tanim(belge, baslik);
    return new Promise((coz, reddet) => {
      try {
        kok.pdfMake.createPdf(def, null, fonts, vfs).getBuffer(b => coz(new Uint8Array(b)));
      } catch (e) { reddet(e); }
    });
  }

  const PdfYaz = { tanim, yaz, fontlariYukle };
  if (typeof module !== 'undefined' && module.exports) module.exports = PdfYaz;
  kok.PdfYaz = PdfYaz;
})(typeof window !== 'undefined' ? window : globalThis);
