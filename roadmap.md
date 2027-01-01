# Çark sesi ve iPhone Harf Koşusu
- [x] Her çark diliminin geçişini tek tek zamanla; kısa varsayılan ses ve altı saniyelik dönüş korunsun.
- [x] Harf Koşusu arka planında kare başına yeniden boyamayı, hareket için tüm sayfanın yeniden çizilmesini kaldır; fizik ve puanları koru.
- [x] Yedi kural testi; tarayıcıda altı saniyede 600 dilim / 600 ses başlangıcı, gerçek koşu sayfasında hareket ve kayan katmanlar doğrulandı. Derleme hatasız.
- [ ] Gerçek iPhone kontrolü: burada cihaz yok; güncel iOS derlemesi gerekli.

# En uzun kelime ipucunda bulma ve değişim durumu
- [x] 1:30’da 3 harf; bulunmayan aynı kelimede 1:00/0:30 için 4/5 harf, bulunan değişmeyen kelimede tekrar yok.
- [x] Bulduktan sonra Değiştir ile oluşan her yeni en uzun kelimede ipucu yeniden 3 harften başlıyor; mevcut pembe animasyon ve ding sesleri korunuyor.
- [x] 19 kural testi ve gerçek kanca/animasyonla dört tarayıcı senaryosu geçti: bulunan aynı kelime, iki ardışık değişim, bulunmayan aynı kelime ve bulunmayan yeni kelime. Derleme hatasız.
- [ ] Gerçek Android/iPhone canlı maç kontrolü: bu ortamda cihaz ve oyuncu oturumu yok; güncel telefon derlemesi gerekiyor.

# Diz jokeri
- [x] Mevcut harflerden rastgele, çakışmayan kelime grupları; iki saniye renkli gösterim ve eski konuma animasyonlu dönüş. Gerçek ızgara/bonuslar değişmez.
- [x] Maç düğmesi, tek kullanım koruması ve envanter hakkı tüketimi. Kelime yoksa hak tüketilmez; başarısız kayıtta gösterim başlamaz.
- [x] Kırtasiye: Diz 25 mürekkep; envanter, onay görseli ve satın alma animasyonu mevcut akışa bağlı. Mevcut envanter tablosu yeni ürün türünü kabul ediyor.
- [x] 25 kural testi ve gerçek animasyon/maç işleyicisiyle örnek yanıtlı 1280/393/320 px tarayıcı kontrolü: kutu hizaları, 2 saniye bekleme, dönüş, tek hak, başarısızlık, kelime yok, geri sayım ve yeni maç.
- [ ] Gerçek Android/iPhone hesabıyla kırtasiyeden Diz alıp canlı maçta kullanma: bu ortamda cihaz ve oyuncu oturumu yok; güncel telefon derlemesi gerekiyor.

# Maç ekranı düzeltmeleri

## Profilde en uzun kelime bulma sayısı
- [x] Profilin detaylı istatistiklerine “En Uzun Kelime Bulma” sayısını ekle; bundan sonraki başarıları kalıcı say, geçmiş maçlardan tahmini sayı üretme.
- [x] Ortak uzun kelime ödülü kancası üzerinden manuel ve Sen Yaz yollarını bağla; rastgele, özel oda, tekrar maç, bilgisayar ve turnuvada aynı kayıt kuralını kullan. Rakip bot kancasını sayaca bağlama. Bu yolların kodları okundu.
- [x] Oyuncu/maç/ızgara anahtarıyla sunucuda tekilleştir; yeni maç ve değişmiş ızgarayı ayrı say. Tekrar ağ denemeleri sayıyı çoğaltmaz; kayıt sırasında mevcut +50 puan, ses ve animasyon bekletilmez. Ayrı arka plan taraması yok, toplamı kayıt anında artıran tetikleyici var.
- [x] Kendi/diğer profil, ilk açılış, sayfaya dönüş, manuel istatistik yenileme ve sayfa yeniden yükleme aynı toplam sorgusunu kullanıyor. Mevcut rekor kelime verisi, puanlar ve kapanmış maçlar değişmedi.
- [x] 20 uygulama kural testi, 8 izole PostgreSQL testi ve gerçek kancalar/profil satırıyla örnek ağ yanıtlı tarayıcı kontrolü geçti: 0→1→2→3, tekrar/geçersiz/rakip, yeni ızgara/maç, profil değişimi ve yeniden yükleme. Canlı yeni tabloların erişimleri ve sıfır başlangıcı doğrulandı; yeni güvenlik uyarısı yok.
- [ ] Gerçek Android/iPhone hesabıyla canlı maçtan profile dönüş: bu ortamda cihaz ve oyuncu oturumu yok; güncel uygulama derlemesi gerekiyor.

## Çarkın eski varsayılan dönüş sesi
- [x] Kural: uzun dönüş kaydı yerine eski kısa tık sesi dilim geçişlerinde çalar; çark yavaşladıkça ses seyrekleşir, durunca biter ve sessiz ayarına uyar.
- [x] Eski WheelPage sürümündeki 1400 Hz kare dalga, 3 ms başlangıç ve 60 ms kısa sönme biçimi yerel ses olarak geri oluşturuldu; uzun MP3 yerine ortak web/Android/iOS ses eşlemesi bu dosyayı kullanıyor. Çark süresi, ödülleri ve hak işlemleri değişmedi.
- [x] Aktif çark sayfası, tık zamanlayıcısı, web/Android/iOS ses yolları ve App sayfa bağlantısı koddan kontrol edildi. Public içindeki eski kaynak kopyası App tarafından kullanılmıyor ve zaten kısa sentetik varsayılan ses içeriyor; bu görünür ses için ayrı arka plan işi veya veritabanı fonksiyonu yok.
- [x] Dört zamanlama/sessiz ayar testi ve gerçek dönüş işleyicisiyle tarayıcıda altı saniyelik iki dönüş geçti: kısa varsayılan ses, uzun MP3 kullanılmaması, durunca sesin bitmesi ve sessiz dönüş. Derleme hatasız.
- [ ] Gerçek Android/iPhone çark kontrolü: bu ortamda cihaz yok; yeni telefon derlemesi gerekiyor.

