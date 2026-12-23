/* Belge modelinden Word (.docx) üretir. Office Open XML parçalarını doğrudan yazar; dış kitaplık olarak yalnızca JSZip kullanır. */
(function (kok) {
  'use strict';
  const M = (typeof module !== 'undefined' && module.exports) ? require('./model.js') : kok.BelgeModel;
  const k = M.xmlKac;
  const tw = pt => Math.round((pt || 0) * 20);
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

  function rPr(x) {
    let s = '';
    if (x.font) s += '<w:rFonts w:ascii="' + k(x.font) + '" w:hAnsi="' + k(x.font) + '" w:cs="' + k(x.font) + '" w:eastAsia="' + k(x.font) + '"/>';
    if (x.kalin) s += '<w:b/><w:bCs/>';
    if (x.italik) s += '<w:i/><w:iCs/>';
    if (x.renk) s += '<w:color w:val="' + x.renk.replace('#', '') + '"/>';
    if (x.boyut) s += '<w:sz w:val="' + Math.round(x.boyut * 2) + '"/><w:szCs w:val="' + Math.round(x.boyut * 2) + '"/>';
    if (x.alti) s += '<w:u w:val="single"/>';
    if (x.zemin) s += '<w:shd w:val="clear" w:color="auto" w:fill="' + x.zemin.replace('#', '') + '"/>';
    return s ? '<w:rPr>' + s + '</w:rPr>' : '';
  }

  function yazici() {
    return { resimler: [], resimNo: 0 };
  }

  function paragraf(p, y, ekPPr) {
    let pp = '';
    if (p.sekmeler && p.sekmeler.length) {
      pp += '<w:tabs>' + p.sekmeler.map(t => '<w:tab w:val="' + ({ sol: 'left', orta: 'center', sag: 'right', ondalik: 'decimal' }[t.hiza] || 'left') + '" w:pos="' + tw(t.konum) + '"/>').join('') + '</w:tabs>';
    }
    const satir = p.satir && p.satir > 0 ? Math.round(240 * p.satir) : 240;
    pp += '<w:spacing w:before="' + tw(p.once) + '" w:after="' + tw(p.sonra) + '" w:line="' + satir + '" w:lineRule="auto"/>';
    let ind = '';
    if (p.asili) ind = ' w:left="' + tw(p.solGir + p.asili) + '" w:hanging="' + tw(p.asili) + '"';
    else {
      ind = ' w:left="' + tw(p.solGir) + '"';
      if (p.ilkSatir > 0) ind += ' w:firstLine="' + tw(p.ilkSatir) + '"';
      else if (p.ilkSatir < 0) ind += ' w:hanging="' + tw(-p.ilkSatir) + '"';
    }
    if (p.sagGir) ind += ' w:right="' + tw(p.sagGir) + '"';
    pp += '<w:ind' + ind + '/>';
    pp += '<w:jc w:val="' + ({ sol: 'left', orta: 'center', sag: 'right', iki: 'both' }[p.hiza] || 'left') + '"/>';
    const temel = p.parcalar.find(x => x.tur === 'metin') || { font: p.varsayilanFont, boyut: p.varsayilanBoyut };
    if (temel.font || temel.boyut) pp += rPr({ font: temel.font, boyut: temel.boyut });
    let r = '';
    if (p.liste) r += '<w:r>' + rPr(temel) + '<w:t xml:space="preserve">' + k(p.liste.etiket) + '</w:t></w:r><w:r>' + rPr(temel) + '<w:tab/></w:r>';
    for (const x of p.parcalar) {
      if (x.tur === 'metin') r += '<w:r>' + rPr(x) + '<w:t xml:space="preserve">' + k(x.metin) + '</w:t></w:r>';
      else if (x.tur === 'sekme') r += '<w:r>' + rPr(x) + '<w:tab/></w:r>';
      else if (x.tur === 'satirSonu') r += '<w:r><w:br/></w:r>';
      else if (x.tur === 'resim') r += resimXml(x, y);
      else if (x.tur === 'alan') r += alanXml(x.alan === 'SAYFA' ? 'PAGE' : 'NUMPAGES', rPr(x));
    }
    return '<w:p><w:pPr>' + (ekPPr || '') + pp + '</w:pPr>' + r + '</w:p>';
  }

  function resimXml(x, y) {
    const no = ++y.resimNo;
    const uzanti = x.mime === 'image/png' ? 'png' : 'jpeg';
    const rid = 'rIdImg' + no;
    y.resimler.push({ rid, ad: 'image' + no + '.' + uzanti, veri: x.veri, uzanti });
    const cx = Math.round(x.gen * 12700), cy = Math.round(x.yuk * 12700);
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + no + '" name="Resim ' + no + '"/>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' + no + '" name="Resim ' + no + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }

  /* Tablo: dikey birleşmeleri (rowspan) Word'ün vMerge yapısına çevirmek için önce ızgara kurulur */
  function tablo(t, y) {
    const n = t.sutunlar.length;
    const dolu = []; // dolu[satir][sutun] = {devam: hucre}
    const satirlar = t.satirlar.map(() => []);
    t.satirlar.forEach((s, ri) => {
      let c = 0;
      dolu[ri] = dolu[ri] || [];
      for (const h of s.hucreler) {
        if (h.birlesik) continue;
        while (dolu[ri][c]) { satirlar[ri].push({ devam: dolu[ri][c], sutun: c }); c += dolu[ri][c].yay || 1; }
        satirlar[ri].push({ hucre: h, sutun: c });
        const dy = h.dikeyYay || 1;
        for (let i = 1; i < dy && ri + i < t.satirlar.length; i++) {
          dolu[ri + i] = dolu[ri + i] || [];
          dolu[ri + i][c] = h;
        }
        c += h.yay || 1;
      }
      while (c < n && dolu[ri][c]) { satirlar[ri].push({ devam: dolu[ri][c], sutun: c }); c += dolu[ri][c].yay || 1; }
    });
    let s = '<w:tbl><w:tblPr><w:tblW w:w="' + tw(t.sutunlar.reduce((a, b) => a + b, 0)) + '" w:type="dxa"/><w:tblLayout w:type="fixed"/>' +
      '<w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      t.sutunlar.map(w => '<w:gridCol w:w="' + tw(w) + '"/>').join('') + '</w:tblGrid>';
    t.satirlar.forEach((sat, ri) => {
      s += '<w:tr>' + (sat.yuk ? '<w:trPr><w:trHeight w:val="' + tw(sat.yuk) + '"/></w:trPr>' : '');
      for (const g of satirlar[ri]) {
        const h = g.hucre || g.devam;
        const gen = t.sutunlar.slice(g.sutun, g.sutun + (h.yay || 1)).reduce((a, b) => a + b, 0);
        let tc = '<w:tcW w:w="' + tw(gen) + '" w:type="dxa"/>';
        if ((h.yay || 1) > 1) tc += '<w:gridSpan w:val="' + h.yay + '"/>';
        if ((h.dikeyYay || 1) > 1) tc += g.devam ? '<w:vMerge/>' : '<w:vMerge w:val="restart"/>';
        const kn = h.kenar || { u: true, s: true, a: true, l: true };
        const kenar = (ad, var_) => var_ ? '<w:' + ad + ' w:val="single" w:sz="' + Math.max(2, Math.round((h.kenarKal || 0.5) * 8)) + '" w:space="0" w:color="' + (h.kenarRenk || '#000000').replace('#', '') + '"/>' : '<w:' + ad + ' w:val="nil"/>';
        tc += '<w:tcBorders>' + kenar('top', kn.u) + kenar('left', kn.l) + kenar('bottom', kn.a) + kenar('right', kn.s) + '</w:tcBorders>';
        if (h.dolgu) tc += '<w:shd w:val="clear" w:color="auto" w:fill="' + h.dolgu.replace('#', '') + '"/>';
        tc += '<w:vAlign w:val="' + ({ orta: 'center', alt: 'bottom' }[h.dikeyHiza] || 'top') + '"/>';
        const ic = g.devam ? paragraf(M.yeniParagraf(), y) : bloklar(h.bloklar, y, true);
        s += '<w:tc><w:tcPr>' + tc + '</w:tcPr>' + (ic || paragraf(M.yeniParagraf(), y)) + '</w:tc>';
      }
      s += '</w:tr>';
    });
    return s + '</w:tbl>';
  }

  function bloklar(liste, y, hucreIci) {
    let s = '';
    let sonrakiSayfa = false;
    liste.forEach((b, i) => {
      if (b.tur === 'sayfaSonu') { sonrakiSayfa = true; return; }
      const ek = sonrakiSayfa ? '<w:pageBreakBefore/>' : '';
      if (b.tur === 'p') { s += paragraf(b, y, ek); sonrakiSayfa = false; }
      else if (b.tur === 'tablo') {
        if (sonrakiSayfa) s += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
        s += tablo(b, y); sonrakiSayfa = false;
        // Word iki tabloyu ya da hücre sonunu tabloyla bitirmeye izin vermez
        if (hucreIci && i === liste.length - 1) s += paragraf(M.yeniParagraf(), y);
        else if (liste[i + 1] && liste[i + 1].tur === 'tablo') s += paragraf(M.yeniParagraf(), y);
      }
    });
    if (sonrakiSayfa) s += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    return s;
  }

  function alanXml(ad, r) {
    return '<w:r>' + r + '<w:fldChar w:fldCharType="begin"/></w:r><w:r>' + r + '<w:instrText xml:space="preserve"> ' + ad + ' </w:instrText></w:r>' +
      '<w:r>' + r + '<w:fldChar w:fldCharType="separate"/></w:r><w:r>' + r + '<w:t>1</w:t></w:r><w:r>' + r + '<w:fldChar w:fldCharType="end"/></w:r>';
  }

  function sayfaNoParagraf(sn) {
    const r = rPr({ font: sn.font, boyut: sn.boyut, kalin: sn.kalin, italik: sn.italik, renk: sn.renk && sn.renk !== '#000000' ? sn.renk : null });
    const alan = ad => alanXml(ad, r);
    return '<w:p><w:pPr><w:jc w:val="center"/></w:pPr>' + (sn.onEk ? '<w:r>' + r + '<w:t xml:space="preserve">' + k(sn.onEk) + '</w:t></w:r>' : '') +
      alan('PAGE') + '<w:r>' + r + '<w:t xml:space="preserve"> ' + k(sn.ayrac || '/') + ' </w:t></w:r>' + alan('NUMPAGES') + '</w:p>';
  }

  async function yaz(belge, JSZip) {
    const zip = new JSZip();
    const y = yazici();
    const govde = bloklar(belge.govde, y) || paragraf(M.yeniParagraf(), y);
    const govdeResim = y.resimler.slice();
    const parcalar = []; // {ad, xml, rels}
    let ustRef = '', altRef = '', titlePg = '';
    let rid = 10;
    const ekParca = (tur, icerik) => {
      const yy = yazici();
      yy.resimNo = 1000 + parcalar.length * 100;
      const ic = typeof icerik === 'function' ? icerik(yy) : icerik;
      const ad = tur + (parcalar.length + 1) + '.xml';
      const kokEl = tur === 'header' ? 'w:hdr' : 'w:ftr';
      parcalar.push({ ad, tur, xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><' + kokEl + ' ' + NS + '>' + (ic || '<w:p/>') + '</' + kokEl + '>', resimler: yy.resimler, rid: 'rId' + (++rid) });
      return parcalar[parcalar.length - 1].rid;
    };
    if (belge.ustBilgi.length) {
      const r = ekParca('header', yy => bloklar(belge.ustBilgi, yy, true));
      ustRef += '<w:headerReference w:type="default" r:id="' + r + '"/>';
      if (belge.ustBilgiBaslangic > 1) {
        const bos = ekParca('header', '<w:p/>');
        ustRef += '<w:headerReference w:type="first" r:id="' + bos + '"/>';
        titlePg = '<w:titlePg/>';
      }
    }
    if (belge.altBilgi.length || belge.sayfaNo) {
      const r = ekParca('footer', yy => {
        const ic = belge.altBilgi.filter(b => !(b.tur === 'p' && !b.parcalar.length));
        return bloklar(ic, yy, true) + (belge.sayfaNo ? sayfaNoParagraf(belge.sayfaNo) : '');
      });
      altRef += '<w:footerReference w:type="default" r:id="' + r + '"/>';
      if (titlePg) {
        const r2 = ekParca('footer', yy => (belge.sayfaNo ? sayfaNoParagraf(belge.sayfaNo) : '<w:p/>'));
        altRef += '<w:footerReference w:type="first" r:id="' + r2 + '"/>';
      }
    }
    const s = belge.sayfa;
    const sectPr = '<w:sectPr>' + ustRef + altRef + '<w:pgSz w:w="' + tw(s.gen) + '" w:h="' + tw(s.yuk) + '"' + (s.gen > s.yuk ? ' w:orient="landscape"' : '') + '/>' +
      '<w:pgMar w:top="' + tw(s.ust) + '" w:right="' + tw(s.sag) + '" w:bottom="' + tw(s.alt) + '" w:left="' + tw(s.sol) + '" w:header="' + tw(s.ustBilgiPay || 20) + '" w:footer="' + tw(s.altBilgiPay || 20) + '" w:gutter="0"/>' + titlePg + '</w:sectPr>';
    zip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + govde + sectPr + '</w:body></w:document>');

    let rels = '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>';
    const tumResimler = [];
    for (const r of govdeResim) { rels += '<Relationship Id="' + r.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + r.ad + '"/>'; tumResimler.push(r); }
    for (const p of parcalar) {
      rels += '<Relationship Id="' + p.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + p.tur + '" Target="' + p.ad + '"/>';
      zip.file('word/' + p.ad, p.xml);
      if (p.resimler.length) {
        zip.file('word/_rels/' + p.ad + '.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          p.resimler.map(r => '<Relationship Id="' + r.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + r.ad + '"/>').join('') + '</Relationships>');
        tumResimler.push(...p.resimler);
      }
    }
    for (const r of tumResimler) zip.file('word/media/' + r.ad, r.veri, { base64: true });
    zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>');
    zip.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="tr-TR"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
      '</w:styles>');
    zip.file('word/settings.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
      parcalar.map(p => '<Override PartName="/word/' + p.ad + '" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' + p.tur + '+xml"/>').join('') +
      '</Types>');
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  const DocxYaz = { yaz };
  if (typeof module !== 'undefined' && module.exports) module.exports = DocxYaz;
  kok.DocxYaz = DocxYaz;
})(typeof window !== 'undefined' ? window : globalThis);
