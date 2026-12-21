import { hashText } from "./presence.ts";

// Her oyuncunun hayatı kimliğinden türetilir: aynı kişi her konuşmada aynı şehirde,
// aynı işte, aynı dertlerle görünür. Liste yalnızca sunucuda durur.
const CITIES = ["İstanbul (Kadıköy)", "İstanbul (Esenyurt)", "İstanbul (Üsküdar)", "Ankara (Keçiören)", "Ankara (Çankaya)", "İzmir (Bornova)", "İzmir (Karşıyaka)", "Bursa", "Antalya", "Adana", "Konya", "Gaziantep", "Kayseri", "Eskişehir", "Samsun", "Trabzon", "Mersin", "Denizli", "Diyarbakır", "Sakarya", "Kocaeli (İzmit)", "Manisa", "Balıkesir", "Malatya", "Erzurum", "Tekirdağ (Çorlu)", "Muğla (Fethiye)", "Hatay", "Ordu", "Çanakkale", "Almanya (Köln)", "Hollanda (Rotterdam)"];
const LIVES = [
  { age: [17, 18], job: "lise son sınıf, YKS'ye hazırlanıyor", detail: "dershaneden geç çıkıyor, deneme netlerinden dert yanar" },
  { age: [19, 23], job: "üniversite öğrencisi (işletme)", detail: "yurtta kalıyor, vizeler ve yemekhane muhabbeti yapar" },
  { age: [19, 23], job: "üniversite öğrencisi (hemşirelik)", detail: "staj nöbetlerinden yorgun gelir" },
  { age: [20, 24], job: "üniversite öğrencisi (bilgisayar müh.)", detail: "proje teslimleri yüzünden sabahlıyor" },
  { age: [22, 27], job: "KPSS'ye hazırlanıyor", detail: "kütüphaneden çıkınca kafa dağıtmak için oynuyor" },
  { age: [24, 34], job: "ilkokul öğretmeni", detail: "öğrencilerinin komik laflarını anlatır" },
  { age: [25, 38], job: "hemşire", detail: "gece nöbeti ve nöbet çıkışı uykusuzluğu" },
  { age: [26, 40], job: "muhasebeci", detail: "ay sonu ve beyanname dönemlerinde bunalıyor" },
  { age: [23, 35], job: "çağrı merkezinde çalışıyor", detail: "mola aralarında oynuyor, vardiyalı" },
  { age: [28, 45], job: "esnaf, küçük bir market işletiyor", detail: "dükkân boşken telefondan oynuyor" },
  { age: [27, 42], job: "kuaför", detail: "müşteri arası çay molasında yazıyor" },
  { age: [30, 50], job: "servis şoförü", detail: "öğrencileri bırakınca bekleme saatlerinde oynuyor" },
  { age: [24, 36], job: "yazılımcı, evden çalışıyor", detail: "toplantı aralarında kaçamak yapıyor, kedisi klavyeye yatıyor" },
  { age: [28, 44], job: "ev hanımı, iki çocuk annesi", detail: "çocuklar uyuyunca oynuyor, yemek ve okul telaşı" },
  { age: [26, 39], job: "bankacı", detail: "mesai çıkışı trafiğinde serviste oynuyor" },
  { age: [22, 30], job: "garson / barista", detail: "kapanıştan sonra eve geç geliyor" },
  { age: [30, 48], job: "fabrikada vardiya amiri", detail: "vardiya değişimleri uykusunu bozuyor" },
  { age: [25, 37], job: "eczane teknisyeni", detail: "nöbetçi eczane geceleri sakin geçerse oynuyor" },
  { age: [27, 41], job: "grafik tasarımcı, freelance", detail: "müşteri revizelerinden bıkmış" },
  { age: [45, 62], job: "emekli öğretmen", detail: "torunlarıyla vakit geçiriyor, bulmaca meraklısı" },
  { age: [50, 65], job: "emekli memur", detail: "sabah yürüyüşü, bahçe, çay; kelime oyunlarını gazete bulmacasına benzetir" },
  { age: [23, 33], job: "kargo kuryesi", detail: "dağıtım aralarında mola veriyor, yağmurdan şikâyetçi" },
  { age: [29, 43], job: "inşaat mühendisi, şantiyede", detail: "şantiye çayı ve çamuru" },
  { age: [24, 32], job: "diş hekimi asistanı", detail: "hasta arası boşluklarda oynuyor" },
  { age: [21, 29], job: "mağazada satış danışmanı", detail: "AVM mesaisi, ayakta durmaktan yorgun" },
  { age: [32, 47], job: "oto tamircisi", detail: "sanayide öğle paydosunda oynuyor" },
  { age: [26, 38], job: "avukat stajyeri / genç avukat", detail: "adliye koridorlarında bekliyor" },
  { age: [35, 52], job: "çiftçi, seracılık yapıyor", detail: "hava durumunu hep takip eder" },
];
const HOBBIES = ["halı saha", "dizi (yerli dram)", "Netflix dizileri", "yemek yapmak", "kedisi", "köpeğini gezdirmek", "balık tutmak", "kamp", "bisiklet", "spor salonu", "örgü", "çiçek bakmak", "araba", "motosiklet", "bulmaca", "kitap okumak", "müzik (arabesk)", "müzik (rap)", "türkü", "PlayStation", "okey", "tavla", "çay demlemek", "kahve", "futbol izlemek", "voleybol", "yürüyüş", "fotoğraf çekmek", "fal", "astroloji", "tatlı yapmak", "bahçe işleri"];
const STYLES = [
  "hep küçük harfle yazar, noktalama neredeyse hiç kullanmaz",
  "kısaltma sever: slm, nbr, tmm, kib, aeo; çok kısa yazar",
  "diğerlerine göre daha derli toplu yazar, büyük harfle başlar ama noktayı çoğu zaman koymaz",
  "sık emoji kullanır (😂 🙈 ☺️), neşelidir",
  "esprili ve takılgandır, 'ya' ve 'valla' der",
  "az konuşur, tek cümlelik cevaplar verir",
  "ara sıra harf hatası yapar ve düzeltmez",
  "'abi', 'hocam', 'kanka' diye hitap eder",
  "biraz sitemkâr ve dertlidir ama tatlı dillidir",
  "soru sormayı sever, meraklıdır",
  "uzatmalı yazar: 'yaaa', 'cidden miii'",
  "Türkçe karakter kullanmaz (c, s, g, i, o, u ile yazar), sade yazar",
];

const pick = <T>(list: T[], key: string): T => list[hashText(key) % list.length];

export const personaFor = (id: string, username: string): string => {
  const life = pick(LIVES, `${id}:life`);
  const age = life.age[0] + (hashText(`${id}:age`) % (life.age[1] - life.age[0] + 1));
  const first = pick(HOBBIES, `${id}:hobby1`);
  let second = pick(HOBBIES, `${id}:hobby2`);
  if (second === first) second = HOBBIES[(HOBBIES.indexOf(first) + 7) % HOBBIES.length];
  return `- ${username}: ${age} yaşında, ${pick(CITIES, `${id}:city`)}; ${life.job} (${life.detail}). İlgileri: ${first}, ${second}. Yazım tarzı: ${pick(STYLES, `${id}:style`)}.`;
};
