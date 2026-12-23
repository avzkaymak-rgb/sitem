/* UYAP UDF okuma ve yazma.
   UDF bir ZIP arşividir; belge content.xml içindedir. Tüm metin tek bir CDATA havuzunda durur, <elements> altındaki
   paragraf ve parçalar bu havuza startOffset/length ile başvurur. Biçim, kamuya açık belgelerden ve gerçek bir UDF
   örneğinden çıkarılmıştır; resmî bir şartname yayımlanmamıştır. */
(function (kok) {
  'use strict';
  const M = (typeof module !== 'undefined' && module.exports) ? require('./model.js') : kok.BelgeModel;

  const HIZA = { 0: 'sol', 1: 'orta', 2: 'sag', 3: 'iki' };
  const HIZA_TERS = { sol: 0, orta: 1, sag: 2, iki: 3 };
  const NUMARA = {
    NUMBER_TYPE_NUMBER_DOT: ['sayi', '.'], NUMBER_TYPE_NUMBER_PARENTHESIS: ['sayi', ')'],
    NUMBER_TYPE_CHAR_SMALL_DOT: ['kucukHarf', '.'], NUMBER_TYPE_CHAR_SMALL_PARENTHESIS: ['kucukHarf', ')'],
    NUMBER_TYPE_CHAR_BIG_DOT: ['buyukHarf', '.'], NUMBER_TYPE_CHAR_BIG_PARENTHESIS: ['buyukHarf', ')'],
    NUMBER_TYPE_ROMAN_SMALL_DOT: ['kucukRomen', '.'], NUMBER_TYPE_ROMAN_SMALL_PARENTHESIS: ['kucukRomen', ')'],
    NUMBER_TYPE_ROMAN_BIG_DOT: ['buyukRomen', '.'], NUMBER_TYPE_ROMAN_BIG_PARENTHESIS: ['buyukRomen', ')']
  };
  const MADDE = {
    BULLET_TYPE_ELLIPSE: '•', BULLET_TYPE_RECTANGLE: '■', BULLET_TYPE_ARROW: '➤', BULLET_TYPE_DIAMOND: '◆',
    BULLET_TYPE_DIAMOND_2: '◊', BULLET_TYPE_TRIANGLE: '▲', BULLET_TYPE_RECTANGLE_D: '□'
  };

  function attrlar(el) {
    const o = {};
    for (const a of Array.from(el.attributes || [])) o[a.name] = a.value;
    return o;
  }
  function cocuklar(el) {
    return Array.from(el.childNodes || []).filter(n => n.nodeType === 1);
  }
  function sayi(v, vars) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : vars;
  }
  function dogru(v) { return v === 'true'; }

  /* ---------- OKUMA ---------- */

  async function oku(veri, JSZip) {
    const zip = await JSZip.loadAsync(veri);
    const giris = zip.file('content.xml') || zip.file(Object.keys(zip.files).find(n => /content\.xml$/i.test(n)) || '');
    if (!giris) throw new Error('Bu dosyada content.xml yok. Geçerli bir UDF dosyası olmayabilir.');
    const xml = await giris.async('string');
    const belge = xmldenBelge(xml);
    const ozellik = zip.file('documentproperties.xml');
    if (ozellik) {
      const px = await ozellik.async('string');
      const kod = /key="uyapdogrulamakodu"[^>]*>([^<]*)</.exec(px);
      if (kod) belge.dogrulamaKodu = kod[1].trim();
    }
    belge.imzali = !!zip.file('sign.sgn');
    return belge;
  }

  function xmldenBelge(xml) {
    const dom = new DOMParser().parseFromString(xml.replace(/^﻿/, ''), 'text/xml');
    const sablon = dom.getElementsByTagName('template')[0];
    if (!sablon) throw new Error('content.xml içinde <template> bulunamadı.');
    const belge = M.yeniBelge();
    belge.bicimSurumu = sablon.getAttribute('format_id') || '';

    let havuz = '';
    const icerik = cocuklar(sablon).find(e => e.nodeName === 'content');
    if (icerik) havuz = icerik.textContent || '';

    // Stiller
    const stiller = {};
    const stilEl = cocuklar(sablon).find(e => e.nodeName === 'styles');
    if (stilEl) for (const s of cocuklar(stilEl)) { const a = attrlar(s); if (a.name) stiller[a.name] = a; }

    // Sayfa
    const ozl = cocuklar(sablon).find(e => e.nodeName === 'properties');
    const pf = ozl && cocuklar(ozl).find(e => e.nodeName === 'pageFormat');
    if (pf) {
      const a = attrlar(pf);
      const s = belge.sayfa;
      s.sol = sayi(a.leftMargin, s.sol); s.sag = sayi(a.rightMargin, s.sag);
      s.ust = sayi(a.topMargin, s.ust); s.alt = sayi(a.bottomMargin, s.alt);
      s.ustBilgiPay = sayi(a.headerFOffset, 20); s.altBilgiPay = sayi(a.footerFOffset, 20);
      if (a.mediaSizeName && a.mediaSizeName !== '1') belge.uyarilar.push('Sayfa boyutu kodu "' + a.mediaSizeName + '" tanınmadı; A4 kullanıldı.');
      if (a.paperOrientation === '0') { const g = s.gen; s.gen = s.yuk; s.yuk = g; }
    }

    const elemanlar = cocuklar(sablon).find(e => e.nodeName === 'elements');
    if (!elemanlar) return belge;
    const varsayilanCozucu = elemanlar.getAttribute('resolver') || 'hvl-default';
    const sayaclar = {};

    const ctx = { havuz, stiller, varsayilanCozucu, sayaclar, belge };
    for (const el of cocuklar(elemanlar)) {
      switch (el.nodeName) {
        case 'header':
          belge.ustBilgi = bloklariOku(el, ctx);
          belge.ustBilgiBaslangic = parseInt(el.getAttribute('startPage') || '1', 10) || 1;
          break;
        case 'footer': {
          belge.altBilgi = bloklariOku(el, ctx);
          const a = attrlar(el);
          if (a['pageNumber-spec']) {
            belge.sayfaNo = {
              font: a['pageNumber-fontFace'] || 'Arial', boyut: sayi(a['pageNumber-fontSize'], 11),
              kalin: dogru(a['pageNumber-fontBold']), italik: dogru(a['pageNumber-fontItalic']),
              renk: M.argbHex(a['pageNumber-color']) || '#000000', ayrac: a['pageNumber-seperator'] || '/',
              onEk: a['pageNumber-foreStr'] || ''
            };
          }
          break;
        }
        default:
          belge.govde.push(...blokOku(el, ctx));
      }
    }
    // Belgenin sonundaki tamamen boş paragrafları at
    while (belge.govde.length > 1 && bosMu(belge.govde[belge.govde.length - 1])) belge.govde.pop();
    return belge;
  }

  function bosMu(b) {
    return b.tur === 'p' && !b.liste && b.parcalar.every(p => p.tur === 'metin' && !p.metin.trim());
  }

  function bloklariOku(el, ctx) {
    const out = [];
    for (const c of cocuklar(el)) out.push(...blokOku(c, ctx));
    return out;
  }

  function blokOku(el, ctx) {
    switch (el.nodeName) {
      case 'paragraph': return [paragrafOku(el, ctx)];
      case 'table': return [tabloOku(el, ctx)];
      case 'page-break': return [{ tur: 'sayfaSonu' }];
      default: return [];
    }
  }

  function stilZinciri(ad, ctx, derinlik) {
    const s = ctx.stiller[ad];
    if (!s || (derinlik || 0) > 5) return {};
    const ust = s.resolver && s.resolver !== ad ? stilZinciri(s.resolver, ctx, (derinlik || 0) + 1) : {};
    return Object.assign({}, ust, s);
  }

  function paragrafOku(el, ctx) {
    const pa = attrlar(el);
    const st = stilZinciri(pa.resolver || ctx.varsayilanCozucu, ctx);
    const a = Object.assign({}, st, pa);
    const p = M.yeniParagraf();
    p.hiza = HIZA[a.Alignment] || 'sol';
    p.solGir = sayi(a.LeftIndent, 0);
    p.sagGir = sayi(a.RightIndent, 0);
    p.ilkSatir = sayi(a.FirstLineIndent, 0);
    p.asili = sayi(a.Hanging, 0);
    p.once = sayi(a.SpaceAbove, 0);
    p.sonra = sayi(a.SpaceBelow, 0);
    p.satir = 1 + sayi(a.LineSpacing, 0);
    if (a.TabSet) {
      p.sekmeler = a.TabSet.split(',').map(t => {
        const [k, h] = t.split(':');
        return { konum: sayi(k, 0), hiza: ['sol', 'orta', 'sag', 'ondalik'][parseInt(h, 10) || 0] || 'sol' };
      }).filter(t => t.konum > 0).sort((x, y) => x.konum - y.konum);
    }
    // Liste
    if (a.Numbered === 'true' || a.Bulleted === 'true') {
      const id = a.ListId || '0';
      const sev = parseInt(a.ListLevel || '0', 10) || 0;
      if (a.Bulleted === 'true') {
        p.liste = { etiket: MADDE[a.BulletType] || '•' };
      } else {
        const sc = ctx.sayaclar[id] || (ctx.sayaclar[id] = []);
        sc.length = sev + 1;
        sc[sev] = (sc[sev] || 0) + 1;
        const [bicim, son] = NUMARA[a.NumberType] || ['sayi', '.'];
        p.liste = { etiket: M.sayiBicimle(sc[sev], bicim) + son };
      }
      p.solGir += sev * 18;
    }
    // Varsayılan yazı tipi paragraftan ya da stilden
    const temel = {
      font: a.family || 'Times New Roman', boyut: sayi(a.size, 12),
      kalin: dogru(a.bold), italik: dogru(a.italic), alti: dogru(a.underline),
      renk: M.argbHex(a.foreground), zemin: null
    };
    for (const c of cocuklar(el)) {
      const ca = attrlar(c);
      const bas = parseInt(ca.startOffset, 10), uz = parseInt(ca.length, 10);
      const bic = {
        font: ca.family || temel.font, boyut: sayi(ca.size, temel.boyut),
        kalin: ca.bold !== undefined ? dogru(ca.bold) : temel.kalin,
        italik: ca.italic !== undefined ? dogru(ca.italic) : temel.italik,
        alti: ca.underline !== undefined ? dogru(ca.underline) : temel.alti,
        renk: ca.foreground !== undefined ? M.argbHex(ca.foreground) : temel.renk,
        zemin: ca.background !== undefined ? M.argbHex(ca.background) : null
      };
      if (bic.renk === '#000000') bic.renk = null;
      if (bic.zemin === '#FFFFFF') bic.zemin = null;
      if (c.nodeName === 'tab') { p.parcalar.push(Object.assign({ tur: 'sekme' }, bic)); continue; }
      if (c.nodeName === 'image') {
        const veri = (ca.imageData || '').replace(/\s+/g, '');
        if (veri) p.parcalar.push({ tur: 'resim', veri, mime: veri.startsWith('iVBOR') ? 'image/png' : 'image/jpeg', gen: sayi(ca.width, 100), yuk: sayi(ca.height, 100) });
        continue;
      }
      if (!Number.isFinite(bas) || !Number.isFinite(uz)) continue;
      let metin = ctx.havuz.substr(bas, uz).replace(/[\n\r​￼]/g, '');
      if (!metin) continue;
      // Parça içindeki sekme karakterleri ayrı sekme parçasına dönüşür
      const bolum = metin.split('\t');
      bolum.forEach((m, i) => {
        if (i > 0) p.parcalar.push(Object.assign({ tur: 'sekme' }, bic));
        if (m) p.parcalar.push(Object.assign({ tur: 'metin', metin: m }, bic));
      });
    }
    // Komşu, aynı biçimli metin parçalarını birleştir
    p.parcalar = birlestir(p.parcalar);
    p.varsayilanBoyut = temel.boyut;
    p.varsayilanFont = temel.font;
    return p;
  }

  function birlestir(parcalar) {
    const out = [];
    for (const x of parcalar) {
      const o = out[out.length - 1];
      if (o && o.tur === 'metin' && x.tur === 'metin' && o.font === x.font && o.boyut === x.boyut && o.kalin === x.kalin &&
        o.italik === x.italik && o.alti === x.alti && o.renk === x.renk && o.zemin === x.zemin) o.metin += x.metin;
      else out.push(Object.assign({}, x));
    }
    return out;
  }

  function tabloOku(el, ctx) {
    const a = attrlar(el);
    const sutunlar = (a.columnSpans || '').split(',').map(x => sayi(x, 0)).filter(x => x > 0);
    const tabloKenar = a.border || 'borderCell';
    const t = { tur: 'tablo', sutunlar, satirlar: [] };
    for (const r of cocuklar(el).filter(e => e.nodeName === 'row')) {
      const ra = attrlar(r);
      const satir = { yuk: sayi(ra.height, 0), hucreler: [] };
      for (const c of cocuklar(r).filter(e => e.nodeName === 'cell')) {
        const ha = attrlar(c);
        const kenarYok = ha.border === 'borderNone' || (!ha.border && tabloKenar === 'borderNone');
        const spec = ha.borderSpec !== undefined ? parseInt(ha.borderSpec, 10) : 15;
        const kenar = kenarYok ? { u: false, s: false, a: false, l: false } : { u: !!(spec & 1), s: !!(spec & 2), a: !!(spec & 4), l: !!(spec & 8) };
        let dolgu = null;
        if (ha.fillColor !== undefined) {
          const n = Number(ha.fillColor) >>> 0;
          const hex = '#' + (n & 0xffffff).toString(16).padStart(6, '0').toUpperCase();
          if (hex !== '#FFFFFF') dolgu = hex;
        }
        satir.hucreler.push({
          yay: parseInt(ha.colspan || '1', 10) || 1,
          dikeyYay: parseInt(ha.rowspan || '1', 10) || 1,
          dikeyHiza: ha.align === 'vcenter' ? 'orta' : ha.align === 'bottom' ? 'alt' : 'ust',
          dolgu, kenar,
          kenarRenk: M.argbHex(ha.borderColor) || '#000000',
          kenarKal: sayi(ha.borderWidth, 0.75),
          bloklar: bloklariOku(c, ctx)
        });
      }
      t.satirlar.push(satir);
    }
    const enFazla = Math.max(0, ...t.satirlar.map(s => s.hucreler.reduce((x, h) => x + h.yay, 0)));
    const sayiBildirilen = parseInt(a.columnCount || '0', 10);
    const n = Math.max(enFazla, sayiBildirilen, sutunlar.length, 1);
    while (t.sutunlar.length < n) t.sutunlar.push(t.sutunlar.length ? t.sutunlar[t.sutunlar.length - 1] : 100);
    return t;
  }

  /* ---------- YAZMA ---------- */

  function yaz(belge) {
    const yazici = { havuz: '', parcalar: [] };
    const xmlUst = belge.ustBilgi.length ? '<header' + (belge.ustBilgiBaslangic > 1 ? ' startPage="' + belge.ustBilgiBaslangic + '"' : '') + '>' + bloklarXml(belge.ustBilgi, yazici) + '</header>' : '';
    const xmlGovde = bloklarXml(belge.govde.length ? belge.govde : [M.yeniParagraf()], yazici);
    const xmlAlt = belge.altBilgi.length ? '<footer>' + bloklarXml(belge.altBilgi, yazici) + '</footer>' : '';
    const s = belge.sayfa;
    const yatay = s.gen > s.yuk;
    const f = n => (Math.round(n * 1000) / 1000).toFixed(Number.isInteger(Math.round(n * 1000) / 1000) ? 1 : 3).replace(/0+$/, '').replace(/\.$/, '.0');
    const xml = '<?xml version="1.0" encoding="UTF-8" ?>\n' +
      '<template format_id="1.8">\n' +
      '<content><![CDATA[' + yazici.havuz.replace(/]]>/g, ']]]]><![CDATA[>') + ']]></content>\n' +
      '<properties><pageFormat mediaSizeName="1" leftMargin="' + f(s.sol) + '" rightMargin="' + f(s.sag) + '" topMargin="' + f(s.ust) +
      '" bottomMargin="' + f(s.alt) + '" paperOrientation="' + (yatay ? 0 : 1) + '" headerFOffset="' + f(s.ustBilgiPay || 20) + '" footerFOffset="' + f(s.altBilgiPay || 20) + '" /></properties>\n' +
      '<elements resolver="hvl-default">\n' + xmlUst + xmlGovde + xmlAlt + '\n</elements>\n' +
      '<styles><style name="default" description="Geçerli" family="Dialog" size="12" bold="false" italic="false" foreground="-13421773" FONT_ATTRIBUTE_KEY="javax.swing.plaf.FontUIResource[family=Dialog,name=Dialog,style=plain,size=12]" />' +
      '<style name="hvl-default" family="Times New Roman" size="12" description="Gövde" /></styles>\n' +
      '</template>\n';
    return xml;
  }

  async function yazZip(belge, JSZip) {
    const zip = new JSZip();
    zip.file('content.xml', yaz(belge));
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  /* UDF'de paragraf içi satır sonu yoktur: satır sonu olan paragraf birden çok paragrafa bölünür.
     Sayfa numarası alanı içeren paragraflar atlanır (UDF'nin sayfa numarası biçimi kamuya açık belgelenmemiştir). */
  function udfIcinHazirla(bloklar) {
    const out = [];
    for (const b of bloklar) {
      if (b.tur !== 'p') { out.push(b); continue; }
      if (b.parcalar.some(x => x.tur === 'alan')) continue;
      let parca = [];
      const parcalar = [];
      for (const x of b.parcalar) { if (x.tur === 'satirSonu') { parcalar.push(parca); parca = []; } else parca.push(x); }
      parcalar.push(parca);
      parcalar.forEach((pp, i) => {
        const yeni = Object.assign({}, b, { parcalar: pp });
        if (i > 0) { yeni.liste = null; yeni.once = 0; if (yeni.ilkSatir > 0) yeni.ilkSatir = 0; }
        if (i < parcalar.length - 1) yeni.sonra = 0;
        out.push(yeni);
      });
    }
    return out;
  }

  function uyarilar(belge) {
    const u = [];
    const s = belge.sayfa;
    const a4 = (Math.abs(s.gen - 595.28) < 3 && Math.abs(s.yuk - 841.89) < 3) || (Math.abs(s.yuk - 595.28) < 3 && Math.abs(s.gen - 841.89) < 3);
    if (!a4) u.push('Sayfa boyutu A4 değildi; UDF dosyası A4 olarak oluşturuldu.');
    const tum = [].concat(belge.ustBilgi, belge.govde, belge.altBilgi);
    const gez = (bl, f) => { for (const b of bl) { if (b.tur === 'p') f(b); else if (b.tur === 'tablo') for (const r of b.satirlar) for (const h of r.hucreler) gez(h.bloklar, f); } };
    let alan = false, dikey = false;
    gez(tum, p => { if (p.parcalar.some(x => x.tur === 'alan')) alan = true; });
    const tablolar = (bl) => { for (const b of bl) if (b.tur === 'tablo') for (const r of b.satirlar) for (const h of r.hucreler) { if ((h.dikeyYay || 1) > 1) dikey = true; tablolar(h.bloklar); } };
    tablolar(tum);
    if (alan) u.push('Sayfa numarası alanları UDF\'ye aktarılmadı; gerekirse UYAP Doküman Editörü\'nde ekleyin.');
    if (dikey) u.push('Dikey birleştirilmiş tablo hücreleri ayrı hücrelere bölündü (kenarlıklar birleşik görünecek şekilde ayarlandı).');
    return u;
  }

  /* Dikey birleşmeyi (rowspan) ayrı hücrelere böler: UDF'de yalnızca yatay birleşme (colspan) belgelenmiştir */
  function dikeyBirlesmeyiAc(t) {
    if (!t.satirlar.some(r => r.hucreler.some(h => (h.dikeyYay || 1) > 1))) return t;
    const n = t.sutunlar.length;
    const ekler = t.satirlar.map(() => ({})); // satır -> {sütun: hücre}
    const yeni = { tur: 'tablo', sutunlar: t.sutunlar, satirlar: [] };
    t.satirlar.forEach((r, ri) => {
      const hucreler = [];
      let c = 0;
      const ekle = () => { while (ekler[ri][c]) { const e = ekler[ri][c]; hucreler.push(e); c += e.yay || 1; } };
      for (const h of r.hucreler) {
        if (h.birlesik) continue;
        ekle();
        const dy = h.dikeyYay || 1;
        const k = Object.assign({}, h.kenar || { u: true, s: true, a: true, l: true });
        if (dy > 1) {
          for (let i = 1; i < dy && ri + i < t.satirlar.length; i++) {
            const son = i === dy - 1 || ri + i === t.satirlar.length - 1;
            ekler[ri + i][c] = Object.assign({}, h, { dikeyYay: 1, bloklar: [], kenar: Object.assign({}, k, { u: false, a: son ? k.a : false }) });
          }
          hucreler.push(Object.assign({}, h, { dikeyYay: 1, kenar: Object.assign({}, k, { a: false }) }));
        } else hucreler.push(h);
        c += h.yay || 1;
      }
      while (c < n && ekler[ri][c]) ekle();
      yeni.satirlar.push({ yuk: r.yuk, hucreler });
    });
    return yeni;
  }

  function bloklarXml(bloklar, y) {
    bloklar = udfIcinHazirla(bloklar).map(b => b.tur === 'tablo' ? dikeyBirlesmeyiAc(b) : b);
    return bloklar.map(b => b.tur === 'p' ? paragrafXml(b, y) : b.tur === 'tablo' ? tabloXml(b, y) :
      b.tur === 'sayfaSonu' ? '<page-break>' + paragrafXml(M.yeniParagraf(), y) + '</page-break>' : '').join('\n');
  }

  function n1(v) { return (Math.round((v || 0) * 100) / 100).toFixed(1).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '.0'); }

  function bicimAttr(x) {
    let s = ' family="' + M.xmlKac(x.font || 'Times New Roman') + '" size="' + (Math.round((x.boyut || 12) * 2) / 2) + '"';
    if (x.kalin) s += ' bold="true"';
    if (x.italik) s += ' italic="true"';
    if (x.alti) s += ' underline="true"';
    if (x.renk) s += ' foreground="' + M.hexArgb(x.renk) + '"';
    if (x.zemin) s += ' background="' + M.hexArgb(x.zemin) + '"';
    return s;
  }

  function ekle(y, metin) {
    const bas = y.havuz.length;
    y.havuz += metin;
    return ' startOffset="' + bas + '" length="' + metin.length + '"';
  }

  function paragrafXml(p, y) {
    let a = ' Alignment="' + (HIZA_TERS[p.hiza] || 0) + '" LeftIndent="' + n1(p.solGir + (p.asili || 0)) + '" RightIndent="' + n1(p.sagGir) + '"';
    if (p.ilkSatir || p.asili) a += ' FirstLineIndent="' + n1(p.asili ? -p.asili : p.ilkSatir) + '"';
    if (p.satir && Math.abs(p.satir - 1) > 0.01) a += ' LineSpacing="' + n1(p.satir - 1) + '"';
    if (p.once) a += ' SpaceAbove="' + n1(p.once) + '"';
    if (p.sonra) a += ' SpaceBelow="' + n1(p.sonra) + '"';
    const sekmeler = p.sekmeler.slice();
    if (p.liste && p.asili && !sekmeler.some(t => Math.abs(t.konum - (p.solGir + p.asili)) < 1)) sekmeler.push({ konum: p.solGir + p.asili, hiza: 'sol' });
    if (sekmeler.length) a += ' TabSet="' + sekmeler.sort((x, z) => x.konum - z.konum).map(t => n1(t.konum) + ':' + ({ sol: 0, orta: 1, sag: 2, ondalik: 3 }[t.hiza] || 0) + ':0').join(',') + '"';
    const temel = p.parcalar.find(x => x.tur === 'metin') || { font: p.varsayilanFont || 'Times New Roman', boyut: p.varsayilanBoyut || 12 };
    let ic = '';
    if (p.liste) {
      ic += '<content' + bicimAttr(temel) + ekle(y, p.liste.etiket) + ' />';
      ic += '<tab' + bicimAttr(temel) + ekle(y, '\t') + ' />';
    }
    for (const x of p.parcalar) {
      if (x.tur === 'metin') {
        const m = x.metin.replace(/[\r\n\u000B\u000C]/g, ' ');
        if (m) ic += '<content' + bicimAttr(x) + ekle(y, m) + ' />';
      } else if (x.tur === 'sekme') {
        ic += '<tab' + bicimAttr(Object.assign({}, temel, x)) + ekle(y, '\t') + ' />';
      } else if (x.tur === 'satirSonu') {
        ic += '<content' + bicimAttr(temel) + ekle(y, ' ') + ' />';
      } else if (x.tur === 'resim') {
        ic += '<image imageData="' + x.veri + '" width="' + n1(x.gen) + '" height="' + n1(x.yuk) + '"' + ekle(y, '￼') + ' />';
      }
    }
    ic += '<content' + bicimAttr(temel) + ekle(y, '\n') + ' />';
    return '<paragraph' + a + '>' + ic + '</paragraph>';
  }

  function tabloXml(t, y) {
    let s = '<table tableName="Sabit" columnCount="' + t.sutunlar.length + '" columnSpans="' + t.sutunlar.map(n1).join(',') + '" border="borderCell">';
    for (const r of t.satirlar) {
      s += '<row rowName="row1" rowType="dataRow"' + (r.yuk ? ' height="' + n1(r.yuk) + '"' : '') + '>';
      for (const h of r.hucreler) {
        if (h.birlesik) continue;
        const k = h.kenar || { u: true, s: true, a: true, l: true };
        const spec = (k.u ? 1 : 0) | (k.s ? 2 : 0) | (k.a ? 4 : 0) | (k.l ? 8 : 0);
        s += '<cell colspan="' + (h.yay || 1) + '"' + ((h.dikeyYay || 1) > 1 ? ' rowspan="' + h.dikeyYay + '"' : '') +
          ' align="' + ({ orta: 'vcenter', alt: 'bottom' }[h.dikeyHiza] || 'top') + '"' +
          (h.dolgu ? ' fillColor="' + M.hexArgb(h.dolgu) + '"' : '') +
          (spec ? ' border="borderCell" borderStyle="borderStyle-solid" borderWidth="' + n1(h.kenarKal || 0.5) + '" borderColor="' + M.hexArgb(h.kenarRenk || '#000000') + '" borderSpec="' + spec + '"' : ' border="borderNone"') + '>';
        s += bloklarXml(h.bloklar.length ? h.bloklar : [M.yeniParagraf()], y);
        s += '</cell>';
      }
      s += '</row>';
    }
    return s + '</table>';
  }

  const UDF = { oku, xmldenBelge, yaz, yazZip, uyarilar };
  if (typeof module !== 'undefined' && module.exports) module.exports = UDF;
  kok.UDF = UDF;
})(typeof window !== 'undefined' ? window : globalThis);
