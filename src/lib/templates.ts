// Starter files for a new wiki, in the exact format `wiki update` (plasma-wiki 1.9) produces,
// so a fresh clone passes `wiki lint` without changes.

function yamlString(s: string): string {
  // plasma-wiki quotes a desc with single quotes when YAML needs it
  if (/: |^[\s'"&*!|>%@`#{}\[\],?-]|#|\s$/.test(s)) return `'${s.replace(/'/g, "''")}'`;
  return s;
}

function stamp(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function ensurePeriod(s: string): string {
  const t = s.trim().replace(/\s+/g, ' ');
  if (!t) return 'Ortak wiki.';
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

export function newWikiFiles(slug: string, description: string, person: string, people: string[]): Record<string, string> {
  const now = stamp(new Date());
  const today = now.slice(0, 10);
  const desc = ensurePeriod(description);
  const gunlukDesc = 'Ortak günlük; tarihli kararlar, sonuçlar ve sorular sondan eklenir.';
  const gorevDesc = 'Kim ne üzerinde çalışıyor; herkes kendi satırını güncel tutar.';
  const bilgiDesc = 'Kalıcı bilgi sayfaları; konu başına bir sayfa, her zaman bugünkü durumu anlatır.';
  const eklerDesc = 'Resimler ve diğer ekler; sayfaların içine gömülerek kullanılır.';

  const index = `---
name: ${slug}
desc: ${yamlString(desc)}
tags: []
sources: []
created: ${now}
updated: ${now}
---

# ${slug}

[[bilgi/_index|bilgi/]]: ${bilgiDesc}

[[ekler/_index|ekler/]]: ${eklerDesc}

[[gorevler|gorevler]]: ${gorevDesc}

[[gunluk|gunluk]]: ${gunlukDesc}

***

${desc}

Bu wiki ${people.join(', ')} ve ajanlarının ortak hafızası. Herkesin ajanı okur ve yazar; kim neyi
değiştirdi git geçmişinde ve web arayüzünde görünür.

- [[gunluk]]: tarihli kararlar, sonuçlar ve açık sorular. Yalnız sondan eklenir, her girdide yazanın adı olur.
- [[gorevler]]: kim ne üzerinde çalışıyor. Herkes kendi satırını günceller.
- [[bilgi/_index|bilgi/]]: kalıcı bilgi. Konu başına bir sayfa; yeni bilgi gelince sayfa düzeltilir.
- [[ekler/_index|ekler/]]: resimler ve ekler. Sayfaya \`![[ekler/grafik.png]]\` ile gömülür; web arayüzünde düzenlerken
  yapıştırmak ya da sürüklemek yeter.
`;

  const gunluk = `---
name: gunluk
title: Günlük
desc: ${yamlString(gunlukDesc)}
created: ${now}
updated: ${now}
---

Girdi türleri: **Karar**, **Sonuç**, **Soru**, **Not**. Biçim: \`- **Tür** · (isim) metin\`. En yeni tarih en altta.

## ${today}

- **Not** · (${person}) Wiki açıldı.
`;

  const gorevler = `---
name: gorevler
title: Görevler
desc: ${yamlString(gorevDesc)}
created: ${now}
updated: ${now}
---

| Kişi | Şu an üzerinde çalıştığı | Güncelleme |
|---|---|---|
${people.map((p) => `| ${p} | — | ${today} |`).join('\n')}
`;

  const bilgi = `---
name: bilgi
desc: ${yamlString(bilgiDesc)}
tags: []
sources: []
created: ${now}
updated: ${now}
---

# bilgi

[[_index|..]]

***

Konu başına bir sayfa. Sayfa her zaman bugünkü durumu anlatır: yeni bilgi gelince eski cümle düzeltilir ya da
silinir, altına "güncelleme" diye eklenmez. Ne zaman neye karar verildiği [[gunluk]]'te durur.
`;

  const ekler = `---
name: ekler
desc: ${yamlString(eklerDesc)}
tags: []
sources: []
created: ${now}
updated: ${now}
---

# ekler

[[_index|..]]

***

Resimler buraya. Dosya adları küçük harf ve tireli olsun (\`ekler/dogruluk-grafigi.png\`); büyük fotoğrafları
koymadan önce küçült (birkaç MB altı).
`;

  return {
    '.gitattributes': '# Wiki index merge driver\n**/_index.md merge=wiki\n\n# Wiki page merge driver\n*.md merge=wiki\n',
    '.gitignore': '.obsidian/\n.DS_Store\n',
    '.wiki/settings.json': `${JSON.stringify(
      {
        naming: {
          validate: [],
          allow: '',
          deny: '',
          pattern: null,
          min_length: null,
          max_length: null,
          leading_digits: true,
          reserved: [],
        },
      },
      null,
      2,
    )}\n`,
    '.wiki/cache/.gitignore': '*\n',
    '_index.md': index,
    'gunluk.md': gunluk,
    'gorevler.md': gorevler,
    'bilgi/_index.md': bilgi,
    'ekler/_index.md': ekler,
  };
}
