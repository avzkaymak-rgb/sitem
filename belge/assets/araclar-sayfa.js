/* Sayfa araçları: birleştir, böl, sayfa numarası, filigran, kırp. Hepsi pdf-lib ile tarayıcıda çalışır. */
(function () {
  'use strict';
  const { el, pdfLib, kokAd, okuDosya, aralikCoz, araliklarCoz } = BA;

  const yukle = async bytes => (await pdfLib()).PDFDocument.load(bytes, { updateMetadata: false });
  const taze = ctx => yukle(ctx.durum.belge.bytes);
  const ad = (ctx, ek) => kokAd(ctx.durum.dosyalar[0].name) + (ek ? '-' + ek : '') + '.pdf';
  const kaydet = async d => { d.setProducer('Belge araçları (tarayıcıda)'); return d.save({ useObjectStreams: true }); };
  const ARALIK = { id: 'aralik', tur: 'metin', etiket: 'Sayfalar', ipucu: 'Boş bırakırsanız tümü; örn. 2-5, 8', yardim: 'Boş bırakırsanız işlem bütün sayfalara uygulanır.' };
  function hexRenk(PL, hex) {
    const h = String(hex || '#000000').replace('#', '');
    return PL.rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
  }
  /* Görsel (ekranda görünen) koordinatta verilen bir noktayı merkez alarak, görsel açıyla döndürülmüş bir kutunun
     çizim başlangıcını bulur. Döndürülmüş sayfalarda da yazı ekranda düz görünür. */
  function merkezdenCiz(kutu, cx, cy, gen, yuk, aciGorsel) {
    const m = PY.kullaniciNoktasi(kutu, cx, cy);
    const a = ((aciGorsel || 0) + kutu.r) * Math.PI / 180;
    const ox = -gen / 2, oy = -yuk / 2;
    return { x: m.x + ox * Math.cos(a) - oy * Math.sin(a), y: m.y + ox * Math.sin(a) + oy * Math.cos(a), aci: (aciGorsel || 0) + kutu.r };
  }
  BA.merkezdenCiz = merkezdenCiz; BA.hexRenk = hexRenk;

  /* ---------- Birleştir ---------- */
  ARAC.ekle({
    id: 'birlestir', ad: 'PDF birleştir', grup: 'duzen',
    ozet: 'Birden çok PDF\'i istediğiniz sırayla tek dosyada toplar.',
    aciklama: 'PDF dosyalarını seçin, sırasını oklarla ayarlayın ve tek PDF olarak indirin. Dilekçe ve eklerini tek dosyada göndermek için uygundur.',
    girdi: { kabul: '.pdf,application/pdf', coklu: true, uzanti: '.pdf', baslik: 'PDF dosyalarını buraya bırakın' },
    adimlar: ['Birleştirmek istediğiniz PDF\'leri bırakın; sonradan başka dosya da ekleyebilirsiniz.', 'Sırayı dosyaların yanındaki oklarla değiştirin.', '"Birleştir" deyin; önizleme, indireceğiniz dosyanın kendisidir.'],
    not: 'Sayfa sayfa seçmek, silmek ya da döndürmek isterseniz "Sayfaları düzenle" aracını kullanın.',
    secenekler: [{ id: 'yerimi', tur: 'onay', etiket: 'Her dosyanın başına yer imi ekle (dosya adıyla)', varsayilan: true }],
    hazirMi: ctx => ctx.durum.dosyalar.length >= 2,
    dugme: 'Birleştir',
    async calistir(ctx, ayar) {
      const PL = await pdfLib();
      const hedef = await PL.PDFDocument.create();
      const yerimleri = [];
      const mesajlar = [];
      const dosyalar = ctx.durum.dosyalar;
      for (let i = 0; i < dosyalar.length; i++) {
        const f = dosyalar[i];
        ctx.ilerle('Ekleniyor: ' + f.name, i / dosyalar.length);
        const b = new Uint8Array(await okuDosya(f));
        let kaynak;
        try { kaynak = await PL.PDFDocument.load(b, { updateMetadata: false }); }
        catch (e) { throw new Error('"' + f.name + '" açılamadı' + (/encrypt/i.test(e.message) ? ': dosya parola ya da kısıtlama ile korunuyor. Önce "PDF kilidini aç" aracını kullanın.' : '.')); }
        if (PY.imzaVarMi(b)) mesajlar.push('"' + f.name + '" e-imzalı; birleştirilmiş dosyada imza geçerli olmaz.');
        const sayfalar = await hedef.copyPages(kaynak, kaynak.getPageIndices());
        if (sayfalar.length) yerimleri.push({ baslik: kokAd(f.name), sayfa: sayfalar[0] });
        sayfalar.forEach(s => hedef.addPage(s));
      }
      if (ayar.yerimi) yerImleriEkle(PL, hedef, yerimleri);
      ctx.ilerle('Kaydediliyor', 1);
      const veri = await kaydet(hedef);
      return { ciktilar: [{ ad: kokAd(dosyalar[0].name) + '-birlesik.pdf', veri }], onizlemePdf: veri, ozet: dosyalar.length + ' dosya, toplam ' + hedef.getPageCount() + ' sayfa.', mesajlar };
    }
  });

  function yerImleriEkle(PL, doc, liste) {
    if (!liste.length) return;
    const ctx = doc.context;
    const kokRef = ctx.nextRef();
    const refler = liste.map(() => ctx.nextRef());
    liste.forEach((y, i) => {
      const d = ctx.obj({ Title: PL.PDFHexString.fromText(y.baslik), Parent: kokRef, Dest: [y.sayfa.ref, 'Fit'] });
      if (i > 0) d.set(PL.PDFName.of('Prev'), refler[i - 1]);
      if (i < liste.length - 1) d.set(PL.PDFName.of('Next'), refler[i + 1]);
      ctx.assign(refler[i], d);
    });
    ctx.assign(kokRef, ctx.obj({ Type: 'Outlines', First: refler[0], Last: refler[refler.length - 1], Count: liste.length }));
    doc.catalog.set(PL.PDFName.of('Outlines'), kokRef);
    doc.catalog.set(PL.PDFName.of('PageMode'), PL.PDFName.of('UseOutlines'));
  }

  /* ---------- Böl ---------- */
  ARAC.ekle({
    id: 'bol', ad: 'PDF böl', grup: 'duzen',
    ozet: 'Bir PDF\'i aralıklara, tek tek sayfalara ya da eşit parçalara ayırır.',
    aciklama: 'Her aralık ayrı bir PDF olur. Yalnızca bazı sayfaları almak için "Seçilen sayfaları çıkar" seçeneğini kullanın.',
    adimlar: ['PDF\'i bırakın.', 'Nasıl bölüneceğini seçin. Aralıkları 1-3, 4-10 biçiminde yazın.', '"Böl" deyin. Birden çok dosya çıkarsa tek tek ya da ZIP olarak indirebilirsiniz.'],
    secenekler: [
      { id: 'mod', tur: 'secim', etiket: 'Bölme biçimi', varsayilan: 'aralik', secenekler: [['aralik', 'Aralıklara göre (her aralık ayrı dosya)'], ['her', 'Her sayfa ayrı dosya'], ['n', 'Eşit parçalar (her N sayfada bir dosya)'], ['cikar', 'Seçilen sayfaları tek dosyada çıkar']] },
      { id: 'araliklar', tur: 'metin', etiket: 'Aralıklar', ipucu: 'örn. 1-3, 4-10, 11-', kosul: a => a.mod === 'aralik', yardim: 'Virgülle ayırdığınız her aralık ayrı bir dosya olur.' },
      { id: 'secim', tur: 'metin', etiket: 'Çıkarılacak sayfalar', ipucu: 'örn. 1, 3-5, 9', kosul: a => a.mod === 'cikar' },
      { id: 'n', tur: 'sayi', etiket: 'Her dosyada kaç sayfa olsun', varsayilan: 2, min: 1, kosul: a => a.mod === 'n' }
    ],
    dugme: 'Böl',
    async calistir(ctx, ayar) {
      const PL = await pdfLib();
      const kaynak = await taze(ctx);
      const n = kaynak.getPageCount();
      let gruplar;
      if (ayar.mod === 'her') gruplar = Array.from({ length: n }, (_, i) => [i]);
      else if (ayar.mod === 'n') {
        const k = Math.max(1, Math.floor(ayar.n || 1));
        gruplar = [];
        for (let i = 0; i < n; i += k) gruplar.push(Array.from({ length: Math.min(k, n - i) }, (_, j) => i + j));
      } else if (ayar.mod === 'cikar') {
        if (!String(ayar.secim || '').trim()) throw new Error('Çıkarılacak sayfaları yazın, örneğin 1, 3-5.');
        gruplar = [aralikCoz(ayar.secim, n)];
      } else {
        if (!String(ayar.araliklar || '').trim()) throw new Error('Aralıkları yazın, örneğin 1-3, 4-10.');
        gruplar = araliklarCoz(ayar.araliklar, n);
      }
      const ciktilar = [];
      for (let g = 0; g < gruplar.length; g++) {
        ctx.ilerle('Dosya ' + (g + 1) + ' / ' + gruplar.length, g / gruplar.length);
        const d = await PL.PDFDocument.create();
        (await d.copyPages(kaynak, gruplar[g])).forEach(s => d.addPage(s));
        const s = gruplar[g];
        const etiket = s.length === 1 ? 's' + (s[0] + 1) : ardisik(s) ? 's' + (s[0] + 1) + '-' + (s[s.length - 1] + 1) : 'secilen';
        ciktilar.push({ ad: ad(ctx, etiket), veri: await kaydet(d) });
      }
      return { ciktilar, onizlemePdf: ciktilar[0].veri, ozet: ciktilar.length + ' dosya oluşturuldu. Önizlemede ilk dosya görünüyor.' };
    }
  });
  const ardisik = s => s.every((x, i) => i === 0 || x === s[i - 1] + 1);

  /* ---------- Sayfa numarası ---------- */
  ARAC.ekle({
    id: 'sayfa-no', ad: 'Sayfa numarası ekle', grup: 'ekle',
    ozet: 'Sayfalara istediğiniz konumda ve biçimde numara basar.',
    aciklama: 'Numaraları sayfanın altına ya da üstüne, "Sayfa 3 / 12" gibi biçimlerde ekler. Ek klasörlerinde numarayı istediğiniz sayıdan başlatabilirsiniz.',
    adimlar: ['PDF\'i bırakın.', 'Konumu, biçimi ve başlangıç numarasını seçin.', '"Numara ekle" deyin; önizlemede sonucu görürsünüz.'],
    secenekler: [
      { id: 'konum', tur: 'secim', etiket: 'Konum', varsayilan: 'alt-orta', secenekler: [['alt-orta', 'Alt orta'], ['alt-sag', 'Alt sağ'], ['alt-sol', 'Alt sol'], ['ust-orta', 'Üst orta'], ['ust-sag', 'Üst sağ'], ['ust-sol', 'Üst sol']] },
      { id: 'bicim', tur: 'secim', etiket: 'Biçim', varsayilan: '{n}', secenekler: [['{n}', '3'], ['Sayfa {n}', 'Sayfa 3'], ['{n} / {N}', '3 / 12'], ['Sayfa {n} / {N}', 'Sayfa 3 / 12'], ['- {n} -', '- 3 -']] },
      { id: 'baslangic', tur: 'sayi', etiket: 'İlk numara', varsayilan: 1, min: 0 },
      ARALIK,
      { id: 'boyut', tur: 'sayi', etiket: 'Yazı boyutu (punto)', varsayilan: 10, min: 6, max: 30 },
      { id: 'kenar', tur: 'secim', etiket: 'Kenara uzaklık', varsayilan: '28', secenekler: [['18', 'Yakın (6 mm)'], ['28', 'Normal (10 mm)'], ['42', 'Uzak (15 mm)']] }
    ],
    dugme: 'Numara ekle',
    async calistir(ctx, ayar) {
      const PL = await pdfLib();
      const d = await taze(ctx);
      const font = await PY.fontGom(d, 'Tinos-Regular');
      const sayfalar = d.getPages();
      const secim = aralikCoz(ayar.aralik, sayfalar.length);
      const bas = Number.isFinite(ayar.baslangic) ? Math.floor(ayar.baslangic) : 1;
      const son = bas + secim.length - 1;
      const boyut = Math.min(30, Math.max(6, ayar.boyut || 10));
      const kenar = parseFloat(ayar.kenar) || 28;
      const [dikey, yatay] = ayar.konum.split('-');
      secim.forEach((i, sira) => {
        const s = sayfalar[i];
        const kutu = PY.sayfaKutusu(s);
        const metin = ayar.bicim.replace('{n}', String(bas + sira)).replace('{N}', String(son));
        const g = font.widthOfTextAtSize(metin, boyut);
        const yk = font.heightAtSize(boyut, { descender: false });
        const cx = yatay === 'sol' ? kenar + g / 2 : yatay === 'sag' ? kutu.gen - kenar - g / 2 : kutu.gen / 2;
        const cy = dikey === 'ust' ? kenar + yk / 2 : kutu.yuk - kenar - yk / 2;
        const p = merkezdenCiz(kutu, cx, cy, g, yk, 0);
        s.drawText(metin, { x: p.x, y: p.y, size: boyut, font, color: PL.rgb(0.1, 0.1, 0.1), rotate: PL.degrees(p.aci) });
      });
      const veri = await kaydet(d);
      return { ciktilar: [{ ad: ad(ctx, 'numarali'), veri }], onizlemePdf: veri, ozet: secim.length + ' sayfaya numara eklendi (' + bas + '–' + son + ').' };
    }
  });

  /* ---------- Filigran ---------- */
  ARAC.ekle({
    id: 'filigran', ad: 'Filigran ekle', grup: 'ekle',
    ozet: 'Sayfaların üzerine yarı saydam yazı ya da görsel basar.',
    aciklama: '"ÖRNEKTİR", "TASLAK" ya da "ASLI GİBİDİR" gibi bir yazıyı veya bir logoyu sayfaların ortasına ya da döşeme biçiminde ekler.',
    adimlar: ['PDF\'i bırakın.', 'Yazıyı ya da görseli, saydamlığı ve açıyı seçin.', '"Filigran ekle" deyin; önizlemede sonucu görürsünüz.'],
    secenekler: [
      { id: 'tur', tur: 'secim', etiket: 'Filigran türü', varsayilan: 'metin', secenekler: [['metin', 'Yazı'], ['gorsel', 'Görsel (PNG ya da JPG)']] },
      { id: 'metin', tur: 'metin', etiket: 'Yazı', varsayilan: 'ÖRNEKTİR', kosul: a => a.tur === 'metin' },
      { id: 'boyut', tur: 'sayi', etiket: 'Yazı boyutu (punto)', varsayilan: 60, min: 8, max: 200, kosul: a => a.tur === 'metin' },
      { id: 'renk', tur: 'renk', etiket: 'Renk', varsayilan: '#a1341d', kosul: a => a.tur === 'metin' },
      { id: 'gorsel', tur: 'dosya', etiket: 'Görsel', kabul: 'image/png,image/jpeg', kosul: a => a.tur === 'gorsel' },
      { id: 'olcek', tur: 'secim', etiket: 'Görsel genişliği', varsayilan: '0.4', secenekler: [['0.2', 'Sayfanın %20\'si'], ['0.4', 'Sayfanın %40\'ı'], ['0.7', 'Sayfanın %70\'i']], kosul: a => a.tur === 'gorsel' },
      { id: 'saydam', tur: 'secim', etiket: 'Saydamlık', varsayilan: '0.25', secenekler: [['0.12', 'Çok silik'], ['0.25', 'Silik'], ['0.5', 'Belirgin'], ['1', 'Tam renk']] },
      { id: 'aci', tur: 'secim', etiket: 'Açı', varsayilan: '45', secenekler: [['45', 'Çapraz (45°)'], ['0', 'Yatay'], ['90', 'Dikey']] },
      { id: 'duzen', tur: 'secim', etiket: 'Yerleşim', varsayilan: 'orta', secenekler: [['orta', 'Sayfanın ortasında bir kez'], ['dose', 'Bütün sayfaya döşe']] },
      ARALIK
    ],
    hazirMi: ctx => ctx.ayar.tur !== 'gorsel' || !!ctx.ayar.gorsel,
    ayarDegisti: ctx => ctx.hazir(),
    dugme: 'Filigran ekle',
    async calistir(ctx, ayar) {
      const PL = await pdfLib();
      const d = await taze(ctx);
      const sayfalar = d.getPages();
      const secim = aralikCoz(ayar.aralik, sayfalar.length);
      const opak = parseFloat(ayar.saydam) || 0.25;
      const aci = parseFloat(ayar.aci) || 0;
      let font, resim, metin;
      if (ayar.tur === 'gorsel') {
        if (!ayar.gorsel) throw new Error('Bir görsel seçin.');
        const b = new Uint8Array(await okuDosya(ayar.gorsel));
        resim = (b[0] === 0x89 && b[1] === 0x50) ? await d.embedPng(b) : (b[0] === 0xff && b[1] === 0xd8) ? await d.embedJpg(b) : null;
        if (!resim) throw new Error('Görsel PNG ya da JPG olmalı.');
      } else {
        metin = String(ayar.metin || '').trim();
        if (!metin) throw new Error('Filigran yazısını girin.');
        font = await PY.fontGom(d, 'Tinos-Bold');
      }
      for (const i of secim) {
        const s = sayfalar[i];
        const kutu = PY.sayfaKutusu(s);
        let g, y, boyut;
        if (resim) { g = kutu.gen * (parseFloat(ayar.olcek) || 0.4); y = g * resim.height / resim.width; }
        else {
          boyut = Math.min(200, Math.max(8, ayar.boyut || 60));
          g = font.widthOfTextAtSize(metin, boyut);
          if (ayar.duzen === 'orta') { const sinir = (aci ? Math.hypot(kutu.gen, kutu.yuk) : kutu.gen) * 0.85; if (g > sinir) { boyut *= sinir / g; g = sinir; } }
          y = font.heightAtSize(boyut, { descender: false });
        }
        const merkezler = [];
        if (ayar.duzen === 'dose') {
          const adimX = aci === 90 ? y * 4 + 40 : g * (aci ? 1.0 : 1.2) + 40, adimY = aci === 90 ? g + 40 : aci ? g * 0.75 + 20 : y * 4 + 20;
          for (let sira = 0, cy = adimY / 2; cy < kutu.yuk + adimY / 2; cy += adimY, sira++) for (let cx = sira % 2 ? adimX / 2 : 0; cx < kutu.gen + adimX / 2; cx += adimX) merkezler.push([cx, cy]);
        } else merkezler.push([kutu.gen / 2, kutu.yuk / 2]);
        for (const [cx, cy] of merkezler) {
          const p = merkezdenCiz(kutu, cx, cy, g, y, aci);
          if (resim) s.drawImage(resim, { x: p.x, y: p.y, width: g, height: y, rotate: PL.degrees(p.aci), opacity: opak });
          else s.drawText(metin, { x: p.x, y: p.y, size: boyut, font, color: hexRenk(PL, ayar.renk), rotate: PL.degrees(p.aci), opacity: opak });
        }
      }
      const veri = await kaydet(d);
      return { ciktilar: [{ ad: ad(ctx, 'filigranli'), veri }], onizlemePdf: veri, ozet: secim.length + ' sayfaya filigran eklendi.' };
    }
  });

  /* ---------- Kırp ---------- */
  ARAC.ekle({
    id: 'kirp', ad: 'PDF kırp', grup: 'duzen',
    ozet: 'Sayfa kenarlarındaki boşluğu ya da istenmeyen alanı keser.',
    aciklama: 'Kenarları milimetre olarak kırpar ya da sayfadaki beyaz kenarları kendisi bulur. Kırpılan alan görünmez olur ama dosyadan silinmez; gizli bilgi için "Karart" aracını kullanın.',
    adimlar: ['PDF\'i bırakın.', 'Kenar boşluklarını milimetre olarak girin ya da beyaz kenarları otomatik bulmayı seçin.', '"Kırp" deyin; önizlemede sonucu görürsünüz.'],
    secenekler: [
      { id: 'mod', tur: 'secim', etiket: 'Kırpma biçimi', varsayilan: 'elle', secenekler: [['elle', 'Kenarlardan belirli bir pay kes'], ['oto', 'Beyaz kenarları otomatik bul']] },
      { id: 'ust', tur: 'sayi', etiket: 'Üstten (mm)', varsayilan: 10, min: 0, kosul: a => a.mod === 'elle' },
      { id: 'alt', tur: 'sayi', etiket: 'Alttan (mm)', varsayilan: 10, min: 0, kosul: a => a.mod === 'elle' },
      { id: 'sol', tur: 'sayi', etiket: 'Soldan (mm)', varsayilan: 10, min: 0, kosul: a => a.mod === 'elle' },
      { id: 'sag', tur: 'sayi', etiket: 'Sağdan (mm)', varsayilan: 10, min: 0, kosul: a => a.mod === 'elle' },
      { id: 'pay', tur: 'sayi', etiket: 'Bırakılacak pay (mm)', varsayilan: 5, min: 0, kosul: a => a.mod === 'oto' },
      ARALIK
    ],
    sinirlar: ['Kırpma, sayfanın görünen alanını küçültür. Kesilen kısım dosyada kalır ve bazı programlarda geri açılabilir.'],
    dugme: 'Kırp',
    async calistir(ctx, ayar) {
      const d = await taze(ctx);
      const sayfalar = d.getPages();
      const secim = aralikCoz(ayar.aralik, sayfalar.length);
      const mm = v => (Number.isFinite(v) ? Math.max(0, v) : 0) * 72 / 25.4;
      const mesajlar = [];
      for (let k = 0; k < secim.length; k++) {
        const i = secim[k];
        ctx.ilerle('Sayfa ' + (i + 1), k / secim.length);
        const s = sayfalar[i];
        const kutu = PY.sayfaKutusu(s);
        let L, T, R, B;
        if (ayar.mod === 'oto') {
          const k2 = await beyazKenar(ctx.durum.belge.js, i);
          if (!k2) { mesajlar.push((i + 1) + '. sayfa boş görünüyor; kırpılmadı.'); continue; }
          const pay = mm(ayar.pay);
          L = Math.max(0, k2.sol - pay); T = Math.max(0, k2.ust - pay); R = Math.max(0, kutu.gen - k2.sag - pay); B = Math.max(0, kutu.yuk - k2.alt - pay);
        } else { L = mm(ayar.sol); T = mm(ayar.ust); R = mm(ayar.sag); B = mm(ayar.alt); }
        if (L + R > kutu.gen - 36 || T + B > kutu.yuk - 36) throw new Error((i + 1) + '. sayfa için kırpma payı sayfadan büyük.');
        const a = PY.kullaniciNoktasi(kutu, L, T), b = PY.kullaniciNoktasi(kutu, kutu.gen - R, kutu.yuk - B);
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        s.setCropBox(x, y, Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      }
      const veri = await kaydet(d);
      return { ciktilar: [{ ad: ad(ctx, 'kirpilmis'), veri }], onizlemePdf: veri, ozet: secim.length + ' sayfa kırpıldı.', mesajlar };
    }
  });

  /* Sayfayı düşük çözünürlükte çizip beyaz olmayan alanın sınırlarını punto olarak bulur */
  async function beyazKenar(js, i) {
    const r = await PY.sayfaCiz(js, i, 50);
    const c = r.canvas, w = c.width, h = c.height;
    const p = c.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (p[o] < 235 || p[o + 1] < 235 || p[o + 2] < 235) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    c.width = 0;
    if (x1 < 0) return null;
    return { sol: x0 / r.olcek, ust: y0 / r.olcek, sag: (x1 + 1) / r.olcek, alt: (y1 + 1) / r.olcek };
  }
})();