## İpucu harflerinde ding sesi
- [x] Her ipucu harfinin animasyon başlangıcına ipucuDing.mp3'ü bir kez bağla; ikinci parlama ve yeniden çizimde tekrar çalma. Ses ayarını ve dokunmayı koru.
- [x] Koddan kontrol: GamePage'in ortak 1:30/1:00/0:30 ipucunu rastgele, özel oda, tekrar maç, bilgisayar ve turnuvanın süreli maçları kullanır. Görsel olay her harfin başlangıcını yönetir; ayrı sunucu veya arka plan ses işi yok. Web ses havuzu ile Android/iOS ortak ses eşlemesi eklendi; ödüller ve oyun kuralları değişmedi.
- [x] 17 kural testi ve gerçek ipucu/ortak ses servisiyle ayrı tarayıcı ekranında 3/4/5 ses, eşzamanlı tetikleme, yeniden çizim/ikinci parlama, sessiz ayarı, azaltılmış hareket ve dokunma kontrolü geçti. Mevcut ses dosyası değiştirilmedi; derleme hatasız.
- [ ] Gerçek Android/iPhone canlı maç: cihaz ve oyuncu oturumu bu ortamda yok; yeni telefon derlemesi gerekiyor.

## Değiştir jokerinde gecikme
- [x] Kural: Değiştir'e basınca yeni harfler hemen görünür; joker kaydı ve rozet kontrolü görünür değişimi bekletmez. Başarısız kayıtta eski ızgara ve bonuslar döner; onay beklerken kelime puanlanmaz.
- [x] Rastgele maç, özel oda, tekrar maç, bilgisayara karşı ve turnuva: aynı GamePage işleyicisi ve dokunma/tıklama düğmesi koddan okundu, anlık değişim ortak yolda düzeltildi. Fısılda ve Sen Yaz görünür etkilerini kayıttan önce başlatıyor; ilgili kodlar okundu.
- [x] Envanterde joker düşümü, istatistik ve rozet çağrısı okundu: hak kaydı öne, istatistik/rozet işi arka plana alındı; başarısız yazma başarı sayılmaz. Bonus yenileme, geri yükleme, iki oyuncunun bağımsız en uzun kelime hesabı ve oda ızgara eşitlemesi okundu. Bu görünür değişimi gerçekleştiren ayrı bir sunucu görevi veya veritabanı fonksiyonu yok; mevcut ödül kayıtları, ayarlar ve izinler değiştirilmedi.
- [x] 26 kural testi ve gerçek GamePage işleyicisinin ayrı tarayıcı ekranında 1280/393 px kontrolü geçti: gecikmiş onaydan önce yeni harfler, başarısızlıkta eski ızgara/bonuslar, başarıda yeni harflerin korunması. Derleme hatasız.
- [ ] Gerçek telefonda canlı maç: bu ortamda cihaz ve oyuncu oturumu yok; güncel telefon derlemesi gerekiyor.

## En uzun kelime ödülü ve son 30 saniye ipucu
- [x] Kullanıcının seçtiği +50 puanı uygula: geçerli en uzun kelimeye ızgara başına tek ödül; manuel, Sen Yaz ve bot yollarında bağımsız. Mevcut harf bonusları korunur.
- [x] 30 saniye animasyonuna bağlı ilk üç harfin kutularında sıralı, dokunmayı engellemeyen ipucu.
- [x] 16 kural testi ve 1280/393/320 px gerçek kanca/animasyon kontrolü geçti: +50 tek ödül, geçersiz kelimede sıfır, bağımsız rakip, yeni maç/harf değişimi, sıralı üç ipucu, dokunma/yazma ve sayaç dönüşü.
- [ ] Gerçek iki telefonla canlı maç kontrolü: bu ortamda cihaz ve oyuncu oturumu yok; iki oyuncu da güncel uygulama sürümünde olmalı.

## Rematch kabulünde eski kaybettin kartı
- [x] Hatayı gerçek maç ekranında, sahte ağ yanıtlarıyla yeniden üret: eski oda geri sayımı yeni maçın süresini sıfırlıyor.
- [x] Kabul, gönderene gelen kabul ve karşılıklı gönderim yollarında yeni odayı yönlendirmeden önce yükle; eski/bitmiş odaya ait tüm geri sayımları reddet.
- [x] Sunucu kabulünde iki oyuncunun oda kimliklerini geri sayımdan önce tamamla; aynı oda ve hak kontrollerini koru.
- [x] 17 uygulama testi, 10 izole sunucu testi ve dört gerçek ekran senaryosu geçti: iki yönde kabul, rastgele maçta gönderene kabul yanıtı ve karşılıklı gönderim; yeni sayaç çalışıyor, eski sonuç kartı açılmıyor. Tarayıcıda sahte ağ yanıtları kullanıldı, canlı veriler değiştirilmedi.
- [ ] Gerçek iki telefonla kontrol: bu ortamda kullanıcı yönetimli Supabase için oturum sağlanamıyor.

## Maç sırasında radyo
- [x] Geri sayımda radyoyu otomatik susturmayı kaldır; sonuç ve maçtan çıkışta açık radyoyu yeniden başlatma veya müzikle değiştirme.
- [x] Beş radyo testi geçti; gerçek radyo/müzik sağlayıcıları ve geri sayımla ayrı tarayıcı ekranında ses zamanı kesintisiz ilerledi, sonuç/çıkışta yayın yeniden başlamadı. Elle kapatma ve arka plana geçince durma korundu.
- Gerçek Android/iPhone ve hesapla canlı maç bu ortamda denenemedi; test yayını olarak uygulamanın yerel ses dosyası kullanıldı.

## Karşılıklı rematch istekleri
- [x] Gönderme ve kabul işlemlerini aynı oyuncu çifti için sunucuda sırala; karşılıklı istekler, gecikmiş kabul ve tekrar denemelerde tek oda/ızgara kullan.
- [x] Hak, kimlik, karşılıklı onay ve oda üyeliğini doğrula; eski istek kimliklerini koru ve gecikmiş pencerenin geri açılmasını engelle.
- [x] Sekiz izole PostgreSQL testi ve dört karar testi geçti; iki tarayıcı oyuncusunda eşzamanlı gönderme ve tek taraflı kabul, gerçek RematchProvider ile ve anlık olaylar kapalıyken aynı odaya yönlendi.
- [ ] Gerçek Android/iPhone eşleşmesini doğrulama: kullanıcı yönetimli Supabase için test oturumu üretilemiyor; her iki cihaz güncel uygulama sürümünü kullanmalı.

## Son 30 saniye uyarısı
- [x] Uyarıyı zaman sayacının yerine taşı; soldan girsin, merkezde üç saniye beklesin, sağa çıksın ve sayaç geri görünsün; maç süresini değiştirme.
- [x] İki süre testi geçti; 360×640, 393×665 ve 1280×1800 ölçülerinde sayaç gizlenmesi, merkezde bekleme, Lottie görünümü ve yerleşim değişmeden sayacın dönmesi doğrulandı; önizleme hatasız. Canlı maç hesap erişimi olmadığı için denenemedi.

