/* Gelişmiş araçlar: PDF'e yazı/imza/şekil ekleme, karartma, karşılaştırma, form doldurma. */
(function () {
  'use strict';
  const { $, el, betik, pdfLib, pdfjs, pdfMake, kokAd, okuDosya, boyutYaz } = BA;
  const ad = (ctx, ek) => kokAd(ctx.durum.dosyalar[0].name) + (ek ? '-' + ek : '') + '.pdf';
  const kaydet = async d => { d.setProducer('Belge araçları (tarayıcıda)'); return d.save({ useObjectStreams: true }); };
  const IMZA_NOTU = 'Buraya eklenen imza bir görüntüdür; 5070 sayılı Elektronik İmza Kanunu anlamında güvenli elektronik imza değildir. UYAP\'a gönderilecek belgeler için e-imza ya da mobil imza kullanın.';

  /* =====================================================================
     PDF'e yazı, imza ve şekil ekleme
     ===================================================================== */
  ARAC.ekle({
    id: 'duzenle', ad: 'PDF\'e yazı, imza ve şekil ekle', grup: 'ekle',
    ozet: 'Sayfaya yazı, imza, görsel, vurgu ya da beyaz örtü ekler.',
    aciklama: 'Formdaki boşlukları doldurmak, belgeye ıslak imza görüntüsü ya da kaşe eklemek, bir bölümü vurgulamak için. Eklediğiniz her öğeyi sürükleyerek taşıyabilir, köşesinden büyütebilirsiniz.',
    adimlar: ['PDF\'i bırakın; ilk sayfa sağda açılır.', 'Soldan bir araç seçip sayfaya tıklayın (yazı, imza, görsel) ya da sürükleyin (dikdörtgen, vurgu, beyaz örtü).', 'Bitince "Kaydet ve indir" deyin.'],
    not: IMZA_NOTU,
    girdiOnizle: false,
    imzaUyarisi: 'Bu dosyaya öğe eklemek mevcut imzayı geçersiz kılar.',
    sinirlar: ['Beyaz örtü yalnızca görüntüyü kapatır; altındaki yazı dosyada kalır ve kopyalanabilir. Bilgiyi gerçekten silmek için "Karart" aracını kullanın.', 'Var olan yazıyı değiştirmez; yeni öğe ekler.', IMZA_NOTU],
    hazirMi: ctx => !!(ctx.duz && ctx.duz.ogeler.length),
    dugme: 'Kaydet ve indir',
    kur: ctx => duzenleyiciKur(ctx),
    async secildi(ctx) { if (ctx.durum.belge) { ctx.duz.ogeler = []; ctx.duz.sayfa = 0; await ctx.duz.goster(); } },
    async calistir(ctx) {
      const PL = await pdfLib();
      const d = await PL.PDFDocument.load(ctx.durum.belge.bytes, { updateMetadata: false });
      const sayfalar = d.getPages();
      const fontlar = {};
      const font = async k => fontlar[k] || (fontlar[k] = await PY.fontGom(d, k ? 'Tinos-Bold' : 'Tinos-Regular'));
      const resimler = new Map();
      for (const o of ctx.duz.ogeler) {
        const s = sayfalar[o.sayfa];
        const kutu = PY.sayfaKutusu(s);
        if (o.tur === 'metin') {
          const f = await font(!!o.kalin);
          const kar = new Set(f.getCharacterSet());
          const satirlar = String(o.metin || '').split('\n');
          satirlar.forEach((t, n) => {
            const temiz = Array.from(t).filter(c => kar.has(c.codePointAt(0)) || c === ' ').join('');
            if (!temiz.trim()) return;
            const p = PY.kullaniciNoktasi(kutu, o.x, o.y + o.boyut * (0.9 + n * 1.25));
            s.drawText(temiz, { x: p.x, y: p.y, size: o.boyut, font: f, color: BA.hexRenk(PL, o.renk), rotate: PL.degrees(kutu.r) });
          });
        } else if (o.tur === 'resim') {
          let r = resimler.get(o.veri);
          if (!r) { r = await d.embedPng(o.veri); resimler.set(o.veri, r); }
          const p = PY.cizimYeri(kutu, o.x, o.y, o.w, o.h);
          s.drawImage(r, { x: p.x, y: p.y, width: o.w, height: o.h, rotate: PL.degrees(p.aci) });
        } else {
          const p = PY.cizimYeri(kutu, o.x, o.y, o.w, o.h);
          const ortak = { x: p.x, y: p.y, width: o.w, height: o.h, rotate: PL.degrees(p.aci) };
          if (o.tur === 'vurgu') s.drawRectangle(Object.assign(ortak, { color: PL.rgb(1, 0.86, 0.2), opacity: 0.4, blendMode: PL.BlendMode.Multiply }));
          else if (o.tur === 'beyaz') s.drawRectangle(Object.assign(ortak, { color: PL.rgb(1, 1, 1) }));
          else if (o.tur === 'cerceve') s.drawRectangle(Object.assign(ortak, { borderColor: BA.hexRenk(PL, o.renk), borderWidth: 1.5 }));
        }
      }
      const veri = await kaydet(d);
      return { ciktilar: [{ ad: ad(ctx, 'duzenlenmis'), veri }], ozet: ctx.duz.ogeler.length + ' öğe eklendi. Düzenlemeye devam edip yeniden indirebilirsiniz.' };
    }
  });

  function duzenleyiciKur(ctx) {
    const duz = ctx.duz = { ogeler: [], sayfa: 0, arac: 'sec', secili: null, olcek: 1, bekleyenResim: null, imzalar: [] };
    let sahne, katman, tuval, sayfaYazi, ozellik;
    const ARACLAR = [['sec', 'Seç ve taşı'], ['metin', 'Yazı'], ['imza', 'İmza'], ['resim', 'Görsel / kaşe'], ['cerceve', 'Çerçeve'], ['vurgu', 'Vurgu'], ['beyaz', 'Beyaz örtü']];
    const aracDugmeleri = el('div', { class: 'arac-secici', role: 'toolbar', 'aria-label': 'Ekleme araçları' }, ARACLAR.map(([k, e]) => el('button', { type: 'button', class: 'dugme sessiz', 'data-arac': k, 'aria-pressed': k === 'sec' ? 'true' : 'false', onclick: () => aracSec(k) }, e)));
    const resimGirdi = el('input', { type: 'file', accept: 'image/png,image/jpeg', hidden: true });
    ozellik = el('div', { class: 'secenekler', hidden: true });
    const imzaKap = el('div', { class: 'imza-kap', hidden: true });
    const ipucu = el('p', { class: 'durum', text: 'Bir araç seçin.' });
    ctx.ozel.append(el('div', { class: 'duz-arac', hidden: true }, aracDugmeleri, ipucu, imzaKap, ozellik, resimGirdi));
    const aracKap = ctx.ozel.lastElementChild;

    resimGirdi.addEventListener('change', async () => {
      const f = resimGirdi.files[0]; resimGirdi.value = '';
      if (!f) return;
      const png = await pngYap(f, false);
      duz.bekleyenResim = png; ipucu.textContent = 'Görseli yerleştirmek için sayfaya tıklayın.';
    });

    function aracSec(k) {
      duz.arac = k;
      aracDugmeleri.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.arac === k ? 'true' : 'false'));
      imzaKap.hidden = k !== 'imza';
      if (k === 'imza') imzaPaneli();
      if (k === 'resim') { duz.bekleyenResim = null; resimGirdi.click(); }
      ipucu.textContent = { sec: 'Öğeleri sürükleyerek taşıyın; sağ alt köşeden büyütün. Seçili öğeyi Delete tuşuyla silebilirsiniz.', metin: 'Yazının başlayacağı yere tıklayın, sonra yazın.', imza: 'İmzanızı çizin, yazın ya da yükleyin; sonra sayfada yerine tıklayın.', resim: 'Bir PNG ya da JPG seçin, sonra sayfada yerine tıklayın.', cerceve: 'Sayfada sürükleyerek çerçeve çizin.', vurgu: 'Vurgulanacak alanın üzerinden sürükleyin.', beyaz: 'Kapatılacak alanın üzerinden sürükleyin.' }[k];
      if (sahne) sahne.dataset.arac = k;
    }

    function imzaPaneli() {
      imzaKap.replaceChildren();
      const c = el('canvas', { width: 560, height: 200, class: 'imza-tuval', 'aria-label': 'İmza çizim alanı' });
      const g = c.getContext('2d');
      g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#13235b';
      let ciziyor = false, son = null, cizildi = false;
      const nokta = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
      c.addEventListener('pointerdown', e => { ciziyor = true; son = nokta(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
      c.addEventListener('pointermove', e => { if (!ciziyor) return; const p = nokta(e); g.beginPath(); g.moveTo(son[0], son[1]); g.lineTo(p[0], p[1]); g.stroke(); son = p; cizildi = true; });
      c.addEventListener('pointerup', () => { ciziyor = false; });
      const renk = el('select', { 'aria-label': 'Mürekkep rengi' }, el('option', { value: '#13235b' }, 'Lacivert'), el('option', { value: '#111111' }, 'Siyah'), el('option', { value: '#1b4fb8' }, 'Mavi'));
      renk.addEventListener('change', () => { g.strokeStyle = renk.value; });
      const yazi = el('input', { type: 'text', placeholder: 'Ya da adınızı yazın', 'aria-label': 'İmza olarak yazılacak ad' });
      const yukle = el('input', { type: 'file', accept: 'image/png,image/jpeg', 'aria-label': 'İmza görseli yükle' });
      const hazirla = async () => {
        let png;
        if (yukle.files[0]) png = await pngYap(yukle.files[0], true);
        else if (yazi.value.trim()) {
          const t = el('canvas', { width: 900, height: 200 });
          const tg = t.getContext('2d');
          await document.fonts.load('italic 72px Tinos').catch(() => {});
          tg.font = 'italic 72px Tinos, "Times New Roman", serif'; tg.fillStyle = renk.value; tg.textBaseline = 'middle';
          tg.fillText(yazi.value.trim(), 20, 100);
          png = await kirpPng(t);
        } else if (cizildi) png = await kirpPng(c);
        if (!png) { ipucu.textContent = 'Önce imzanızı çizin, yazın ya da bir görsel seçin.'; return; }
        duz.bekleyenResim = png; duz.imzalar.push(png);
        ipucu.textContent = 'İmzayı yerleştirmek için sayfada yerine tıklayın.';
      };
      imzaKap.append(
        el('p', { class: 'kucuk-not', text: 'Fareyle ya da parmağınızla çizin:' }), c,
        el('div', { class: 'dugmeler' }, renk, el('button', { type: 'button', class: 'dugme sessiz', onclick: () => { g.clearRect(0, 0, c.width, c.height); cizildi = false; } }, 'Temizle')),
        el('label', { class: 'alan' }, el('span', { text: 'Yazarak imza' }), yazi),
        el('label', { class: 'alan' }, el('span', { text: 'İmza ya da kaşe görseli (arka planı beyaz olabilir)' }), yukle),
        el('button', { type: 'button', class: 'dugme', onclick: hazirla }, 'İmzayı kullan'),
        el('p', { class: 'kucuk-not', text: IMZA_NOTU }));
    }

    duz.goster = async function () {
      aracKap.hidden = false;
      const js = ctx.durum.belge.js;
      const n = ctx.durum.belge.sayfaSayisi;
      const s = await js.getPage(duz.sayfa + 1);
      const v1 = s.getViewport({ scale: 1 });
      if (!sahne) {
        sayfaYazi = el('span', { class: 'dosya-meta' });
        const onceki = el('button', { type: 'button', class: 'dugme sessiz', onclick: () => { if (duz.sayfa > 0) { duz.sayfa--; duz.goster(); } } }, '‹ Önceki');
        const sonraki = el('button', { type: 'button', class: 'dugme sessiz', onclick: () => { if (duz.sayfa < ctx.durum.belge.sayfaSayisi - 1) { duz.sayfa++; duz.goster(); } } }, 'Sonraki ›');
        tuval = el('canvas');
        katman = el('div', { class: 'katman' });
        sahne = el('div', { class: 'sahne', 'data-arac': duz.arac }, tuval, katman);
        ctx.onizleme.replaceChildren(el('div', { class: 'onizleme-ust' }, el('div', { class: 'dugmeler' }, onceki, sayfaYazi, sonraki)), el('div', { class: 'sayfalar duz-alan' }, sahne));
        katmanOlaylari();
        document.addEventListener('keydown', e => {
          if (e.key !== 'Delete' || !duz.secili || ctx.kap.hidden) return;
          if (document.activeElement && document.activeElement.isContentEditable) return;
          sil(duz.secili); e.preventDefault();
        });
      } else if (!ctx.onizleme.contains(sahne)) {
        ctx.onizleme.replaceChildren(el('div', { class: 'onizleme-ust' }, sayfaYazi.parentElement), el('div', { class: 'sayfalar duz-alan' }, sahne));
      }
      sayfaYazi.textContent = 'Sayfa ' + (duz.sayfa + 1) + ' / ' + n;
      const alan = ctx.onizleme.querySelector('.duz-alan');
      const gen = Math.min(900, Math.max(260, (alan.clientWidth || 700) - 24));
      duz.olcek = gen / v1.width;
      const oran = Math.min(2, window.devicePixelRatio || 1);
      const v = s.getViewport({ scale: duz.olcek * oran });
      tuval.width = Math.floor(v.width); tuval.height = Math.floor(v.height);
      tuval.style.width = Math.floor(v.width / oran) + 'px'; tuval.style.height = Math.floor(v.height / oran) + 'px';
      sahne.style.width = tuval.style.width; sahne.style.height = tuval.style.height;
      await s.render({ canvasContext: tuval.getContext('2d'), viewport: v }).promise;
      ogeleriCiz();
    };

    function ogeleriCiz() {
      katman.replaceChildren();
      for (const o of duz.ogeler.filter(x => x.sayfa === duz.sayfa)) katman.append(ogeEl(o));
    }

    function ogeEl(o) {
      const k = duz.olcek;
      const e = el('div', { class: 'oge oge-' + o.tur + (duz.secili === o ? ' secili' : ''), tabindex: '0' });
      e.style.left = o.x * k + 'px'; e.style.top = o.y * k + 'px';
      if (o.tur === 'metin') {
        const yazi = el('div', { class: 'oge-yazi', contenteditable: 'true', spellcheck: 'false', 'aria-label': 'Eklenen yazı' });
        yazi.textContent = o.metin;
        yazi.style.fontSize = o.boyut * k + 'px'; yazi.style.color = o.renk; yazi.style.fontWeight = o.kalin ? '700' : '400';
        yazi.addEventListener('input', () => { o.metin = yazi.innerText.replace(/\n$/, ''); });
        yazi.addEventListener('blur', () => { if (!o.metin.trim()) sil(o); });
        yazi.addEventListener('focus', () => sec(o, e));
        e.append(yazi);
        e._odak = () => yazi.focus();
      } else {
        e.style.width = o.w * k + 'px'; e.style.height = o.h * k + 'px';
        if (o.tur === 'resim') { e.append(el('img', { src: o.url, alt: '', draggable: 'false' })); }
        if (o.tur === 'cerceve') e.style.borderColor = o.renk;
        e.append(el('span', { class: 'tutamac', 'aria-hidden': 'true' }));
      }
      e.append(el('button', { type: 'button', class: 'oge-sil', 'aria-label': 'Öğeyi sil', onclick: ev => { ev.stopPropagation(); sil(o); } }, '×'));
      e._oge = o;
      return e;
    }

    function sec(o, e) {
      duz.secili = o;
      katman.querySelectorAll('.oge').forEach(x => x.classList.toggle('secili', x._oge === o));
      ozellikCiz();
    }
    function sil(o) {
      duz.ogeler = duz.ogeler.filter(x => x !== o);
      if (duz.secili === o) duz.secili = null;
      ogeleriCiz(); ozellikCiz(); ctx.hazir();
    }
    function ozellikCiz() {
      const o = duz.secili;
      ozellik.replaceChildren();
      ozellik.hidden = !o || !(o.tur === 'metin' || o.tur === 'cerceve');
      if (ozellik.hidden) return;
      const guncelle = () => { ogeleriCiz(); };
      if (o.tur === 'metin') {
        const boyut = el('select', {}, [8, 9, 10, 11, 12, 14, 16, 20, 24, 32].map(b => el('option', { value: b, selected: b === o.boyut }, b + ' pt')));
        boyut.addEventListener('change', () => { o.boyut = +boyut.value; guncelle(); });
        const kalin = el('input', { type: 'checkbox', checked: !!o.kalin });
        kalin.addEventListener('change', () => { o.kalin = kalin.checked; guncelle(); });
        ozellik.append(el('label', { class: 'alan' }, el('span', { text: 'Yazı boyutu' }), boyut), el('label', { class: 'alan onay' }, kalin, el('span', { text: 'Kalın' })));
      }
      const renk = el('input', { type: 'color', value: o.renk || '#111111' });
      renk.addEventListener('input', () => { o.renk = renk.value; guncelle(); });
      ozellik.append(el('label', { class: 'alan' }, el('span', { text: 'Renk' }), renk));
    }

    function katmanOlaylari() {
      let surukle = null;
      const pt = e => { const r = katman.getBoundingClientRect(); return [(e.clientX - r.left) / duz.olcek, (e.clientY - r.top) / duz.olcek]; };
      katman.addEventListener('pointerdown', e => {
        const hedef = e.target.closest('.oge');
        if (e.target.closest('.oge-sil')) return;
        const [x, y] = pt(e);
        if (hedef && !(e.target.isContentEditable && duz.secili === hedef._oge)) {
          const o = hedef._oge;
          sec(o, hedef);
          if (e.target.isContentEditable) return;
          surukle = { tur: e.target.classList.contains('tutamac') ? 'boyut' : 'tasi', o, x0: x, y0: y, ox: o.x, oy: o.y, ow: o.w, oh: o.h, e: hedef };
          katman.setPointerCapture(e.pointerId); e.preventDefault();
          return;
        }
        if (hedef) return;
        duz.secili = null; ozellikCiz();
        const arac = duz.arac;
        if (arac === 'metin') {
          const o = { tur: 'metin', sayfa: duz.sayfa, x, y: Math.max(0, y - 6), metin: '', boyut: 11, renk: '#111111', kalin: false };
          duz.ogeler.push(o); duz.secili = o; ogeleriCiz();
          const yeni = Array.from(katman.children).find(c => c._oge === o);
          setTimeout(() => yeni && yeni._odak && yeni._odak(), 0);
          ctx.hazir(); e.preventDefault();
        } else if ((arac === 'imza' || arac === 'resim') && duz.bekleyenResim) {
          const r = duz.bekleyenResim;
          const w = arac === 'imza' ? 150 : Math.min(200, r.gen * 0.75);
          const h = w * r.yuk / r.gen;
          const o = { tur: 'resim', sayfa: duz.sayfa, x: x - w / 2, y: y - h / 2, w, h, veri: r.bayt, url: r.url };
          duz.ogeler.push(o); duz.secili = o; ogeleriCiz(); ctx.hazir();
          aracSec('sec');
        } else if (arac === 'cerceve' || arac === 'vurgu' || arac === 'beyaz') {
          const o = { tur: arac, sayfa: duz.sayfa, x, y, w: 1, h: 1, renk: '#a1341d' };
          duz.ogeler.push(o);
          surukle = { tur: 'ciz', o, x0: x, y0: y };
          ogeleriCiz();
          katman.setPointerCapture(e.pointerId); e.preventDefault();
        }
      });
      katman.addEventListener('pointermove', e => {
        if (!surukle) return;
        const [x, y] = pt(e);
        const o = surukle.o;
        if (surukle.tur === 'tasi') { o.x = surukle.ox + x - surukle.x0; o.y = surukle.oy + y - surukle.y0; }
        else if (surukle.tur === 'boyut') {
          o.w = Math.max(8, surukle.ow + x - surukle.x0);
          o.h = o.tur === 'resim' ? o.w * surukle.oh / surukle.ow : Math.max(6, surukle.oh + y - surukle.y0);
        } else { o.x = Math.min(x, surukle.x0); o.y = Math.min(y, surukle.y0); o.w = Math.abs(x - surukle.x0); o.h = Math.abs(y - surukle.y0); }
        const k = duz.olcek;
        const hedef = Array.from(katman.children).find(c => c._oge === o);
        if (hedef) { hedef.style.left = o.x * k + 'px'; hedef.style.top = o.y * k + 'px'; if (o.tur !== 'metin') { hedef.style.width = o.w * k + 'px'; hedef.style.height = o.h * k + 'px'; } }
      });
      const bitir = () => {
        if (!surukle) return;
        const o = surukle.o;
        if (surukle.tur === 'ciz') {
          if (o.w < 4 || o.h < 4) duz.ogeler = duz.ogeler.filter(x => x !== o);
          else duz.secili = o;
          ogeleriCiz(); ozellikCiz(); ctx.hazir();
        }
        surukle = null;
      };
      katman.addEventListener('pointerup', bitir);
      katman.addEventListener('pointercancel', bitir);
    }
    aracSec('sec');
  }

  /* Görseli PNG'ye çevirir; istenirse beyaz arka planı saydam yapar ve boşlukları kırpar */
  async function pngYap(dosya, beyazSil) {
    const bmp = await createImageBitmap(dosya);
    const olcek = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * olcek); c.height = Math.round(bmp.height * olcek);
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0, c.width, c.height);
    if (beyazSil) {
      const id = g.getImageData(0, 0, c.width, c.height), p = id.data;
      for (let o = 0; o < p.length; o += 4) { const m = Math.min(p[o], p[o + 1], p[o + 2]); if (m > 225) p[o + 3] = Math.max(0, Math.round((255 - m) * 255 / 30)); }
      g.putImageData(id, 0, 0);
      return kirpPng(c);
    }
    const bayt = await PY.kanvasBayt(c, 'image/png');
    return { bayt, url: URL.createObjectURL(new Blob([bayt], { type: 'image/png' })), gen: c.width, yuk: c.height };
  }
  async function kirpPng(c) {
    const g = c.getContext('2d');
    const { data: p } = g.getImageData(0, 0, c.width, c.height);
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (p[(y * c.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const pay = 4;
    x0 = Math.max(0, x0 - pay); y0 = Math.max(0, y0 - pay); x1 = Math.min(c.width - 1, x1 + pay); y1 = Math.min(c.height - 1, y1 + pay);
    const k = document.createElement('canvas');
    k.width = x1 - x0 + 1; k.height = y1 - y0 + 1;
    k.getContext('2d').drawImage(c, x0, y0, k.width, k.height, 0, 0, k.width, k.height);
    const bayt = await PY.kanvasBayt(k, 'image/png');
    return { bayt, url: URL.createObjectURL(new Blob([bayt], { type: 'image/png' })), gen: k.width, yuk: k.height };
  }

  /* =====================================================================
     Karart
     ===================================================================== */
  const DESENLER = {
    tc: { ad: 'T.C. kimlik numaraları', re: /(?<!\d)[1-9]\d{10}(?!\d)/g, dogrula: tcGecerli },
    iban: { ad: 'IBAN numaraları', re: /TR\s?\d{2}(?:\s?[0-9A-Z]{4}){5}\s?[0-9A-Z]{2}/gi },
    telefon: { ad: 'Telefon numaraları', re: /(?<![\d+])(?:\+90[\s.-]?|0)?\(?[2-5]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}(?!\d)/g },
    eposta: { ad: 'E-posta adresleri', re: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu }
  };
  function tcGecerli(s) {
    const d = s.split('').map(Number);
    if (d.length !== 11 || d[0] === 0) return false;
    const t = (d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7]);
    if (((t % 10) + 10) % 10 !== d[9]) return false;
    return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
  }
  BA.tcGecerli = tcGecerli;

  const olcumKalem = document.createElement('canvas').getContext('2d');
  /* Satırın metnini ve her karakterin yatay konumunu kurar; eşleşmeleri görsel kutulara çevirir */
  function satirEslesmeleri(s, desenler) {
    let metin = '';
    const xs = [];
    for (const p of PY.satirParcalari(s)) {
      if (p.tur !== 'oge') { const son = xs.length ? xs[xs.length - 1][1] : s.x; metin += ' '; xs.push([son, son]); continue; }
      const o = p.oge;
      // Karakter konumları: yazı tipinin harf genişlikleriyle orantılı dağıtılır
      olcumKalem.font = (o.kalin ? 'bold ' : '') + '100px ' + (o.font === 'Times New Roman' ? 'Tinos, "Times New Roman", serif' : 'Arial, Arimo, Helvetica, sans-serif');
      const toplam = olcumKalem.measureText(o.metin).width || 1;
      let once = 0;
      for (let i = 0; i < o.metin.length; i++) {
        const sonra = olcumKalem.measureText(o.metin.slice(0, i + 1)).width;
        metin += o.metin[i]; xs.push([o.x + o.gen * once / toplam, o.x + o.gen * sonra / toplam]); once = sonra;
      }
    }
    const kucuk = metin.toLocaleLowerCase('tr-TR');
    const arama = kucuk.length === metin.length ? kucuk : metin.toLowerCase();
    const kutular = [];
    for (const d of desenler) {
      const kaynak = d.terim ? arama : metin;
      d.re.lastIndex = 0;
      let m;
      while ((m = d.re.exec(kaynak))) {
        if (!m[0].length) { d.re.lastIndex++; continue; }
        if (d.dogrula && !d.dogrula(m[0].replace(/\D/g, ''))) continue;
        const a = xs[m.index], b = xs[m.index + m[0].length - 1];
        if (!a || !b) continue;
        kutular.push({ x: a[0] - 2, y: s.y - s.boyut * 0.95, w: b[1] - a[0] + 4, h: s.boyut * 1.3, neden: d.ad, metin: m[0] });
      }
    }
    return kutular;
  }

  ARAC.ekle({
    id: 'karart', ad: 'Karart (kişisel veriyi gizle)', grup: 'guvenlik',
    ozet: 'T.C. kimlik no, IBAN, telefon, ad gibi bilgileri kalıcı olarak siler.',
    aciklama: 'Seçtiğiniz bilgileri bulur ve siyah kutuyla kapatır. Karartılan sayfa görüntüye çevrilir; kapatılan yazı dosyadan gerçekten silinir, kopyalanamaz ve aranamaz. Emsal karar, dilekçe örneği ya da bilirkişi raporu paylaşırken kullanın.',
    adimlar: ['PDF\'i bırakın.', 'Aranacak bilgileri seçin ve gizlenecek adları yazın. "Eşleşmeleri göster" deyin; bulunanlar sayfada kırmızıyla işaretlenir. Bir işarete tıklayarak onu karartmadan çıkarabilirsiniz.', 'Sayfada sürükleyerek elle de kutu ekleyebilirsiniz. Sonra "Karart ve indir" deyin.'],
    secenekler: [
      { id: 'terimler', tur: 'metinAlani', etiket: 'Gizlenecek ad ve ifadeler', ipucu: 'Her satıra bir ifade, örn.\nAhmet Yılmaz\nAntalya 3. İş Mahkemesi', satir: 4, yardim: 'Büyük-küçük harf farkı gözetilmez.' },
      { id: 'tc', tur: 'onay', etiket: 'T.C. kimlik numaraları (doğrulama haneli)', varsayilan: true },
      { id: 'iban', tur: 'onay', etiket: 'IBAN numaraları', varsayilan: true },
      { id: 'telefon', tur: 'onay', etiket: 'Telefon numaraları', varsayilan: true },
      { id: 'eposta', tur: 'onay', etiket: 'E-posta adresleri', varsayilan: true },
      { id: 'ocr', tur: 'onay', etiket: 'Taranmış sayfalarda OCR ile ara (yavaş)', varsayilan: false },
      { id: 'dpi', tur: 'secim', etiket: 'Karartılan sayfanın kalitesi', varsayilan: '200', secenekler: [['150', 'Normal (küçük dosya)'], ['200', 'İyi'], ['300', 'Yüksek']] },
      { id: 'metinKatmani', tur: 'onay', etiket: 'Karartılan sayfalara OCR ile yeniden aranabilir metin ekle', varsayilan: false }
    ],
    sinirlar: [
      'Otomatik arama her şeyi bulamayabilir: satır sonunda bölünmüş ifadeler, farklı yazılmış adlar ve resim içindeki yazılar kaçabilir. İndirmeden önce her sayfayı gözle kontrol edin.',
      'Karartılan sayfalar görüntüye dönüşür; bu sayfalardaki bağlantılar ve form alanları kaldırılır.',
      'Dosyanın yazar, başlık gibi bilgileri ve yer imleri yeni dosyaya taşınmaz.'
    ],
    onizlemeSayfa: 60,
    dugme: 'Karart ve indir',
    hazirMi: ctx => !!ctx.kar,
    kur(ctx) {
      ctx.kar = null;
      const goster = el('button', { type: 'button', class: 'dugme ikincil genis', onclick: async () => { goster.disabled = true; try { await eslesmeleriBul(ctx); } catch (e) { ctx.sonuc.replaceChildren(el('ul', { class: 'notlar hata' }, el('li', { text: BA.hataMetni(e) }))); } finally { goster.disabled = false; } } }, 'Eşleşmeleri göster');
      ctx.form.after(goster);
      ctx.goster = goster;
    },
    secildi(ctx) { ctx.kar = { kutular: [], elle: [] }; ctx.hazir(); },
    onizlemeCizildi(ctx, sayfalar) { if (!ctx.kar || ctx.kar.bitti) return; karartKatmani(ctx, sayfalar); },
    async calistir(ctx, ayar) {
      if (!ctx.kar.bulundu) await eslesmeleriBul(ctx);
      const b = ctx.durum.belge;
      const PL = await pdfLib();
      const kaynak = await PL.PDFDocument.load(b.bytes, { updateMetadata: false });
      const hedef = await PL.PDFDocument.create();
      const tumu = ctx.kar.kutular.filter(k => !k.haric).concat(ctx.kar.elle);
      const sayfaKutu = new Map();
      for (const k of tumu) { if (!sayfaKutu.has(k.sayfa)) sayfaKutu.set(k.sayfa, []); sayfaKutu.get(k.sayfa).push(k); }
      if (!sayfaKutu.size) throw new Error('Karartılacak bir şey yok. Aranacak bilgileri seçin ya da sayfada sürükleyerek kutu çizin.');
      const dpi = parseInt(ayar.dpi, 10) || 200;
      let font = null, kar = null;
      if (ayar.metinKatmani) { font = await PY.fontGom(hedef, 'Tinos-Regular'); kar = new Set(font.getCharacterSet()); }
      for (let i = 0; i < b.sayfaSayisi; i++) {
        ctx.ilerle('Sayfa ' + (i + 1) + ' / ' + b.sayfaSayisi, i / b.sayfaSayisi);
        const kutular = sayfaKutu.get(i);
        if (!kutular) { const [s] = await hedef.copyPages(kaynak, [i]); hedef.addPage(s); continue; }
        const r = await PY.sayfaCiz(b.js, i, dpi, 6000);
        const g = r.canvas.getContext('2d');
        g.fillStyle = '#000';
        for (const k of kutular) g.fillRect(Math.floor(k.x * r.olcek), Math.floor(k.y * r.olcek), Math.ceil(k.w * r.olcek) + 1, Math.ceil(k.h * r.olcek) + 1);
        const jpg = await PY.kanvasBayt(r.canvas, 'image/jpeg', 0.9);
        const res = await hedef.embedJpg(jpg);
        const s = hedef.addPage([r.gen, r.yuk]);
        s.drawImage(res, { x: 0, y: 0, width: r.gen, height: r.yuk });
        if (font) {
          ctx.ilerle('Sayfa ' + (i + 1) + ': metin tanınıyor', null);
          const o = await PY.ocrTani(r.canvas);
          BA.gorunmezMetin(PL, s, font, kar, o.kelimeler, r.olcek);
        }
        r.canvas.width = 0;
      }
      hedef.setTitle(''); hedef.setAuthor(''); hedef.setSubject(''); hedef.setKeywords([]); hedef.setCreator('');
      const veri = await kaydet(hedef);
      ctx.kar.bitti = true;
      return { ciktilar: [{ ad: ad(ctx, 'karartilmis'), veri }], ozet: sayfaKutu.size + ' sayfada ' + tumu.length + ' alan karartıldı. Önizlemede her sayfayı kontrol edin.', onizlemePdf: veri };
    }
  });

  async function eslesmeleriBul(ctx) {
    const a = ctx.ayar, b = ctx.durum.belge;
    if (!b) return;
    const desenler = [];
    for (const k of ['tc', 'iban', 'telefon', 'eposta']) if (a[k]) desenler.push(Object.assign({}, DESENLER[k], { re: new RegExp(DESENLER[k].re.source, DESENLER[k].re.flags) }));
    for (const t of String(a.terimler || '').split(/\n/).map(x => x.trim()).filter(x => x.length > 1)) {
      const kac = t.toLocaleLowerCase('tr-TR').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
      desenler.push({ ad: '"' + t + '"', re: new RegExp(kac, 'g'), terim: true });
    }
    const kutular = [];
    let ocrSay = 0;
    for (let i = 0; i < b.sayfaSayisi; i++) {
      ctx.ilerle('Aranıyor: sayfa ' + (i + 1), i / b.sayfaSayisi);
      let { ogeler } = await PY.metinOgeleri(b.js, i);
      if (!ogeler.some(o => o.metin.trim()) && a.ocr) {
        const r = await PY.sayfaCiz(b.js, i, 300, 5200);
        const o = await PY.ocrTani(r.canvas, null);
        ogeler = PY.ocrOgeleri(o.kelimeler, r.olcek); r.canvas.width = 0; ocrSay++;
      }
      for (const s of PY.satirlaraBol(ogeler)) for (const k of satirEslesmeleri(s, desenler)) { k.sayfa = i; kutular.push(k); }
    }
    ctx.kar.kutular = kutular; ctx.kar.bulundu = true;
    const say = {};
    kutular.forEach(k => { say[k.neden] = (say[k.neden] || 0) + 1; });
    const ozet = Object.entries(say).map(([n, s]) => n + ': ' + s);
    ctx.sonuc.replaceChildren(el('p', { class: 'ozet-sonuc', text: kutular.length ? kutular.length + ' eşleşme bulundu ve sayfada kırmızıyla işaretlendi.' : 'Eşleşme bulunamadı. Sayfada sürükleyerek elle kutu çizebilirsiniz.' }));
    if (ozet.length) ctx.sonuc.append(el('ul', { class: 'notlar bilgi' }, ozet.map(x => el('li', { text: x }))));
    if (ocrSay) ctx.sonuc.append(el('ul', { class: 'notlar bilgi' }, el('li', { text: ocrSay + ' taranmış sayfa OCR ile okundu.' })));
    ctx.ilerle(null, 1);
    ctx.kap.querySelector('.ilerleme').hidden = true;
    if (ctx.kar.bitti) { ctx.kar.bitti = false; await ctx.onizle(b.bytes, 'Seçilen dosya', 60); return; }
    const sayfalar = ctx.onizleme.querySelector('.sayfalar');
    if (sayfalar) karartKatmani(ctx, sayfalar);
  }

  /* Önizleme sayfalarının üstüne bulunan ve elle çizilen kutuları koyar */
  function karartKatmani(ctx, sayfalar) {
    const tuvaller = Array.from(sayfalar.querySelectorAll('canvas'));
    tuvaller.forEach(async (c, i) => {
      let sar = c.parentElement.classList.contains('karart-sayfa') ? c.parentElement : null;
      if (!sar) { sar = el('div', { class: 'karart-sayfa' }); c.replaceWith(sar); sar.append(c); }
      sar.querySelectorAll('.kutu').forEach(x => x.remove());
      const s = await ctx.durum.belge.js.getPage(i + 1);
      const v = s.getViewport({ scale: 1 });
      const k = () => c.getBoundingClientRect().width / v.width;
      const ciz = () => {
        sar.querySelectorAll('.kutu').forEach(x => x.remove());
        const o = k();
        for (const kt of ctx.kar.kutular.filter(x => x.sayfa === i).concat(ctx.kar.elle.filter(x => x.sayfa === i))) {
          const d = el('div', { class: 'kutu' + (kt.elle ? ' elle' : '') + (kt.haric ? ' haric' : ''), title: (kt.neden || 'Elle eklendi') + (kt.haric ? ' (karartılmayacak)' : '') });
          Object.assign(d.style, { left: kt.x * o + 'px', top: kt.y * o + 'px', width: kt.w * o + 'px', height: kt.h * o + 'px' });
          d.addEventListener('pointerdown', e => {
            e.stopPropagation();
            if (kt.elle) ctx.kar.elle = ctx.kar.elle.filter(x => x !== kt); else kt.haric = !kt.haric;
            ciz();
          });
          sar.append(d);
        }
      };
      sar._ciz = ciz;
      ciz();
      if (sar._baglandi) return;
      sar._baglandi = true;
      let bas = null, gecici = null;
      sar.addEventListener('pointerdown', e => {
        if (e.target !== c) return;
        const r = c.getBoundingClientRect();
        bas = [(e.clientX - r.left) / k(), (e.clientY - r.top) / k()];
        gecici = el('div', { class: 'kutu elle' }); sar.append(gecici);
        sar.setPointerCapture(e.pointerId); e.preventDefault();
      });
      sar.addEventListener('pointermove', e => {
        if (!bas) return;
        const r = c.getBoundingClientRect(), o = k();
        const x = (e.clientX - r.left) / o, y = (e.clientY - r.top) / o;
        Object.assign(gecici.style, { left: Math.min(x, bas[0]) * o + 'px', top: Math.min(y, bas[1]) * o + 'px', width: Math.abs(x - bas[0]) * o + 'px', height: Math.abs(y - bas[1]) * o + 'px' });
        gecici._k = { x: Math.min(x, bas[0]), y: Math.min(y, bas[1]), w: Math.abs(x - bas[0]), h: Math.abs(y - bas[1]) };
      });
      const bitir = () => {
        if (!bas) return;
        if (gecici._k && gecici._k.w > 3 && gecici._k.h > 3) { ctx.kar.elle.push(Object.assign(gecici._k, { sayfa: i, elle: true })); ctx.hazir(); }
        gecici.remove(); bas = null; ciz();
      };
      sar.addEventListener('pointerup', bitir);
      sar.addEventListener('pointercancel', bitir);
    });
  }

  /* =====================================================================
     Karşılaştır
     ===================================================================== */
  async function belgeMetni(f) {
    const veri = await okuDosya(f);
    if (/\.pdf$/i.test(f.name)) {
      const b = await PY.pdfAc(new Uint8Array(veri), f.name, { pdfLib: false });
      const sayfalar = [];
      for (let i = 0; i < b.sayfaSayisi; i++) {
        const m = await PY.metinOgeleri(b.js, i);
        sayfalar.push(BA.paragraflar(PY.satirlaraBol(m.ogeler), m.gen).liste.map(q => q.metin).join('\n\n'));
      }
      b.js.destroy();
      const t = sayfalar.join('\n\n');
      if (!t.trim()) throw new Error('"' + f.name + '" içinde seçilebilir metin yok (taranmış belge). Önce "OCR" aracıyla aranabilir hâle getirin.');
      return t;
    }
    if (/\.docx$/i.test(f.name)) return BelgeModel.duzMetin((await DocxOku.oku(veri, JSZip)).govde);
    if (/\.udf$/i.test(f.name)) return BelgeModel.duzMetin((await UDF.oku(veri, JSZip)).govde);
    return new TextDecoder('utf-8').decode(veri);
  }
  const normal = t => t.replace(/\r/g, '').replace(/[ \t ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  ARAC.ekle({
    id: 'karsilastir', ad: 'Belge karşılaştır', grup: 'guvenlik',
    ozet: 'İki sürüm arasında eklenen ve silinen her kelimeyi gösterir.',
    aciklama: 'Sözleşme taslağının ya da dilekçenin iki sürümünü karşılaştırır. PDF, Word, UDF ve metin dosyalarını birbiriyle karşılaştırabilirsiniz; örneğin karşı tarafın gönderdiği PDF\'i kendi Word taslağınızla.',
    girdi: { kabul: '.pdf,.docx,.udf,.txt', coklu: true, uzanti: '.pdf .docx .udf .txt', ac: false, baslik: 'İki dosyayı buraya bırakın', uygun: f => /\.(pdf|docx|udf|txt)$/i.test(f.name), hata: 'PDF, Word (.docx), UDF ya da .txt dosyası seçin.' },
    adimlar: ['Önce eski, sonra yeni sürümü bırakın. Sırayı oklarla değiştirebilirsiniz: 1. dosya eski, 2. dosya yeni sayılır.', '"Karşılaştır" deyin.', 'Silinen yazı kırmızı ve üstü çizili, eklenen yazı yeşil ve altı çizili görünür. Raporu PDF olarak indirebilirsiniz.'],
    secenekler: [{ id: 'bicimsiz', tur: 'onay', etiket: 'Yalnızca kelime değişikliklerine bak (boşluk ve satır farklarını yok say)', varsayilan: true }],
    sinirlar: ['Yalnızca metin karşılaştırılır; biçim (kalın, yazı tipi), resim ve sayfa düzeni farkları gösterilmez.', 'PDF\'te paragraf ayrımı tahmin edildiği için satır kayması farkı görünebilir.'],
    hazirMi: ctx => ctx.durum.dosyalar.length === 2,
    dugme: 'Karşılaştır',
    async calistir(ctx, ayar) {
      await betik('vendor/diff.min.js');
      const [f1, f2] = ctx.durum.dosyalar;
      ctx.ilerle('Okunuyor: ' + f1.name, 0.1);
      const a = normal(await belgeMetni(f1));
      ctx.ilerle('Okunuyor: ' + f2.name, 0.4);
      const b = normal(await belgeMetni(f2));
      ctx.ilerle('Karşılaştırılıyor', 0.7);
      const parcalar = ayar.bicimsiz ? window.Diff.diffWords(a.replace(/\s+/g, ' '), b.replace(/\s+/g, ' ')) : window.Diff.diffWordsWithSpace(a, b);
      let eklenen = 0, silinen = 0;
      const say = t => (t.match(/\S+/g) || []).length;
      const kap = el('div', { class: 'fark' });
      for (const p of parcalar) {
        if (p.added) { eklenen += say(p.value); kap.append(el('ins', { text: p.value })); }
        else if (p.removed) { silinen += say(p.value); kap.append(el('del', { text: p.value })); }
        else kap.append(document.createTextNode(p.value));
      }
      const ozet = eklenen || silinen ? eklenen + ' kelime eklenmiş, ' + silinen + ' kelime silinmiş.' : 'İki belgenin metni aynı.';
      const rapor = await raporPdf(f1.name, f2.name, parcalar, ozet, !ayar.bicimsiz);
      const ilkFark = () => { const x = kap.querySelector('ins, del'); if (x) x.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      return {
        ozet, ciktilar: [{ ad: 'karsilastirma-' + kokAd(f2.name) + '.pdf', veri: rapor, etiket: 'Raporu PDF olarak indir' }],
        onizlemeEl: el('div', {}, el('div', { class: 'onizleme-ust' }, el('h3', { text: 'Farklar' }), el('div', { class: 'fark-lejant' }, el('del', { text: 'silinen' }), ' ', el('ins', { text: 'eklenen' }), ' ', el('button', { type: 'button', class: 'dugme sessiz', onclick: ilkFark }, 'İlk farka git'))), el('div', { class: 'sayfalar fark-kap' }, el('p', { class: 'dosya-meta', text: 'Eski: ' + f1.name + ' · Yeni: ' + f2.name }), kap))
      };
    }
  });

  async function raporPdf(ad1, ad2, parcalar, ozet, bosluklu) {
    const { vfs, fonts } = await PdfYaz.fontlariYukle('fonts/');
    const pm = await pdfMake();
    const paragraflar = [[]];
    for (const p of parcalar) {
      const stil = p.added ? { color: '#0f5233', background: '#d9eedf', decoration: 'underline' } : p.removed ? { color: '#a1341d', background: '#f9e4df', decoration: 'lineThrough' } : {};
      const bolum = p.value.split(/\n\n/);
      bolum.forEach((t, i) => {
        if (i > 0) paragraflar.push([]);
        if (t) paragraflar[paragraflar.length - 1].push(Object.assign({ text: t }, stil));
      });
    }
    const tanim = {
      pageSize: 'A4', pageMargins: [56, 56, 56, 52],
      defaultStyle: { font: 'Tinos', fontSize: 11, lineHeight: 1.25 },
      content: [
        { text: 'Belge karşılaştırma raporu', fontSize: 15, bold: true, margin: [0, 0, 0, 6] },
        { text: [{ text: 'Eski sürüm: ', bold: true }, ad1, '\n', { text: 'Yeni sürüm: ', bold: true }, ad2, '\n', { text: 'Sonuç: ', bold: true }, ozet], fontSize: 10, margin: [0, 0, 0, 4] },
        { text: [{ text: 'silinen', color: '#a1341d', background: '#f9e4df', decoration: 'lineThrough' }, '   ', { text: 'eklenen', color: '#0f5233', background: '#d9eedf', decoration: 'underline' }], fontSize: 10, margin: [0, 0, 0, 14] }
      ].concat(paragraflar.filter(x => x.length).map(x => ({ text: x, margin: [0, 0, 0, 8], preserveLeadingSpaces: bosluklu }))),
      footer: (s, n) => ({ text: s + ' / ' + n, alignment: 'center', fontSize: 8, color: '#666666' }),
      info: { title: 'Karşılaştırma raporu', producer: 'Belge araçları (tarayıcıda)' }
    };
    return new Promise((coz, red) => { try { pm.createPdf(tanim, null, fonts, vfs).getBuffer(b => coz(new Uint8Array(b))); } catch (e) { red(e); } });
  }

  /* =====================================================================
     Form doldur
     ===================================================================== */
  ARAC.ekle({
    id: 'form', ad: 'PDF formu doldur', grup: 'ekle',
    ozet: 'Doldurulabilir PDF formlarındaki alanları Türkçe karakterlerle doldurur.',
    aciklama: 'Formdaki alanları burada listeler; doldurup kaydedersiniz. İsterseniz alanları sabitleyerek formu değiştirilemez hâle getirebilirsiniz.',
    adimlar: ['Doldurulabilir PDF formunu bırakın.', 'Soldaki alanları doldurun.', '"Formu kaydet" deyin. Önizleme, indireceğiniz dosyanın kendisidir.'],
    not: 'Formda doldurulabilir alan yoksa yazıyı "PDF\'e yazı, imza ve şekil ekle" aracıyla ekleyebilirsiniz.',
    secenekler: [{ id: 'sabitle', tur: 'onay', etiket: 'Alanları sabitle (form artık değiştirilemez)', varsayilan: false }],
    sinirlar: ['XFA biçimli (Adobe LiveCycle) formlar desteklenmez.', 'Alanlardaki hesaplama ve doğrulama komutları çalıştırılmaz.'],
    hazirMi: ctx => !!(ctx.alanlar && ctx.alanlar.length),
    dugme: 'Formu kaydet',
    async secildi(ctx) {
      ctx.ozel.replaceChildren();
      ctx.alanlar = [];
      const b = ctx.durum.belge;
      if (!b || !b.lb) return;
      const PL = await pdfLib();
      let form;
      try { form = b.lb.getForm(); } catch (e) { form = null; }
      const alanlar = form ? form.getFields() : [];
      if (!alanlar.length) { ctx.ozel.append(el('ul', { class: 'notlar uyari' }, el('li', { text: 'Bu PDF\'te doldurulabilir alan yok. Yazı eklemek için "PDF\'e yazı, imza ve şekil ekle" aracını kullanın.' }))); ctx.hazir(); return; }
      const kap = el('div', { class: 'secenekler form-alanlari' }, el('h3', { text: alanlar.length + ' alan' }));
      for (const a of alanlar) {
        const ad = a.getName();
        const etiket = ad.split('.').pop().replace(/[_]+/g, ' ');
        let girdi = null, oku = null;
        if (a instanceof PL.PDFTextField) {
          girdi = a.isMultiline() ? el('textarea', { rows: 3 }) : el('input', { type: 'text' });
          girdi.value = a.getText() || '';
          const max = a.getMaxLength(); if (max) girdi.maxLength = max;
          oku = () => girdi.value;
        } else if (a instanceof PL.PDFCheckBox) {
          girdi = el('input', { type: 'checkbox', checked: a.isChecked() });
          oku = () => girdi.checked;
        } else if (a instanceof PL.PDFDropdown || a instanceof PL.PDFOptionList) {
          const sec = a.getSelected();
          girdi = el('select', {}, el('option', { value: '' }, '(seçilmedi)'), a.getOptions().map(o => el('option', { value: o, selected: sec.includes(o) }, o)));
          oku = () => girdi.value;
        } else if (a instanceof PL.PDFRadioGroup) {
          const sec = a.getSelected();
          girdi = el('select', {}, el('option', { value: '' }, '(seçilmedi)'), a.getOptions().map(o => el('option', { value: o, selected: o === sec }, o)));
          oku = () => girdi.value;
        } else continue;
        if (a.isReadOnly && a.isReadOnly()) girdi.disabled = true;
        ctx.alanlar.push({ ad, oku });
        kap.append(girdi.type === 'checkbox' ? el('label', { class: 'alan onay' }, girdi, el('span', { text: etiket })) : el('label', { class: 'alan' }, el('span', { text: etiket }), girdi));
      }
      ctx.ozel.append(kap);
      ctx.hazir();
    },
    async calistir(ctx, ayar) {
      const PL = await pdfLib();
      const d = await PL.PDFDocument.load(ctx.durum.belge.bytes, { updateMetadata: false });
      const form = d.getForm();
      const font = await PY.fontGom(d, 'Tinos-Regular');
      const kar = new Set(font.getCharacterSet());
      const mesajlar = [];
      for (const { ad, oku } of ctx.alanlar) {
        const a = form.getField(ad);
        const v = oku();
        try {
          if (a instanceof PL.PDFTextField) { const t = Array.from(String(v)).filter(c => kar.has(c.codePointAt(0)) || c === '\n').join(''); a.setText(t || undefined); }
          else if (a instanceof PL.PDFCheckBox) { if (v) a.check(); else a.uncheck(); }
          else if (a instanceof PL.PDFDropdown || a instanceof PL.PDFOptionList) { if (v) a.select(v); else a.clear(); }
          else if (a instanceof PL.PDFRadioGroup) { if (v) a.select(v); else a.clear(); }
        } catch (e) { mesajlar.push('"' + ad + '" alanı doldurulamadı: ' + e.message); }
      }
      form.updateFieldAppearances(font);
      if (ayar.sabitle) form.flatten();
      const veri = await kaydet(d);
      return { ciktilar: [{ ad: ad(ctx, 'doldurulmus'), veri }], onizlemePdf: veri, ozet: 'Form kaydedildi.', mesajlar };
    }
  });
})();
