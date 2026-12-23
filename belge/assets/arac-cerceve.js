/* Tek sayfalık araç çerçevesi: dosya seçme, seçenek formu, çalıştırma, ilerleme, sonuç ve önizleme.
   Her araç ARAC.ekle({...}) ile tanımlanır; yönlendirici panelleri gerektiğinde kurar. */
(function () {
  'use strict';
  const { $, el, boyutYaz, kokAd, okuDosya, indir, birakmaAlani, pdfOnizle, hataMetni } = BA;
  const ARACLAR = [];

  function ekle(t) { ARACLAR.push(t); }

  function alanKur(s, ayar, degisti) {
    const id = 'a-' + s.arac + '-' + s.id;
    let girdi;
    if (s.tur === 'secim') {
      girdi = el('select', { id }, s.secenekler.map(([v, e]) => el('option', { value: v, selected: v === s.varsayilan }, e)));
    } else if (s.tur === 'onay') {
      girdi = el('input', { id, type: 'checkbox', checked: !!s.varsayilan });
    } else if (s.tur === 'dosya') {
      girdi = el('input', { id, type: 'file', accept: s.kabul || '' });
    } else if (s.tur === 'metinAlani') {
      girdi = el('textarea', { id, rows: s.satir || 3, placeholder: s.ipucu || '' });
      girdi.value = s.varsayilan || '';
    } else {
      girdi = el('input', { id, type: s.tur === 'sayi' ? 'number' : s.tur === 'parola' ? 'password' : s.tur === 'renk' ? 'color' : 'text', placeholder: s.ipucu || '', autocomplete: s.tur === 'parola' ? 'new-password' : 'off', min: s.min, max: s.max, step: s.adim });
      if (s.varsayilan !== undefined) girdi.value = s.varsayilan;
    }
    const oku = () => {
      if (s.tur === 'onay') ayar[s.id] = girdi.checked;
      else if (s.tur === 'dosya') ayar[s.id] = girdi.files[0] || null;
      else if (s.tur === 'sayi') ayar[s.id] = parseFloat(String(girdi.value).replace(',', '.'));
      else ayar[s.id] = girdi.value;
    };
    oku();
    girdi.addEventListener(s.tur === 'metin' || s.tur === 'parola' || s.tur === 'metinAlani' || s.tur === 'sayi' ? 'input' : 'change', () => { oku(); degisti(); });
    const kap = s.tur === 'onay'
      ? el('label', { class: 'alan onay', for: id }, girdi, el('span', { text: s.etiket }))
      : el('label', { class: 'alan', for: id }, el('span', { text: s.etiket }), girdi);
    if (s.yardim) kap.append(el('small', { text: s.yardim }));
    return kap;
  }

  function panelKur(t) {
    const kap = el('section', { class: 'panel', id: 'panel-' + t.id, 'aria-labelledby': 'b-' + t.id, hidden: true });
    const ayar = {};
    const durum = { dosyalar: [], belge: null, sonuc: null, calisiyor: false };
    const onizleme = el('div', { class: 'onizleme' });
    const bos = el('div', { class: 'bos-onizleme' }, el('h3', { text: 'Nasıl çalışır' }), el('ol', {}, (t.adimlar || []).map(a => el('li', { text: a }))));
    if (t.not) bos.append(el('p', { text: t.not }));
    onizleme.append(bos);
    const listeKap = el('div', { class: 'secilen' });
    const form = el('div', { class: 'secenekler', hidden: !(t.secenekler || []).length });
    const ozel = el('div', { class: 'ozel-alan' });
    const baslat = el('button', { class: 'dugme genis', type: 'button', disabled: true }, t.dugme || 'Başlat');
    const ilerleme = el('div', { class: 'ilerleme', hidden: true }, el('div', { class: 'cubuk' }, el('span')), el('p', { class: 'durum' }));
    const sonuc = el('div', { class: 'sonuc', 'aria-live': 'polite' });

    const alanlar = [];
    const gorunurluk = () => { for (const [s, k] of alanlar) k.hidden = s.kosul ? !s.kosul(ayar, durum) : false; };
    for (const s of t.secenekler || []) {
      s.arac = t.id;
      const k = alanKur(s, ayar, () => { gorunurluk(); if (t.ayarDegisti) t.ayarDegisti(ctx); });
      alanlar.push([s, k]);
      form.append(k);
    }
    gorunurluk();

    const coklu = t.girdi && t.girdi.coklu;
    const birak = el('label', { class: 'birak' },
      el('input', { type: 'file', accept: t.girdi ? t.girdi.kabul : '.pdf', multiple: coklu }),
      el('span', { class: 'buyuk', text: t.girdi && t.girdi.baslik || (coklu ? 'Dosyaları buraya bırakın' : 'Dosyayı buraya bırakın') }),
      el('span', { class: 'kucuk', text: 'ya da dosya seçmek için tıklayın' }),
      el('span', { class: 'uzanti', text: t.girdi ? t.girdi.uzanti : '.pdf' }));

    const ctx = {
      t, ayar, durum, onizleme, ozel, form, sonuc, kap,
      ilerle(metin, oran) {
        ilerleme.hidden = false;
        if (metin !== null && metin !== undefined) ilerleme.querySelector('.durum').textContent = metin;
        if (typeof oran === 'number') ilerleme.querySelector('.cubuk span').style.width = Math.round(Math.max(0, Math.min(1, oran)) * 100) + '%';
      },
      hazir() { baslat.disabled = !(durum.dosyalar.length && (!t.hazirMi || t.hazirMi(ctx))); },
      gorunurluk
    };

    async function dosyaSec(dosyalar) {
      if (!dosyalar.length) return;
      sonuc.replaceChildren();
      const kabul = (t.girdi && t.girdi.uygun) || (f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
      const uygun = dosyalar.filter(kabul);
      if (!uygun.length) { sonuc.append(el('ul', { class: 'notlar hata' }, el('li', { text: (t.girdi && t.girdi.hata) || 'Lütfen bir PDF dosyası seçin.' }))); return; }
      durum.dosyalar = coklu ? durum.dosyalar.concat(uygun) : [uygun[0]];
      durum.belge = null;
      listeCiz();
      ctx.hazir();
      if (t.girdi && t.girdi.ac === false) { if (t.secildi) await t.secildi(ctx); return; }
      if (!coklu) {
        listeKap.querySelector('.dosya-meta').append(el('span', { class: 'yukleniyor', 'aria-hidden': 'true' }));
        try {
          const bytes = new Uint8Array(await okuDosya(durum.dosyalar[0]));
          durum.belge = await PY.pdfAc(bytes, durum.dosyalar[0].name, { pdfLib: t.pdfLib !== false });
          listeCiz();
          if (t.secildi) await t.secildi(ctx);
          if (t.girdiOnizle !== false) onizle(bytes, 'Seçilen dosya', t.onizlemeSayfa || 8);
        } catch (e) {
          durum.dosyalar = []; durum.belge = null; listeCiz();
          sonuc.replaceChildren(el('ul', { class: 'notlar hata' }, el('li', { text: hataMetni(e) })));
        }
        ctx.hazir();
      } else if (t.secildi) await t.secildi(ctx);
    }

    function listeCiz() {
      listeKap.replaceChildren(...durum.dosyalar.map((f, i) => {
        const meta = el('div', { class: 'dosya-meta' }, el('span', { text: boyutYaz(f.size) }));
        if (!coklu && durum.belge) {
          meta.append(el('span', { text: durum.belge.sayfaSayisi + ' sayfa' }));
          if (durum.belge.imzali) meta.append(el('span', { text: 'E-imzalı' }));
        }
        const li = el('div', { class: 'dosya' }, el('div', { class: 'dosya-ad', text: (coklu ? (i + 1) + '. ' : '') + f.name }), meta);
        if (!coklu && durum.belge && durum.belge.imzali && t.imzaUyarisi !== false) li.append(el('ul', { class: 'notlar uyari' }, el('li', { text: 'Bu PDF elektronik imza içeriyor. ' + (t.imzaUyarisi || 'Bu işlem imzayı geçersiz kılar; imzalı aslı ayrıca saklayın.') })));
        const tasi = j => { const [x] = durum.dosyalar.splice(i, 1); durum.dosyalar.splice(j, 0, x); listeCiz(); if (t.secildi) t.secildi(ctx); };
        const dugmeler = el('div', { class: 'dugmeler' });
        if (coklu && durum.dosyalar.length > 1) dugmeler.append(
          el('button', { class: 'dugme sessiz', type: 'button', disabled: i === 0, onclick: () => tasi(i - 1), 'aria-label': 'Yukarı taşı' }, '↑'),
          el('button', { class: 'dugme sessiz', type: 'button', disabled: i === durum.dosyalar.length - 1, onclick: () => tasi(i + 1), 'aria-label': 'Aşağı taşı' }, '↓'));
        li.append(dugmeler);
        dugmeler.append(el('button', { class: 'ornek-dugme', type: 'button', onclick: () => { durum.dosyalar.splice(i, 1); if (!coklu) durum.belge = null; listeCiz(); ctx.hazir(); if (t.secildi) t.secildi(ctx); if (!durum.dosyalar.length) onizleme.replaceChildren(bos); } }, 'Kaldır'));
        return li;
      }));
    }

    async function onizle(bytes, baslik, n) {
      const sayfalar = el('div', { class: 'sayfalar' });
      onizleme.replaceChildren(el('div', { class: 'onizleme-ust' }, el('h3', { text: baslik }), el('p', { class: 'dosya-meta' })), sayfalar);
      try {
        const say = await pdfOnizle(sayfalar, bytes, n || 8);
        onizleme.querySelector('.onizleme-ust .dosya-meta').textContent = say + ' sayfa';
        if (t.onizlemeCizildi) t.onizlemeCizildi(ctx, sayfalar);
      } catch (e) { sayfalar.replaceChildren(el('p', { class: 'durum hata', text: 'Önizleme oluşturulamadı: ' + hataMetni(e) })); }
    }
    ctx.onizle = onizle;

    baslat.addEventListener('click', async () => {
      if (durum.calisiyor) return;
      durum.calisiyor = true; baslat.disabled = true;
      sonuc.replaceChildren();
      ctx.ilerle('Başlıyor', 0);
      try {
        const s = await t.calistir(ctx, ayar);
        durum.sonuc = s;
        ilerleme.hidden = true;
        const ciktilar = s.ciktilar || [];
        if (s.ozet) sonuc.append(el('p', { class: 'ozet-sonuc', text: s.ozet }));
        const dugmeler = el('div', { class: 'dugmeler' });
        const goster = ciktilar.length > 4 ? [] : ciktilar;
        for (const c of goster) dugmeler.append(el('button', { class: 'dugme', type: 'button', onclick: () => indir(c.ad, c.veri) }, c.etiket || (c.ad.length > 34 ? 'İndir: …' + c.ad.slice(-28) : 'İndir: ' + c.ad)));
        if (ciktilar.length > 1) {
          dugmeler.append(el('button', { class: 'dugme' + (goster.length ? ' ikincil' : ''), type: 'button', onclick: async () => {
            const z = new JSZip(); for (const c of ciktilar) z.file(c.ad, c.veri);
            await indir((s.zipAdi || kokAd(durum.dosyalar[0].name) + '-' + t.id) + '.zip', await z.generateAsync({ type: 'blob' }));
          } }, 'Tümünü ZIP olarak indir (' + ciktilar.length + ' dosya)'));
        }
        if (ciktilar.length) sonuc.append(dugmeler);
        if (s.mesajlar && s.mesajlar.length) sonuc.append(el('ul', { class: 'notlar uyari' }, s.mesajlar.map(m => el('li', { text: m }))));
        if (s.bilgi && s.bilgi.length) sonuc.append(el('ul', { class: 'notlar bilgi' }, s.bilgi.map(m => el('li', { text: m }))));
        if (s.html) sonuc.append(s.html);
        if (s.onizlemePdf) onizle(s.onizlemePdf, 'Sonuç', t.onizlemeSayfa || 8);
        else if (s.onizlemeEl) onizleme.replaceChildren(s.onizlemeEl);
      } catch (e) {
        ilerleme.hidden = true;
        sonuc.append(el('ul', { class: 'notlar hata' }, el('li', { text: hataMetni(e) })));
      } finally {
        durum.calisiyor = false; ctx.hazir();
      }
    });

    birakmaAlani(birak, birak.querySelector('input'), dosyaSec);
    birakmaAlani(onizleme, null, dosyaSec);
    ctx.dosyaSec = dosyaSec;

    const sol = el('div', { class: 'sol-sutun' }, birak, listeKap, ozel, form, baslat, ilerleme, sonuc);
    if (t.sinirlar && t.sinirlar.length) sol.append(el('details', { class: 'sinirlar' }, el('summary', { text: 'Bu aracın sınırları' }), el('ul', {}, t.sinirlar.map(x => el('li', { text: x })))));
    if (t.ornek) sol.insertBefore(el('button', { class: 'ornek-dugme', type: 'button', onclick: async () => dosyaSec(await t.ornek()) }, 'Örnek dosyayla deneyin'), listeKap);
    kap.append(
      el('div', { class: 'arac-ust' }, el('a', { class: 'geri', href: '#' }, '← Tüm araçlar'), el('h2', { id: 'b-' + t.id, text: t.ad }), el('p', { text: t.aciklama })),
      el('div', { class: 'izgara' }, sol, onizleme));
    if (t.kur) t.kur(ctx);
    return kap;
  }

  window.ARAC = { ARACLAR, ekle, panelKur };
})();
