/* Dönüştürme araçları: PDF'ten JPG'ye ve Word'e. */
(function () {
  'use strict';
  const { el, betik, pdfLib, pdfMake, kokAd, okuDosya, aralikCoz } = BA;
  const kok = ctx => kokAd(ctx.durum.dosyalar[0].name);
  const OCR_SECENEK = { id: 'ocr', tur: 'onay', etiket: 'Taranmış (metinsiz) sayfalarda OCR ile metni tanı', varsayilan: true, yardim: 'Sayfa başına birkaç saniye sürer.' };
  const ARALIK = { id: 'aralik', tur: 'metin', etiket: 'Sayfalar', ipucu: 'Boş bırakırsanız tümü; örn. 1-5' };

  function base64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /* Bir sayfanın metin öğelerini alır; metin yoksa ve istenmişse OCR yapar */
  async function sayfaOgeleri(ctx, i, ocr, etiket) {
    const js = ctx.durum.belge.js;
    const m = await PY.metinOgeleri(js, i);
    const uzunluk = m.ogeler.reduce((t, o) => t + o.metin.trim().length, 0);
    if (uzunluk > 15 || !ocr) return { ogeler: m.ogeler, gen: m.gen, yuk: m.yuk, ocr: false, bos: uzunluk === 0 };
    ctx.ilerle('OCR: ' + etiket, null);
    await PY.ocrHazirla(t => ctx.ilerle(t, null));
    const r = await PY.sayfaCiz(js, i, 300, 5200);
    const s = await PY.ocrTani(r.canvas);
    r.canvas.width = 0;
    return { ogeler: PY.ocrOgeleri(s.kelimeler, r.olcek), gen: m.gen, yuk: m.yuk, ocr: true, bos: !s.kelimeler.length };
  }

  /* Satırları paragraflara toplar. Satır arası boşluk, girinti, hizalama ve satırın sağ kenara ulaşıp ulaşmadığına bakar. */
  function paragraflar(satirlar, sayfaGen) {
    if (!satirlar.length) return { liste: [], sol: 56, sag: sayfaGen - 56 };
    const sol = Math.min(...satirlar.map(s => s.x));
    const sag = Math.max(...satirlar.map(s => s.sag));
    const gen = Math.max(1, sag - sol);
    const liste = [];
    let p = null, onceki = null;
    for (const s of satirlar) {
      const parcalar = PY.satirParcalari(s);
      const sutunlu = parcalar.some(x => x.tur === 'sutun');
      const orta = (s.x - sol) > s.boyut * 2 && Math.abs((s.x + s.sag) / 2 - (sol + sag) / 2) < gen * 0.04 && (s.sag - s.x) < gen * 0.8;
      const sagaYasli = !orta && Math.abs(s.sag - sag) < s.boyut * 0.6 && (s.x - sol) > gen * 0.35;
      const hiza = orta ? 'orta' : sagaYasli ? 'sag' : 'sol';
      let yeni = !p || sutunlu || p.sutunlu || hiza !== p.hiza || hiza !== 'sol';
      if (!yeni && onceki) {
        const aralik = s.y - onceki.y;
        if (aralik > Math.max(s.boyut, onceki.boyut) * 1.75) yeni = true;
        else if (Math.abs(s.boyut - onceki.boyut) > 1.5) yeni = true;
        else if (onceki.sag < sag - Math.max(onceki.boyut * 4, gen * 0.12)) yeni = true;
        else if (s.x - p.satirlar[0].x > s.boyut * 1.5 && p.satirlar.length > 1) yeni = true;
      }
      if (yeni) {
        p = { satirlar: [], hiza, sutunlu, once: onceki ? Math.max(0, s.y - onceki.y - Math.max(s.boyut, onceki.boyut) * 1.2) : 0 };
        liste.push(p);
      }
      p.satirlar.push({ s, parcalar });
      onceki = s;
    }
    for (const q of liste) {
      const tam = q.satirlar.length > 2 && q.satirlar.slice(0, -1).every(x => x.s.sag > sag - x.s.boyut * 0.8);
      if (tam && q.hiza === 'sol') q.hiza = 'iki';
      q.boyut = Math.max(...q.satirlar.map(x => x.s.boyut));
      const xler = q.satirlar.map(x => x.s.x);
      q.sol = (xler.length > 1 ? Math.min(...xler.slice(1)) : xler[0]) - sol;
      q.ilk = xler[0] - sol - q.sol;
      q.metin = q.satirlar.map(x => x.s.ogeler.map(o => o.metin).join(' ').replace(/\s+/g, ' ').trim()).reduce((a, b) => !a ? b : /\S-$/.test(a) && /^[a-zçğıöşü]/.test(b) ? a.slice(0, -1) + b : a + ' ' + b, '');
      q.kalin = q.satirlar.every(x => x.s.ogeler.every(o => o.kalin || !o.metin.trim()));
    }
    return { liste, sol, sag };
  }

  /* ---------- PDF'ten görsele ---------- */
  ARAC.ekle({
    id: 'pdf-jpg', ad: 'PDF\'ten JPG\'ye', grup: 'pdften',
    ozet: 'Her sayfayı resme çevirir ya da PDF\'teki resimleri çıkarır.',
    aciklama: 'Sayfaları JPG ya da PNG resim olarak kaydeder. "Resimleri çıkar" seçeneği, belgeye gömülü fotoğrafları özgün kalitesinde ayrı dosyalar olarak verir.',
    adimlar: ['PDF\'i bırakın.', 'Sayfaları mı çevireceğinizi yoksa içindeki resimleri mi çıkaracağınızı seçin.', 'Resimleri tek tek ya da ZIP olarak indirin.'],
    secenekler: [
      { id: 'mod', tur: 'secim', etiket: 'İşlem', varsayilan: 'sayfa', secenekler: [['sayfa', 'Her sayfayı resme çevir'], ['cikar', 'Belgedeki resimleri çıkar']] },
      { id: 'bicim', tur: 'secim', etiket: 'Biçim', varsayilan: 'jpg', secenekler: [['jpg', 'JPG (küçük dosya)'], ['png', 'PNG (kayıpsız)']], kosul: a => a.mod === 'sayfa' },
      { id: 'dpi', tur: 'secim', etiket: 'Çözünürlük', varsayilan: '150', secenekler: [['96', 'Ekran (96 dpi)'], ['150', 'Normal (150 dpi)'], ['300', 'Baskı (300 dpi)']], kosul: a => a.mod === 'sayfa' },
      Object.assign({}, ARALIK, { kosul: a => a.mod === 'sayfa' })
    ],
    girdiOnizle: true,
    dugme: 'Dönüştür',
    async calistir(ctx, ayar) {
      const b = ctx.durum.belge;
      const ciktilar = [];
      if (ayar.mod === 'cikar') {
        const PL = await pdfLib();
        const d = await PL.PDFDocument.load(b.bytes, { updateMetadata: false });
        let atlanan = 0, no = 0;
        const N = n => PL.PDFName.of(n);
        for (const [, obj] of d.context.enumerateIndirectObjects()) {
          if (!(obj instanceof PL.PDFRawStream)) continue;
          const dict = obj.dict;
          const tip = dict.lookup(N('Subtype'));
          if (!tip || tip.asString() !== '/Image' || dict.lookup(N('ImageMask'))) continue;
          const w = dict.lookup(N('Width')), h = dict.lookup(N('Height'));
          if (!w || !h || w.asNumber() < 32 || h.asNumber() < 32) continue;
          let f = dict.lookup(N('Filter'));
          if (f instanceof PL.PDFArray) f = f.size() === 1 ? f.lookup(0) : null;
          const fa = f ? f.asString().slice(1) : '';
          try {
            if (fa === 'DCTDecode') { ciktilar.push({ ad: kok(ctx) + '-resim-' + (++no) + '.jpg', veri: obj.contents }); continue; }
            if ((fa === 'FlateDecode' || fa === '') && dict.lookup(N('BitsPerComponent')).asNumber() === 8) {
              const cs = dict.lookup(N('ColorSpace'));
              const n = cs && cs.asString && cs.asString() === '/DeviceGray' ? 1 : cs && cs.asString && cs.asString() === '/DeviceRGB' ? 3 : 0;
              const parm = dict.lookup(N('DecodeParms'));
              if (!n || (parm && parm.lookup && parm.lookup(N('Predictor')))) { atlanan++; continue; }
              const ham = fa ? PL.decodePDFRawStream(obj).decode() : obj.contents;
              const W = w.asNumber(), H = h.asNumber();
              if (ham.length < W * H * n) { atlanan++; continue; }
              const c = document.createElement('canvas'); c.width = W; c.height = H;
              const id = new ImageData(W, H);
              for (let j = 0, k = 0; j < W * H; j++, k += n) { const o = j * 4; id.data[o] = ham[k]; id.data[o + 1] = ham[k + (n === 3 ? 1 : 0)]; id.data[o + 2] = ham[k + (n === 3 ? 2 : 0)]; id.data[o + 3] = 255; }
              c.getContext('2d').putImageData(id, 0, 0);
              ciktilar.push({ ad: kok(ctx) + '-resim-' + (++no) + '.png', veri: await PY.kanvasBayt(c, 'image/png') });
              c.width = 0;
            } else atlanan++;
          } catch (e) { atlanan++; }
        }
        if (!ciktilar.length) return { ozet: 'Bu PDF\'te çıkarılabilir resim bulunamadı.' + (atlanan ? ' ' + atlanan + ' resim desteklenmeyen biçimde.' : ' Taranmış sayfaları resme çevirmek için "Her sayfayı resme çevir" seçeneğini kullanın.'), ciktilar: [] };
        return { ciktilar, ozet: ciktilar.length + ' resim çıkarıldı' + (atlanan ? ', ' + atlanan + ' resim desteklenmeyen biçimde olduğu için atlandı' : '') + '.', onizlemeEl: resimIzgara(ciktilar), zipAdi: kok(ctx) + '-resimler' };
      }
      const secim = aralikCoz(ayar.aralik, b.sayfaSayisi);
      const png = ayar.bicim === 'png';
      for (let k = 0; k < secim.length; k++) {
        const i = secim[k];
        ctx.ilerle('Sayfa ' + (i + 1), k / secim.length);
        const r = await PY.sayfaCiz(b.js, i, parseInt(ayar.dpi, 10) || 150, 7000);
        ciktilar.push({ ad: kok(ctx) + '-sayfa-' + String(i + 1).padStart(String(b.sayfaSayisi).length, '0') + (png ? '.png' : '.jpg'), veri: await PY.kanvasBayt(r.canvas, png ? 'image/png' : 'image/jpeg', 0.88) });
        r.canvas.width = 0;
      }
      return { ciktilar, ozet: ciktilar.length + ' sayfa resme çevrildi.', onizlemeEl: resimIzgara(ciktilar), zipAdi: kok(ctx) + '-sayfalar' };
    }
  });

  function resimIzgara(ciktilar) {
    const kap = el('div', { class: 'sayfalar resim-izgara' });
    for (const c of ciktilar.slice(0, 24)) {
      const url = URL.createObjectURL(new Blob([c.veri], { type: /\.png$/.test(c.ad) ? 'image/png' : 'image/jpeg' }));
      kap.append(el('figure', {}, el('img', { src: url, alt: c.ad }), el('figcaption', { text: c.ad })));
    }
    return el('div', {}, el('div', { class: 'onizleme-ust' }, el('h3', { text: 'Sonuç' }), el('p', { class: 'dosya-meta', text: ciktilar.length + ' resim' })), kap);
  }

  /* ---------- PDF'ten Word'e ---------- */
  ARAC.ekle({
    id: 'pdf-word', ad: 'PDF\'ten Word\'e', grup: 'pdften',
    ozet: 'PDF\'teki metni düzenlenebilir Word belgesine çevirir; taranmış sayfalarda OCR kullanır.',
    aciklama: 'Metni paragraflar, girintiler, hizalama, kalın ve italik yazıyla birlikte .docx dosyasına aktarır. Sayfa düzenini birebir kopyalamaz; amaç metni yeniden düzenleyebilmenizdir.',
    adimlar: ['PDF\'i bırakın.', 'Taranmış sayfalar varsa OCR seçeneğini açık bırakın.', '"Word\'e çevir" deyin ve .docx dosyasını indirin.'],
    secenekler: [OCR_SECENEK, { id: 'resim', tur: 'onay', etiket: 'Metin bulunamayan sayfaları resim olarak ekle', varsayilan: true }, ARALIK],
    sinirlar: [
      'Tablolar sekmeli satırlara, çok sütunlu düzenler tek sütuna dönüşür.',
      'Başlık ve paragraf ayrımı satır aralıklarından tahmin edilir; çıktıyı Word\'de gözden geçirin.',
      'Sayfadaki resimler, logolar ve imzalar aktarılmaz (metinsiz sayfalar dışında).'
    ],
    dugme: 'Word\'e çevir',
    async calistir(ctx, ayar) {
      const b = ctx.durum.belge;
      const secim = aralikCoz(ayar.aralik, b.sayfaSayisi);
      const M = window.BelgeModel;
      const belge = M.yeniBelge();
      let ocrSay = 0, resimSay = 0, ilkSayfa = true;
      for (let k = 0; k < secim.length; k++) {
        const i = secim[k];
        ctx.ilerle('Sayfa ' + (i + 1) + ' okunuyor', k / secim.length);
        const s = await sayfaOgeleri(ctx, i, ayar.ocr, 'sayfa ' + (i + 1));
        if (s.ocr) ocrSay++;
        if (ilkSayfa) { belge.sayfa.gen = s.gen; belge.sayfa.yuk = s.yuk; }
        if (!ilkSayfa) belge.govde.push({ tur: 'sayfaSonu' });
        const satirlar = PY.satirlaraBol(s.ogeler);
        const pr = paragraflar(satirlar, s.gen);
        if (ilkSayfa && pr.liste.length) {
          belge.sayfa.sol = Math.max(28, Math.min(120, pr.sol));
          belge.sayfa.sag = Math.max(28, Math.min(120, s.gen - pr.sag));
          belge.sayfa.ust = Math.max(28, Math.min(100, satirlar[0].y - satirlar[0].boyut));
          belge.sayfa.alt = 40;
        }
        ilkSayfa = false;
        if (!pr.liste.length) {
          if (ayar.resim) {
            const r = await PY.sayfaCiz(b.js, i, 150, 2600);
            const jpg = await PY.kanvasBayt(r.canvas, 'image/jpeg', 0.85);
            r.canvas.width = 0;
            const g = belge.sayfa.gen - belge.sayfa.sol - belge.sayfa.sag;
            const yk = Math.min(belge.sayfa.yuk - belge.sayfa.ust - belge.sayfa.alt - 10, g * s.yuk / s.gen);
            const p = M.yeniParagraf(); p.hiza = 'orta';
            p.parcalar.push({ tur: 'resim', veri: base64(jpg), mime: 'image/jpeg', gen: yk * s.gen / s.yuk, yuk: yk });
            belge.govde.push(p); resimSay++;
          }
          continue;
        }
        for (const q of pr.liste) belge.govde.push(wordParagrafi(M, q, pr, belge.sayfa.sol));
      }
      ctx.ilerle('Word dosyası yazılıyor', 1);
      const veri = await DocxYaz.yaz(belge, JSZip);
      const pdfOnizleme = await PdfYaz.yaz(belge, kok(ctx), 'fonts/').catch(() => null);
      const bilgi = [];
      if (ocrSay) bilgi.push(ocrSay + ' taranmış sayfanın metni OCR ile tanındı; tanıma hatalarına karşı gözden geçirin.');
      if (resimSay) bilgi.push(resimSay + ' sayfada metin bulunamadığı için sayfa resim olarak eklendi.');
      return { ciktilar: [{ ad: kok(ctx) + '.docx', veri }], ozet: 'Word belgesi hazır. Önizleme, Word dosyasının yaklaşık görünümüdür.', bilgi, onizlemePdf: pdfOnizleme };
    }
  });

  function wordParagrafi(M, q, pr, sayfaSol) {
    const p = M.yeniParagraf();
    p.hiza = q.hiza;
    p.once = Math.min(24, Math.round(q.once));
    if (q.hiza === 'sol' || q.hiza === 'iki') { p.solGir = Math.max(0, Math.round(q.sol)); p.ilkSatir = Math.round(q.ilk); }
    const sekmeler = [];
    q.satirlar.forEach((x, n) => {
      if (n > 0) p.parcalar.push({ tur: 'metin', metin: ' ' });
      for (const parca of x.parcalar) {
        if (parca.tur === 'sutun') { p.parcalar.push({ tur: 'sekme' }); continue; }
        if (parca.tur === 'bosluk') { p.parcalar.push({ tur: 'metin', metin: ' ' }); continue; }
        const o = parca.oge;
        const onceki = p.parcalar[p.parcalar.length - 1];
        if (q.sutunlu && onceki && onceki.tur === 'sekme') sekmeler.push({ konum: Math.max(0, Math.round(o.x - pr.sol - p.solGir)), hiza: 'sol' });
        const stil = { font: o.font, boyut: Math.round(o.boyut * 2) / 2, kalin: o.kalin, italik: o.italik };
        const son = p.parcalar[p.parcalar.length - 1];
        if (son && son.tur === 'metin' && son.font === stil.font && son.boyut === stil.boyut && son.kalin === stil.kalin && son.italik === stil.italik) son.metin += o.metin;
        else p.parcalar.push(Object.assign({ tur: 'metin', metin: o.metin }, stil));
      }
    });
    // Ara boşluk parçalarına komşu yazının biçimini ver
    p.parcalar.forEach((x, n) => { if (x.tur === 'metin' && !x.font) { const kom = p.parcalar.slice(0, n).reverse().find(y => y.font) || p.parcalar.find(y => y.font); if (kom) Object.assign(x, { font: kom.font, boyut: kom.boyut, kalin: kom.kalin, italik: kom.italik }); } });
    // Satır sonu tirelemesini kaldır
    for (let n = 0; n < p.parcalar.length - 2; n++) {
      const a = p.parcalar[n], b = p.parcalar[n + 1], c = p.parcalar[n + 2];
      if (a.tur === 'metin' && b.tur === 'metin' && b.metin === ' ' && c.tur === 'metin' && /\S-$/.test(a.metin) && /^[a-zçğıöşü]/.test(c.metin || '')) { a.metin = a.metin.slice(0, -1); b.metin = ''; }
    }
    p.sekmeler = sekmeler;
    return p;
  }

  BA.paragraflar = paragraflar; BA.sayfaOgeleri = sayfaOgeleri;
})();