## Erken tur turnuva mağlubiyetleri
- [x] Profil özetinde ve ayrıntılarında çeyrek final/yarı final/final elenmesini turnuva başına bir kez say; finalin tamamlanmasını bekleme, şampiyonluk sayacını koru ve tüm maç geçmişini sayfalı oku.
- [x] İlk açılış, yenileme, yeniden eşitleme ve anlık güncellemeler ortak hesabı kullanıyor; altı hesaplama testi geçti. Canlı kayıtlarda eski hesabın erken elemeleri atladığı doğrulandı; maç sonuçları, puanlar ve ödüller değiştirilmedi.
- [ ] Gerçek hesapla maçtan profile dönüp sayıların okunması: kullanıcı yönetimli Supabase için bu ortamda oturum sağlanamıyor.

## Hazırlıkta değişen maç ızgarası
- [x] Rastgele maçın geçici yerel ızgarasını kaldır; özel oda ve tekrar maç sıfırlamalarında sunucu harfleri gelene kadar boş kutular kullan, önceki oda verisini reddet; turnuva seed ızgarasını koru.
- [x] Beş ızgara testi ve iki maç başlangıç bildirimi testi geçti; rastgele/özel oda girişleri, insan ve bot tekrar maçı, yerel bot, turnuva seed'i, yeniden bağlantı, oda oluşturma ve güncel sunucu başlangıç fonksiyonları koddan kontrol edildi. Sunucu başlangıcı mevcut harfleri değiştirmiyor; önizleme hatasız.
- [ ] Canlı maçta hazırlık → geri sayım → başlangıç kontrolü: bu projenin hesap oturumu bu ortamda sağlanamadığı için gerçek oyuncuyla denenemedi.

## Android bulut derleme uyumsuzluğu
- [x] Gönderilen kayıtta AndroidX Browser 1.9.0 paketinin istediği minimum Android Gradle plugin 8.9.1 sürümüne yükselt; Google giriş paketini ve mevcut Gradle wrapper sürümünü koru.
- [x] Sürüm gereksinimi testi geçti; paketin gerçek AAR kaydında minimum SDK 36 ve plugin 8.9.1 doğrulandı, Android ayarları bunları karşılıyor; önizleme hatasız.
- [ ] Tam Android derlemesi bu ortamda JDK/Android SDK olmadığı için Capawesome'da yeniden çalıştırılmalı.

## Slow Türk yayını
- [x] 404 veren eski adresi resmî sitedeki güncel HLS yayınıyla değiştir; Android için HLS desteği ekle, iPhone yerel oynatımını ve diğer istasyonları koru.
- [x] İki oynatıcı seçimi testi ve paket kilidi kontrolü geçti; gerçek yayında yerel HLS ve Android HLS yollarında ses zamanı ilerledi, durdurma/yeniden açma başarılı. Gerçek telefonda denenmedi.

## Turnuva maç başlangıç bildirimi
- [x] Sabit tur yazılarını kaldır; geri sayım bitip maç başlayınca yukarıdan gelen, iki saniye sonra kaybolan maç başına tek bildirime dönüştür.
- [x] İki süre testi geçti; 360×640, 393×665 ve 1280×1800 ölçülerinde üç tur, ortalı görünüm, iki saniye sonra kapanış ve güncellemelerde tekrar açılmama doğrulandı; ekran hatası yok.
- Canlı turnuva maçı hesap oturumu sağlanamadığı için denenemedi; maç kuralları değiştirilmedi.

## Native Google ve e-posta girişi
- [x] Android dönüş bağlantısını küçük harfli OAuth adresiyle eşitle; tek görevde mevcut uygulamaya dön, Google/Apple girişini sistem tarayıcısında aç, sıcak/soğuk dönüşleri işle ve iOS tarayıcısını kapat.
- [x] Beş dönüş testi ve üç iOS açılış testi geçti; e-posta/Google/Apple açık (canlı ayar HTTP 200), gerçek e-posta giriş hizmeti yanlış bilgilerde HTTP 400 ve okunaklı hata verdi, düğme tekrar kullanılabilir; ekran hatası yok. Android'de uzun hesap seçiminden dönünce callback'i silen yeniden başlatmayı atla.
- [ ] Gerçek Android/iPhone Google hesabı seçimi ve doğru e-posta/parolayla ana sayfaya giriş: bu ortamda cihaz ve hesap oturumu yok; yeni native derleme gerekir.

## iPhone açılış kapanması
- [x] Gönderilen 6.5.8 (14) kapanma kaydında iOS 27.2.1 UIScene uyumsuzluğunu belirle; Main storyboard ile tek sahneli açılışa geç, Capacitor bağlantıları ve mevcut bildirim/ses işlemlerini koru.
- [x] Üç iOS yapılandırma testi geçti: tek sahne/Main storyboard, derlemeye dahil SceneDelegate ve soğuk/sıcak giriş bağlantılarının Capacitor'a aktarımı; web önizlemesi hatasız.
- [ ] Yeni iOS derlemesinde gerçek iPhone soğuk açılış, arka plandan dönüş ve Google/Apple giriş dönüşünü doğrula (bu ortamda Xcode/iPhone yok).

## Yeni maç sonu görselleri
- [x] Kazanma ve kaybetmede altı görselden birini maç başına rastgele seç; beraberlikte berabere1 kullan.
- [x] Reklam +1, Tekrar Oyna ve Ana Menü alanlarını kaynak piksel ölçüleriyle görünmez düğmelere bağla; mevcut işlemleri ve turnuva ilerlemesini koru.
- [x] Üç seçim testi geçti; 360×640, 393×665, 412×915 ve 1280×1800 ölçülerinde 13 görsel, üç düğme, güncellemelerde görselin sabit kalması ve reklam yüklenirken kilit doğrulandı; taşma veya ekran hatası yok.
- Canlı maç, reklam ödülü ve iki oyunculu tekrar oynama oturum erişimi sağlanamadığı için denenemedi; turnuvanın tur ilerleme/şampiyonluk kartları korundu.

## Maç bilgi yazıları
- [x] Joker ipuçlarını ve kelime övgülerini büyüt; geçersiz ve tekrar kullanılan kelime uyarılarını aynı alanda mevcut giriş/çıkış animasyonuyla göster, kelime titreşimini koru.

