/* Word (.docx) dosyasını ortak belge modeline çevirir. Desteklenenler: paragraf biçimleri, yazı tipi/boyut/kalın/italik/altı çizili/renk,
   sekmeler, numaralı ve madde işaretli listeler, tablolar (yatay ve dikey birleşmeler, kenarlıklar, dolgu), satır içi resimler (PNG/JPEG),
   üstbilgi/altbilgi, sayfa numarası alanları, dipnotlar (belge sonuna), metin kutuları (normal paragraf olarak).
   Desteklenmeyenler uyarı listesine yazılır. */
(function (kok) {
  'use strict';
  const M = (typeof module !== 'undefined' && module.exports) ? require('./model.js') : kok.BelgeModel;
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  const ad = el => el.localName || (el.nodeName || '').replace(/^.*:/, '');
  const cocuklar = el => Array.from((el && el.childNodes) || []).filter(n => n.nodeType === 1);
  const bul = (el, isim) => cocuklar(el).find(c => ad(c) === isim);
  const hepsi = (el, isim) => cocuklar(el).filter(c => ad(c) === isim);
  function at(el, isim) {
    if (!el) return null;
    let v = el.getAttributeNS ? el.getAttributeNS(W, isim) : null;
    if (v === null || v === '') v = el.getAttribute('w:' + isim);
    if (v === null || v === '') v = el.getAttribute(isim);
    return v === '' ? null : v;
  }
  function acik(el) { // w:b, w:i gibi aç/kapa özellikleri
    if (!el) return undefined;
    const v = at(el, 'val');
    return !(v === '0' || v === 'false' || v === 'off' || v === 'none');
  }
  const twPt = v => v === null || v === undefined ? undefined : parseFloat(v) / 20;
  const tanimli = o => { const r = {}; for (const k in o) if (o[k] !== undefined) r[k] = o[k]; return r; };

  async function oku(veri, JSZip) {
    const zip = await JSZip.loadAsync(veri);
    const metin = async yol => { const f = zip.file(yol); return f ? f.async('string') : null; };
    const dp = s => new DOMParser().parseFromString(s, 'text/xml');
    const docXml = await metin('word/document.xml');
    if (!docXml) throw new Error('Bu dosya bir Word (.docx) belgesi değil ya da bozuk. Eski .doc biçimi desteklenmez; Word\'de "Farklı Kaydet > .docx" ile kaydedip yeniden deneyin.');

    const ctx = {
      zip, uyarilar: new Set(), tema: {}, stiller: {}, varsayilanP: {}, varsayilanR: {}, varsayilanPStil: null,
      numaralar: {}, soyutlar: {}, sayaclar: {}, dipnotlar: {}, dipnotSira: [], belge: M.yeniBelge(), resimSay: 0
    };

    // Tema yazı tipleri
    const tema = await metin('word/theme/theme1.xml');
    if (tema) {
      const t = dp(tema);
      const maj = t.getElementsByTagName('a:majorFont')[0], min = t.getElementsByTagName('a:minorFont')[0];
      const latin = e => { const l = e && e.getElementsByTagName('a:latin')[0]; return l ? l.getAttribute('typeface') : null; };
      ctx.tema = { major: latin(maj), minor: latin(min) };
    }

    // Stiller
    const stilXml = await metin('word/styles.xml');
    if (stilXml) {
      const sd = dp(stilXml).documentElement;
      const dd = bul(sd, 'docDefaults');
      if (dd) {
        const rp = bul(bul(dd, 'rPrDefault'), 'rPr'), pp = bul(bul(dd, 'pPrDefault'), 'pPr');
        if (rp) ctx.varsayilanR = rPrOku(rp, ctx);
        if (pp) ctx.varsayilanP = pPrOku(pp);
      }
      for (const s of hepsi(sd, 'style')) {
        const id = at(s, 'styleId');
        const tur = at(s, 'type');
        const basedOn = at(bul(s, 'basedOn'), 'val');
        const pp = bul(s, 'pPr'), rp = bul(s, 'rPr'), tp = bul(s, 'tblPr');
        ctx.stiller[id] = { tur, basedOn, p: pp ? pPrOku(pp) : {}, r: rp ? rPrOku(rp, ctx) : {}, tbl: tp ? tblKenarOku(tp) : null, numPr: pp ? numPrOku(pp) : null };
        if (tur === 'paragraph' && (at(s, 'default') === '1' || at(s, 'default') === 'true')) ctx.varsayilanPStil = id;
      }
    }

    // Numaralandırma
    const numXml = await metin('word/numbering.xml');
    if (numXml) {
      const nd = dp(numXml).documentElement;
      for (const a of hepsi(nd, 'abstractNum')) {
        const seviyeler = {};
        for (const l of hepsi(a, 'lvl')) {
          const pp = bul(l, 'pPr'), rp = bul(l, 'rPr');
          seviyeler[at(l, 'ilvl')] = {
            baslangic: parseInt(at(bul(l, 'start'), 'val') || '1', 10),
            bicim: at(bul(l, 'numFmt'), 'val') || 'decimal',
            sablon: at(bul(l, 'lvlText'), 'val') || '',
            p: pp ? pPrOku(pp) : {}, font: rp ? (at(bul(rp, 'rFonts'), 'ascii') || null) : null
          };
        }
        ctx.soyutlar[at(a, 'abstractNumId')] = seviyeler;
      }
      for (const n of hepsi(nd, 'num')) {
        const bas = {};
        for (const o of hepsi(n, 'lvlOverride')) { const so = bul(o, 'startOverride'); if (so) bas[at(o, 'ilvl')] = parseInt(at(so, 'val'), 10); }
        ctx.numaralar[at(n, 'numId')] = { soyut: at(bul(n, 'abstractNumId'), 'val'), bas };
      }
    }

    // Dipnotlar
    const dnXml = await metin('word/footnotes.xml');
    if (dnXml) {
      for (const f of hepsi(dp(dnXml).documentElement, 'footnote')) {
        const tip = at(f, 'type');
        if (tip === 'separator' || tip === 'continuationSeparator') continue;
        ctx.dipnotlar[at(f, 'id')] = f;
      }
    }

    // İlişkiler
    ctx.iliskiler = await iliskiOku(zip, 'word/_rels/document.xml.rels');

    const doc = dp(docXml).documentElement;
    const body = bul(doc, 'body');
    const belge = ctx.belge;
    belge.govde = await bloklarOku(body, ctx, ctx.iliskiler, 'word/');

    // Sayfa düzeni (son bölüm)
    const sect = bul(body, 'sectPr');
    const bolumSay = body.getElementsByTagNameNS ? body.getElementsByTagNameNS(W, 'sectPr').length : 1;
    if (bolumSay > 1) ctx.uyarilar.add('Belgede birden çok bölüm var; tüm sayfalar son bölümün sayfa düzeniyle oluşturuldu.');
    if (sect) {
      const sz = bul(sect, 'pgSz'), mar = bul(sect, 'pgMar');
      const s = belge.sayfa;
      if (sz) { s.gen = twPt(at(sz, 'w')) || s.gen; s.yuk = twPt(at(sz, 'h')) || s.yuk; }
      if (mar) {
        s.ust = Math.abs(twPt(at(mar, 'top')) ?? s.ust); s.alt = Math.abs(twPt(at(mar, 'bottom')) ?? s.alt);
        s.sol = twPt(at(mar, 'left')) ?? s.sol; s.sag = twPt(at(mar, 'right')) ?? s.sag;
        s.ustBilgiPay = twPt(at(mar, 'header')) ?? 36; s.altBilgiPay = twPt(at(mar, 'footer')) ?? 36;
      }
      const titlePg = acik(bul(sect, 'titlePg'));
      const ref = (tur, tip) => hepsi(sect, tur + 'Reference').find(r => at(r, 'type') === tip);
      const parcaOku = async (r, tur) => {
        if (!r) return [];
        const hedef = ctx.iliskiler[r.getAttribute('r:id') || r.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')];
        if (!hedef) return [];
        const yol = 'word/' + hedef.replace(/^\/?word\//, '');
        const x = await metin(yol);
        if (!x) return [];
        const rels = await iliskiOku(zip, yol.replace(/([^/]+)$/, '_rels/$1.rels'));
        return bloklarOku(dp(x).documentElement, ctx, rels, 'word/', tur);
      };
      belge.ustBilgi = await parcaOku(ref('header', 'default'), 'ust');
      belge.altBilgi = await parcaOku(ref('footer', 'default'), 'alt');
      if (titlePg) {
        const ilkUst = await parcaOku(ref('header', 'first'), 'ust');
        if (!ilkUst.some(b => b.tur !== 'p' || b.parcalar.length)) belge.ustBilgiBaslangic = 2;
        else ctx.uyarilar.add('İlk sayfa için ayrı üstbilgi tanımlı; tüm sayfalarda varsayılan üstbilgi kullanıldı.');
      }
      if (hepsi(sect, 'headerReference').some(r => at(r, 'type') === 'even')) ctx.uyarilar.add('Tek/çift sayfa için farklı üstbilgi tanımlı; tüm sayfalarda varsayılan üstbilgi kullanıldı.');
    }

    // Dipnotları belge sonuna ekle
    if (ctx.dipnotSira.length) {
      const ayirac = M.yeniParagraf(); ayirac.once = 12;
      ayirac.parcalar.push({ tur: 'metin', metin: '______________', font: 'Times New Roman', boyut: 10 });
      belge.govde.push(ayirac);
      for (const [no, el] of ctx.dipnotSira) {
        const bl = await bloklarOku(el, ctx, ctx.iliskiler, 'word/', 'dipnot');
        const ilk = bl.find(b => b.tur === 'p');
        if (ilk) ilk.parcalar.unshift({ tur: 'metin', metin: '[' + no + '] ', font: (ilk.parcalar[0] || {}).font || 'Times New Roman', boyut: (ilk.parcalar[0] || {}).boyut || 10 });
        belge.govde.push(...bl);
      }
      ctx.uyarilar.add('Dipnotlar sayfa altında değil, belgenin sonunda [1], [2] biçiminde yer alır.');
    }

    belge.uyarilar = Array.from(ctx.uyarilar);
    return belge;
  }

  async function iliskiOku(zip, yol) {
    const f = zip.file(yol);
    const r = {};
    if (!f) return r;
    const d = new DOMParser().parseFromString(await f.async('string'), 'text/xml');
    for (const e of Array.from(d.getElementsByTagName('Relationship'))) r[e.getAttribute('Id')] = e.getAttribute('Target');
    return r;
  }

  /* ---- Özellik okuyucular ---- */
  function pPrOku(pp) {
    const o = {};
    const sp = bul(pp, 'spacing');
    if (sp) {
      if (at(sp, 'before') !== null) o.once = twPt(at(sp, 'before'));
      if (at(sp, 'after') !== null) o.sonra = twPt(at(sp, 'after'));
      if (at(sp, 'line') !== null) {
        const kural = at(sp, 'lineRule') || 'auto';
        const v = parseFloat(at(sp, 'line'));
        if (kural === 'auto') o.satir = v / 240;
        else o.satirSabit = v / 20;
      }
      if (acik(bul(pp, 'contextualSpacing'))) o.bitisik = true;
    }
    const ind = bul(pp, 'ind');
    if (ind) {
      const sol = at(ind, 'left') ?? at(ind, 'start'), sag = at(ind, 'right') ?? at(ind, 'end');
      if (sol !== null) o.solGir = twPt(sol);
      if (sag !== null) o.sagGir = twPt(sag);
      if (at(ind, 'hanging') !== null) o.ilkSatir = -twPt(at(ind, 'hanging'));
      else if (at(ind, 'firstLine') !== null) o.ilkSatir = twPt(at(ind, 'firstLine'));
    }
    const jc = at(bul(pp, 'jc'), 'val');
    if (jc) o.hiza = { left: 'sol', start: 'sol', center: 'orta', right: 'sag', end: 'sag', both: 'iki', distribute: 'iki' }[jc] || 'sol';
    const tabs = bul(pp, 'tabs');
    if (tabs) {
      o.sekmeler = hepsi(tabs, 'tab').filter(t => !['clear', 'bar'].includes(at(t, 'val'))).map(t => ({
        konum: twPt(at(t, 'pos')), hiza: { center: 'orta', right: 'sag', end: 'sag', decimal: 'ondalik' }[at(t, 'val')] || 'sol'
      }));
    }
    if (bul(pp, 'pageBreakBefore') && acik(bul(pp, 'pageBreakBefore'))) o.sayfaOnce = true;
    const st = at(bul(pp, 'pStyle'), 'val');
    if (st) o.stil = st;
    return o;
  }

  function numPrOku(pp) {
    const np = bul(pp, 'numPr');
    if (!np) return null;
    return { id: at(bul(np, 'numId'), 'val'), sev: at(bul(np, 'ilvl'), 'val') };
  }

  function rPrOku(rp, ctx) {
    const o = {};
    const f = bul(rp, 'rFonts');
    if (f) {
      const tm = at(f, 'asciiTheme') || at(f, 'hAnsiTheme');
      o.font = at(f, 'ascii') || at(f, 'hAnsi') || (tm ? (/major/.test(tm) ? ctx.tema.major : ctx.tema.minor) : null) || undefined;
    }
    const sz = at(bul(rp, 'sz'), 'val');
    if (sz) o.boyut = parseFloat(sz) / 2;
    if (bul(rp, 'b')) o.kalin = acik(bul(rp, 'b'));
    if (bul(rp, 'i')) o.italik = acik(bul(rp, 'i'));
    const u = bul(rp, 'u');
    if (u) o.alti = acik(u);
    const c = at(bul(rp, 'color'), 'val');
    if (c && c !== 'auto' && /^[0-9a-fA-F]{6}$/.test(c)) o.renk = '#' + c.toUpperCase();
    if (c === 'auto') o.renk = null;
    const hl = at(bul(rp, 'highlight'), 'val');
    const VURGU = { yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF', blue: '#0000FF', red: '#FF0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#C0C0C0', black: '#000000' };
    if (hl && VURGU[hl]) o.zemin = VURGU[hl];
    const shd = at(bul(rp, 'shd'), 'fill');
    if (shd && /^[0-9a-fA-F]{6}$/.test(shd) && shd.toUpperCase() !== 'FFFFFF' && !o.zemin) o.zemin = '#' + shd.toUpperCase();
    if (bul(rp, 'caps')) o.buyuk = acik(bul(rp, 'caps'));
    if (bul(rp, 'vanish')) o.gizli = acik(bul(rp, 'vanish'));
    const va = at(bul(rp, 'vertAlign'), 'val');
    if (va === 'superscript' || va === 'subscript') o.kucuk = va;
    const rs = at(bul(rp, 'rStyle'), 'val');
    if (rs) o.stil = rs;
    return o;
  }

  function tblKenarOku(tp) {
    const b = bul(tp, 'tblBorders');
    if (!b) return null;
    const k = {};
    for (const yon of ['top', 'left', 'bottom', 'right', 'start', 'end', 'insideH', 'insideV']) {
      const e = bul(b, yon);
      if (e) k[yon === 'start' ? 'left' : yon === 'end' ? 'right' : yon] = kenarDeger(e);
    }
    return k;
  }
  function kenarDeger(e) {
    const v = at(e, 'val');
    if (!v || v === 'nil' || v === 'none') return { var: false };
    const renk = at(e, 'color');
    return { var: true, renk: renk && /^[0-9a-fA-F]{6}$/.test(renk) ? '#' + renk.toUpperCase() : '#000000', kal: Math.max(0.25, (parseFloat(at(e, 'sz') || '4')) / 8) };
  }

  function stilZinciri(id, ctx, alan, d) {
    const s = ctx.stiller[id];
    if (!s || (d || 0) > 10) return {};
    return Object.assign({}, s.basedOn ? stilZinciri(s.basedOn, ctx, alan, (d || 0) + 1) : {}, s[alan] || {});
  }
  function stilNumPr(id, ctx, d) {
    const s = ctx.stiller[id];
    if (!s || (d || 0) > 10) return null;
    return s.numPr || (s.basedOn ? stilNumPr(s.basedOn, ctx, (d || 0) + 1) : null);
  }

  /* ---- Bloklar ---- */
  async function bloklarOku(kap, ctx, rels, taban, yer) {
    const out = [];
    for (const el of cocuklar(kap)) {
      const n = ad(el);
      if (n === 'p') out.push(...await paragrafOku(el, ctx, rels, taban, yer));
      else if (n === 'tbl') out.push(await tabloOku(el, ctx, rels, taban, yer));
      else if (n === 'sdt') { const ic = bul(el, 'sdtContent'); if (ic) out.push(...await bloklarOku(ic, ctx, rels, taban, yer)); }
      else if (n === 'customXml' || n === 'ins') out.push(...await bloklarOku(el, ctx, rels, taban, yer));
    }
    return out;
  }

  async function paragrafOku(el, ctx, rels, taban, yer) {
    const pp = bul(el, 'pPr');
    const dog = pp ? pPrOku(pp) : {};
    const stilId = dog.stil || ctx.varsayilanPStil;
    const sp = stilZinciri(stilId, ctx, 'p');
    const sr = stilZinciri(stilId, ctx, 'r');
    const pa = Object.assign({}, ctx.varsayilanP, sp);
    const p = M.yeniParagraf();
    const ek = []; // sayfa sonu sonrası ya da metin kutusu blokları

    // Liste
    const np = (pp && numPrOku(pp)) || stilNumPr(stilId, ctx);
    let listeGir = {};
    let listeFont = null;
    if (np && np.id && np.id !== '0' && ctx.numaralar[np.id]) {
      const num = ctx.numaralar[np.id];
      const sev = parseInt(np.sev || '0', 10) || 0;
      const sevler = ctx.soyutlar[num.soyut] || {};
      const lv = sevler[sev];
      if (lv) {
        const anahtar = num.soyut;
        const sc = ctx.sayaclar[anahtar] || (ctx.sayaclar[anahtar] = { son: np.id, d: [] });
        if (sc.son !== np.id && Object.keys(num.bas).length) sc.d = [];
        sc.son = np.id;
        sc.d.length = sev + 1;
        for (let i = 0; i < sev; i++) if (sc.d[i] === undefined) sc.d[i] = (sevler[i] ? sevler[i].baslangic : 1);
        const bas = num.bas[sev] !== undefined ? num.bas[sev] : lv.baslangic;
        sc.d[sev] = sc.d[sev] === undefined ? bas : sc.d[sev] + 1;
        listeGir = lv.p;
        listeFont = lv.font;
        if (lv.bicim !== 'none') {
          let etiket;
          if (lv.bicim === 'bullet') {
            const ch = lv.sablon || '•';
            etiket = /[-]/.test(ch) || /symbol|wingdings/i.test(lv.font || '') ? ({ '': '•', '': '▪', '': '◆', '': '➤', '': '✓', 'o': '◦', '': '◦' }[ch] || '•') : ch;
            listeFont = null;
          } else {
            etiket = lv.sablon.replace(/%(\d)/g, (_, i) => {
              const ix = parseInt(i, 10) - 1;
              const b = sevler[ix] ? sevler[ix].bicim : 'decimal';
              const v = sc.d[ix] !== undefined ? sc.d[ix] : 1;
              return M.sayiBicimle(v, { lowerLetter: 'kucukHarf', upperLetter: 'buyukHarf', lowerRoman: 'kucukRomen', upperRoman: 'buyukRomen' }[b] || 'sayi');
            });
          }
          p.liste = { etiket };
        }
      }
    }
    Object.assign(pa, listeGir, dog);
    p.hiza = pa.hiza || 'sol';
    p.solGir = pa.solGir || 0;
    p.sagGir = pa.sagGir || 0;
    p.ilkSatir = pa.ilkSatir || 0;
    p.once = pa.once || 0;
    p.sonra = pa.sonra || 0;
    p.satir = pa.satir || 1;
    p.sekmeler = (pa.sekmeler || []).filter(t => t.konum > 0).sort((a, b) => a.konum - b.konum);
    const tabanR = Object.assign({ font: 'Times New Roman', boyut: 10 }, ctx.varsayilanR, sr);
    p.varsayilanFont = tabanR.font; p.varsayilanBoyut = tabanR.boyut;
    if (pa.satirSabit) p.satir = Math.max(0.8, pa.satirSabit / ((tabanR.boyut || 12) * 1.15));

    const durum = { alan: null, alanAtla: false };
    const parcalar = [];
    let sayfaSonuSonra = false;
    const kosuOku = async (r) => {
      const rp = bul(r, 'rPr');
      const dr = rp ? rPrOku(rp, ctx) : {};
      const cs = dr.stil ? stilZinciri(dr.stil, ctx, 'r') : {};
      const b = Object.assign({}, tabanR, cs, tanimli(dr));
      if (b.gizli) return;
      const bic = { font: b.font || 'Times New Roman', boyut: b.boyut || 10, kalin: !!b.kalin, italik: !!b.italik, alti: !!b.alti, renk: b.renk || null, zemin: b.zemin || null };
      if (b.kucuk) bic.boyut = Math.round(bic.boyut * 0.65 * 2) / 2;
      for (const c of cocuklar(r)) {
        const n = ad(c);
        if (n === 'fldChar') {
          const t = at(c, 'fldCharType');
          if (t === 'begin') { durum.alan = ''; durum.alanAtla = false; }
          else if (t === 'separate') {
            const ins = (durum.alan || '').trim().split(/\s+/)[0].toUpperCase();
            if (ins === 'PAGE' || ins === 'NUMPAGES' || ins === 'SECTIONPAGES') { parcalar.push(Object.assign({ tur: 'alan', alan: ins === 'PAGE' ? 'SAYFA' : 'TOPLAM' }, bic)); durum.alanAtla = true; }
            durum.alan = null;
          } else if (t === 'end') { durum.alan = null; durum.alanAtla = false; }
          continue;
        }
        if (n === 'instrText') { if (durum.alan !== null) durum.alan += c.textContent; continue; }
        if (durum.alanAtla || durum.alan !== null) continue;
        if (n === 't') { let m = c.textContent; if (b.buyuk) m = m.toLocaleUpperCase('tr-TR'); if (m) parcalar.push(Object.assign({ tur: 'metin', metin: m }, bic)); }
        else if (n === 'tab' || n === 'ptab') parcalar.push(Object.assign({ tur: 'sekme' }, bic));
        else if (n === 'br') {
          const t = at(c, 'type');
          if (t === 'page') sayfaSonuSonra = true;
          else if (t === 'column') ctx.uyarilar.add('Sütun sonları satır sonu olarak işlendi; çok sütunlu sayfa düzeni desteklenmez.');
          else parcalar.push({ tur: 'satirSonu' });
        }
        else if (n === 'cr') parcalar.push({ tur: 'satirSonu' });
        else if (n === 'noBreakHyphen') parcalar.push(Object.assign({ tur: 'metin', metin: '-' }, bic));
        else if (n === 'sym') {
          const kod = parseInt(at(c, 'char') || '0', 16);
          const ch = { 0xF0B7: '•', 0xF0A7: '▪', 0xF0FC: '✓', 0xF0E0: '→' }[kod] || (kod >= 0xF020 && kod <= 0xF0FF ? String.fromCharCode(kod - 0xF000) : String.fromCharCode(kod));
          parcalar.push(Object.assign({ tur: 'metin', metin: ch }, bic));
        }
        else if (n === 'footnoteReference') {
          const id = at(c, 'id');
          if (ctx.dipnotlar[id]) {
            const no = ctx.dipnotSira.length + 1;
            ctx.dipnotSira.push([no, ctx.dipnotlar[id]]);
            parcalar.push(Object.assign({ tur: 'metin', metin: '[' + no + ']' }, bic, { boyut: Math.round((bic.boyut || 10) * 0.75) }));
          }
        }
        else if (n === 'endnoteReference') ctx.uyarilar.add('Son notlar (endnote) aktarılmadı.');
        else if (n === 'drawing' || n === 'pict' || n === 'object') {
          const resim = await resimOku(c, ctx, rels, taban);
          if (resim) parcalar.push(resim);
          // Metin kutuları
          const kutular = c.getElementsByTagNameNS ? Array.from(c.getElementsByTagNameNS(W, 'txbxContent')) : [];
          for (const k of kutular) { ek.push(...await bloklarOku(k, ctx, rels, taban, yer)); ctx.uyarilar.add('Metin kutularının içeriği, bulunduğu yere normal paragraf olarak eklendi.'); }
          if (n === 'object' && !resim) ctx.uyarilar.add('Gömülü nesneler (OLE) aktarılmadı.');
        }
      }
    };
    const gez = async (kap) => {
      for (const c of cocuklar(kap)) {
        const n = ad(c);
        if (n === 'r') await kosuOku(c);
        else if (['hyperlink', 'smartTag', 'ins', 'customXml', 'fldSimple', 'moveTo', 'bdo', 'dir'].includes(n)) {
          if (n === 'fldSimple') {
            const ins = (at(c, 'instr') || '').trim().split(/\s+/)[0].toUpperCase();
            if (ins === 'PAGE' || ins === 'NUMPAGES') { parcalar.push({ tur: 'alan', alan: ins === 'PAGE' ? 'SAYFA' : 'TOPLAM', font: tabanR.font, boyut: tabanR.boyut }); continue; }
          }
          await gez(c);
        }
        else if (n === 'sdt') { const ic = bul(c, 'sdtContent'); if (ic) await gez(ic); }
        else if (n === 'oMath' || n === 'oMathPara') ctx.uyarilar.add('Denklemler (Office Math) aktarılmadı.');
      }
    };
    await gez(el);
    // Sayfa sonundan önceki ve sonraki kısımları ayır
    p.parcalar = parcalar;
    const sonuc = [];
    if (pa.sayfaOnce) sonuc.push({ tur: 'sayfaSonu' });
    if (yer !== 'ust' && yer !== 'alt') p.parcalar = p.parcalar.map(x => x.tur === 'alan' ? Object.assign({}, x, { tur: 'metin', metin: x.alan === 'SAYFA' ? '1' : '1' }) : x);
    sonuc.push(p);
    if (sayfaSonuSonra) sonuc.push({ tur: 'sayfaSonu' });
    sonuc.push(...ek);
    return sonuc;
  }

  async function resimOku(el, ctx, rels, taban) {
    const blip = el.getElementsByTagName('a:blip')[0];
    const imgData = el.getElementsByTagName('v:imagedata')[0];
    const rid = blip ? (blip.getAttribute('r:embed') || blip.getAttribute('r:link')) : imgData ? imgData.getAttribute('r:id') : null;
    if (!rid) return null;
    const hedef = rels[rid];
    if (!hedef) return null;
    const yol = hedef.startsWith('/') ? hedef.slice(1) : (taban + hedef).replace(/[^/]+\/\.\.\//g, '');
    const f = ctx.zip.file(yol);
    if (!f) return null;
    const uz = (yol.split('.').pop() || '').toLowerCase();
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }[uz];
    if (!mime) { ctx.uyarilar.add('Bazı resimler (' + uz.toUpperCase() + ' biçimi) aktarılamadı; yalnızca PNG ve JPEG desteklenir.'); return null; }
    let gen = 100, yuk = 100;
    const ext = el.getElementsByTagName('wp:extent')[0];
    if (ext) { gen = parseInt(ext.getAttribute('cx'), 10) / 12700; yuk = parseInt(ext.getAttribute('cy'), 10) / 12700; }
    else {
      const shape = el.getElementsByTagName('v:shape')[0];
      const st = shape ? shape.getAttribute('style') || '' : '';
      const w = /width:([\d.]+)pt/.exec(st), h = /height:([\d.]+)pt/.exec(st);
      if (w) gen = parseFloat(w[1]); if (h) yuk = parseFloat(h[1]);
    }
    if (el.getElementsByTagName('wp:anchor')[0]) ctx.uyarilar.add('Metnin önüne/arkasına yerleştirilmiş (yüzen) resimler satır içine alındı.');
    return { tur: 'resim', veri: await f.async('base64'), mime, gen, yuk };
  }

  async function tabloOku(el, ctx, rels, taban, yer) {
    const tp = bul(el, 'tblPr');
    const stilId = tp ? at(bul(tp, 'tblStyle'), 'val') : null;
    let kenar = null;
    if (stilId) { let s = stilId, d = 0; while (s && ctx.stiller[s] && d++ < 10) { if (ctx.stiller[s].tbl) { kenar = ctx.stiller[s].tbl; break; } s = ctx.stiller[s].basedOn; } }
    const dk = tp ? tblKenarOku(tp) : null;
    if (dk) kenar = Object.assign({}, kenar || {}, dk);
    kenar = kenar || {};
    const grid = bul(el, 'tblGrid');
    const sutunlar = grid ? hepsi(grid, 'gridCol').map(g => twPt(at(g, 'w')) || 50) : [];
    const t = { tur: 'tablo', sutunlar, satirlar: [] };
    const izgara = []; // izgara[ri][ci] = hücre
    const satirlar = hepsi(el, 'tr');
    for (let ri = 0; ri < satirlar.length; ri++) {
      const tr = satirlar[ri];
      const trPr = bul(tr, 'trPr');
      const satir = { yuk: trPr && bul(trPr, 'trHeight') ? twPt(at(bul(trPr, 'trHeight'), 'val')) || 0 : 0, hucreler: [] };
      izgara[ri] = [];
      let ci = 0;
      const gb = trPr ? bul(trPr, 'gridBefore') : null;
      if (gb) ci += parseInt(at(gb, 'val') || '0', 10);
      const hucreler = [];
      const topla = (kap) => { for (const c of cocuklar(kap)) { if (ad(c) === 'tc') hucreler.push(c); else if (ad(c) === 'sdt') { const ic = bul(c, 'sdtContent'); if (ic) topla(ic); } } };
      topla(tr);
      for (const tc of hucreler) {
        const tcPr = bul(tc, 'tcPr');
        const yay = tcPr && bul(tcPr, 'gridSpan') ? parseInt(at(bul(tcPr, 'gridSpan'), 'val'), 10) || 1 : 1;
        const vm = tcPr ? bul(tcPr, 'vMerge') : null;
        const vmDevam = vm && at(vm, 'val') !== 'restart';
        const shd = tcPr ? at(bul(tcPr, 'shd'), 'fill') : null;
        const va = tcPr ? at(bul(tcPr, 'vAlign'), 'val') : null;
        const tb = tcPr ? bul(tcPr, 'tcBorders') : null;
        const kenarAl = (yon, ic) => {
          const e = tb ? bul(tb, yon) || (yon === 'left' ? bul(tb, 'start') : yon === 'right' ? bul(tb, 'end') : null) : null;
          if (e) return kenarDeger(e);
          return (ic ? kenar[ic] : kenar[yon]) || { var: false };
        };
        const sonSutun = ci + yay >= (sutunlar.length || ci + yay);
        const k = {
          u: kenarAl('top', ri > 0 ? 'insideH' : null), a: kenarAl('bottom', ri < satirlar.length - 1 ? 'insideH' : null),
          l: kenarAl('left', ci > 0 ? 'insideV' : null), s: kenarAl('right', !sonSutun ? 'insideV' : null)
        };
        const ilkVar = [k.u, k.a, k.l, k.s].find(x => x.var);
        const hucre = {
          yay, dikeyYay: 1, dikeyHiza: va === 'center' ? 'orta' : va === 'bottom' ? 'alt' : 'ust',
          dolgu: shd && /^[0-9a-fA-F]{6}$/.test(shd) && shd.toUpperCase() !== 'FFFFFF' ? '#' + shd.toUpperCase() : null,
          kenar: { u: k.u.var, a: k.a.var, l: k.l.var, s: k.s.var },
          kenarRenk: ilkVar ? ilkVar.renk : '#000000', kenarKal: ilkVar ? ilkVar.kal : 0.5,
          bloklar: vmDevam ? [] : await bloklarOku(tc, ctx, rels, taban, yer)
        };
        if (vmDevam) {
          hucre.birlesik = true;
          // Yukarıdaki başlangıç hücresini bul ve dikey yayını artır
          for (let r = ri - 1; r >= 0; r--) {
            const ust = izgara[r] && izgara[r][ci];
            if (ust && !ust.birlesik) { ust.dikeyYay = (ri - r) + 1; break; }
          }
        }
        for (let j = 0; j < yay; j++) izgara[ri][ci + j] = hucre;
        satir.hucreler.push(hucre);
        ci += yay;
      }
      t.satirlar.push(satir);
    }
    const enFazla = Math.max(1, ...t.satirlar.map(s => s.hucreler.reduce((x, h) => x + h.yay, 0)));
    while (t.sutunlar.length < enFazla) t.sutunlar.push(t.sutunlar.length ? t.sutunlar[t.sutunlar.length - 1] : 100);
    return t;
  }

  const DocxOku = { oku };
  if (typeof module !== 'undefined' && module.exports) module.exports = DocxOku;
  kok.DocxOku = DocxOku;
})(typeof window !== 'undefined' ? window : globalThis);
