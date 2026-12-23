/* Ortak yardımcılar: DOM, kitaplık yükleme, indirme, dosya bırakma, PDF önizleme. window.BA altında. */
(function () {
  'use strict';
  const $ = (s, k) => (k || document).querySelector(s);
  const $$ = (s, k) => Array.from((k || document).querySelectorAll(s));
  const el = (etiket, ozellik, ...cocuk) => {
    const e = document.createElement(etiket);
    if (ozellik) for (const [k, v] of Object.entries(ozellik)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of cocuk.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  };

  /* ---------- Kitaplık yükleyici ---------- */
  const yuklenen = {};
  function betik(yol) {
    if (!yuklenen[yol]) yuklenen[yol] = new Promise((coz, red) => {
      const s = document.createElement('script');
      s.src = yol; s.onload = coz; s.onerror = () => { delete yuklenen[yol]; red(new Error('Gerekli bileşen yüklenemedi (' + yol + '). Sayfayı yenileyip tekrar deneyin.')); };
      document.head.append(s);
    });
    return yuklenen[yol];
  }
  async function pdfjs() {
    await betik('vendor/pdf.min.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    return window.pdfjsLib;
  }
  async function pdfLib() { await betik('vendor/pdf-lib.min.js'); return window.PDFLib; }
  async function pdfMake() { await betik('vendor/pdfmake.min.js'); return window.pdfMake; }
  async function utif() { await betik('vendor/UTIF.js'); return window.UTIF; }

  /* ---------- Yardımcılar ---------- */
  function boyutYaz(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 0 }) + ' KB';
    return (n / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' MB';
  }
  const kokAd = ad => ad.replace(/\.[^.]+$/, '');
  const okuDosya = f => f.arrayBuffer();
  let sayac = 0;
  const yeniId = () => 'x' + (++sayac);

  /* İndirme: yayımlanan sitede doğrudan indirme bağlantısı; claude.ai önizlemesinde platformun indirme izni kullanılır */
  let indirmeAraci;
  async function indir(ad, veri) {
    const blob = veri instanceof Blob ? veri : new Blob([veri]);
    if (window.claude && typeof window.claude.use === 'function') {
      if (indirmeAraci === undefined) { try { indirmeAraci = await window.claude.use('downloads'); } catch (e) { indirmeAraci = null; } }
      if (indirmeAraci) {
        try { await indirmeAraci.save({ filename: ad, data: blob }); return true; }
        catch (e) {
          if (e && e.code === 'rejected_extension') {
            const z = new JSZip(); z.file(ad, blob);
            await indirmeAraci.save({ filename: ad + '.zip', data: await z.generateAsync({ type: 'blob' }) }).catch(() => {});
            return true;
          }
          if (e && e.code === 'declined') return false;
        }
      }
    }
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: ad });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return true;
  }

  /* Bir alanı dosya bırakma hedefi yap */
  function birakmaAlani(alan, girdi, isle) {
    ['dragenter', 'dragover'].forEach(o => alan.addEventListener(o, e => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); alan.classList.add('uzerinde'); } }));
    ['dragleave', 'drop'].forEach(o => alan.addEventListener(o, () => alan.classList.remove('uzerinde')));
    alan.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); isle(Array.from(e.dataTransfer.files)); } });
    if (girdi) girdi.addEventListener('change', () => { isle(Array.from(girdi.files)); girdi.value = ''; });
  }

  /* PDF önizlemesi: sayfaları canvas'a çizer */
  async function pdfOnizle(kap, bytes, enFazla) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    kap.replaceChildren();
    const gen = Math.min(820, Math.max(280, kap.clientWidth - 24));
    const n = Math.min(doc.numPages, enFazla || 30);
    for (let i = 1; i <= n; i++) {
      const s = await doc.getPage(i);
      const v1 = s.getViewport({ scale: 1 });
      const olcek = gen / v1.width;
      const oran = Math.min(2, window.devicePixelRatio || 1);
      const v = s.getViewport({ scale: olcek * oran });
      const c = el('canvas', { width: Math.floor(v.width), height: Math.floor(v.height), 'aria-label': 'Sayfa ' + i });
      c.style.width = Math.floor(v.width / oran) + 'px';
      kap.append(c);
      await s.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
    }
    if (doc.numPages > n) kap.append(el('p', { class: 'durum', text: (doc.numPages - n) + ' sayfa daha var; önizlemede ilk ' + n + ' sayfa gösteriliyor.' }));
    const sayfaSay = doc.numPages;
    doc.destroy();
    return sayfaSay;
  }


  function hataMetni(e) {
    const m = (e && e.message) || String(e);
    if (/Corrupted zip|End of data|zip file|central directory/i.test(m)) return 'Dosya açılamadı: biçimi bozuk ya da beklenen türde değil.';
    return m;
  }

  const IKON = {
    sol: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M10.5 3 5.5 8l5 5-1 1-6-6 6-6z"/></svg>',
    sag: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="m5.5 3 5 5-5 5 1 1 6-6-6-6z"/></svg>',
    don: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 2.5a5.5 5.5 0 1 0 5.2 7.3l-1.4-.5A4 4 0 1 1 8 4h.1L6.6 5.5l1 1L10.8 3.3 7.6.1l-1 1L8 2.5Z"/></svg>',
    sil: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M6 1.5h4l.5 1H14V4H2V2.5h3.5l.5-1ZM3.5 5h9l-.7 9.5H4.2L3.5 5Zm2.2 1.5.3 6.5h1.2l-.2-6.5H5.7Zm3.4 0L8.8 13H10l.3-6.5H9.1Z"/></svg>'
  };
  function ikonDugme(tur, etiket, f, ek) {
    const d = el('button', { class: 'ikon' + (ek ? ' ' + ek : ''), type: 'button', title: etiket, 'aria-label': etiket, onclick: f });
    d.innerHTML = IKON[tur];
    return d;
  }

  /* "1-3, 7, 10-" biçimindeki aralığı 0 tabanlı sayfa dizinlerine çevirir */
  function aralikCoz(metin, n) {
    const secim = [];
    const t = String(metin || '').trim();
    if (!t) return Array.from({ length: n }, (_, i) => i);
    for (const parca of t.split(/[,;]+/).map(x => x.trim()).filter(Boolean)) {
      const m = /^(\d+)?\s*-\s*(\d+)?$/.exec(parca) || /^(\d+)$/.exec(parca);
      if (!m) throw new Error('"' + parca + '" anlaşılamadı. Sayfaları 1-3, 7 biçiminde yazın.');
      let a, b;
      if (m.length === 2) a = b = parseInt(m[1], 10);
      else { a = m[1] ? parseInt(m[1], 10) : 1; b = m[2] ? parseInt(m[2], 10) : n; }
      if (a > b) [a, b] = [b, a];
      for (let i = Math.max(1, a); i <= Math.min(n, b); i++) if (!secim.includes(i - 1)) secim.push(i - 1);
    }
    if (!secim.length) throw new Error('Belirttiğiniz aralıkta sayfa yok. Belgede ' + n + ' sayfa var.');
    return secim;
  }
  function araliklarCoz(metin, n) { // "1-3, 4-6" → [[0,1,2],[3,4,5]]
    return String(metin || '').split(/[,;]+/).map(x => x.trim()).filter(Boolean).map(p => aralikCoz(p, n));
  }

  window.BA = { $, $$, el, betik, pdfjs, pdfLib, pdfMake, utif, boyutYaz, kokAd, okuDosya, yeniId, indir, birakmaAlani, pdfOnizle, hataMetni, IKON, ikonDugme, aralikCoz, araliklarCoz };
})();