## Ortak bildirim görünümü
- [x] Şans çarkı ve her iki bildirim sistemini belirgin, opak yüzeyler, canlı durum renkleri, okunaklı yazılar ve kapatma düğmeleriyle yenile; özel sohbet/turnuva bildirimlerini ve ödül işlemlerini koru.
- [x] 360×640, 393×665 ve 1280×1800 ölçülerinde açık/koyu görünüm, ödül/pas/başarı/hata/uyarı/bilgi, eylem ve kapatma denendi; taşma veya ekran hatası yok. Gerçek hesapla çark çevrilmedi; ödül işlemleri değiştirilmedi.

## Sohbet mesaj bildirme penceresi
- [x] Genel ve özel sohbetteki mesaj bildirme penceresini sohbetin yeşil teması, ortak yazı tipi ve uyumlu neden/açıklama/düğmelerle güncelle; bildirim işlemlerini koru.

## Kişi mini pencereleri
- [x] Sohbet ve liderlik kişi menülerini sayfalarına uygun renk, yazı tipi ve okunaklı eylemlerle güncelle; mevcut işlemleri koru.
- [x] Ortak pencere yalnızca genel sohbet ve liderlikte kullanılıyor; 360×640, 393×665 ve 1280×1800 ölçülerinde örnek kişiyle taşma, dört eylem, ESC ile kapanış ve profil yönlendirmesi doğrulandı. Gerçek hesap oturumu sağlanamadığı için canlı sohbet/liderlik işlemleri denenmedi.

## Geçersiz kelime geri bildirimi ve turnuva üst alanı
- [x] Turnuva maçlarında ses düğmesinin altındaki rakip adını kaldır.
- [x] Tüm maç modlarında geçersiz kelimede cihaz titreşimi ve kelimeye sallanıp kayma animasyonu ekle.

## İfadeler düğmesi ve ızgara yerleşimi
- [x] İfadeler düğmesini geri sayımdan önce göster; maç başlayana kadar pasif tut ve yerini koru.
- [x] Harf satırlarını kartın mevcut yüksekliğine sığdır; düğme nedeniyle taşmayı önle.
- [x] Gerçek düğme ve stillerle ayrı kontrol ekranında 360×640, 393×665, 412×915 ve 1280×1800 ölçüleri: düğme baştan görünür, maç başlayınca etkinleşir; kart/harf konumları değişmez, harfler kart içinde kalır ve ifade listesi açılır.
- [x] Rastgele eşleşme ve özel oda ifadelerinin aynı düğmeyi; bilgisayar ve turnuva maçlarının aynı ızgarayı kullandığı koddan kontrol edildi. Başka ifade düğmesi veya maç ızgarası yok; sunucu işlemleri bu yerleşimi yönetmiyor.
- Canlı hesapla maç doğrulanamadı: bu projede kontrol için hesap oturumu sağlanamıyor.

## Seviye atlama kutlaması
- [x] Harfli mavi ekran merkezden büyür; gösterim bitince çarpı çıkar, yalnızca çarpıyla hepsi merkeze küçülerek kapanır.
- [x] Üç kapanış kuralı testi geçti; 360×640, 393×665, 1280×1800 ve azaltılmış hareket ayarında açılış, dokunma/ESC engeli, gösterim sonrası çarpı ve toplu küçülerek kapanış doğrulandı. Gerçek maçta seviye tetiklemesi değiştirilmedi ve hesapla denenmedi.

## Giriş ve kayıt görünümü
- [x] girisKelimele görseli, mor harfli arka plan, uyumlu yazılar, kartlar ve şifre sıfırlama penceresi; giriş işlemlerini koru.
- [x] 360×640, 393×665 ve 1280×1800 ölçülerinde giriş/kayıt geçişi, şifre görünürlüğü ve sıfırlama penceresi kontrol edildi; gerçek hesapla giriş/kayıt ve bağlantı gönderimi denenmedi.

## Ana sayfa radyo kısayolu
- [x] Radyo adasını kaldır; gece/gündüz düğmesinin altına belirgin radyo simgesi ekle, mevcut radyo penceresini koru.
- [x] 360×640, 393×665 ve 1280×1800 ölçülerinde gerçek parçalarla simge konumu, gündüz/gece, ilk ve tekrar açılış, dört ada ve döngüsel geçiş kontrol edildi; hata yok. Hesapla tam ana sayfa ve radyo yayını denenmedi.

## Avatar pencereleri
- [x] Avatar değiştirme, oyun avatarları ve önizleme pencerelerini profil temasıyla eşleştir; yükleme işlemlerini koru.
- [x] 360×640, 393×665 ve 1280×1800 ölçülerinde gerçek pencerelerle görünüm, avatar seçimi, görsel yükleme ve kapanış kontrol edildi; hata yok. Kamera/galeri yüklemesi değiştirilmedi ve cihazda denenmedi.

## Giriş yükleme ekranı
- [x] Eski görsel arka planı harfli fıstık yeşiliyle değiştir; harfleri hızlandırmadan kendi tamamlanma sırasıyla oynat.
- [x] Yeni arka plan ve gerçek açılış üç ekran boyutunda kontrol edildi; harfler yaklaşık üç saniyede sırayla tamamlanıyor ve yükleme bittiğinde ekran kapanıyor.
- [x] Bilgi kutusunun altına gönderilen Kelimele görselini ekle, alttaki solucanı koru.
- [x] Ortada A, B, C, D, D, E, F, G, H animasyonlarını yükleme adımlarıyla sırayla oynat.
- [x] 393×665, 360×640 ve 1280×1800 ölçülerinde görsel, harf sırası, çakışmasız yerleşim ve tamamlanma doğrulandı; gerçek açılış hatasız tamamlandı.

## Yeni hesap karşılama akışı
- [x] Cihaza bağlı izin ve karşılama kayıtlarını hesap bazında ayır; aynı cihazdaki yeni hesapta pencerelerin atlanmasını engelle.
- [x] Üç hesap ayrımı testi geçti; 393×665 örnek hesap kontrolünde KVKK → izin → hediye, yeni hesaba geçiş ve tamamlanan hesaba dönüş doğrulandı.
- Gerçek hesapla kayıt/giriş ve yerel telefon izinleri oturum sağlanamadığı için denenemedi.

- [x] Izgara ve kelime alanında Türkçe destekli ortak yazı tipi.
- [x] Son saniyeler animasyonunu üst saat konumuna taşı.
- [x] Mor joker panelini kısmen saydamlaştır.
- [x] Birinci oyuncunun çerçevesini profil çapına yaklaştır.
- [x] Önizleme açılışını ve gerçek stiller/animasyonla görünümü üç telefon ölçüsünde kontrol et.

