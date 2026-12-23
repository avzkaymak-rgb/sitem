/* Optimize ve güvenlik araçları: OCR, küçült, parola koy, kilidi aç. */
(function () {
  'use strict';
  const { el, pdfLib, kokAd, okuDosya, aralikCoz, boyutYaz } = BA;
  const ad = (ctx, ek) => kokAd(ctx.durum.dosyalar[0].name) + (ek ? '-' + ek : '') + '.pdf';
  const kaydet = async d => { d.setProducer('Belge araçları (tarayıcıda)'); return d.save({ useObjectStreams: true }); };
  const yuzde = (a, b) => Math.round((1 - a / b) * 100);

  /* ---------- OCR ---------- */
  ARAC.ekle({
    id: 'ocr', ad: 'OCR: taranmış PDF\'i aranabilir yap', grup: 'optimize',
    ozet: 'Taranmış sayfalardaki yazıyı tanır; görünüm aynı kalır, metin seçilebilir ve aranabilir olur.',
    aciklama: 'Sayfanın görüntüsüne dokunmadan altına görünmez bir metin katmanı ekler. Böylece taranmış dilekçe ya da bilirkişi raporunda Ctrl+F ile arama yapabilir, metni kopyalayabilirsiniz. Türkçe tanıma kullanılır.',
    adimlar: ['Taranmış PDF\'i bırakın. Fotoğraf ya da TIFF ise önce "Görselden PDF" aracıyla PDF yapın.', '"Metni tanı" deyin. Sayfa başına birkaç saniye ile yarım dakika arası sürer; ilk kullanımda tanıma motoru yüklenir.', 'Aranabilir PDF\'i ve isterseniz düz metni indirin.'],
    secenekler: [
      { id: 'atla', tur: 'onay', etiket: 'Zaten seçilebilir metni olan sayfaları atla', varsayilan: true },
      { id: 'dpi', tur: 'secim', etiket: 'Tanıma kalitesi', varsayilan: '300', secenekler: [['300', 'Yüksek (önerilen)'], ['200', 'Hızlı']] },
      { id: 'txt', tur: 'onay', etiket: 'Tanınan metni ayrıca .txt dosyası olarak ver', varsayilan: true },
      { id: 'aralik', tur: 'metin', etiket: 'Sayfalar', ipucu: 'Boş bırakırsanız tümü; örn. 1-5' }
    ],
    sinirlar: [
      'Tanıma doğruluğu taramanın netliğine bağlıdır. El yazısı, mühür ve imza okunmaz; soluk ya da eğik taramalarda hata artar. Tanınan metni önemli işlerde aslıyla karşılaştırın.',
      'Sayfanın görüntüsü değişmez; dosya boyutu biraz artar.',
      'E-imzalı bir PDF\'e metin katmanı eklemek imzayı geçersiz kılar.'
    ],
    onizlemeSayfa: 4,
    dugme: 'Metni tanı',
    async calistir(ctx, ayar) {
      const PL = await pdfLib();
      const b = ctx.durum.belge;
      const d = await PL.PDFDocument.load(b.bytes, { updateMetadata: false });
      const font = await PY.fontGom(d, 'Tinos-Regular');
      const karakterler = new Set(font.getCharacterSet());
      const sayfalar = d.getPages();
      const secim = aralikCoz(ayar.aralik, sayfalar.length);
      const dpi = parseInt(ayar.dpi, 10) || 300;
      const metinler = [];
      let taninan = 0, atlanan = 0, bos = 0;
      await PY.ocrHazirla(m => ctx.ilerle(m, 0));
      for (let k = 0; k < secim.length; k++) {
        const i = secim[k];
        const durum = (k + 1) + ' / ' + secim.length + ' (sayfa ' + (i + 1) + ')';
        if (ayar.atla) {
          const { ogeler } = await PY.metinOgeleri(b.js, i);
          const uzunluk = ogeler.reduce((t, o) => t + o.metin.trim().length, 0);
          if (uzunluk > 30) { atlanan++; metinler.push('--- Sayfa ' + (i + 1) + ' (özgün metin) ---\n' + PY.satirlaraBol(ogeler).map(s => s.ogeler.map(o => o.metin).join(' ')).join('\n')); continue; }
        }
        ctx.ilerle('Sayfa çiziliyor: ' + durum, k / secim.length);
        const r = await PY.sayfaCiz(b.js, i, dpi, 5200);
        ctx.ilerle('Metin tanınıyor: ' + durum, k / secim.length);
        const sonuc = await PY.ocrTani(r.canvas, p => ctx.ilerle(null, (k + p) / secim.length));
        r.canvas.width = 0;
        metinler.push('--- Sayfa ' + (i + 1) + ' ---\n' + sonuc.metin.trim());
        if (!sonuc.kelimeler.length) { bos++; continue; }
        gorunmezMetin(PL, sayfalar[i], font, karakterler, sonuc.kelimeler, r.olcek);
        taninan++;
      }
      ctx.ilerle('Kaydediliyor', 1);
      const veri = await kaydet(d);
      const ciktilar = [{ ad: ad(ctx, 'ocr'), veri, etiket: 'Aranabilir PDF\'i indir' }];
      if (ayar.txt) ciktilar.push({ ad: kokAd(ctx.durum.dosyalar[0].name) + '-ocr.txt', veri: new Blob(['﻿' + metinler.join('\n\n')], { type: 'text/plain;charset=utf-8' }), etiket: 'Metni .txt olarak indir' });
      const mesajlar = [];
      if (bos) mesajlar.push(bos + ' sayfada okunabilir yazı bulunamadı.');
      if (!taninan && atlanan) mesajlar.push('Seçilen sayfaların hepsinde zaten metin var. Yine de tanıma yapmak için "Zaten seçilebilir metni olan sayfaları atla" seçeneğini kaldırın.');
      const ozet = taninan + ' sayfada metin tanındı' + (atlanan ? ', ' + atlanan + ' sayfada zaten metin olduğu için atlandı' : '') + '. Önizlemede metni fareyle seçebilirsiniz.';
      const html = el('details', { class: 'metin-onizleme' }, el('summary', { text: 'Tanınan metni göster' }), el('pre', { text: metinler.join('\n\n').slice(0, 20000) }));
      return { ciktilar, onizlemePdf: veri, ozet, mesajlar, html };
    }
  });

  /* OCR kelimelerini sayfaya görünmez metin olarak yazar. Kelimenin genişliği yatay ölçekleme ile kutusuna oturtulur;
     böylece seçim ve arama vurgusu görüntüdeki kelimenin üstüne düşer. */
  function gorunmezMetin(PL, sayfa, font, karakterler, kelimeler, olcek) {
    const kutu = PY.sayfaKutusu(sayfa);
    const { PDFOperator, PDFNumber, PDFOperatorNames: O } = PL;
    sayfa.pushOperators(PL.pushGraphicsState(), PL.setTextRenderingMode(PL.TextRenderingMode.Invisible));
    for (const k of kelimeler) {
      const metin = Array.from(k.text.normalize('NFC')).filter(c => karakterler.has(c.codePointAt(0))).join('').trim();
      if (!metin) continue;
      const b = k.bbox;
      const g = (b.x1 - b.x0) / olcek, y = (b.y1 - b.y0) / olcek;
      if (g <= 0 || y <= 0) continue;
      const boyut = Math.max(2, y);
      const dogal = font.widthOfTextAtSize(metin, boyut);
      const tz = Math.max(20, Math.min(400, dogal ? g / dogal * 100 : 100));
      const taban = b.y1 / olcek - y * 0.2;
      const p = PY.kullaniciNoktasi(kutu, b.x0 / olcek, taban);
      sayfa.pushOperators(PDFOperator.of(O.SetTextHorizontalScaling, [PDFNumber.of(Math.round(tz * 10) / 10)]));
      sayfa.drawText(metin + ' ', { x: p.x, y: p.y, size: boyut, font, rotate: PL.degrees(kutu.r) });
    }
    sayfa.pushOperators(PDFOperator.of(O.SetTextHorizontalScaling, [PDFNumber.of(100)]), PL.popGraphicsState());
  }
  BA.gorunmezMetin = gorunmezMetin;

  /* ---------- Küçült (sıkıştır) ---------- */
  const SEVIYE = {
    guclu: { px: 1250, kalite: 0.5, ad: 'En küçük' },
    onerilen: { px: 1800, kalite: 0.65, ad: 'Önerilen' },
    hafif: { px: 2600, kalite: 0.8, ad: 'Hafif' }
  };
  ARAC.ekle({
    id: 'kucult', ad: 'PDF küçült (sıkıştır)', grup: 'optimize',
    ozet: 'Taranmış ve resimli PDF\'lerin boyutunu, okunabilirliği koruyarak düşürür.',
    aciklama: 'Belgedeki resimleri yeniden sıkıştırır ve dosya yapısını sadeleştirir. UYAP ve e-posta boyut sınırlarına takılan taranmış belgeler için uygundur.',
    adimlar: ['PDF\'i bırakın.', 'Sıkıştırma düzeyini seçin. "Önerilen" çoğu taranmış belge için yeterlidir.', '"Küçült" deyin. Yeni boyut ve kazanç burada yazar; önizlemeden okunabilirliği kontrol edin.'],
    secenekler: [
      { id: 'seviye', tur: 'secim', etiket: 'Sıkıştırma düzeyi', varsayilan: 'onerilen', secenekler: [['guclu', 'En küçük dosya (kalite düşer)'], ['onerilen', 'Önerilen (iyi kalite, iyi sıkıştırma)'], ['hafif', 'Hafif (yüksek kalite)']] },
      { id: 'gri', tur: 'onay', etiket: 'Renkli resimleri siyah-beyaza (gri tonlamaya) çevir', varsayilan: false }
    ],
    sinirlar: [
      'Yalnızca metin içeren, zaten iyi sıkıştırılmış PDF\'ler fazla küçülmez.',
      'CMYK renkli ve özel kodlu resimlere dokunulmaz; bu resimler olduğu gibi kalır.',
      'E-imzalı bir PDF\'i küçültmek imzayı geçersiz kılar.'
    ],
    onizlemeSayfa: 4,
    dugme: 'Küçült',
    async calistir(ctx, ayar) {
      const PL = await pdfLib();
      const ilk = ctx.durum.belge.bytes;
      const sev = SEVIYE[ayar.seviye] || SEVIYE.onerilen;
      const d = await PL.PDFDocument.load(ilk, { updateMetadata: false });
      const istatistik = await resimleriSikistir(PL, d, sev, !!ayar.gri, (m, o) => ctx.ilerle(m, o * 0.8));
      for (const s of d.getPages()) s.node.delete(PL.PDFName.of('Thumb'));
      ctx.ilerle('Dosya yapısı sadeleştiriliyor', 0.85);
      const a = await kaydet(d);
      let en = a;
      try {
        const q = await PY.qpdf(a, ['--object-streams=generate', '--compress-streams=y', '--recompress-flate', '--compression-level=9', '--remove-unreferenced-resources=yes', '{girdi}', '{cikti}']);
        if (q.cikti && q.cikti.length < en.length) en = q.cikti;
      } catch (e) { /* qpdf yüklenemezse pdf-lib çıktısı kullanılır */ }
      const bilgi = [istatistik.degisen + ' resim yeniden sıkıştırıldı' + (istatistik.atlanan ? ', ' + istatistik.atlanan + ' resme dokunulmadı' : '') + '.'];
      if (en.length >= ilk.length * 0.97) {
        return { ozet: 'Bu dosya zaten iyi sıkıştırılmış; anlamlı ölçüde küçültülemedi (' + boyutYaz(ilk.length) + ').', bilgi, ciktilar: [] };
      }
      return {
        ciktilar: [{ ad: ad(ctx, 'kucuk'), veri: en }], onizlemePdf: en, bilgi,
        ozet: boyutYaz(ilk.length) + ' → ' + boyutYaz(en.length) + ' (%' + yuzde(en.length, ilk.length) + ' daha küçük).'
      };
    }
  });

  function bilesenSayisi(PL, d, cs) {
    if (!cs) return 0;
    if (cs instanceof PL.PDFName) return { DeviceRGB: 3, DeviceGray: 1, CalRGB: 3, CalGray: 1 }[cs.asString().slice(1)] || 0;
    if (cs instanceof PL.PDFArray) {
      const tur = cs.lookup(0);
      const t = tur && tur.asString ? tur.asString().slice(1) : '';
      if (t === 'ICCBased') {
        const st = cs.lookup(1);
        const n = st && st.dict && st.dict.lookup(PL.PDFName.of('N'));
        const v = n && n.asNumber ? n.asNumber() : 0;
        return v === 3 || v === 1 ? v : 0;
      }
      if (t === 'CalRGB') return 3;
      if (t === 'CalGray') return 1;
    }
    return 0;
  }

  async function resimleriSikistir(PL, d, sev, gri, ilerle) {
    const { PDFName, PDFRawStream, PDFArray } = PL;
    const N = n => PDFName.of(n);
    const adaylar = [];
    for (const [ref, obj] of d.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream)) continue;
      const dict = obj.dict;
      const tip = dict.lookup(N('Subtype'));
      if (!tip || tip.asString() !== '/Image') continue;
      adaylar.push([ref, obj]);
    }
    let degisen = 0, atlanan = 0;
    for (let i = 0; i < adaylar.length; i++) {
      const [ref, obj] = adaylar[i];
      ilerle('Resimler sıkıştırılıyor: ' + (i + 1) + ' / ' + adaylar.length, i / Math.max(1, adaylar.length));
      try {
        const yeni = await resimSikistir(PL, d, obj, sev, gri);
        if (yeni) { d.context.assign(ref, yeni); degisen++; } else atlanan++;
      } catch (e) { atlanan++; }
    }
    return { degisen, atlanan };

    async function resimSikistir(PL, d, obj, sev, gri) {
      const dict = obj.dict;
      const sayi = k => { const v = dict.lookup(N(k)); return v && v.asNumber ? v.asNumber() : undefined; };
      const w = sayi('Width'), h = sayi('Height'), bpc = sayi('BitsPerComponent');
      if (!w || !h || bpc !== 8) return null;
      if (dict.lookup(N('ImageMask')) || dict.lookup(N('Decode')) || dict.lookup(N('Mask')) instanceof PDFArray) return null;
      if (obj.contents.length < 24 * 1024) return null;
      let filtre = dict.lookup(N('Filter'));
      if (filtre instanceof PDFArray) filtre = filtre.size() === 1 ? filtre.lookup(0) : null;
      const f = filtre ? filtre.asString().slice(1) : '';
      const n = bilesenSayisi(PL, d, dict.lookup(N('ColorSpace')));
      if (!n) return null;
      let kaynak;
      if (f === 'DCTDecode') {
        kaynak = await createImageBitmap(new Blob([obj.contents], { type: 'image/jpeg' }));
      } else if (f === 'FlateDecode' || f === '') {
        const parm = dict.lookup(N('DecodeParms'));
        if (parm && parm.lookup && parm.lookup(N('Predictor')) && parm.lookup(N('Predictor')).asNumber() > 1) return null;
        const ham = f ? PL.decodePDFRawStream(obj).decode() : obj.contents;
        if (ham.length < w * h * n) return null;
        const id = new ImageData(w, h);
        const p = id.data;
        for (let j = 0, k = 0; j < w * h; j++, k += n) {
          const o = j * 4;
          if (n === 3) { p[o] = ham[k]; p[o + 1] = ham[k + 1]; p[o + 2] = ham[k + 2]; } else { p[o] = p[o + 1] = p[o + 2] = ham[k]; }
          p[o + 3] = 255;
        }
        kaynak = await createImageBitmap(id);
      } else return null;
      const olcek = Math.min(1, sev.px / Math.max(w, h));
      const yw = Math.max(1, Math.round(w * olcek)), yh = Math.max(1, Math.round(h * olcek));
      const c = document.createElement('canvas');
      c.width = yw; c.height = yh;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, yw, yh);
      g.imageSmoothingQuality = 'high';
      g.drawImage(kaynak, 0, 0, yw, yh);
      if (kaynak.close) kaynak.close();
      if (gri && n === 3) {
        const id = g.getImageData(0, 0, yw, yh), p = id.data;
        for (let o = 0; o < p.length; o += 4) { const y = Math.round(p[o] * 0.299 + p[o + 1] * 0.587 + p[o + 2] * 0.114); p[o] = p[o + 1] = p[o + 2] = y; }
        g.putImageData(id, 0, 0);
      }
      const jpeg = await PY.kanvasBayt(c, 'image/jpeg', sev.kalite);
      c.width = 0;
      if (jpeg.length > obj.contents.length * 0.9) return null;
      const yeniDict = d.context.obj({ Type: 'XObject', Subtype: 'Image', Width: yw, Height: yh, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' });
      for (const k of ['SMask', 'Interpolate', 'Intent', 'OC', 'Metadata']) { const v = dict.get(N(k)); if (v) yeniDict.set(N(k), v); }
      return PDFRawStream.of(yeniDict, jpeg);
    }
  }

  /* ---------- Parola koy ---------- */
  ARAC.ekle({
    id: 'koru', ad: 'PDF\'e parola koy', grup: 'guvenlik',
    ozet: 'PDF\'i açılış parolasıyla şifreler; yazdırma ve kopyalamayı kısıtlayabilir.',
    aciklama: 'AES-256 ile şifreler. Parolayı bilmeyen dosyayı açamaz. Müvekkile e-postayla belge gönderirken parolayı ayrı bir kanaldan (telefon, SMS) iletin.',
    girdi: { kabul: '.pdf,application/pdf', uzanti: '.pdf', ac: false },
    adimlar: ['PDF\'i bırakın.', 'Parolayı iki kez yazın; isterseniz yazdırma ve kopyalamayı kapatın.', '"Şifrele" deyin ve şifreli dosyayı indirin.'],
    secenekler: [
      { id: 'p1', tur: 'parola', etiket: 'Açılış parolası' },
      { id: 'p2', tur: 'parola', etiket: 'Parola (tekrar)' },
      { id: 'yazdir', tur: 'onay', etiket: 'Yazdırmaya izin ver', varsayilan: true },
      { id: 'kopyala', tur: 'onay', etiket: 'Metin kopyalamaya izin ver', varsayilan: true },
      { id: 'degistir', tur: 'onay', etiket: 'Değişikliğe izin ver', varsayilan: false }
    ],
    sinirlar: ['Parolayı unutursanız dosya açılamaz; bu sayfa parolayı hiçbir yerde saklamaz.', 'Yazdırma ve kopyalama kısıtlamalarına her PDF programı uymaz; asıl koruma açılış parolasıdır.'],
    hazirMi: ctx => !!ctx.ayar.p1 && ctx.ayar.p1 === ctx.ayar.p2,
    ayarDegisti: ctx => ctx.hazir(),
    girdiOnizle: false,
    dugme: 'Şifrele',
    async calistir(ctx, ayar) {
      if (!ayar.p1 || ayar.p1 !== ayar.p2) throw new Error('Parolalar aynı değil.');
      const girdi = new Uint8Array(await okuDosya(ctx.durum.dosyalar[0]));
      const sahip = ayar.p1 + '-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
      ctx.ilerle('Şifreleniyor', 0.4);
      const q = await PY.qpdf(girdi, ['--encrypt', ayar.p1, sahip, '256', '--print=' + (ayar.yazdir ? 'full' : 'none'), '--extract=' + (ayar.kopyala ? 'y' : 'n'), '--modify=' + (ayar.degistir ? 'all' : 'none'), '--', '{girdi}', '{cikti}']);
      if (!q.cikti) {
        if (q.mesajlar.some(m => /password/i.test(m))) throw new Error('Dosya zaten parola korumalı. Önce "PDF kilidini aç" aracıyla parolayı kaldırın.');
        throw new Error('Şifrelenemedi: ' + (q.mesajlar.slice(-1)[0] || 'bilinmeyen hata'));
      }
      return { ciktilar: [{ ad: ad(ctx, 'sifreli'), veri: q.cikti }], ozet: 'Dosya AES-256 ile şifrelendi. Açarken parolanız sorulacak.', onizlemeEl: el('div', { class: 'bos-onizleme' }, el('h3', { text: 'Şifreli dosya hazır' }), el('p', { text: 'Şifreli dosyanın önizlemesi gösterilmez. İndirdikten sonra bir PDF okuyucuda açıp parolayı deneyin.' })) };
    }
  });

  /* ---------- Kilidi aç ---------- */
  ARAC.ekle({
    id: 'kilit-ac', ad: 'PDF kilidini aç', grup: 'guvenlik',
    ozet: 'Parolasını bildiğiniz PDF\'ten parolayı ve kısıtlamaları kaldırır.',
    aciklama: 'Açılış parolasını bildiğiniz dosyayı parolasız kaydeder. Yalnızca yazdırma ya da kopyalama kısıtlaması olan dosyalarda parola gerekmez.',
    girdi: { kabul: '.pdf,application/pdf', uzanti: '.pdf', ac: false },
    adimlar: ['PDF\'i bırakın.', 'Açılış parolası varsa yazın.', '"Kilidi aç" deyin ve parolasız dosyayı indirin.'],
    secenekler: [{ id: 'parola', tur: 'parola', etiket: 'Parola (biliyorsanız)', yardim: 'Dosya yalnızca kısıtlıysa boş bırakın.' }],
    sinirlar: ['Bilinmeyen bir açılış parolası kırılmaz. Bu aracı yalnızca kullanma hakkınız olan dosyalarda kullanın.'],
    dugme: 'Kilidi aç',
    async calistir(ctx, ayar) {
      const girdi = new Uint8Array(await okuDosya(ctx.durum.dosyalar[0]));
      ctx.ilerle('Şifre çözülüyor', 0.4);
      const q = await PY.qpdf(girdi, ['--decrypt', '--password=' + (ayar.parola || ''), '{girdi}', '{cikti}']);
      if (!q.cikti) {
        const sifreli = /\/Encrypt\b/.test(new TextDecoder('latin1').decode(girdi));
        if (sifreli || q.mesajlar.some(m => /password/i.test(m))) throw new Error(ayar.parola ? 'Parola yanlış. Büyük-küçük harf ve klavye dilini kontrol edip tekrar deneyin.' : 'Bu dosya açılış parolasıyla korunuyor. Parolayı yazıp tekrar deneyin.');
        throw new Error('Kilit açılamadı: ' + (q.mesajlar.slice(-1)[0] || 'bilinmeyen hata'));
      }
      const sifresizdi = !/\/Encrypt\b/.test(new TextDecoder('latin1').decode(girdi));
      return { ciktilar: [{ ad: ad(ctx, 'kilitsiz'), veri: q.cikti }], onizlemePdf: q.cikti, ozet: sifresizdi ? 'Dosya zaten şifresiz görünüyor; yine de yeniden kaydedildi.' : 'Parola ve kısıtlamalar kaldırıldı.' };
    }
  });
})();
