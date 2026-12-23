/* PDF araçlarının ortak altyapısı: dosya açma, yazı tipi, döndürülmüş sayfada konum, qpdf, OCR, metin çıkarma. window.PY altında. */
(function () {
  'use strict';
  const { betik, pdfjs, pdfLib } = BA;
  const mutlak = yol => new URL(yol, location.href).href;

  /* ---------- Açma ---------- */
  async function pdfAc(bytes, ad, secenek) {
    const sec = secenek || {};
    const lib = await pdfjs();
    let js;
    try { js = await lib.getDocument({ data: bytes.slice(0), isEvalSupported: false, password: sec.parola }).promise; }
    catch (e) {
      if (e && e.name === 'PasswordException') {
        const err = new Error(sec.parola ? 'Parola yanlış.' : '"' + ad + '" parola korumalı. Önce "PDF kilidini aç" aracıyla parolayı kaldırın.');
        err.parolali = true; throw err;
      }
      throw new Error('"' + ad + '" açılamadı: dosya bozuk ya da PDF değil.');
    }
    let lb = null;
    if (sec.pdfLib !== false) {
      const PL = await pdfLib();
      try { lb = await PL.PDFDocument.load(bytes, { updateMetadata: false }); }
      catch (e) {
        js.destroy();
        if (/encrypt/i.test(e.message)) { const err = new Error('"' + ad + '" düzenlemeye karşı kısıtlanmış (şifreli). Önce "PDF kilidini aç" aracıyla kısıtlamayı kaldırın.'); err.kisitli = true; throw err; }
        throw new Error('"' + ad + '" işlenemedi: ' + e.message + '.');
      }
    }
    return { js, lb, bytes, ad, sayfaSayisi: js.numPages, imzali: imzaVarMi(bytes) };
  }

  function imzaVarMi(bytes) {
    const n = Math.min(bytes.length, 40 * 1024 * 1024);
    let s = '';
    for (let i = 0; i < n; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(n, i + 0x8000)));
    return /\/ByteRange\s*\[/.test(s) && /\/(adbe\.pkcs7|ETSI\.CAdES|Sig\b)/.test(s);
  }

  /* ---------- Yazı tipi (Türkçe karakterler için Tinos) ---------- */
  const fontOnbellek = {};
  async function fontBayt(ad) {
    if (!fontOnbellek[ad]) fontOnbellek[ad] = fetch('fonts/' + ad + '.ttf').then(r => { if (!r.ok) throw new Error('Yazı tipi yüklenemedi.'); return r.arrayBuffer(); });
    return fontOnbellek[ad];
  }
  async function fontGom(doc, ad) {
    await betik('vendor/fontkit.umd.min.js');
    doc.registerFontkit(window.fontkit);
    return doc.embedFont(await fontBayt(ad || 'Tinos-Regular'), { subset: false });
  }

  /* ---------- Döndürülmüş sayfada konum ----------
     Görsel koordinat: sayfanın ekranda göründüğü hâliyle sol üst köşeden, punto cinsinden.
     Döndürülmüş sayfada (/Rotate 90, 180, 270) PDF kullanıcı koordinatına çevrilir. */
  function sayfaKutusu(sayfa) {
    const k = sayfa.getCropBox ? sayfa.getCropBox() : sayfa.getMediaBox();
    const r = ((sayfa.getRotation().angle % 360) + 360) % 360;
    return { x0: k.x, y0: k.y, w: k.width, h: k.height, r, gen: r % 180 ? k.height : k.width, yuk: r % 180 ? k.width : k.height };
  }
  function kullaniciNoktasi(kutu, vx, vy) {
    const { x0, y0, w, h, r } = kutu;
    if (r === 90) return { x: x0 + vy, y: y0 + vx };
    if (r === 180) return { x: x0 + w - vx, y: y0 + vy };
    if (r === 270) return { x: x0 + w - vy, y: y0 + h - vx };
    return { x: x0 + vx, y: y0 + h - vy };
  }
  /* Görsel dikdörtgenin sol alt köşesi ve döndürme açısı: pdf-lib çizimleri bu noktadan, bu açıyla yapılır */
  function cizimYeri(kutu, vx, vy, vw, vh) {
    const p = kullaniciNoktasi(kutu, vx, vy + vh);
    return { x: p.x, y: p.y, aci: kutu.r };
  }

  /* ---------- qpdf (WebAssembly) ---------- */
  async function qpdf(girdi, argumanlar) {
    await betik('vendor/qpdf/qpdf.js');
    const mesajlar = [];
    const q = await window.Module({ locateFile: () => mutlak('vendor/qpdf/qpdf.wasm'), noInitialRun: true, print: s => mesajlar.push(s), printErr: s => mesajlar.push(s) });
    q.FS.writeFile('/girdi.pdf', girdi);
    let kod;
    try { kod = q.callMain(argumanlar.map(a => a === '{girdi}' ? '/girdi.pdf' : a === '{cikti}' ? '/cikti.pdf' : a)); }
    catch (e) { kod = typeof e.status === 'number' ? e.status : 2; }
    let cikti = null;
    try { cikti = q.FS.readFile('/cikti.pdf'); } catch (e) { /* çıktı yok */ }
    // qpdf çıkış kodları: 0 başarı, 2 hata, 3 uyarılarla başarı
    return { kod, cikti: (kod === 0 || kod === 3) ? cikti : null, mesajlar };
  }

  /* ---------- Sayfa görüntüsü ---------- */
  async function sayfaCiz(js, no, dpi, enFazlaPiksel) {
    const s = await js.getPage(no + 1);
    let olcek = (dpi || 150) / 72;
    const v1 = s.getViewport({ scale: 1 });
    const sinir = enFazlaPiksel || 5000;
    if (Math.max(v1.width, v1.height) * olcek > sinir) olcek = sinir / Math.max(v1.width, v1.height);
    const v = s.getViewport({ scale: olcek });
    const c = document.createElement('canvas');
    c.width = Math.floor(v.width); c.height = Math.floor(v.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    await s.render({ canvasContext: ctx, viewport: v }).promise;
    return { canvas: c, olcek, sayfa: s, viewport: v, gen: v1.width, yuk: v1.height };
  }
  function kanvasBayt(c, tur, kalite) {
    return new Promise((coz, red) => c.toBlob(b => b ? b.arrayBuffer().then(a => coz(new Uint8Array(a))) : red(new Error('Görüntü oluşturulamadı.')), tur || 'image/jpeg', kalite || 0.9));
  }

  /* ---------- OCR (Tesseract, Türkçe) ---------- */
  let ocrIsci = null, ocrIlerle = null;
  async function ocrHazirla(ilerle) {
    if (ocrIsci) return ocrIsci;
    ocrIsci = (async () => {
      if (ilerle) ilerle('OCR motoru yükleniyor');
      await betik('vendor/tesseract/tesseract.min.js');
      // Türkçe dil verisi vendor/tesseract/tur-veri.js içinde gömülü gelir. İşçinin dil dosyası isteğini
      // ağa çıkmadan bu veriyle yanıtlayan küçük bir sarmalayıcı işçi kurulur.
      const sarmal = [
        'self.window = self;',
        'importScripts(' + JSON.stringify(mutlak('vendor/tesseract/tur-veri.js')) + ');',
        'const _veri = (() => { const s = atob(self.TUR_VERI); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; })();',
        'const _fetch = self.fetch.bind(self);',
        'self.fetch = (u, o) => /tur\\.traineddata(\\.gz)?$/.test(String(u)) ? Promise.resolve(new Response(_veri.slice(0))) : _fetch(u, o);',
        'importScripts(' + JSON.stringify(mutlak('vendor/tesseract/worker.min.js')) + ');'
      ].join('\n');
      const isciUrl = URL.createObjectURL(new Blob([sarmal], { type: 'text/javascript' }));
      const w = await window.Tesseract.createWorker('tur', 1, {
        workerPath: isciUrl, workerBlobURL: false,
        corePath: mutlak('vendor/tesseract/'),
        langPath: mutlak('vendor/tesseract'),
        cacheMethod: 'none', gzip: true,
        logger: m => { if (ocrIlerle && m && m.status === 'recognizing text' && typeof m.progress === 'number') ocrIlerle(m.progress); }
      });
      await w.setParameters({ preserve_interword_spaces: '1' });
      return w;
    })();
    ocrIsci.catch(() => { ocrIsci = null; });
    return ocrIsci;
  }
  /* Bir görüntüyü tanır; kelimeleri piksel koordinatlarıyla döndürür */
  async function ocrTani(kanvas, ilerle) {
    const w = await ocrHazirla();
    ocrIlerle = ilerle || null;
    let data;
    try { ({ data } = await w.recognize(kanvas, {}, { text: true, blocks: true })); }
    finally { ocrIlerle = null; }
    let kelimeler = data.words;
    if (!kelimeler || !kelimeler.length) {
      kelimeler = [];
      for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const k of l.words || []) kelimeler.push(k);
    }
    const satirlar = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) satirlar.push(l);
    return { metin: data.text || '', kelimeler: kelimeler.filter(k => k.text && k.text.trim()), satirlar };
  }

  /* ---------- Metin çıkarma ----------
     Sayfanın metin öğelerini görsel koordinata (sol üst köşeden, punto) çevirir; kalın/italik bilgisini yazı tipi adından çıkarır. */
  async function metinOgeleri(js, no) {
    const s = await js.getPage(no + 1);
    const v = s.getViewport({ scale: 1 });
    const tc = await s.getTextContent({ includeMarkedContent: false });
    let opList = null;
    const ogeler = [];
    for (const it of tc.items) {
      if (!('str' in it) || !it.str) continue;
      const [a, b, c, d, e, f] = it.transform;
      const boyut = Math.hypot(c, d) || Math.hypot(a, b) || 10;
      const [vx, vy] = v.convertToViewportPoint(e, f);
      let ad = '';
      try {
        if (!opList) { opList = await s.getOperatorList(); }
        const fo = s.commonObjs.has(it.fontName) ? s.commonObjs.get(it.fontName) : null;
        ad = fo ? (fo.name || '') : '';
      } catch (er) { ad = ''; }
      const stil = tc.styles[it.fontName] || {};
      ogeler.push({
        metin: it.str, x: vx, y: vy, gen: it.width, boyut,
        kalin: /bold|black|heavy|semibold|demi/i.test(ad), italik: /italic|oblique/i.test(ad),
        font: /times|serif|roman/i.test(ad + ' ' + (stil.fontFamily || '')) ? 'Times New Roman' : /calibri/i.test(ad) ? 'Calibri' : /arial|helvetica|sans/i.test(ad + ' ' + (stil.fontFamily || '')) ? 'Arial' : 'Times New Roman',
        dikey: Math.abs(b) > Math.abs(a) * 2
      });
    }
    return { ogeler, gen: v.width, yuk: v.height };
  }

  /* OCR kelimelerini aynı öğe biçimine çevirir (punto) */
  function ocrOgeleri(kelimeler, olcek) {
    return kelimeler.map(k => {
      const b = k.bbox;
      const yuk = (b.y1 - b.y0) / olcek;
      return { metin: k.text, x: b.x0 / olcek, y: b.y1 / olcek - yuk * 0.2, gen: (b.x1 - b.x0) / olcek, boyut: Math.max(6, yuk * 1.15), kalin: !!k.is_bold, italik: !!k.is_italic, font: 'Times New Roman', ocr: true };
    });
  }

  /* Öğeleri satırlara toplar: aynı taban çizgisine yakın öğeler bir satırdır */
  function satirlaraBol(ogeler) {
    const yatay = ogeler.filter(o => !o.dikey).sort((a, b) => a.y - b.y || a.x - b.x);
    const satirlar = [];
    for (const o of yatay) {
      const s = satirlar.find(x => Math.abs(x.y - o.y) < Math.max(2, Math.min(x.boyut, o.boyut) * 0.45));
      if (s) { s.ogeler.push(o); s.boyut = Math.max(s.boyut, o.boyut); }
      else satirlar.push({ y: o.y, boyut: o.boyut, ogeler: [o] });
    }
    for (const s of satirlar) {
      s.ogeler.sort((a, b) => a.x - b.x);
      s.x = s.ogeler[0].x;
      const son = s.ogeler[s.ogeler.length - 1];
      s.sag = son.x + son.gen;
    }
    satirlar.sort((a, b) => a.y - b.y);
    return satirlar;
  }

  /* Satırı, aralarındaki boşluğa göre parçalara ayırır: boşluk, sekme ya da sütun */
  function satirParcalari(s, sutunEsigi) {
    const parcalar = [];
    let onceki = null;
    for (const o of s.ogeler) {
      if (onceki) {
        const bosluk = o.x - (onceki.x + onceki.gen);
        if (bosluk > (sutunEsigi || 2.2) * o.boyut) parcalar.push({ tur: 'sutun', bosluk });
        else if (bosluk > o.boyut * 0.12 && !/\s$/.test(onceki.metin) && !/^\s/.test(o.metin)) parcalar.push({ tur: 'bosluk' });
      }
      parcalar.push({ tur: 'oge', oge: o });
      onceki = o;
    }
    return parcalar;
  }

  window.PY = { pdfAc, imzaVarMi, fontGom, sayfaKutusu, kullaniciNoktasi, cizimYeri, qpdf, sayfaCiz, kanvasBayt, ocrHazirla, ocrTani, metinOgeleri, ocrOgeleri, satirlaraBol, satirParcalari, mutlak };
})();