## Yeni düzenlemeler

- [x] Izgara ve kelime harflerini kalınlaştır.
- [x] Geri sayımı ekran ortasına hizala ve iki kat büyüt.
- [x] KELİMELE yer tutucusunu daha soluk yap.
- [x] Gönderim geri bildiriminde yalnızca kelimenin harf kutularını renklendirip kaydır.
- [x] Üç telefon ölçüsünde merkez, boyut, kalınlık ve taşma kontrolü; beş geri bildirim rengi ve azaltılmış hareket kontrolü.

## Joker mesajları ve yorumlar

- [x] Joker kullanım mesajlarını joker rengiyle kelime alanında sola kayan harf kutuları olarak göster.
- [x] İpuçlarını ve kelime yorumlarını Jokerler başlığının sağındaki alana taşı; çakışmayı önle.
- [x] Gerçek parçaları ayrı kontrol ekranında üç telefon boyutunda ve azaltılmış hareket ayarında kontrol et.

## Joker hizası ve rakip hazırlığı

- [x] Joker mesajlarını kısalt, üç jokerin yazısını ortala ve manuel gönderim animasyonuyla aynı hızda göster.
- [x] Rakibin hazırlık yazısını ad ve skor alanına sığdır; bu sırada ad ve skoru gizle.
- [x] Ayrı kontrol ekranında üç telefon ölçüsünde hizalama, animasyon hızı ve dört hazırlık durumunu kontrol et.

## Kısa joker mesajları ve arka plan harfleri

- [x] Joker mesajlarını “Değişim” ve “Takip et!” olarak değiştir.
- [x] Değişken maç arka planına çok soluk, rastgele yerleşimli harfler ekle.
- [x] Sen Yaz kullanıldığında ızgara harflerini joker kartıyla aynı mor tonlarına boya.
- [x] Üç telefon ölçüsünde ayrı görünüm kontrolünde harfleri, mor rengi ve ortalanmış mesajları kontrol et; önizleme açılışı hatasız.

## Mavi geçiş ve açık mor

- [x] Referanstaki koyu mavi üstten parlak mavi/turkuaz merkeze geçen arka planı uygula; soluk rastgele harfleri koru.
- [x] Sen Yaz ile yanan harfleri açık mor yap.
- [x] Yeni renkleri 393×665 telefon ölçüsünde gerçek stillerle ayrı görünümde kontrol et; önizleme hatasız.

Not: Hesap oturumu sağlanamadığı için giriş gerektiren canlı maç kontrol edilemedi.
## Kombo puanı ve arama ekranı

- [x] Kombo bonusunu sarı, maç fontunda "+30" yazısı yap; PTS kaldırıldı.
- [x] Rakip arama ekranına maçın mavi arka planını ve sağ üstten sol alta yavaş akan soluk harfleri koy.
- [x] 393×665 ölçüsünde gerçek stillerle ayrı görünümde kontrol edildi; canlı arama/maç giriş gerektirdiği için denenemedi.

## Hareketli ifadeler

- [x] WebP ifadeleri yeni klasördeki 11 Lottie animasyonuyla değiştir; seçim, oyuncu, rakip ve bot gösterimini ortaklaştır.
- [x] Eski 15 WebP dosyasını kaldır; 11 seçeneğin yüklenmesi, seçimden sonra oyuncu kartında görünmesi ve animasyonun ilerlemesi ayrı kontrol ekranında doğrulandı.
- Canlı iki oyunculu maç kontrolü hesap oturumu gerektirdiğinden yapılamadı.

## İfade boyutu ve şeffaflık

- [x] Emoji çevresindeki fonu kaldır ve kartın tamamını kaplayan şeffaf gösterim kullan.
- [x] Animasyonların iç boşluklarını eşitle; seçim ve profil üzerinde aynı oranla göster.
- [x] 393×665 ve 430×932 ölçülerinde gerçek ifade parçalarıyla eşit 80px önizleme, şeffaf fon ve kartı kaplayan emoji kontrol edildi; canlı iki oyunculu maç hesap oturumu gerektirdiğinden denenemedi.

## Oyun modları ve Challenge arka planı

- [x] Oyun Modları ve Düello & Challenge sayfalarında eski koyu arka planı kaldırıp maçın ortak mavi, soluk harfli arka planını kullan.
- [x] Derleme hatasız; sayfalar giriş gerektirdiğinden bağımsız telefon önizlemesinde yalnızca giriş ekranına yönlendirme doğrulandı, canlı sayfa görünümü kontrol edilemedi.

## Turnuva sayfası arayüzü

- [x] Maç arka planını turuncu tonlarla uygula, yazı tipini ve kartları ambiyansa uyarla.
- [x] Ana Sayfa düğmesini maçtaki metalik Geri düğmesiyle değiştir.
- [x] 393×665 ölçüsünde gerçek stillerle taşma ve yazı tipi kontrol edildi; derleme hatasız. Oturum açılamadığı için canlı sayfa etkileşimi denenemedi.

## Turnuva kartlarını sadeleştirme

- [x] Kurallar kartını ve başlığın arka panelini kaldır; başlığı büyük mavi yap.
- [x] Yeni Turnuva mavi, oluşturma düğmesi turuncu, açık turnuva kartları mor; aktif listeyi dış panelsiz göster.
- [x] Gerçek sayfa parçalarıyla ayrı kontrol ekranında 360, 393 ve 430px telefonlar ile geniş ekran kontrol edildi; taşma/hata yok, oluşturma düğmesi pencereyi açıyor. Canlı hesapla turnuva oluşturma ve katılma denenmedi.

## Turnuva renk ve kart uyumu

- [x] Beğenilen Geri, yenile ve büyük Turnuvalar başlığını koru.
- [x] İç içe oluşturma kartını kaldır; kupa, sade metin ve tek mavi oluşturma düğmesi kullan. Açık kartları uyumlu koyu mavi yüzey, metalik katıl düğmesi ve ayrılmış bilgilerle düzenle.
- [x] 360, 393 ve 430px telefonlar ile geniş ekranda gerçek sayfa parçaları kontrol edildi; taşma veya görüntüleme hatası yok, oluşturma penceresi açılıyor. Hesap oturumu sağlanamadığı için canlı oluşturma/katılma denenmedi.

## Kupa ve kompakt açık mavi turnuva kartları

