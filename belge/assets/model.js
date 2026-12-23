/* Ortak belge modeli. UDF ve Word okuyucuları bu modeli üretir; Word, PDF ve UDF yazıcıları bu modeli okur.
   Tüm uzunluklar punto (pt) cinsindendir.

   belge = { sayfa: {gen, yuk, sol, sag, ust, alt, ustBilgiPay, altBilgiPay}, ustBilgi: [blok], ustBilgiBaslangic: 1,
             altBilgi: [blok], sayfaNo: null | {font, boyut, kalin, italik, renk, ayrac}, govde: [blok], uyarilar: [metin] }
   blok  = { tur: 'p', hiza: 'sol'|'orta'|'sag'|'iki', solGir, sagGir, ilkSatir, asili, once, sonra, satir (çarpan),
             sekmeler: [{konum, hiza}], liste: null | {etiket}, parcalar: [parca] }
         | { tur: 'tablo', sutunlar: [pt], satirlar: [{yuk, hucreler: [{yay, dikeyYay, dikeyHiza, dolgu, kenar: {u,s,a,l}, kenarRenk, kenarKal, bloklar}]}] }
         | { tur: 'sayfaSonu' }
   parca = { tur: 'metin', metin, font, boyut, kalin, italik, alti, renk, zemin }
         | { tur: 'sekme', ... } | { tur: 'resim', veri (base64), mime, gen, yuk } | { tur: 'satirSonu' } */
(function (kok) {
  'use strict';

  const A4 = { gen: 595.28, yuk: 841.89 };

  function yeniBelge() {
    return {
      sayfa: { gen: A4.gen, yuk: A4.yuk, sol: 70.875, sag: 70.875, ust: 70.875, alt: 70.875, ustBilgiPay: 20, altBilgiPay: 20 },
      ustBilgi: [], ustBilgiBaslangic: 1, altBilgi: [], sayfaNo: null, govde: [], uyarilar: []
    };
  }

  function yeniParagraf() {
    return { tur: 'p', hiza: 'sol', solGir: 0, sagGir: 0, ilkSatir: 0, asili: 0, once: 0, sonra: 0, satir: 1, sekmeler: [], liste: null, parcalar: [] };
  }

  /* İşaretli 32 bit ARGB tam sayı (Java Color) <-> #RRGGBB */
  function argbHex(deger) {
    if (deger === undefined || deger === null || deger === '') return null;
    const n = Number(deger);
    if (!Number.isFinite(n)) return null;
    const u = n >>> 0;
    const a = (u >>> 24) & 255;
    if (a === 0) return null;
    return '#' + (u & 0xffffff).toString(16).padStart(6, '0').toUpperCase();
  }
  function hexArgb(hex) {
    const h = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return ((0xff000000 | parseInt(h, 16)) >> 0);
  }

  /* Liste etiketleri */
  function romen(n) {
    const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let s = '';
    for (const [v, r] of t) while (n >= v) { s += r; n -= v; }
    return s;
  }
  function harf(n) {
    let s = '';
    while (n > 0) { n--; s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26); }
    return s;
  }
  function sayiBicimle(n, bicim) {
    switch (bicim) {
      case 'kucukHarf': return harf(n);
      case 'buyukHarf': return harf(n).toUpperCase();
      case 'kucukRomen': return romen(n).toLowerCase();
      case 'buyukRomen': return romen(n);
      default: return String(n);
    }
  }

  /* PDF için yazı tipi eşlemesi: metrik uyumlu açık lisanslı yazı tipleri */
  function pdfFont(ad) {
    const a = String(ad || '').toLowerCase();
    if (/calibri|aptos|carlito/.test(a)) return 'Carlito';
    if (/arial|helvetica|verdana|tahoma|segoe|dialog|sans|arimo|liberation sans|trebuchet|century gothic|open sans|roboto/.test(a)) return 'Arimo';
    return 'Tinos';
  }

  function xmlKac(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* Paragrafın düz metni (sekmeler \t) */
  function paragrafMetni(p) {
    return (p.liste ? p.liste.etiket + '\t' : '') + p.parcalar.map(x => x.tur === 'metin' ? x.metin : x.tur === 'sekme' ? '\t' : x.tur === 'satirSonu' ? '\n' : '').join('');
  }

  function duzMetin(bloklar) {
    const out = [];
    for (const b of bloklar) {
      if (b.tur === 'p') out.push(paragrafMetni(b));
      else if (b.tur === 'tablo') for (const s of b.satirlar) out.push(s.hucreler.map(h => duzMetin(h.bloklar).replace(/\n/g, ' ')).join(' | '));
    }
    return out.join('\n');
  }

  const Model = { A4, yeniBelge, yeniParagraf, argbHex, hexArgb, sayiBicimle, pdfFont, xmlKac, paragrafMetni, duzMetin };
  if (typeof module !== 'undefined' && module.exports) module.exports = Model;
  kok.BelgeModel = Model;
})(typeof window !== 'undefined' ? window : globalThis);
