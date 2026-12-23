/* Belge araçları arayüzü. Bütün işlemler tarayıcıda yapılır; ağ isteği yalnızca bu sitenin kendi dosyalarına (kitaplıklar, yazı tipleri) gider. */
(function () {
  'use strict';
  const { $, $$, el, pdfjs, pdfLib, pdfMake, utif, boyutYaz, kokAd, okuDosya, yeniId, indir, birakmaAlani, pdfOnizle, hataMetni, ikonDugme } = BA;

  /* ---------- Dönüştürücü listesi (UDF ve Word sekmeleri) ---------- */
  function donusturucu(ayar) {
    const durum = { ogeler: [], secili: null };
    const liste = $('#liste-' + ayar.ad), onizleme = $('#onizleme-' + ayar.ad), toplu = $('#toplu-' + ayar.ad);
    const bosOnizleme = onizleme.firstElementChild;

    async function ekle(dosyalar) {
      for (const f of dosyalar) {
        const o = { id: yeniId(), ad: f.name, boyut: f.size, durum: 'okunuyor', belge: null, pdf: null, hata: null, uyarilar: [], sayfa: null };
        durum.ogeler.push(o);
        ciz();
        try {
          if (!ayar.uzantiUygun(f.name)) throw new Error(ayar.uzantiHata);
          const veri = await okuDosya(f);
          o.belge = await ayar.oku(veri);
          o.uyarilar = (o.belge.uyarilar || []).slice();
          o.durum = 'hazir';
        } catch (e) {
          o.durum = 'hata'; o.hata = hataMetni(e);
        }
        if (!durum.secili || durum.ogeler.find(x => x.id === durum.secili).durum === 'hata') durum.secili = o.durum === 'hazir' ? o.id : durum.secili;
        ciz();
        if (durum.secili === o.id) onizle(o);
      }
    }

    async function pdfAl(o) {
      if (!o.pdf) {
        await pdfMake();
        o.pdf = await PdfYaz.yaz(o.belge, kokAd(o.ad), 'fonts/');
      }
      return o.pdf;
    }

    async function onizle(o) {
      onizleme.replaceChildren();
      const ust = el('div', { class: 'onizleme-ust' }, el('h3', { text: o.ad }), el('p', { class: 'dosya-meta', id: 'meta-' + ayar.ad }, el('span', { class: 'yukleniyor', 'aria-hidden': 'true' }), ' PDF hazırlanıyor'));
      const sayfalar = el('div', { class: 'sayfalar' });
      onizleme.append(ust, sayfalar);
      try {
        const pdf = await pdfAl(o);
        if (durum.secili !== o.id) return;
        o.sayfa = await pdfOnizle(sayfalar, pdf, 30);
        $('#meta-' + ayar.ad).replaceChildren(el('span', { text: o.sayfa + ' sayfa' }), el('span', { text: 'Önizleme, indirilecek PDF\'in kendisidir' }));
        ciz();
      } catch (e) {
        sayfalar.replaceChildren(el('p', { class: 'durum hata', text: 'Önizleme oluşturulamadı: ' + hataMetni(e) }));
        $('#meta-' + ayar.ad).replaceChildren();
      }
    }

    function ciz() {
      liste.replaceChildren(...durum.ogeler.map(o => {
        const meta = el('div', { class: 'dosya-meta' }, el('span', { text: boyutYaz(o.boyut) }));
        if (o.sayfa) meta.append(el('span', { text: o.sayfa + ' sayfa' }));
        if (o.belge && ayar.meta) ayar.meta(o, meta);
        const govde = [];
        if (o.durum === 'okunuyor') govde.push(el('p', { class: 'durum' }, el('span', { class: 'yukleniyor', 'aria-hidden': 'true' }), ' Okunuyor'));
        if (o.durum === 'hata') govde.push(el('ul', { class: 'notlar hata' }, el('li', { text: o.hata })));
        if (o.durum === 'hazir') {
          govde.push(el('div', { class: 'dugmeler' }, ayar.ciktilar.map(c => el('button', {
            class: 'dugme' + (c.ikincil ? ' ikincil' : ''), type: 'button',
            onclick: async (e) => {
              const d = e.currentTarget; const eski = d.innerHTML;
              d.disabled = true; d.replaceChildren(el('span', { class: 'yukleniyor', 'aria-hidden': 'true' }), ' Hazırlanıyor');
              try { const [ad, veri] = await c.uret(o); await indir(ad, veri); }
              catch (er) { o.hata2 = 'Dosya oluşturulamadı: ' + hataMetni(er); ciz(); return; }
              finally { d.disabled = false; d.innerHTML = eski; }
            }
          }, c.etiket, c.rozet ? el('span', { class: 'rozet', text: c.rozet }) : null))));
          const uy = o.uyarilar.concat(ayar.ekUyari ? ayar.ekUyari(o) : []);
          if (uy.length) govde.push(el('ul', { class: 'notlar uyari' }, uy.map(u => el('li', { text: u }))));
          if (o.hata2) govde.push(el('ul', { class: 'notlar hata' }, el('li', { text: o.hata2 })));
        }
        return el('li', { class: 'dosya' + (durum.secili === o.id ? ' secili' : '') },
          el('button', { class: 'dosya-ad', type: 'button', title: 'Önizle', onclick: () => { if (o.durum !== 'hazir') return; durum.secili = o.id; ciz(); onizle(o); } }, o.ad),
          meta, ...govde,
          el('div', { class: 'dugmeler' }, el('button', { class: 'ornek-dugme', type: 'button', onclick: () => kaldir(o) }, 'Listeden kaldır')));
      }));
      toplu.hidden = durum.ogeler.filter(o => o.durum === 'hazir').length < 2;
    }

    function kaldir(o) {
      durum.ogeler = durum.ogeler.filter(x => x !== o);
      if (durum.secili === o.id) {
        const s = durum.ogeler.find(x => x.durum === 'hazir');
        durum.secili = s ? s.id : null;
        if (s) onizle(s); else onizleme.replaceChildren(bosOnizleme);
      }
      ciz();
    }

    for (const d of $$('[data-toplu]', toplu)) d.addEventListener('click', async () => {
      const tur = d.dataset.toplu;
      const c = ayar.ciktilar.find(x => x.tur === tur);
      const eski = d.textContent; d.disabled = true; d.textContent = 'Hazırlanıyor';
      try {
        const z = new JSZip(); const adlar = new Set();
        for (const o of durum.ogeler.filter(x => x.durum === 'hazir')) {
          let [ad, veri] = await c.uret(o);
          let i = 2; while (adlar.has(ad)) ad = ad.replace(/(\.[^.]+)$/, ' (' + (i++) + ')$1');
          adlar.add(ad); z.file(ad, veri);
        }
        await indir(ayar.ad + '-' + tur + '.zip', await z.generateAsync({ type: 'blob' }));
      } finally { d.disabled = false; d.textContent = eski; }
    });

    birakmaAlani($('#birak-' + ayar.ad), $('#girdi-' + ayar.ad), ekle);
    return { ekle, pdfAl };
  }

  /* UDF sekmesi */
  const udfAraci = donusturucu({
    ad: 'udf',
    uzantiUygun: ad => /\.udf$/i.test(ad),
    uzantiHata: 'Bu dosya .udf uzantılı değil.',
    oku: async veri => {
      const ilk = new Uint8Array(veri.slice(0, 5));
      if (ilk[0] === 0x25 && ilk[1] === 0x50 && ilk[2] === 0x44 && ilk[3] === 0x46) throw new Error('Bu dosya aslında bir PDF; uzantısı yanlışlıkla .udf olmuş. PDF olarak açabilirsiniz.');
      if (!(ilk[0] === 0x50 && ilk[1] === 0x4B)) throw new Error('Bu dosya UDF biçiminde değil.');
      return UDF.oku(veri, JSZip);
    },
    meta: (o, meta) => {
      if (o.belge.dogrulamaKodu) meta.append(el('span', { text: 'Doğrulama kodu: ' + o.belge.dogrulamaKodu }));
      if (o.belge.imzali) meta.append(el('span', { text: 'E-imzalı' }));
    },
    ekUyari: o => o.belge.imzali ? ['Bu UDF e-imzalı. Çevrilen dosya imza taşımaz; belgenin aslı UYAP\'ta doğrulama koduyla teyit edilebilir.'] : [],
    ciktilar: [
      { tur: 'docx', etiket: 'Word', uret: async o => [kokAd(o.ad) + '.docx', await DocxYaz.yaz(o.belge, JSZip)] },
      { tur: 'pdf', etiket: 'PDF', uret: async o => [kokAd(o.ad) + '.pdf', await udfAraci.pdfAl(o)] },
      { tur: 'txt', etiket: 'Düz metin', ikincil: true, uret: async o => [kokAd(o.ad) + '.txt', new Blob([BelgeModel.duzMetin(o.belge.govde)], { type: 'text/plain;charset=utf-8' })] }
    ]
  });
  $('#ornek-udf').addEventListener('click', async () => {
    const b = await Ornekler.ornekUdf();
    udfAraci.ekle([new File([b], 'ornek-dilekce.udf')]);
  });

  /* Word sekmesi */
  const wordAraci = donusturucu({
    ad: 'word',
    uzantiUygun: ad => /\.docx$/i.test(ad),
    uzantiHata: 'Yalnızca .docx dosyaları açılabilir. Eski .doc biçimindeki dosyayı Word\'de "Farklı Kaydet > Word Belgesi (.docx)" ile kaydedip yeniden deneyin.',
    oku: async veri => DocxOku.oku(veri, JSZip),
    ciktilar: [
      { tur: 'pdf', etiket: 'PDF', uret: async o => [kokAd(o.ad) + '.pdf', await wordAraci.pdfAl(o)] },
      { tur: 'udf', etiket: 'UDF', rozet: 'deneme', ikincil: true, uret: async o => [kokAd(o.ad) + '.udf', await UDF.yazZip(o.belge, JSZip)] }
    ],
    ekUyari: o => {
      const u = UDF.uyarilar(o.belge).map(x => 'UDF çıktısı: ' + x);
      return u;
    }
  });
  $('#ornek-word').addEventListener('click', async () => {
    const b = await Ornekler.ornekDocx();
    wordAraci.ekle([new File([b], 'ornek-dilekce.docx')]);
  });

  /* ---------- PDF düzenleyici ---------- */
  const RENKLER = ['#0f5233', '#8f7031', '#1d5a7a', '#a1341d', '#5a3f7a', '#2f6b6b'];
  const pd = { kaynaklar: [], sayfalar: [], secili: new Set(), gecmis: [], resimler: new Map(), libDoc: new Map() };

  function anlik() { return JSON.stringify({ s: pd.sayfalar, k: pd.kaynaklar.map(k => k.id) }); }
  function kaydet() { pd.gecmis.push(anlik()); if (pd.gecmis.length > 50) pd.gecmis.shift(); $('#geri-al').disabled = false; }
  $('#geri-al').addEventListener('click', () => {
    const s = pd.gecmis.pop();
    if (!s) return;
    const o = JSON.parse(s);
    pd.sayfalar = o.s;
    pd.secili.clear();
    $('#geri-al').disabled = !pd.gecmis.length;
    pdCiz();
  });

  async function pdfEkle(dosyalar) {
    const durumP = $('#durum-pdf');
    for (const f of dosyalar) {
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { pdUyari('"' + f.name + '" bir PDF değil; atlandı. Görselleri "Görsel ve TIFF\'ten PDF" sekmesinde PDF\'e çevirebilirsiniz.'); continue; }
      durumP.textContent = f.name + ' açılıyor';
      const bytes = new Uint8Array(await okuDosya(f));
      try {
        const lib = await pdfjs();
        let doc;
        try { doc = await lib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise; }
        catch (e) { throw new Error(e && e.name === 'PasswordException' ? '"' + f.name + '" parola korumalı; açılamaz.' : '"' + f.name + '" açılamadı: dosya bozuk ya da PDF değil.'); }
        const PL = await pdfLib();
        try { pd.libDoc.set(f.name + bytes.length, await PL.PDFDocument.load(bytes)); }
        catch (e) { doc.destroy(); throw new Error(/encrypt/i.test(e.message) ? '"' + f.name + '" düzenlemeye karşı kısıtlanmış (şifreli). Bu tür PDF\'ler değiştirilemez.' : '"' + f.name + '" işlenemedi: ' + e.message); }
        const k = {
          id: yeniId(), ad: f.name, bytes, pdfjs: doc, anahtar: f.name + bytes.length,
          harf: String.fromCharCode(65 + (pd.kaynaklar.length % 26)), renk: RENKLER[pd.kaynaklar.length % RENKLER.length],
          imzali: imzaVarMi(bytes)
        };
        pd.kaynaklar.push(k);
        kaydet();
        for (let i = 0; i < doc.numPages; i++) {
          const s = await doc.getPage(i + 1);
          pd.sayfalar.push({ uid: yeniId(), kaynak: k.id, no: i, donus: 0, temel: s.rotate || 0 });
        }
        if (k.imzali) pdUyari('"' + f.name + '" elektronik imza içeriyor. Sayfa silme, ekleme, döndürme ya da sıralama imzayı geçersiz kılar.');
      } catch (e) { pdUyari(hataMetni(e)); }
    }
    durumP.textContent = '';
    pdCiz();
  }

  function imzaVarMi(bytes) {
    const n = Math.min(bytes.length, 40 * 1024 * 1024);
    let s = '';
    for (let i = 0; i < n; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(n, i + 0x8000)));
    return /\/ByteRange\s*\[/.test(s) && /\/(adbe\.pkcs7|ETSI\.CAdES|Sig\b)/.test(s);
  }

  function pdUyari(m) {
    const u = $('#uyari-pdf');
    u.hidden = false;
    u.append(el('li', { text: m }));
  }

  function kaynak(id) { return pd.kaynaklar.find(k => k.id === id); }

  let surukle = null;
  function pdCiz() {
    const dolu = pd.sayfalar.length > 0;
    $('#bos-pdf').hidden = dolu;
    $('#dolu-pdf').hidden = !dolu;
    for (const id of ['bos-ekle', 'hepsini-sec', 'aralik-sec', 'secili-sola', 'secili-saga', 'secili-sil']) $('#' + id).disabled = !dolu && id !== 'bos-ekle';
    $('#secili-sola').disabled = $('#secili-saga').disabled = $('#secili-sil').disabled = !pd.secili.size;
    $('#indir-secili').disabled = !pd.secili.size;
    $('#hepsini-sec').textContent = dolu && pd.secili.size === pd.sayfalar.length ? 'Seçimi kaldır' : 'Tümünü seç';
    const kullanilan = new Set(pd.sayfalar.map(s => s.kaynak));
    $('#kaynaklar-pdf').replaceChildren(...pd.kaynaklar.filter(k => kullanilan.has(k.id)).map(k => el('span', { class: 'kaynak', style: '--k:' + k.renk, title: k.ad }, el('b', { text: k.harf }), el('span', { text: k.ad }))));
    $('#ozet-pdf').textContent = pd.sayfalar.length + ' sayfa' + (pd.secili.size ? ' · ' + pd.secili.size + ' seçili' : '');
    const ol = $('#kartlar-pdf');
    ol.replaceChildren(...pd.sayfalar.map((s, i) => {
      const k = s.kaynak ? kaynak(s.kaynak) : null;
      const resim = el('div', { class: 'resim' });
      if (k) {
        const anahtar = k.id + ':' + s.no;
        let c = pd.resimler.get(anahtar);
        if (!c) { c = el('canvas', { width: 10, height: 10 }); pd.resimler.set(anahtar, c); kucukResim(k, s.no, c); }
        const yan = ((s.donus % 360) + 360) % 180 === 90;
        c.style.transform = 'rotate(' + s.donus + 'deg)' + (yan && c.height > 10 ? ' scale(' + Math.min(1, c.width / c.height) + ')' : '');
        resim.append(c);
      } else {
        const b = el('div', { class: 'bos-sayfa', text: 'Boş sayfa' });
        b.style.transform = 'rotate(' + s.donus + 'deg)';
        resim.append(b);
      }
      const li = el('li', { class: 'kart' + (pd.secili.has(s.uid) ? ' secili' : ''), draggable: 'true', 'data-uid': s.uid, style: k ? '--k:' + k.renk : null },
        el('input', { type: 'checkbox', class: 'sec', 'aria-label': (i + 1) + '. sayfayı seç', checked: pd.secili.has(s.uid), onchange: e => { e.target.checked ? pd.secili.add(s.uid) : pd.secili.delete(s.uid); pdCiz(); } }),
        resim,
        el('div', { class: 'kart-alt' },
          el('span', { class: 'kart-no' }, el('b', { text: String(i + 1) }), k ? el('i', { text: k.harf + (s.no + 1), title: k.ad + ', sayfa ' + (s.no + 1) }) : null),
          el('span', { class: 'kart-dugmeler' },
            ikonDugme('sol', 'Sola taşı', () => tasi(i, i - 1)),
            ikonDugme('sag', 'Sağa taşı', () => tasi(i, i + 1)),
            ikonDugme('don', 'Sağa döndür', () => { kaydet(); s.donus += 90; pdCiz(); }),
            ikonDugme('sil', 'Sayfayı sil', () => { kaydet(); pd.sayfalar.splice(i, 1); pd.secili.delete(s.uid); pdCiz(); }, 'sil'))));
      li.addEventListener('click', e => {
        if (e.target.closest('button,input')) return;
        pd.secili.has(s.uid) ? pd.secili.delete(s.uid) : pd.secili.add(s.uid);
        pdCiz();
      });
      li.addEventListener('dragstart', e => { surukle = s.uid; li.classList.add('suruklenen'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.uid); });
      li.addEventListener('dragend', () => { surukle = null; li.classList.remove('suruklenen'); $$('.kart', ol).forEach(x => x.classList.remove('hedef-once', 'hedef-sonra')); });
      li.addEventListener('dragover', e => {
        if (!surukle) return;
        e.preventDefault();
        const r = li.getBoundingClientRect();
        const once = e.clientX < r.left + r.width / 2;
        li.classList.toggle('hedef-once', once); li.classList.toggle('hedef-sonra', !once);
      });
      li.addEventListener('dragleave', () => li.classList.remove('hedef-once', 'hedef-sonra'));
      li.addEventListener('drop', e => {
        if (!surukle) return;
        e.preventDefault(); e.stopPropagation();
        const r = li.getBoundingClientRect();
        const once = e.clientX < r.left + r.width / 2;
        const kaynakI = pd.sayfalar.findIndex(x => x.uid === surukle);
        let hedefI = pd.sayfalar.findIndex(x => x.uid === s.uid) + (once ? 0 : 1);
        if (kaynakI < hedefI) hedefI--;
        if (kaynakI !== hedefI) { kaydet(); const [t] = pd.sayfalar.splice(kaynakI, 1); pd.sayfalar.splice(hedefI, 0, t); }
        pdCiz();
      });
      return li;
    }));
  }

  function tasi(i, j) {
    if (j < 0 || j >= pd.sayfalar.length) return;
    kaydet();
    const [t] = pd.sayfalar.splice(i, 1);
    pd.sayfalar.splice(j, 0, t);
    pdCiz();
  }

  const resimKuyrugu = [];
  let resimCalisiyor = false;
  function kucukResim(k, no, c) {
    resimKuyrugu.push([k, no, c]);
    if (!resimCalisiyor) resimIsle();
  }
  async function resimIsle() {
    resimCalisiyor = true;
    while (resimKuyrugu.length) {
      const [k, no, c] = resimKuyrugu.shift();
      try {
        const s = await k.pdfjs.getPage(no + 1);
        const v1 = s.getViewport({ scale: 1 });
        const oran = Math.min(2, window.devicePixelRatio || 1);
        const v = s.getViewport({ scale: (180 / Math.max(v1.width, v1.height)) * oran });
        c.width = Math.floor(v.width); c.height = Math.floor(v.height);
        c.style.width = Math.floor(v.width / oran) + 'px';
        await s.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
        const kart = c.closest('.kart');
        if (kart) {
          const sy = pd.sayfalar.find(x => x.uid === kart.dataset.uid);
          const yan = sy && (((sy.donus % 360) + 360) % 360) % 180 === 90;
          c.style.transform = 'rotate(' + (sy ? sy.donus : 0) + 'deg)' + (yan ? ' scale(' + Math.min(1, c.width / c.height) + ')' : '');
        }
      } catch (e) { /* önizleme çizilemezse kart boş kalır */ }
    }
    resimCalisiyor = false;
  }

  async function pdfUret(sayfalar) {
    const PL = await pdfLib();
    const yeni = await PL.PDFDocument.create();
    const kopyalar = new Map();
    let sonBoyut = [595.28, 841.89];
    for (const s of sayfalar) {
      let sayfa;
      if (s.kaynak) {
        const k = kaynak(s.kaynak);
        const kaynakDoc = pd.libDoc.get(k.anahtar);
        const anahtar = k.id + ':' + s.no;
        if (!kopyalar.has(anahtar)) { const [c] = await yeni.copyPages(kaynakDoc, [s.no]); kopyalar.set(anahtar, c); sayfa = c; }
        else { const [c] = await yeni.copyPages(kaynakDoc, [s.no]); sayfa = c; }
        yeni.addPage(sayfa);
        const sz = sayfa.getSize(); sonBoyut = [sz.width, sz.height];
      } else {
        sayfa = yeni.addPage(sonBoyut);
      }
      const toplam = (((s.temel || 0) + s.donus) % 360 + 360) % 360;
      sayfa.setRotation(PL.degrees(toplam));
    }
    yeni.setProducer('Belge araçları (tarayıcıda)');
    yeni.setCreator('Belge araçları (tarayıcıda)');
    return yeni.save();
  }

  function ciktiAdi(ek) {
    const ilk = pd.kaynaklar.find(k => pd.sayfalar.some(s => s.kaynak === k.id));
    return (ilk ? kokAd(ilk.ad) : 'belge') + ek;
  }

  async function islem(dugme, f) {
    const eski = dugme.textContent; dugme.disabled = true; dugme.textContent = 'Hazırlanıyor';
    try { await f(); } catch (e) { pdUyari('İşlem tamamlanamadı: ' + hataMetni(e)); }
    finally { dugme.disabled = false; dugme.textContent = eski; pdCiz(); }
  }

  $('#indir-pdf').addEventListener('click', e => islem(e.currentTarget, async () => {
    const birden = new Set(pd.sayfalar.map(s => s.kaynak).filter(Boolean)).size > 1;
    await indir(ciktiAdi(birden ? '-birlesik.pdf' : '-duzenlenmis.pdf'), await pdfUret(pd.sayfalar));
  }));
  $('#indir-secili').addEventListener('click', e => islem(e.currentTarget, async () => {
    const sec = pd.sayfalar.filter(s => pd.secili.has(s.uid));
    await indir(ciktiAdi('-secilen-sayfalar.pdf'), await pdfUret(sec));
  }));
  $('#indir-ayri').addEventListener('click', e => islem(e.currentTarget, async () => {
    const z = new JSZip();
    const hane = String(pd.sayfalar.length).length;
    for (let i = 0; i < pd.sayfalar.length; i++) z.file(ciktiAdi('-sayfa-' + String(i + 1).padStart(hane, '0') + '.pdf'), await pdfUret([pd.sayfalar[i]]));
    await indir(ciktiAdi('-sayfalar.zip'), await z.generateAsync({ type: 'blob' }));
  }));
  $('#temizle-pdf').addEventListener('click', () => {
    for (const k of pd.kaynaklar) try { k.pdfjs.destroy(); } catch (e) { /* yok */ }
    pd.kaynaklar = []; pd.sayfalar = []; pd.secili.clear(); pd.gecmis = []; pd.resimler.clear(); pd.libDoc.clear();
    $('#uyari-pdf').replaceChildren(); $('#uyari-pdf').hidden = true; $('#geri-al').disabled = true;
    pdCiz();
  });
  $('#bos-ekle').addEventListener('click', () => {
    kaydet();
    const yeni = { uid: yeniId(), kaynak: null, no: 0, donus: 0, temel: 0 };
    const sonSecili = pd.sayfalar.map((s, i) => pd.secili.has(s.uid) ? i : -1).filter(i => i >= 0).pop();
    if (sonSecili !== undefined) pd.sayfalar.splice(sonSecili + 1, 0, yeni); else pd.sayfalar.push(yeni);
    pdCiz();
  });
  $('#hepsini-sec').addEventListener('click', () => {
    if (pd.secili.size === pd.sayfalar.length) pd.secili.clear(); else pd.sayfalar.forEach(s => pd.secili.add(s.uid));
    pdCiz();
  });
  function araligiSec() {
    const metin = $('#aralik-pdf').value;
    const n = pd.sayfalar.length;
    const secim = new Set();
    for (const parca of metin.split(/[,;\s]+/).filter(Boolean)) {
      const m = /^(\d+)?\s*-\s*(\d+)?$/.exec(parca) || /^(\d+)$/.exec(parca);
      if (!m) { pdUyari('"' + parca + '" anlaşılamadı. Aralığı 1-3, 7 biçiminde yazın.'); return; }
      let a, b;
      if (m.length === 2) a = b = parseInt(m[1], 10);
      else { a = m[1] ? parseInt(m[1], 10) : 1; b = m[2] ? parseInt(m[2], 10) : n; }
      for (let i = Math.max(1, Math.min(a, b)); i <= Math.min(n, Math.max(a, b)); i++) secim.add(i - 1);
    }
    pd.secili = new Set(pd.sayfalar.filter((s, i) => secim.has(i)).map(s => s.uid));
    pdCiz();
  }
  $('#aralik-sec').addEventListener('click', araligiSec);
  $('#aralik-pdf').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); araligiSec(); } });
  const seciliDondur = d => { if (!pd.secili.size) return; kaydet(); pd.sayfalar.forEach(s => { if (pd.secili.has(s.uid)) s.donus += d; }); pdCiz(); };
  $('#secili-sola').addEventListener('click', () => seciliDondur(-90));
  $('#secili-saga').addEventListener('click', () => seciliDondur(90));
  $('#secili-sil').addEventListener('click', () => {
    if (!pd.secili.size) return;
    kaydet();
    pd.sayfalar = pd.sayfalar.filter(s => !pd.secili.has(s.uid));
    pd.secili.clear();
    pdCiz();
  });
  birakmaAlani($('#bos-pdf'), $('#girdi-pdf'), pdfEkle);
  birakmaAlani($('#dolu-pdf'), null, pdfEkle);
  $('#ornek-pdf').addEventListener('click', async () => {
    const b = await Ornekler.ornekPdf(await pdfLib());
    pdfEkle([new File([b], 'ornek-dosya.pdf', { type: 'application/pdf' })]);
  });
  pdCiz();

  /* ---------- Görsel ve TIFF'ten PDF ---------- */
  const gs = { ogeler: [] };
  let gsZamanlayici = null;

  function jpegYonu(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (v.getUint16(0) !== 0xFFD8) return 1;
    let o = 2;
    while (o < v.byteLength - 4) {
      const isaret = v.getUint16(o);
      const uz = v.getUint16(o + 2);
      if (isaret === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
        const t = o + 10;
        const kucuk = v.getUint16(t) === 0x4949;
        const ifd = t + v.getUint32(t + 4, kucuk);
        const n = v.getUint16(ifd, kucuk);
        for (let i = 0; i < n; i++) {
          const g = ifd + 2 + i * 12;
          if (v.getUint16(g, kucuk) === 0x0112) return v.getUint16(g + 8, kucuk);
        }
        return 1;
      }
      if ((isaret & 0xFF00) !== 0xFF00) break;
      o += 2 + uz;
    }
    return 1;
  }

  function kanvastan(c, tur) {
    return new Promise(coz => c.toBlob(b => b.arrayBuffer().then(a => coz(new Uint8Array(a))), tur || 'image/png', 0.92));
  }

  async function gorselEkle(dosyalar) {
    const d = $('#durum-gorsel');
    for (const f of dosyalar) {
      d.textContent = f.name + ' okunuyor';
      try {
        const bytes = new Uint8Array(await okuDosya(f));
        const tiff = /\.tiff?$/i.test(f.name) || f.type === 'image/tiff' || (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 42) || (bytes[0] === 0x4D && bytes[1] === 0x4D && bytes[3] === 42);
        if (tiff) {
          const U = await utif();
          const ifds = U.decode(bytes.buffer).filter(x => x.t256 && x.t257);
          let i = 0;
          for (const ifd of ifds) {
            i++;
            U.decodeImage(bytes.buffer, ifd);
            const rgba = U.toRGBA8(ifd);
            const c = el('canvas', { width: ifd.width, height: ifd.height });
            c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, ifd.width * ifd.height * 4), ifd.width, ifd.height), 0, 0);
            const png = await kanvastan(c, 'image/png');
            const xr = ifd.t282 ? Number(ifd.t282[0]) : 0;
            const yr = ifd.t283 ? Number(ifd.t283[0]) : xr;
            const birim = ifd.t296 ? ifd.t296[0] : 2;
            const dpiX = xr ? (birim === 3 ? xr * 2.54 : xr) : 96, dpiY = yr ? (birim === 3 ? yr * 2.54 : yr) : dpiX;
            gs.ogeler.push({ id: yeniId(), ad: ifds.length > 1 ? f.name + ' · sayfa ' + i : f.name, tur: 'png', bytes: png, gen: ifd.width, yuk: ifd.height, dpiX, dpiY, url: URL.createObjectURL(new Blob([png], { type: 'image/png' })) });
          }
          if (!ifds.length) throw new Error('"' + f.name + '" içinde okunabilir sayfa bulunamadı.');
        } else {
          const bmp = await createImageBitmap(new Blob([bytes]));
          let tur = /jpe?g/i.test(f.type) || (bytes[0] === 0xFF && bytes[1] === 0xD8) ? 'jpg' : (bytes[0] === 0x89 && bytes[1] === 0x50) ? 'png' : null;
          let veri = bytes;
          if (!tur || (tur === 'jpg' && jpegYonu(bytes) !== 1)) {
            const c = el('canvas', { width: bmp.width, height: bmp.height });
            c.getContext('2d').drawImage(bmp, 0, 0);
            tur = tur === 'jpg' ? 'jpg' : 'png';
            veri = await kanvastan(c, tur === 'jpg' ? 'image/jpeg' : 'image/png');
          }
          gs.ogeler.push({ id: yeniId(), ad: f.name, tur, bytes: veri, gen: bmp.width, yuk: bmp.height, dpiX: 96, dpiY: 96, url: URL.createObjectURL(new Blob([veri])) });
        }
      } catch (e) {
        d.textContent = '';
        $('#liste-gorsel').after(el('ul', { class: 'notlar hata' }, el('li', { text: '"' + f.name + '" okunamadı: ' + hataMetni(e) })));
      }
    }
    d.textContent = '';
    gsCiz();
  }

  function gsCiz() {
    const ul = $('#liste-gorsel');
    ul.replaceChildren(...gs.ogeler.map((o, i) => el('li', { class: 'gorsel' },
      el('img', { src: o.url, alt: '' }),
      el('div', {}, el('div', { class: 'ad', text: (i + 1) + '. ' + o.ad }), el('div', { class: 'dosya-meta', text: o.gen + ' × ' + o.yuk + ' px' })),
      el('div', { class: 'kart-dugmeler' },
        ikonDugme('sol', 'Yukarı taşı', () => { if (i > 0) { gs.ogeler.splice(i - 1, 0, gs.ogeler.splice(i, 1)[0]); gsCiz(); } }),
        ikonDugme('sag', 'Aşağı taşı', () => { if (i < gs.ogeler.length - 1) { gs.ogeler.splice(i + 1, 0, gs.ogeler.splice(i, 1)[0]); gsCiz(); } }),
        ikonDugme('sil', 'Kaldır', () => { URL.revokeObjectURL(o.url); gs.ogeler.splice(i, 1); gsCiz(); }, 'sil')))));
    $$('.ikon', ul).forEach(b => { if (/taşı/.test(b.title)) b.firstElementChild.style.transform = 'rotate(90deg)'; });
    $('#indir-gorsel').disabled = !gs.ogeler.length;
    $('#temizle-gorsel').hidden = !gs.ogeler.length;
    clearTimeout(gsZamanlayici);
    gsZamanlayici = setTimeout(gsOnizle, 250);
  }

  async function gsPdf() {
    const PL = await pdfLib();
    const d = await PL.PDFDocument.create();
    const a4 = $('#gorsel-sayfa').value === 'a4';
    const kenar = parseInt($('#gorsel-kenar').value, 10) || 0;
    const filtre = $('#gorsel-filtre').value;
    for (const o of gs.ogeler) {
      const res = filtre !== 'yok' ? await d.embedJpg(await taramaFiltresi(o, filtre)) : o.tur === 'jpg' ? await d.embedJpg(o.bytes) : await d.embedPng(o.bytes);
      const gPt = o.gen * 72 / o.dpiX, yPt = o.yuk * 72 / o.dpiY;
      let sg, sy;
      if (a4) { const yatay = gPt > yPt; sg = yatay ? 841.89 : 595.28; sy = yatay ? 595.28 : 841.89; }
      else { sg = gPt + 2 * kenar; sy = yPt + 2 * kenar; }
      const s = d.addPage([sg, sy]);
      const olcek = Math.min((sg - 2 * kenar) / gPt, (sy - 2 * kenar) / yPt, 1);
      const w = gPt * olcek, h = yPt * olcek;
      s.drawImage(res, { x: (sg - w) / 2, y: (sy - h) / 2, width: w, height: h });
    }
    d.setProducer('Belge araçları (tarayıcıda)');
    return d.save();
  }

  /* Telefonla çekilen belge fotoğrafını tarama görünümüne getirir: gölgeleri düzler, zemini beyazlatır, yazıyı koyulaştırır */
  const filtreOnbellek = new Map();
  async function taramaFiltresi(o, tur) {
    const anahtar = o.id + tur;
    if (filtreOnbellek.has(anahtar)) return filtreOnbellek.get(anahtar);
    const bmp = await createImageBitmap(new Blob([o.bytes]));
    const olcek = Math.min(1, 2480 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * olcek), h = Math.round(bmp.height * olcek);
    const c = el('canvas', { width: w, height: h });
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0, w, h);
    // Zemin aydınlığı: küçültülmüş görüntüde açık tonları yayıp yeniden büyütür
    const kw = Math.max(8, Math.round(w / 40)), kh = Math.max(8, Math.round(h / 40));
    const k = el('canvas', { width: kw, height: kh });
    const kg = k.getContext('2d');
    kg.drawImage(c, 0, 0, kw, kh);
    const kd = kg.getImageData(0, 0, kw, kh);
    const parlak = new Uint8ClampedArray(kw * kh);
    for (let i = 0; i < kw * kh; i++) parlak[i] = Math.max(kd.data[i * 4], kd.data[i * 4 + 1], kd.data[i * 4 + 2]);
    for (let y = 0; y < kh; y++) for (let x = 0; x < kw; x++) {
      let m = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = Math.min(kh - 1, Math.max(0, y + dy)), xx = Math.min(kw - 1, Math.max(0, x + dx)); m = Math.max(m, parlak[yy * kw + xx]); }
      const i = (y * kw + x) * 4; kd.data[i] = kd.data[i + 1] = kd.data[i + 2] = m;
    }
    kg.putImageData(kd, 0, 0);
    const z = el('canvas', { width: w, height: h });
    const zg = z.getContext('2d');
    zg.imageSmoothingQuality = 'high';
    zg.drawImage(k, 0, 0, w, h);
    const zemin = zg.getImageData(0, 0, w, h).data;
    const id = g.getImageData(0, 0, w, h), p = id.data;
    for (let i = 0; i < p.length; i += 4) {
      const gri = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
      let v = Math.min(255, gri / Math.max(40, zemin[i]) * 255);
      v = tur === 'sb' ? (v > 175 ? 255 : 0) : Math.max(0, Math.min(255, (v - 70) * 255 / 160));
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    g.putImageData(id, 0, 0);
    const sonuc = await kanvastan(c, 'image/jpeg');
    filtreOnbellek.set(anahtar, sonuc);
    c.width = z.width = 0;
    return sonuc;
  }

  async function gsOnizle() {
    const kap = $('#onizleme-gorsel');
    if (!gs.ogeler.length) { kap.replaceChildren(gsBos); return; }
    const sayfalar = el('div', { class: 'sayfalar' });
    kap.replaceChildren(el('div', { class: 'onizleme-ust' }, el('h3', { text: 'Önizleme' }), el('p', { class: 'dosya-meta', text: gs.ogeler.length + ' sayfa' })), sayfalar);
    try { await pdfOnizle(sayfalar, await gsPdf(), 20); }
    catch (e) { sayfalar.replaceChildren(el('p', { class: 'durum hata', text: 'Önizleme oluşturulamadı: ' + hataMetni(e) })); }
  }
  const gsBos = $('#onizleme-gorsel').firstElementChild;
  $('#gorsel-sayfa').addEventListener('change', gsCiz);
  $('#gorsel-kenar').addEventListener('change', gsCiz);
  $('#gorsel-filtre').addEventListener('change', gsCiz);
  birakmaAlani($('#kamera-gorsel'), $('#girdi-kamera'), gorselEkle);
  $('#indir-gorsel').addEventListener('click', async e => {
    const d = e.currentTarget; d.disabled = true;
    try { await indir((gs.ogeler.length ? kokAd(gs.ogeler[0].ad.replace(/ · sayfa \d+$/, '')) : 'gorseller') + '.pdf', await gsPdf()); }
    catch (er) { $('#durum-gorsel').textContent = 'PDF oluşturulamadı: ' + hataMetni(er); }
    finally { d.disabled = false; }
  });
  $('#temizle-gorsel').addEventListener('click', () => { gs.ogeler.forEach(o => URL.revokeObjectURL(o.url)); gs.ogeler = []; gsCiz(); });
  birakmaAlani($('#birak-gorsel'), $('#girdi-gorsel'), gorselEkle);

  /* Sayfanın herhangi bir yerine bırakılan dosya, tarayıcının dosyayı açmasını engellemek için yakalanır */
  window.addEventListener('dragover', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) e.preventDefault(); });
})();