- [x] Açıklama yazılarını kaldır; artı yerine kupa animasyonunu oluşturma düğmesine taşı, yazıyı pembe gölgeli yap.
- [x] Aktif kartları oluşturma düğmesinden açık mavi gölgeli yap; süreyi üste taşı ve yüksekliği azalt.
- [x] 360, 393, 430px ve geniş ekranda gerçek sayfa parçaları kontrol edildi; kupa görünüyor, taşma/hata yok ve oluşturma penceresi açılıyor. Hesapla canlı turnuva işlemleri denenmedi.

## Turnuva oluşturma ve bildirim uyumu

- [x] Oluşturma yazısının fontunu ve mavi rengini büyük başlıkla eşitle.
- [x] Oluşturma penceresini aynı ambiyansta yeniden tasarla; avatar, isim ve mod seçimlerini koru.
- [x] Bekleme sayfasındaki iki bildirim türünü sayfaya özel mavi tema ile düzenle.
- [x] Gerçek sayfa parçalarıyla 360, 393, 430px ve geniş ekranda taşma/hata kontrolü; avatar 42 seçimi, özel mod, isim girişi ve iki bildirim görünümü doğrulandı. Canlı hesapla turnuva işlemleri denenmedi.

## Turnuva bekleme ve eşleşme tablosu görünümü
- [x] Oluşturma kartı: büyük kupa, gölgesiz lacivert ortalı yazı
- [x] Özel/genel turnuva bekleme sayfaları turnuva temasında
- [x] Eşleşme tablosu (yükleme, elenme, şampiyon dahil) turnuva temasında
- Canlı turnuva akışı oturum açılamadığı için denenmedi; görünüm 393×665 ve 360×640'ta gerçek stillerle kontrol edildi

## Sohbet sayfası görünümü
- [x] Yeşil harfli arka plan, yeni yazı tipi ve açık kartlar (genel sohbet, özel sohbet listesi, özel sohbet, engellenenler)
- [x] Android'de klavye açılırken ekranın yukarı kayması için pencere ayarı (cihazda denenmedi)

## Ana sayfa gündüz ve gece arka planı
- [x] Gündüz harfli mavi, gece harfli mor arka plan; okunaklı profil yazıları ve yumuşak geçiş.
- [x] Karoselin sırası, görselleri, kaydırması ve hareketini değiştirme.
- [x] Gerçek arka plan, mod seçimi ve karosel parçaları 360×640, 393×665 ve 1280×1800 ekranlarda kontrol edildi; mod geçişinde seçili ada ve harf deseni korunuyor, görüntüleme hatası yok. Hesap oturumu sağlanamadığı için tam ana sayfa hesapla denenmedi.

## Liderlik sayfası görünümü
- [x] Turkuaz harfli arka plan, uyumlu başlık/düğmeler ve açık kartlar; podyum ile sekme kaydırmasını koru.
- [x] Tüm listelerde oyuncunun toplam profil puanından hesaplanan seviyesini göster.
- [x] Seviye hesabı testleri geçti; 360, 393, 430 ve 1280px görünüm, liste kaydırması, yenileme ve üç sekmedeki seviyeler örnek oyuncularla doğrulandı; taşma veya görüntüleme hatası yok.
- Gerçek hesapla liderlik verisi kontrolü oturum sağlanamadığı için yapılamadı.

## Liderlik podyum basamakları
- [x] İlk üç oyuncu 3 boyutlu altın/gümüş/bronz basamakların üstünde (2. solda, 1. ortada en yüksek, 3. sağda); isim, seviye ve puan basamağın ön yüzünde.
- [x] 360, 393 ve 1280px'te üç sekmede örnek oyuncularla kontrol edildi; taşma yok. Gerçek hesapla denenmedi.

## Profil ve rozetler görünümü
- [x] Kırmızı harfli arka plan, metalik Geri, büyük başlık, açık kartlar ve uyumlu yazı tipi.
- [x] Rozetler penceresi aynı temada (kazanılanlar altın, kilitliler açık kart + ilerleme).
- [x] 360, 393 ve 1280px'te örnek verilerle kontrol edildi; taşma yok. Gerçek hesapla ve başka oyuncunun profilinde denenmedi.

## Ayarlar görünümü
- [x] Kahverengi harfli arka plan, metalik Geri, büyük başlık, açık kartlar, uyumlu anahtarlar ve düğmeler; bilgi pencereleri koyu kahve.


## Kelime Puzzle görünümü
- [x] Lacivert harfli arka plan, metalik Geri, büyük başlık, açık kartlar, sade açıklamalar, 3 boyutlu harf kutuları; roket ve diğer emoji ikonları kaldırıldı.

## Harf Koşusu görünümü
- [x] Puzzle ile aynı lacivert harfli arka plan; pencere, yazılar ve düğmeler aynı temada; karakter seçimi tek sırada, kaydırma gerekmiyor.
- [x] Oyun içi: 3 boyutlu modern harf kutuları, kaya engeller (tavandan sarkanlar ters kaya), rastgele mesafelerde ekstra puan veren pembe elmas.

## Refleks görünümü
- [x] Harfli arka plan, uyumlu font, giriş ve sonuç kartları, oyun kutuları ve sıralama penceresini yenile; oyun kurallarını koru.
- [x] 360×640, 393×665 ve 1280×1800 ölçülerinde örnek verilerle giriş, sıralama, kelime tamamlama ve sonuç kontrol edildi; taşma ve görüntüleme hatası yok.
- Gerçek hesapla günlük sonuç kaydı ve sıralama verisi kontrolü oturum sağlanamadığı için yapılamadı.

## Kelime Hafıza görünümü
- [x] Refleks ses düğmesi dokunmadan önce ve sonra aynı görünür.
- [x] Mor harfli arka plan, uyumlu yazılar ve kartlar; renkli, çevrilen, büyük yazılı 3 sütunlu geniş oyun kartları.

## Karma görünümü
- [x] Pembe harfli arka plan, uyumlu yazılar ve kartlar; renkli 3 boyutlu harf kutuları, birleşme/belirme animasyonları, uçan puan, yeni yön tuşları.

## Sıralama botları
- [x] 200-250 sabit bot (gerçekçi isim, karışık avatar), puan/oyun sayıları zamanla artar
- [x] Haftalık, aylık ve sezon listelerinde botlar gerçek oyuncularla birlikte sıralanır
- [x] Bot ilk üçteyse o sıranın ödülü verilmez

