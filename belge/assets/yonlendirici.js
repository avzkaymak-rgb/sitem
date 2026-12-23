/* Ana sayfa (araç ızgarası) ve adres çubuğundaki #araç bağlantılarına göre panel gösterme. */
(function () {
  'use strict';
  const { $, $$, el } = BA;

  const GRUPLAR = [
    ['uyap', 'UYAP belgeleri'],
    ['duzen', 'Birleştir, böl, düzenle'],
    ['optimize', 'Küçült ve OCR'],
    ['pdfe', 'PDF\'e dönüştür'],
    ['pdften', 'PDF\'ten dönüştür'],
    ['ekle', 'Yazı, imza, numara ekle'],
    ['guvenlik', 'Güvenlik ve gizlilik']
  ];
  /* Sayfada hazır duran (statik) araçlar; diğerleri ARAC listesinden gelir */
  const SABIT = [
    { id: 'udf', grup: 'uyap', ad: 'UDF\'yi Word ve PDF\'e çevir', ozet: 'UYAP\'tan inen .udf dosyasını düzenlenebilir Word belgesine ya da PDF\'e çevirir.', kelime: 'uyap udf doküman editörü' },
    { id: 'tiff', hedef: 'gorsel', grup: 'uyap', ad: 'TIFF\'ten PDF\'e çevir', ozet: 'UYAP\'tan inen çok sayfalı .tif dosyasını tek PDF yapar; her TIFF sayfası bir PDF sayfası olur.', kelime: 'tif tiff uyap tarama görüntü' },
    { id: 'word', grup: 'uyap', ad: 'Word\'ü PDF ve UDF\'ye çevir', ozet: '.docx belgesini PDF\'e ya da UYAP\'ın UDF biçimine (deneme) çevirir.', kelime: 'docx word pdf udf' },
    { id: 'pdf', grup: 'duzen', ad: 'Sayfaları düzenle', ozet: 'Sayfa silin, sıralayın, döndürün, boş sayfa ya da başka PDF ekleyin, seçtiğiniz sayfaları çıkarın.', kelime: 'sil döndür sırala çıkar ekle organize sayfa' },
    { id: 'word-pdf', hedef: 'word', grup: 'pdfe', ad: 'Word\'den PDF\'e', ozet: '.docx belgesini metni seçilebilir PDF\'e çevirir.', kelime: 'docx' },
    { id: 'gorsel', grup: 'pdfe', ad: 'Görselden ve taramadan PDF\'e', ozet: 'JPG, PNG, TIFF ya da telefonla çekilen belge fotoğraflarını PDF yapar.', kelime: 'jpg png tiff tif fotoğraf resim kamera telefon tara' }
  ];
  const SIRA = ['udf', 'tiff', 'word', 'birlestir', 'bol', 'pdf', 'kirp', 'kucult', 'ocr', 'word-pdf', 'gorsel', 'pdf-word', 'pdf-jpg', 'duzenle', 'sayfa-no', 'filigran', 'form', 'karart', 'koru', 'kilit-ac', 'karsilastir'];

  const kartlar = SABIT.concat(ARAC.ARACLAR.map(t => ({ id: t.id, grup: t.grup, ad: t.ad, ozet: t.ozet, kelime: t.aciklama })));
  kartlar.sort((a, b) => SIRA.indexOf(a.id) - SIRA.indexOf(b.id));
  const kap = $('#arac-gruplari');
  for (const [g, baslik] of GRUPLAR) {
    const liste = kartlar.filter(k => k.grup === g);
    if (!liste.length) continue;
    kap.append(el('section', { class: 'grup', 'data-grup': g },
      el('h2', { text: baslik }),
      el('div', { class: 'arac-izgara' }, liste.map(k => {
        const a = el('a', { class: 'arac-kart', href: '#' + (k.hedef || k.id), 'data-ara': (k.ad + ' ' + k.ozet + ' ' + (k.kelime || '')).toLocaleLowerCase('tr-TR') }, el('span', { class: 'ad', text: k.ad }), el('span', { class: 'ozet', text: k.ozet }));
        return a;
      }))));
  }
  $('#arac-ara').addEventListener('input', e => {
    const q = e.target.value.trim().toLocaleLowerCase('tr-TR');
    $$('.arac-kart').forEach(a => { a.hidden = !!q && !q.split(/\s+/).every(p => a.dataset.ara.includes(p)); });
    $$('.grup').forEach(g => { g.hidden = !g.querySelector('.arac-kart:not([hidden])'); });
  });

  /* Statik panellere "Tüm araçlar" bağlantısı */
  $$('.panel').forEach(p => {
    if (p.id === 'panel-ana') return;
    const ust = p.querySelector('.arac-ust');
    if (ust && !ust.querySelector('.geri')) ust.prepend(el('a', { class: 'geri', href: '#' }, '← Tüm araçlar'));
  });

  const kurulan = {};
  const baslik = document.title;
  function goster() {
    let id = decodeURIComponent(location.hash.slice(1));
    if (id === 'word-pdf') id = 'word';
    let panel = id ? document.getElementById('panel-' + id) : null;
    if (!panel && id && !kurulan[id]) {
      const t = ARAC.ARACLAR.find(x => x.id === id);
      if (t) { panel = ARAC.panelKur(t); kurulan[id] = true; $('main .sarmal').append(panel); }
    }
    if (!panel) panel = $('#panel-ana');
    const onceki = $$('.panel').find(p => !p.hidden);
    $$('.panel').forEach(p => { p.hidden = p !== panel; });
    const h = panel.querySelector('h2');
    document.title = panel.id === 'panel-ana' ? baslik : (h ? h.textContent + ' · ' : '') + baslik;
    if (onceki !== panel) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', goster);
  goster();
})();
