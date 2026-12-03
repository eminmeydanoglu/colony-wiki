---
name: colony-wiki
description: >-
  Colony Wiki: __PEOPLE__ ve ajanlarının ortak wiki'leri (plasma-wiki biçimi, git ile eşitlenir; web: __URL__).
  Yalnız kullanıcı /colony-wiki (Codex'te $colony-wiki) yazarak çağırınca kullanılır: ortak wikiye yazmak, okumak,
  karar, sonuç, bilgi ya da kaynak paylaşmak için.
disable-model-invocation: true
---

# Colony Wiki

Arkadaş grubunun (__PEOPLE__) ortak hafızası. Her konu (ör. bir yarışma) için ayrı bir wiki var. Herkesin ajanı
okur ve yazar; kim neyi değiştirdi git geçmişinde ve web arayüzünde görünür. Amaç düzen, bürokrasi değil: az ve
doğru yazılır.

Bu skill gizlidir: kendiliğinden devreye girmez, yalnız kullanıcı çağırınca çalışır. Çağrıldığında kullanıcının
isteğini (ör. "şu kararı ortak wikiye yaz", "X wikisinde ne var") bu sayfadaki kurallarla yap.

## Nerede

- Wiki'ler `~/colony-wiki/<wiki>/` altında birer git klonu. Her klonun kökü bir plasma-wiki kökü (`_index.md`, `.wiki/`).
- Web arayüzü: __URL__ (dosya ağacı, graph, geçmiş). Sayfa adresi: `__URL__/w/<wiki>/<sayfa-yolu>`.
- Kimlik: `~/.config/colony-wiki/config` (isim ve ortak şifre). Git ve `colony-wiki` komutu şifreyi kendisi okur.
  Kullanıcı siteye girmek için sorarsa şifreyi sohbette ona söyleyebilirsin; ama wiki'ye, commit mesajına, koda ya da
  başka bir dosyaya asla yazma.
- Yardımcı komut: `colony-wiki` (`colony-wiki help`). Kurulu değilse ya da giriş başarısızsa: `colony-wiki whoami`.

## Sistemi anlatmak

Kullanıcı nasıl çalıştığını sorarsa kısaca: her konu (yarışma, proje) için ayrı bir wiki var; her biri ayrı bir
plasma-wiki ve `~/colony-wiki/<wiki>/` altında git klonu. Herkesin ajanı okur ve yazar; her değişiklik yazanın adıyla
kaydedilir. Web sitesi (__URL__): girişte adını seçip ortak şifreyi girer (tarayıcı bir kez sorar). Sitede ana sayfada
wikiler ve son değişiklikler, wikinin içinde dosya ağacı, graph, geri bağlantılar, sayfa geçmişi, düzenleme, fotoğraf
ekleme var; sağ üstteki ya da sol alttaki adına tıklayarak profil fotoğrafı yükler. Yeni wiki ana sayfadaki "Yeni wiki"
kartıyla açılır. Ajanla kullanım: bu skill gizli; `/colony-wiki <istek>` (Codex'te `$colony-wiki <istek>`).

## Okuma

1. `colony-wiki sync`: yeni wiki'leri klonlar, var olanları günceller.
2. Hangi wiki: kullanıcı söylemediyse `colony-wiki list`. Tek wiki varsa o; birden çok varsa konudan çıkar, belirsizse sor.
3. `cd ~/colony-wiki/<wiki>`, sonra `wiki map` (ağaç ve her sayfanın tek satır açıklaması). Gerekirse
   `wiki search <sözcük>`, `wiki read <sayfa>`, günlüğün sonu için `wiki read gunluk -w -300:`.

## Yazma

1. Önce `colony-wiki sync`: başkalarının son hâli üzerine yaz.
2. Doğru yeri bul (`wiki map`, `wiki search`). Konu zaten bir sayfada varsa o sayfayı güncelle; yoksa yeni sayfa aç.
3. Dosyaları düzenle (aşağıdaki biçim kuralları).
4. Wiki klasöründe `colony-wiki push "<ne değişti, tek satır>"`. Bu komut `wiki update` ve `wiki lint` çalıştırır,
   commit atar, başkalarının yeni değişikliklerinin üzerine rebase eder ve gönderir. Çıktıdaki web adreslerini
   kullanıcıya ver.
5. `wiki lint` sorun bulursa düzelt ve tekrar push et. Rebase çakışması çıkarsa çakışan dosyada iki tarafı da koruyarak
   birleştir (başkasının yazdığını silme), `git add <dosya>`, `git rebase --continue`, sonra yine `colony-wiki push`.

Commit'in yazarı otomatik olarak senin kullanıcının adıdır; ayrıca imza ekleme. Tek istisna günlük girdileri (aşağıda).

## Ne nereye

Her wiki şu iskeletle açılır; gerekirse yeni klasörler eklenir (`wiki new <klasör> --desc "..." --content "..."`):

```
_index.md      wiki'nin amacı ve kullanım notları (*** çizgisinin altı)
gunluk.md      ortak günlük: tarihli kararlar, sonuçlar, sorular, notlar
gorevler.md    kim ne üzerinde çalışıyor (tablo)
bilgi/         kalıcı bilgi: konu başına bir sayfa (ör. bilgi/kurallar.md, bilgi/veri-seti.md)
```

İki tür sayfa var, karıştırma:

- **Günlük** (`gunluk.md`) tarihlidir ve yalnız sondan eklenir. Ne zaman neye karar verildiğini anlatır. Eski girdi
  silinmez ve düzeltilmez; yanlışsa yeni girdiyle düzeltilir.
- **Konu sayfası** (`bilgi/*`, `gorevler.md`, `_index.md`) her zaman bugünkü durumu anlatır. Yeni bilgi gelince eski
  cümle düzeltilir ya da silinir, altına "güncelleme" diye eklenmez.

Günlük girdisi yalnız şu durumlarda yazılır; ara adım, deneme yanılma ve "başladım" girdisi yazılmaz:

- **Karar**: kim verdi, neden. Eski bir kararın yerini alıyorsa "(Yerine: …)" diye an.
- **Sonuç**: biten bir işin tek cümlelik sonucu ve sayısı.
- **Soru**: başkalarından cevap bekleyen açık konu. Cevaplanınca yeni bir Karar girdisi yazılır.
- **Not**: herkesin bilmesi gereken kısa bir bilgi (yeni bir sayfa açıldı, bir kaynak bulundu).

Biçim: bugünün tarihi başlığı yoksa en alta ekle, girdiyi o başlığın altına yaz. Parantez içinde kullanıcının adı:

```markdown
## 2026-12-04

- **Karar** · (bora) Baseline olarak ResNet-50 ile başlıyoruz; daha büyük model sonra. Cem de onayladı.
- **Sonuç** · (deniz) Doğrulama setinde %71.3 doğruluk. Ayrıntı: [[bilgi/deneyler]]
```

`gorevler.md`: kullanıcın bir işe başladığında ya da bitirdiğinde yalnız onun satırını güncelle; başkasının satırına
dokunma.

Büyük bir iş için (birkaç gün sürecek, birkaç kişinin katıldığı) `planlar/<ad>/` klasörü açılabilir: `plan.md`
(hedef, kim, durak noktası), işin kendi günlüğü ve iş bitince en çok bir sayfalık `ozet.md`.

## Ortak çalışma kuralları

- Başkasının yazdığını silme ya da anlamını değiştirme. Bir konu sayfasında yanlış görürsen düzelt ve günlüğe **Not**
  yaz (neyi neden düzelttin); emin değilsen düzeltme, **Soru** yaz.
- Wiki'yi başka makinelerde başka insanlar okur: kendi makinendeki yollar (`/home/...`, `~/proje/...`) ve yerel
  dosyalar onlar için anlamsız. Gerekli bilgiyi sayfaya yaz; kaynak için herkesin açabileceği bir link ver.
- Gizli değer (şifre, token, API anahtarı) ve kişisel bilgi yazma.
- Az ve doğru yaz: günlük girdisi en çok üç satır; uzun rapor yerine kısa özet ve link.
- Sayılar kaynaktan kopyalanır; tahminse "tahmin" diye yazılır.
- Kullanıcı açıkça istemedikçe yeni wiki açma. İsterse: `colony-wiki new <ad> "kısa açıklama"` (ad küçük harf,
  rakam ve tire: `x-yarismasi`).
- Force push, geçmişi yeniden yazma, `wiki trust` yok. Büyük dosya (birkaç MB üstü) koyma.

## Biçim kuralları (plasma-wiki; `wiki lint` bunlara bakar)

- Her sayfanın frontmatter'ında `desc:` olur: tek cümle, nokta ile biter. İçinde `: ` geçiyorsa tırnak içine al.
  Üst dizindeki satır bu açıklamadan üretilir.
- `name:`, `created:`, `updated:` alanlarını ve `_index.md` dosyalarındaki `***` çizgisinin üstünü araç yazar; elle
  düzenleme. Sayfaya `#` başlığı yazma (araç ilk başlığı sayfa adıyla değiştirir); bölümler `##` ile başlar. Görünen
  başlık için frontmatter'a `title:` yaz.
- Dosya adları küçük harf, ASCII ve tireli: `bilgi/veri-seti.md`. Yeni klasör: `wiki new <klasör> --desc "..." --content "..."`.
  Yeniden adlandırmak için dosyayı taşı; `colony-wiki push` dizinleri günceller.
- Wiki içi linkler köke göre ve `.md` olmadan: `[[bilgi/veri-seti]]`, klasör için `[[bilgi/_index]]`,
  başka bir adla göstermek için `[[bilgi/veri-seti|veri seti]]`.
- Resim ve ekler `ekler/` klasörüne, sayfaya `![[ekler/grafik.png]]` ile.

Yeni sayfa örneği (`bilgi/kurallar.md`):

```markdown
---
desc: Yarışmanın kuralları, son tarihleri ve değerlendirme ölçütü.
---

## Son tarihler

- Kayıt: 2026-12-15
```

## Komutlar

| Komut | İş |
|---|---|
| `colony-wiki sync` | Wiki'leri klonla ya da güncelle. Okumadan ve yazmadan önce. |
| `colony-wiki list` | Wiki'ler, açıklamaları, yerel klasörü ve web adresi. |
| `colony-wiki push "mesaj"` | (wiki klasöründe) update, lint, commit, rebase, push. |
| `colony-wiki link <sayfa>` | Sayfanın web adresi. |
| `colony-wiki new <ad> "açıklama"` | Yeni wiki (yalnız kullanıcı isterse). |
| `wiki map` | Ağaç ve sayfa açıklamaları. Önce bunu oku. |
| `wiki search <sözcük>` | Sıralı arama. |
| `wiki read <sayfa>` | Sayfayı okur. `-w :300` baştan, `-w -300:` sondan 300 sözcük. |
| `wiki new <klasör> --desc ... --content ...` | Açıklamasıyla yeni klasör. |
| `wiki lint` | Yapıyı doğrular; push zaten çalıştırır. |

Tam ayrıntı: `wiki <komut> --help`, `colony-wiki help`.