## İlk 100 sıralama ve bot profil kartı
- [x] Üç listede ilk 100 ve ilk 100 dışındaki oyuncunun gerçek sıralı son kartı; kişisel sıra 1000 sınırının ötesinde de hesaplanır.
- [x] 225 benzersiz takma ad, 157 sayısız ad, başta sayı/alt çizgi/ünlem çeşitleri; bot etiketi korunarak incelenebilir profil kartı.
- [x] Dört görünüm kuralı ve 12 izole PostgreSQL testi geçti. Üç sekme, 110 sıralı son kart ve profil açılış/kapanışı 393×665 ve 1280×1800 ölçülerinde örnek oturumla doğrulandı; gerçek telefon/hesap denenmedi.
- Kişisel sıra sorgusu yalnız auth.uid() sahibini döndürür; anonim erişim yoktur. Yetkili fonksiyon uyarısı bu hesap için bilinçlidir, oturum yetkisi izole testte doğrulandı. Önceden mevcut güvenlik bulguları bu istekte değiştirilmedi.

## Değişken bot durumları
- [x] Açık yeşil/mavi sıralama noktaları, zamana göre değişen bot durumları ve oyundaki bota davet kilidi.
- [x] 71 ortak kural testi ve tarayıcıda gerçek renk/durum yardımcıları kontrolü geçti; derleme hatasız. Gerçek hesapla liderlik ve davet akışı bu ortamda denenmedi.

## Çevrimdışı oyun davetleri
- [x] Başarılı çevrimdışı davet bilgisi ve botlar için %20 yanıt / %80 sessizlik, 30–90 saniye yanıt süresi.
- [x] 74 kural testi geçti; derleme hatasız. Gerçek hesapla davet gönderme ve 90 saniyelik bekleme odası akışı burada denenmedi.

## Çevrimdışı oyuncuya bot push daveti
- [x] Güvenli gönderim, günlük kayıt ve tek kullanımlık bilet; Türkiye 09:00–22:00 dışında kapalı.
- [x] İlk davet günlük %40; kaçırılan saatten sonra yeniden değerlendir. İkinci davet %20, en az dört saat sonra farklı bottan; günlük en fazla iki.
- [x] 13 izole PostgreSQL testi geçti: günlük sınır, %40/%20 seçim, kaçırılan saat, farklı bot, dört saat arası, çevrimiçi hariç tutma ve eşzamanlı gönderim. Canlı gönderim yetkileri doğrulandı; gerçek telefona teslimat denenmedi.
- [x] Saatlik zamanlama etkin; gerçek gönderim yapmadan canlı biletli kontrol 200, izinsiz çağrı 401.
- [x] Bot bildirimi mevcut kabul/ret penceresine bağlandı; 7 izole PostgreSQL testi, 75 uygulama kural testi geçti.
- [ ] Gerçek Android/iPhone push alımı ve bildirime dokunup maça giriş: cihaz ve gerçek hesapla bu ortamda denenemiyor.

## Bot sıralama hareketleri
- [x] Botlarda üç listede ve podyumda yükseliş/düşüş ya da değişmedi işareti; oturumda ilk görülen sırayla karşılaştırma, dakika başı görünür sayfayı yenileme.
- [x] Beş hareket ve dört liste testi geçti; son derleme hatasız. Puanların zamana göre hesaplandığı canlı fonksiyon tanımından doğrulandı; canlı sıralama karşılaştırması sorgu yetkisi nedeniyle yapılamadı ve gerçek hesap ekranı denenmedi.

## İki milyon puan rozeti
- [x] Çifte Milyoner rozeti ve bir defalık iki gün premium; bir milyon ödülü korunur.
- [x] Beş izole PostgreSQL testi geçti; bir/iki milyon kutlaması ve kapanış gerçek ekran parçalarıyla tarayıcıda doğrulandı. Gerçek hesapta puan kazanımı bu ortamda denenmedi.

## Sohbette bot muhabbeti
- [x] Tutarlı hayat hikâyeleriyle doğal konuşmalar; sessizlikte muhabbet, gerçek oyuncuya karşılık; gece kapalı, günlük sınır.
- [x] 8 zamanlama/yetki testi (izole PostgreSQL) ve yazar kimliği testi geçti; canlı deneme konuşması üretildi.
- [ ] Gerçek hesapla sohbet ekranında görünüm ve bir oyuncuya verilen karşılık: bu ortamda oturum açılamadığı için denenmedi.

## Sohbetten gerçek oyun daveti ve oda kodu
- [x] Sohbet isteğini doğrula; gerçek davet gönder veya yalnız mesaj sahibinin uygun özel odasına bot ekle; tekrar işlemleri önle.
- [x] Bekleme ekranında sunucudaki bot kimliğini yükle; mevcut hazır ol ve maç akışını koru.
- [x] 10 sohbet kural testi ve 10 izole PostgreSQL oyun-isteği testi geçti (çalıştırmada 17 mevcut sıralama testi de geçti); gerçek bekleme ekranında örnek ağ yanıtlarıyla bot hazır, kimlik aktarımı, tek Hazırım ile maça yönlendirme ve ikinci bot eklenmemesi doğrulandı.
- [ ] Gerçek telefonda sohbetten davet alıp kabul ve kendi oda koduyla maç: bu ortamda kullanıcı yönetimli Supabase oturumu üretilemiyor; kullanıcı güncel uygulamada denemeli.

## Rematch bağlantı dalgalanması
- [x] Canlı kanaldan düşme, eksik yerel katılımcı ve silinme olaylarında sunucudaki katılım/bağlantı sinyalini doğrula; gecikmiş sonuçları oda değişiminde engelle.
- [x] Bağlantı ve rematch kural testleri geçti; derleme hatasız. Tarayıcı giriş yüklemesini aşamadı; bu projede güvenli test oturumu üretilemediğinden gerçek maç kontrolü yapılamadı.
- [ ] Gerçek iki telefonla dalgalı bağlantıda tekrar maç: cihazlarla bu ortamda denenemiyor.

## Rastgele eşleşmede profil görselleri
- [x] Arama animasyonundaki örnek avatarları erişilebilir gerçek profil fotoğraflarıyla değiştir; eşleşince kendi fotoğrafı ve odadaki gerçek rakibin fotoğrafında sabitle, boş avatar ve bilgisayar rakibi ayrımını koru.
- [x] Mevcut 1,8 saniyelik geçiş ve eşleşme işlemleri değişmeden kaldı; gerçek görünümde örnek profillerle 320×640, 393×665 ve 1280×1800 ölçülerinde sabitlenme, merkezleme ve boş avatar kontrolü geçti; derleme hatasız.
- Canlı iki oyunculu eşleşme bu ortamda hesap erişimi olmadığı için denenmedi.

