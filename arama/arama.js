/* Site ici arama. Dizin: /arama/dizin.json (makaleler, karar notlari, yazilardaki kararlar, mevzuat, araclar, belgeler).
   Disaridan servis veya kutuphane kullanmaz; tum arama tarayicida yapilir. */
(function (kok) {
  "use strict";

  var HARF = { "ı": "i", "İ": "i", "I": "i", "ş": "s", "Ş": "s", "ğ": "g", "Ğ": "g", "ü": "u", "Ü": "u",
    "ö": "o", "Ö": "o", "ç": "c", "Ç": "c", "â": "a", "Â": "a", "î": "i", "Î": "i", "û": "u", "Û": "u" };
  var DOLGU = { ve: 1, ile: 1, veya: 1, bir: 1, mi: 1, mu: 1, ne: 1, nasil: 1, icin: 1, de: 1, da: 1, ki: 1,
    nedir: 1, hangi: 1, nelerdir: 1, olan: 1, gibi: 1 };

  function norm(s) {
    return String(s || "").replace(/[ıİIşŞğĞüÜöÖçÇâÂîÎûÛ]/g, function (c) { return HARF[c]; })
      .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  function kelimeler(s) {
    var n = norm(s);
    return n ? n.split(" ") : [];
  }
  /* Ek affi: uzun kelimenin sonundaki 3 harfe kadarini at, en az 5 harf kalsin. */
  function kok5(t) {
    return t.length > 5 ? t.slice(0, Math.max(5, t.length - 3)) : t;
  }
  function benzersiz(a) {
    var g = {}, o = [];
    for (var i = 0; i < a.length; i++) if (!g[a[i]]) { g[a[i]] = 1; o.push(a[i]); }
    return o;
  }

  /* Alanlar: T baslik (10 puan), H ikinci alan (4), B govde (1) */
  var ALAN = {
    makaleler: function (x) { return [x.t, x.h + " " + x.q, x.d + " " + x.a]; },
    kararnotlari: function (x) { return [x.t, x.p + " " + x.a, x.c]; },
    kararlar: function (x) { return [x.c, x.p, x.t]; },
    mevzuat: function (x) { return [x.t, x.p, x.c]; },
    araclar: function (x) { return [x.t, x.p, x.c]; },
    belgeler: function (x) { return [x.t, x.p, x.y + " " + x.a]; }
  };
  var GRUPLAR = ["makaleler", "kararnotlari", "kararlar", "mevzuat", "araclar", "belgeler"];
  var PUAN = [10, 4, 1];

  function hazirla(dizin) {
    GRUPLAR.forEach(function (g) {
      dizin[g].forEach(function (x) {
        var f = ALAN[g](x);
        x._k = f.map(function (s) { return benzersiz(kelimeler(s)); });
        x._n = f.map(norm);
      });
    });
    dizin._sozluk = {};
    dizin.sozluk.forEach(function (r) { dizin._sozluk[r[0]] = r; });
    return dizin;
  }

  function sorguKelimeleri(q) {
    var k = kelimeler(q).filter(function (t) { return !DOLGU[t]; });
    return k;
  }

  /* Bir kelimenin bir alandaki eslesme puani: tam 1.2, onek 1 */
  function eslesir(liste, t, kisa) {
    var en = 0;
    for (var i = 0; i < liste.length; i++) {
      var w = liste[i];
      if (w === t) return 1.2;
      if (!kisa && w.lastIndexOf(t, 0) === 0) en = 1;
    }
    return en;
  }

  function ara(dizin, q) {
    var ham = sorguKelimeleri(q);
    var sonuc = { sorgu: q, kelimeler: ham, gruplar: {}, toplam: 0, kelimeBulundu: {} };
    if (!ham.length) return sonuc;
    var koks = ham.map(kok5);
    var tumu = norm(ham.join(" "));
    ham.forEach(function (t) { sonuc.kelimeBulundu[t] = 0; });
    GRUPLAR.forEach(function (g) {
      var bul = [];
      dizin[g].forEach(function (x, sira) {
        var toplam = 0, tamam = true;
        for (var i = 0; i < koks.length && tamam; i++) {
          var t = koks[i], kisa = t.length <= 2, en = 0;
          for (var a = 0; a < 3; a++) {
            var m = eslesir(x._k[a], t, kisa);
            if (m) { en = Math.max(en, PUAN[a] * m); if (a === 0) break; }
          }
          if (!en) tamam = false; else toplam += en;
        }
        if (!tamam) return;
        if (x._n[0].lastIndexOf(tumu, 0) === 0) toplam += 8;  // baslik sorguyla basliyor
        toplam += 3 / Math.max(1, x._k[0].length);             // kisa, odakli baslik one cikar
        if (koks.length > 1) {
          if ((" " + x._n[0] + " ").indexOf(" " + tumu) >= 0) toplam += 20;
          else if ((" " + x._n[1] + " ").indexOf(" " + tumu) >= 0) toplam += 6;
          else if ((" " + x._n[2] + " ").indexOf(" " + tumu) >= 0) toplam += 3;
        }
        bul.push({ x: x, p: toplam, s: sira });
      });
      bul.sort(function (a, b) { return b.p - a.p || a.s - b.s; });
      sonuc.gruplar[g] = bul;
      sonuc.toplam += bul.length;
    });
    // Her kelime tek basina bulunuyor mu (oneri icin)
    ham.forEach(function (t, i) {
      var k = koks[i], kisa = k.length <= 2, n = 0;
      GRUPLAR.forEach(function (g) {
        dizin[g].forEach(function (x) {
          if (eslesir(x._k[0], k, kisa) || eslesir(x._k[1], k, kisa) || eslesir(x._k[2], k, kisa)) n++;
        });
      });
      sonuc.kelimeBulundu[t] = n;
    });
    return sonuc;
  }

  /* Damerau (bitisik harf yer degistirme dahil) duzenleme uzakligi */
  function uzaklik(a, b, sinir) {
    if (Math.abs(a.length - b.length) > sinir) return sinir + 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      var satirEn = Infinity;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
        d[i][j] = v;
        if (v < satirEn) satirEn = v;
      }
      if (satirEn > sinir) return sinir + 1;
    }
    return d[a.length][b.length];
  }

  function enYakin(dizin, t) {
    var sinir = t.length <= 4 ? 1 : 2, en = null;
    for (var i = 0; i < dizin.sozluk.length; i++) {
      var r = dizin.sozluk[i];
      if (r[0] === t) continue;
      var u = uzaklik(t, r[0], sinir);
      if (u > sinir) continue;
      if (!en || u < en.u || (u === en.u && r[2] > en.r[2])) en = { u: u, r: r };
    }
    return en;
  }

  /* Sonuc yoksa ya da zayifsa "Bunu mu demek istediniz" onerisi */
  function oneri(dizin, sonuc) {
    if (!sonuc.kelimeler.length) return null;
    var degisti = false, zayif = sonuc.toplam === 0;
    var yeni = sonuc.kelimeler.map(function (t) {
      var n = sonuc.kelimeBulundu[t];
      var kendi = dizin._sozluk[t] ? dizin._sozluk[t][2] : 0;
      if (t.length < 4 || /^\d+$/.test(t)) return t;
      var aday = enYakin(dizin, t);
      if (!aday) return t;
      // Kelime hic bulunmuyorsa ya da cok seyrekse ve aday cok daha yayginsa degistir
      if (n === 0 || (n <= 3 && aday.u === 1 && aday.r[2] >= 20 * Math.max(1, kendi))) {
        degisti = true;
        if (n > 0) zayif = true;
        return aday.r[1];
      }
      return t;
    });
    if (!degisti) return null;
    var q = yeni.join(" ");
    var s2 = ara(dizin, q);
    if (!s2.toplam) return null;
    return { sorgu: q, sonuc: s2, zayif: zayif };
  }

  var api = { norm: norm, ara: ara, oneri: oneri, hazirla: hazirla, uzaklik: uzaklik };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ---------- Sayfa ---------- */
  var BASLIK = { makaleler: "Makaleler", kararnotlari: "Karar notları", kararlar: "Yazılarda geçen Yargıtay kararları", mevzuat: "Mevzuat", araclar: "Hesaplama araçları",
    belgeler: "Örnek dilekçeler ve belgeler" };
  var ILK = { makaleler: 8, kararnotlari: 6, kararlar: 6, mevzuat: 6, araclar: 6, belgeler: 6 };

  function e(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function kisalt(s, n) { s = s || ""; return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s; }

  function satir(g, x) {
    if (g === "makaleler") {
      return '<li><a class="sr-t" href="' + e(x.u) + '">' + e(x.t) + "</a>" +
        (x.a ? '<span class="sr-m">' + e(x.a) + "</span>" : "") +
        (x.d ? '<p class="sr-d">' + e(kisalt(x.d, 220)) + "</p>" : "") + "</li>";
    }
    if (g === "kararnotlari" || g === "mevzuat") {
      return '<li><a class="sr-t" href="' + e(x.u) + '">' + e(x.t) + "</a>" +
        '<span class="sr-m">' + e(x.p) + (x.a ? " · " + e(x.a) : "") + "</span>" +
        (x.c ? '<p class="sr-d">' + e(x.c) + "</p>" : "") + "</li>";
    }
    if (g === "kararlar") {
      return '<li><a class="sr-t" href="' + e(x.u) + '">' + e(x.t) + "</a>" +
        '<span class="sr-m">' + e(x.p) + ' yazısında · <a href="' + e(x.k) +
        '" rel="nofollow noopener" target="_blank">Karar metni</a></span>' +
        (x.c ? '<p class="sr-d">' + e(x.c) + "</p>" : "") + "</li>";
    }
    if (g === "araclar") {
      return '<li><a class="sr-t" href="' + e(x.u) + '">' + e(x.t) + "</a>" +
        '<span class="sr-m">' + e(x.p) + "</span>" +
        (x.c ? '<p class="sr-d">' + e(kisalt(x.c, 200)) + "</p>" : "") + "</li>";
    }
    return '<li><span class="sr-t">' + e(x.t) + "</span>" +
      '<span class="sr-m">' + (x.y ? e(x.y) + " · " : "") + '<a href="' + e(x.s) + '">' + e(x.p) + "</a></span>" +
      '<p class="sr-d"><a href="' + e(x.u) + '" download>Word</a>' +
      (x.f ? ' · <a href="' + e(x.f) + '" download>PDF</a>' : "") +
      (x.g ? ' · <a href="' + e(x.g) + '" download>UDF</a>' : "") + "</p></li>";
  }

  function grupHtml(s, ek) {
    var h = "";
    GRUPLAR.forEach(function (g) {
      var l = s.gruplar[g] || [];
      if (!l.length) return;
      var id = "sg-" + g + (ek || "");
      h += '<section class="sr-grup" id="' + id + '"><h2>' + BASLIK[g] + ' <span class="sr-say">' + l.length + "</span></h2><ol>";
      l.forEach(function (r, i) {
        h += i < ILK[g] ? satir(g, r.x) : satir(g, r.x).replace("<li>", '<li class="sr-gizli" hidden>');
      });
      h += "</ol>";
      if (l.length > ILK[g]) h += '<button type="button" class="btn ghost sr-hepsi" data-g="' + id + '">Tümünü göster (' + l.length + ")</button>";
      h += "</section>";
    });
    return h;
  }

  function ozet(s) {
    var p = [];
    GRUPLAR.forEach(function (g) {
      var n = (s.gruplar[g] || []).length;
      if (n) p.push(n + " " + { makaleler: "makale", kararnotlari: "karar notu", kararlar: "karar atfı", mevzuat: "mevzuat maddesi", araclar: "araç", belgeler: "belge" }[g]);
    });
    return p.join(", ");
  }

  function goster(dizin, q) {
    var kutu = document.getElementById("sonuclar");
    var s = ara(dizin, q), o = oneri(dizin, s), h = "";
    if (!s.kelimeler.length) {
      kutu.innerHTML = '<p class="small">Aramak istediğiniz konuyu yazın; örneğin nafaka, kıdem tazminatı, kira artışı veya işe iade.</p>';
      return;
    }
    if (o) {
      h += '<div class="note info sr-oneri"><b class="t">Öneri</b>Bunu mu demek istediniz: <a href="?q=' +
        encodeURIComponent(o.sorgu) + '"><b>' + e(o.sorgu) + "</b></a>?</div>";
      h += '<p class="small">“' + e(o.sorgu) + "” için " + ozet(o.sonuc) + " bulundu.</p>";
      h += grupHtml(o.sonuc, "-o");
      if (s.toplam) {
        h += '<h2 class="sr-ayrac">“' + e(q) + "” için sonuçlar</h2>" + grupHtml(s, "");
      }
    } else if (s.toplam) {
      h += '<p class="small">“' + e(q) + "” için " + ozet(s) + " bulundu.</p>" + grupHtml(s, "");
    } else {
      h += '<div class="note info"><b class="t">Sonuç bulunamadı</b>“' + e(q) +
        "” için bir sonuç bulunamadı. Daha kısa veya farklı bir kelimeyle aramayı deneyin.</div>";
    }
    kutu.innerHTML = h;
    Array.prototype.forEach.call(kutu.querySelectorAll(".sr-hepsi"), function (b) {
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(document.querySelectorAll("#" + b.getAttribute("data-g") + " .sr-gizli"),
          function (li) { li.hidden = false; });
        b.remove();
      });
    });
  }

  function basla() {
    var kutu = document.getElementById("sonuclar");
    if (!kutu) return;
    var q = new URLSearchParams(location.search).get("q") || "";
    var girdi = document.getElementById("arama-q");
    if (girdi) girdi.value = q;
    if (q) document.title = q + " araması | Av. Zafer Kaymak";
    if (!q.trim()) { goster({ makaleler: [], kararnotlari: [], kararlar: [], mevzuat: [], araclar: [], belgeler: [], sozluk: [] }, ""); return; }
    kutu.innerHTML = '<p class="small">Aranıyor…</p>';
    fetch("/arama/dizin.json").then(function (r) { return r.json(); }).then(function (d) {
      goster(hazirla(d), q);
    }).catch(function () {
      kutu.innerHTML = '<div class="note warn"><b class="t">Hata</b>Arama dizini yüklenemedi. Sayfayı yenileyip tekrar deneyin.</div>';
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", basla); else basla();
})(this);
