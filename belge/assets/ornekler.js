/* "Örnekle deneyin" düğmeleri için uydurma içerikli örnek belge. Gerçek bir dosyaya ya da kişiye ait değildir. */
(function (kok) {
  'use strict';
  const M = kok.BelgeModel;

  function p(ozellik, parcalar) {
    const x = Object.assign(M.yeniParagraf(), ozellik);
    x.parcalar = parcalar.map(y => typeof y === 'string' ? { tur: 'metin', metin: y, font: 'Times New Roman', boyut: 12 } : Object.assign({ tur: 'metin', font: 'Times New Roman', boyut: 12 }, y));
    return x;
  }
  const S = { tur: 'sekme' };
  const satir = (etiket, deger) => p({ asili: 100, sekmeler: [{ konum: 100, hiza: 'sol' }], sonra: 4 }, [{ metin: etiket, kalin: true }, S, ': ' + deger]);

  function ornekBelge() {
    const b = M.yeniBelge();
    b.sayfa.sol = 70.9; b.sayfa.sag = 56.7; b.sayfa.ust = 56.7; b.sayfa.alt = 56.7;
    b.govde = [
      p({ hiza: 'orta', sonra: 18 }, [{ metin: 'ÖRNEK ASLİYE HUKUK MAHKEMESİ HÂKİMLİĞİNE', kalin: true }]),
      p({ sonra: 12 }, [{ metin: 'ESAS NO', kalin: true }, S, ': 2026/000 (örnek)']),
      satir('DAVACI', 'Örnek Kişi, Örnek Mah. Deneme Sok. No: 1, Muratpaşa/ANTALYA'),
      satir('VEKİLİ', 'Av. Örnek Avukat, Örnek Mah. No: 2, Muratpaşa/ANTALYA'),
      satir('DAVALI', 'Örnek Şirketi Ltd. Şti., Örnek Cad. No: 3, Konyaaltı/ANTALYA'),
      satir('KONU', 'Kira alacağının tahsili istemidir. Bu satır, uzun bir değerin alt satıra kaydığında iki nokta üst üste işaretinin hizasından devam ettiğini göstermek için uzun tutuldu.'),
      p({ once: 12, sonra: 6 }, [{ metin: 'AÇIKLAMALAR', kalin: true, alti: true }]),
      p({ hiza: 'iki', ilkSatir: 35.4, sonra: 6, satir: 1.5, liste: { etiket: '1.' } }, ['Taraflar arasında 01.01.2025 başlangıç tarihli, bir yıl süreli kira sözleşmesi bulunmaktadır. Aylık kira bedeli sözleşmenin 4. maddesinde gösterilmiştir.']),
      p({ hiza: 'iki', ilkSatir: 35.4, sonra: 6, satir: 1.5, liste: { etiket: '2.' } }, ['Davalı, ', { metin: 'Mart ve Nisan 2026', italik: true }, ' aylarına ait kira bedellerini ödememiştir. Ödenmeyen tutarlar aşağıdaki tabloda gösterilmiştir.']),
      { tur: 'tablo', sutunlar: [160, 160, 148], satirlar: [
        { yuk: 0, hucreler: ['Dönem', 'Vade', 'Tutar'].map(m => ({ yay: 1, dikeyYay: 1, dikeyHiza: 'ust', dolgu: '#E8EDEA', kenar: { u: true, s: true, a: true, l: true }, kenarRenk: '#000000', kenarKal: 0.5, bloklar: [p({}, [{ metin: m, kalin: true }])] })) },
        { yuk: 0, hucreler: ['Mart 2026', '05.03.2026', '25.000,00 TL'].map(m => ({ yay: 1, dikeyYay: 1, dikeyHiza: 'ust', dolgu: null, kenar: { u: true, s: true, a: true, l: true }, kenarRenk: '#000000', kenarKal: 0.5, bloklar: [p({}, [m])] })) },
        { yuk: 0, hucreler: ['Nisan 2026', '05.04.2026', '25.000,00 TL'].map(m => ({ yay: 1, dikeyYay: 1, dikeyHiza: 'ust', dolgu: null, kenar: { u: true, s: true, a: true, l: true }, kenarRenk: '#000000', kenarKal: 0.5, bloklar: [p({}, [m])] })) },
        { yuk: 0, hucreler: [
          { yay: 2, dikeyYay: 1, dikeyHiza: 'ust', dolgu: null, kenar: { u: true, s: true, a: true, l: true }, kenarRenk: '#000000', kenarKal: 0.5, bloklar: [p({ hiza: 'sag' }, [{ metin: 'Toplam', kalin: true }])] },
          { yay: 1, dikeyYay: 1, dikeyHiza: 'ust', dolgu: null, kenar: { u: true, s: true, a: true, l: true }, kenarRenk: '#000000', kenarKal: 0.5, bloklar: [p({}, [{ metin: '50.000,00 TL', kalin: true }])] }
        ] }
      ] },
      p({ once: 12, sonra: 6 }, [{ metin: 'HUKUKİ NEDENLER', kalin: true, alti: true }, ' : TBK m.299 vd., HMK ve ilgili mevzuat.']),
      p({ once: 6, sonra: 6 }, [{ metin: 'SONUÇ VE İSTEM', kalin: true, alti: true }, ' : Yukarıda açıklanan nedenlerle davanın kabulüne karar verilmesini saygıyla arz ve talep ederim.']),
      p({ hiza: 'sag', once: 24 }, ['Davacı Vekili']),
      p({ hiza: 'sag' }, [{ metin: 'Av. Örnek Avukat', kalin: true }]),
      p({ once: 24 }, [{ metin: 'Bu belge yalnızca aracı denemek için hazırlanmış uydurma bir örnektir.', italik: true, boyut: 10, renk: '#8A1F11' }])
    ];
    b.altBilgi = [p({ hiza: 'orta' }, [{ tur: 'alan', alan: 'SAYFA', font: 'Times New Roman', boyut: 10 }, { metin: ' / ', boyut: 10 }, { tur: 'alan', alan: 'TOPLAM', font: 'Times New Roman', boyut: 10 }])];
    return b;
  }

  async function ornekUdf() { return UDF.yazZip(ornekBelge(), kok.JSZip); }
  async function ornekDocx() { return DocxYaz.yaz(ornekBelge(), kok.JSZip); }

  async function ornekPdf(PDFLib) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const d = await PDFDocument.create();
    const f = await d.embedFont(StandardFonts.HelveticaBold);
    const n = await d.embedFont(StandardFonts.Helvetica);
    const renk = [rgb(0.06, 0.32, 0.2), rgb(0.56, 0.44, 0.19), rgb(0.12, 0.35, 0.48), rgb(0.5, 0.2, 0.15)];
    const baslik = ['Dilekce', 'Ek 1: Sozlesme', 'Ek 2: Ihtarname', 'Ek 3: Makbuz'];
    for (let i = 0; i < 4; i++) {
      const s = d.addPage([595.28, 841.89]);
      s.drawRectangle({ x: 0, y: 760, width: 595.28, height: 82, color: renk[i] });
      s.drawText(baslik[i], { x: 50, y: 790, size: 26, font: f, color: rgb(1, 1, 1) });
      s.drawText(String(i + 1), { x: 240, y: 380, size: 180, font: f, color: renk[i], opacity: 0.85 });
      s.drawText('Ornek sayfa (uydurma icerik)', { x: 50, y: 60, size: 11, font: n, color: rgb(0.35, 0.4, 0.38) });
    }
    return d.save();
  }

  kok.Ornekler = { ornekBelge, ornekUdf, ornekDocx, ornekPdf };
})(window);
