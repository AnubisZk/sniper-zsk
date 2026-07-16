# SON ŞAFAK XR v2.10 — Keskin Nişancı (Vite + Three.js + WebXR)

Görev tabanlı WWII keskin nişancı prototipi. v1'in tek dosya sürümünden Vite projesine
taşındı; gerçekçilik katmanı eklendi.

## v2'de yeni
- **Quest optik düzeltmesi** — iki göz ayrı ölçülür, en iyi hizalanan göz seçilir ve doğal 10–70 cm tutuş mesafesinde mercek açılır
- **VR mevzi hareketi** — sol analogla görev başlangıç noktasından en fazla 3,2 metre hareket; oyuncu mevzi katında kalır
- **Sağ el silah eşlemesi** — tüfek sağ Touch kontrolcüsüne bağlanır ve atış doğrultusu optik eksenle aynıdır
- **Meshy sahne paketi** — orman geçidi, Normandiya çiftliği ve savaş köyü modelleri Quest için optimize edilerek üç görev bölgesine yerleştirildi
- **Quest geometri bütçesi** — 4,5 milyon üçgen 190 bine; 228 MB kaynak model yaklaşık 9,5 MB oyun varlığına indirildi
- **Meta Quest gerçek optik dürbün** — tüfeğe bağlı 512×512 RenderTarget ve yaklaşık 5× büyütme
- **Eye relief ve parallax** — göz merceğe hizalandıkça görüntü açılır; eksen dışındayken doğal kenar kararması
- **Quest performans modu** — optik kamera yalnızca merceğe yaklaşınca ve iki karede bir render edilir
- **VR reticle** — mercek içinde ince artı ve MIL referans noktaları; ateş doğrultusuyla hizalı
- **PBR Normandiya çiftliği** — taş ev, açık kapılı ahır, elma bahçesi, hedgerow, bostan, at arabası, tavuklar ve savaş hasarı
- **PBR orman geçidi** — çam/meşe kuşağı, dere ve ahşap köprü, araç izleri, devrilmiş kütükler, yosunlu kayalar, mevzi ve mühimmat kasaları
- **Motorlar arası modüler paketler** — Blender kaynakları ve GLB; Unity, Unreal, Godot ve Three.js'e aktarılabilir
- **5 görev / 3 bölge** — Normandiya Çiftliği, Orman Geçidi ve Yıkık Köy kampanya akışı
- **Blender WWII kamyonu** — kaynak `.blend`, yeniden üretilebilir Python betiği ve optimize GLB
- **Yeni savaş alanları** — kontrol noktası, gözetleme kulesi, konvoy, mevziler ve yıkık köy
- **Doğal devriye animasyonu** — yumuşak dönüş, bekleme, gövde eğimi, nefes ve hız temelli kadans
- **WebXR / immersive VR** — HTTPS üzerinde VR başlığıyla sahneye girme
- **VR kontrolcüleri** — tetikle ateş, squeeze ile şarjör; kontrolcü üstünde tüfek
- **VR içi HUD** — görev, hedef, mühimmat, puan ve süre bilgisi
- **PBR AK-47 + dürbün** — Meshy GLB modeli, optimize edilmiş 1024² doku seti
- **Gerçekçi PBR asker** — optimize Meshy modeli ve prosedürel yürüme/nefes/ölüm hareketi
- **Canlı çevre** — rüzgârda ağaçlar, hareketli bulutlar, kuşlar ve baca dumanı
- **Zengin arazi** — çimen kümeleri, taşlar, toprak yollar ve çiftlik çiti
- **Okunabilir subay** — siperli şapka, kırmızı kol bantları, altın rozet ve apoletler
- **Balistik rüzgâr** — ilerleyen görevlerde değişken yan rüzgâr ve mesafeye bağlı mermi sapması
- **Manuel windage** — Q/E, dokunmatik düğmeler veya VR çubuğuyla 0.1 MIL dürbün ayarı
- **Gerçek gölgeler** — PCFSoft shadow map'li güneş (samanlık penceresinden içeri ışık dikdörtgeni düşer)
- **ACES Filmic tone mapping** — sinematik gün batımı pozlaması
- **Post-processing** — UnrealBloom (güneş parlaması) + özel vinyet/film grain shader'ı (dürbünde grain artar)
- **Animasyonlu askerler** — three.js Soldier.glb (skinned, Idle/Walk/Run klipleri, AnimationMixer)
- **PBR materyaller** — MeshStandardMaterial + roughness/metalness
- **Uzak yankı** — atış sesine gecikmeli vadi ekosu + rüzgar ambiyans döngüsü

## Kurulum
```bash
npm install
npm run dev        # geliştirme: http://localhost:5173
npm run build      # üretim: dist/
```

## Netlify dağıtımı
`npm run build` sonrası **dist/** klasörünü Netlify'a sürükle-bırak. Hazır dist bu
pakette de var.

WebXR yalnızca HTTPS veya localhost üzerinde çalışır; Netlify yayını otomatik HTTPS sağlar.

## Mimari
```
index.html          HUD + dürbün overlay'i + dokunmatik butonlar (ARES-1 stil)
src/main.js         renderer, composer (bloom + vinyet/grain), döngü
src/world.js        çiftlik, orman kontrol noktası, Blender kamyonları ve yıkık köy
src/soldiers.js     GLTF asker fabrikası, animasyon karışımı, devriye AI, ölüm
src/game.js         görevler, tüfek viewmodel, balistik (hitscan), girişler, HUD
src/audio.js        WebAudio sentez: atış + yankı, sürgü, isabet, rüzgar
public/models/      PBR asker, AK-47, WWII kamyonu ve Quest Meshy sahneleri
```

## Bilinen sınırlamalar / sonraki adımlar
- Asker aksesuarları (kasket/anten) kemiğe değil gövde grubuna bağlı — animasyonla
  milimetrik kayar; kemik bağlama (mixamorigHead) sonraki iterasyon.
- Ölüm animasyon klibi yok; devrilme tween ile. Mixamo "Death" klibi eklenebilir.
- Balistik hâlâ hitscan; mermi düşüşü + rüzgar sapması bir sonraki gerçekçilik adımı.
- Meshy çevreleri tek parça statik mesh; sonraki aşamada uzak LOD ve basitleştirilmiş özel çarpışma meshleri eklenebilir.

— ZSK Solutions · REpower yan prototipi değil, bağımsız ZSK projesi