## Tek kullanımlık harf bonusları
- [x] Ortak başlangıç ızgarasında 3–4 bonus seç; geçerli kelime, tekrar kelime ve Değiştir akışlarını bağla.
- [x] Manuel kelime, Sen Yaz ve rakip bot bonus bağlantıları eklendi; 12 kural/ızgara testi ve gerçek bonus kontrol ekranında 1280/393/320 px görünüm, bağımsız tüketim, geçersiz kelime, sönme, tekrar tüketim engeli, yeni maç ve değişim kontrolü geçti.
- [ ] Canlı iki telefonla tüm maç modlarında doğrulama: bu ortamda oyuncu oturumu ve gerçek cihaz yok; iki oyuncu da yeni sürümde olmalı.

## En uzun kelime kutlaması
- [x] Güncel ızgara ve maç sözlüğünden en uzun kelimeyi hesapla; manuel gönderim ve Sen Yaz için ızgara başına tek kutlama, dokunmayı engellemeyen mevcut Lottie.
- [x] 11 kural testi ve gerçek Lottie/kancayla 1280/393/320 px tarayıcı kontrolü geçti: animasyon sırasında harflere dokunma/yazma, tek gösterim, doğal tamamlanma, değişim ve sıfırlama. Canlı hesapla maç bu ortamda denenmedi.

## En uzun kelime kutlama sesi
- [x] Mevcut uzunKelimeBulundu.mp3 dosyasını tek seferlik animasyon başlangıcına ve yerel ses sistemine bağla.
- [x] Gerçek ses oynatma zamanı ilerledi; yeniden çizim/tekrar gönderimde tek ses ve sessiz ayarı doğrulandı. 11 mevcut kural testi geçti; gerçek Android/iPhone ve canlı maç bu ortamda denenmedi.

## Çarkın iOS dönüş sesi
- [x] Dönüş sesini ortak ses yoluna bağla; hızlı dönüşte ses yoğunluğunu sınırla, ödül seslerini de ses ayarına uydur.
- [x] Üç zamanlama/sessiz ayar testi ve tarayıcıda iOS yolu taklidiyle gerçek dosya oynatma kontrolü geçti.
- [ ] Gerçek iPhone'da çark ve uzun kelime sesini doğrula: cihaz bu ortamda yok, yeni iOS derlemesi gerekiyor.

## Üç aşamalı en uzun kelime ipucu
- [x] İlk üç harfi 1:30, 1:00 ve 0:30 kala birer kez göster; her gösterimde Değiştir sonrası güncel ızgarayı kullan ve yeni maçta hakları sıfırla.
- [x] 11 kural/zamanlama testi ve gerçek kancalarla 393×665 tarayıcı kontrolü geçti: üç gösterim, güncel kelime, tekrar engeli, yeni maç ve animasyon sırasında dokunma. Canlı telefon maçı bu ortamda denenmedi.

## Aşamalı ipucu ve başlangıç bilgisi
- [x] Maç başında övgü alanında çerçeveli kayan bilgi yazısı; 1:30 için 3, 1:00 için 4, 0:30 için 5 harf.
- [x] Güncel seçim: 1:30’da 3 harf; sonraki eşiklerde yalnız en uzun kelime değişmişse 4/5 harf. Yeni maçta takip sıfırlanır.
- [x] 12 kural testi geçti; her üç eşik bir kez 3/4/5 harf gösterir. Değiştir sonraki ipucunun harflerini günceller. Gerçek telefon maçı bu ortamda denenmedi.
- [x] 11 kural testi ve 1280/393/320 px tarayıcı kontrolü: çerçeveli kayan yazı, 3/4/5 harf ve dokunma geçti. Gerçek telefon maçı denenmedi.

## İpucu görünürlüğü ve hızlı bilgi yazısı
- [x] Başlangıç yazısını “En uzun kelimeyi takip et” olarak değiştir; 2,5 saniyede kaydır ve ipucu kutularını pembe çerçeveyle belirginleştir.
- [x] 1280/393/320 px görünüm kontrolü geçti: 2,5 saniyelik yazı, pembe 4px çerçeve, sıralı yanıp sönme ve dokunma. Canlı telefon maçı denenmedi.
- [x] Güncel tekrar koşulu: ilk ipucundan sonra yalnız en uzun kelime değiştiyse sonraki eşikte 4/5 harf gösterilir.
- [x] 1280/393/320 px tarayıcı kontrolü geçti: aynı kelimeyi tekrar göstermeme, etkisiz/etkili Değiştir, güncel kelimeyle 3/4/5 harf, yeni maç, pembe çerçeve ve dokunma. Canlı telefon maçı denenmedi.

## En uzun kelime değişimine göre ipucu
- [x] Son gösterilen kelimeyi takip et; Değiştir en uzun kelimeyi değiştirmediyse sonraki ipucunu atla.
- [x] 16 kural testi ve üç ekran boyutunda tarayıcı kontrolü geçti: değişmeyen kelime, etkisiz/etkili Değiştir, 3/4/5 harf ve yeni maç. Gerçek telefon maçı denenmedi.

## Günlük oyun sıralamalarında botlar
- [x] Beş günlük oyunda her gün değişen sayıda bot gün içine yayılarak sıralamaya girer; ödül görünen sıralamanın birincisine göre verilir, bot birinciyse kimseye verilmez.
- [x] 8 kural testi ve canlı sıralama verisiyle 393/1280 px beş ekran kontrolü geçti; örnek oturum kullanıldı, gerçek hesap ve telefon denenmedi.

## iPhone'da Harf Koşusu sesi
- [x] Zıplama, harf toplama ve Karma kaydırma sesleri iOS'ta diğer efektlerin ses havuzundan çalar; kısma düğmesi zıplama ve portal seslerini de susturur.
- [x] Ses üretim testleri ve iOS taklitli tarayıcıda gerçek oyun kontrolü geçti.
- [ ] Gerçek iPhone'da doğrula: cihaz bu ortamda yok, yeni iOS derlemesi gerekiyor.

## Diz jokeri sesi
- [x] Diz jokeri kullanılırken public/dizjokerSes.mp3 bir kez çalar; web ses havuzu ve Android/iOS ortak ses eşlemesine bağlandı, ses ayarına uyar.
- [x] Ses dosyasının tarayıcıda çaldığı (0,65 sn) ve üç modülde doğru eşlendiği kontrol edildi; derleme hatasız.
- [ ] Gerçek Android/iPhone'da Diz jokeri sesini doğrula: cihaz bu ortamda yok, yeni telefon derlemesi gerekiyor.
