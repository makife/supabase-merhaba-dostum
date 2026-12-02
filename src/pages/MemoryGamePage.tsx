import { homeBackPath } from "@/utils/challengeBackPath";
import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
import { playChallengeWinSound } from "@/utils/challengeWinSound";
import Lottie from "lottie-react";
import { Trophy, ArrowLeft, Clock, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useDailyChallenge } from "@/hooks/useDailyChallenge";
import { ChallengeLeaderboard } from "@/components/ChallengeLeaderboard";
import { useGameMute } from "@/hooks/useGameMute";
import { GameMuteButton } from "@/components/GameMuteButton";
import { useExitGameConfirm } from "@/hooks/useExitGameConfirm";
import { toast } from "sonner";
import MatchBackground from "@/components/MatchBackground";

interface Kart {
  id: number;
  kelime: string;
  tip: "duzgun" | "karisik";
  acik: boolean;
  eslesti: boolean;
  renk: string;
  eslestirmeId: number;
  // Görselin hangi parçasına karşılık geldiği (karıştırılmadan önceki grid pozisyonu)
  gorselParca: number;
}

const GRID_PAIRS = 12; // 12 çift = 24 kart
const SURE = 90;
const TOTAL_IMAGE_SLOTS = 24; // Görseli 24 parçaya böl

// Günlük seed (Europe/Istanbul timezone)
const getDailySeed = (): number => {
  const dateKey = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return hash;
};

// Günlük görsel: 34 görsel, 34 günlük döngü. Her index'in extension'ı ayrı tanımlı.
const OZLU_SOZLER_EXT: string[] = [
  '.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg', // 1-10
  '.jpeg','.jpeg','.jpg', '.jpg', '.jpg',  // 11-15
  '.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg', // 16-25
  '.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg','.jpeg', // 26-34
];
const getDailyImage = (): string => {
  const idx = getDailySeed() % 34;
  return `/ozluSozler/ozluSozler${idx + 1}${OZLU_SOZLER_EXT[idx]}`;
};

// Görselin belirli parçasının background-position stilini hesapla
// gorselParca: 0-23 arası (görselin hangi karesine karşılık geldiği)
const getImageSliceStyle = (
  gorselParca: number,
  imageUrl: string,
  containerCols = 4, // 4x6 = 24 parça (4 sütun, 6 satır)
  containerRows = 6
): React.CSSProperties => {
  const col = gorselParca % containerCols;
  const row = Math.floor(gorselParca / containerCols);
  const xPercent = containerCols === 1 ? 0 : (col / (containerCols - 1)) * 100;
  const yPercent = containerRows === 1 ? 0 : (row / (containerRows - 1)) * 100;

  return {
    backgroundImage: `url(${imageUrl})`,
    backgroundSize: `${containerCols * 100}% ${containerRows * 100}%`,
    backgroundPosition: `${xPercent}% ${yPercent}%`,
  };
};

const WordMemoryGame = () => {
  const navigate = useNavigate();
  const { requestExit, ExitConfirmDialog } = useExitGameConfirm();
  const { muted, playSound } = useGameMute("memory");
  const {
    hasPlayedToday,
    todayScore,
    leaderboard,
    loading: challengeLoading,
    saveScore,
    markAsPlayed,
  } = useDailyChallenge("memory");

  const [kartlar, setKartlar] = useState<Kart[]>([]);
  const [secilenKartlar, setSecilenKartlar] = useState<number[]>([]);
  const [hamle, setHamle] = useState(0);
  const [oyunBitti, setOyunBitti] = useState(false);
  const [gameLoading, setGameLoading] = useState(false);
  const [kalanSure, setKalanSure] = useState(SURE);
  const [oyunBasladi, setOyunBasladi] = useState(false);
  const [wordList, setWordList] = useState<string[]>([]);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [beyinAnim, setBeyinAnim] = useState<any>(null);
  const [gorselHazir, setGorselHazir] = useState(false);

  // Animasyon state: kazanınca kartlar yerlerine kayıyor mu?
  const [puzzleAciliyor, setPuzzleAciliyor] = useState(false);
  const [flipRevealedIds, setFlipRevealedIds] = useState<Set<number>>(new Set());

  // FLIP animasyonu için kart referansları ve ilk pozisyonlar
  const cardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const firstRectsRef = useRef<Record<number, DOMRect>>({});


  const dailyImage = getDailyImage();

  // Her kelimenin gerçek genişliği (em): yazı, karta sığan en büyük boyda çizilir
  const [kelimeEn, setKelimeEn] = useState<Record<string, number>>({});
  const kelimeAnahtari = kartlar.map((k) => k.kelime).join("|");
  useEffect(() => {
    if (!kelimeAnahtari) return;
    let iptal = false;
    const olc = () => {
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx || iptal) return;
      ctx.font = '700 100px "Match Letters", "Comfortaa", sans-serif';
      const en: Record<string, number> = {};
      kelimeAnahtari.split("|").forEach((kelime) => {
        en[kelime] = ctx.measureText(kelime).width / 100;
      });
      setKelimeEn(en);
    };
    olc();
    document.fonts?.load('700 20px "Match Letters"').then(olc).catch(() => {});
    return () => {
      iptal = true;
    };
  }, [kelimeAnahtari]);

  useEffect(() => {
    fetch("/beyinKelimeHafiza.json").then(r => r.json()).then(setBeyinAnim).catch(() => {});
  }, []);

  // Görseli önceden yükle
  useEffect(() => {
    const img = new Image();
    img.src = dailyImage;
    img.onload = () => setGorselHazir(true);
    img.onerror = () => setGorselHazir(true); // Hata olsa da devam et
  }, [dailyImage]);

  // Kart ön yüz renkleri: src/index.css içindeki memory-tone-* sınıfları
  const renkler = Array.from({ length: 8 }, (_, i) => `memory-tone-${i}`);


  useEffect(() => {
    const loadWordList = async () => {
      try {
        const response = await fetch("/wordlist.txt");
        const text = await response.text();
        const words = text
          .split("\n")
          .map((w) => w.trim().toUpperCase())
          .filter((w) => w.length >= 4 && w.length <= 7);
        setWordList(words);
      } catch {
        setWordList([
          "BAHÇE", "KALEM", "DÜNYA", "GÜNEŞ", "DENIZ",
          "YILDIZ", "ÇIÇEK", "KITAP", "PENCERE", "KAHVE",
          "MÜZIK", "OYUN",
        ]);
      }
    };
    loadWordList();
  }, []);

  // Süre sayacı
  useEffect(() => {
    if (!oyunBasladi || oyunBitti || kalanSure <= 0) return;
    const timer = setInterval(() => {
      setKalanSure((prev) => {
        if (prev <= 1) {
          setOyunBitti(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [oyunBasladi, oyunBitti, kalanSure]);

  // Kazanınca puan kaydet + puzzle animasyonunu tetikle
  useEffect(() => {
    if (!oyunBitti) return;
    const kazandi = kartlar.length > 0 && kartlar.every((k) => k.eslesti);
    if (kazandi && hamle > 0) {
      const timeSpent = SURE - kalanSure;
      const rawScore = timeSpent > 0 ? parseFloat((10000 / (timeSpent * hamle)).toFixed(2)) : 0;
      saveScore(rawScore, hamle);
      if (!muted) playChallengeWinSound();
      markAsPlayed();
      toast.success("🎡 Tebrikler! Gün sonunda +1 çark çevirme hakkı kazanacaksın!", { duration: 5000 });

      // Puzzle açılma animasyonunu 600ms sonra başlat (FLIP için ilk rect'leri yakala)
      setTimeout(() => {
        const rects: Record<number, DOMRect> = {};
        Object.entries(cardRefs.current).forEach(([id, el]) => {
          if (el) rects[Number(id)] = el.getBoundingClientRect();
        });
        firstRectsRef.current = rects;
        setFlipRevealedIds(new Set());
        setPuzzleAciliyor(true);
      }, 600);

    }
  }, [oyunBitti]);

  const rastgeleKelimeAl = (adet: number): string[] => {
    if (wordList.length === 0) return [];
    const secilenler: string[] = [];
    const kopyaListe = [...wordList];
    for (let i = 0; i < adet && kopyaListe.length > 0; i++) {
      const randomIndex = Math.floor(Math.random() * kopyaListe.length);
      secilenler.push(kopyaListe[randomIndex]);
      kopyaListe.splice(randomIndex, 1);
    }
    return secilenler;
  };

  const harfleriKaristir = (kelime: string): string => {
    const harfler = kelime.split("");
    let karisik = [...harfler];
    for (let i = 0; i < 5; i++) {
      const idx1 = Math.floor(Math.random() * karisik.length);
      const idx2 = Math.floor(Math.random() * karisik.length);
      [karisik[idx1], karisik[idx2]] = [karisik[idx2], karisik[idx1]];
    }
    if (karisik.join("") === kelime && karisik.length > 1) {
      [karisik[0], karisik[1]] = [karisik[1], karisik[0]];
    }
    return karisik.join("");
  };

  const ilkKartAcildiRef = useRef(false);

  const oyunuBaslat = () => {
    if (wordList.length === 0 || hasPlayedToday) return;
    ilkKartAcildiRef.current = false;
    setPuzzleAciliyor(false);
    setFlipRevealedIds(new Set());
    firstRectsRef.current = {};
    setGameLoading(true);

    const secilenKelimeler = rastgeleKelimeAl(GRID_PAIRS);
    const kartToplamSayisi = GRID_PAIRS * 2; // 24

    // 0-23 arası görsel parça indekslerini karıştır
    const gorselParcalari = Array.from({ length: kartToplamSayisi }, (_, i) => i);
    const karisikParcalar = [...gorselParcalari].sort(() => Math.random() - 0.5);

    const karisikRenkler = Array.from({ length: kartToplamSayisi }, (_, i) =>
      renkler[i % renkler.length]
    ).sort(() => Math.random() - 0.5);

    const yeniKartlar: Kart[] = [];
    secilenKelimeler.forEach((kelime, index) => {
      const karisikKelime = harfleriKaristir(kelime);

      yeniKartlar.push({
        id: index * 2,
        kelime,
        tip: "duzgun",
        acik: false,
        eslesti: false,
        renk: karisikRenkler[index * 2],
        eslestirmeId: index,
        gorselParca: karisikParcalar[index * 2], // Karışık parça ataması
      });
      yeniKartlar.push({
        id: index * 2 + 1,
        kelime: karisikKelime,
        tip: "karisik",
        acik: false,
        eslesti: false,
        renk: karisikRenkler[index * 2 + 1],
        eslestirmeId: index,
        gorselParca: karisikParcalar[index * 2 + 1],
      });
    });

    // Kartları karıştır (grid'deki görsel sırası ≠ gorselParca, bu yüzden görsel dağınık görünür)
    const karisikKartlar = yeniKartlar.sort(() => Math.random() - 0.5);

    setTimeout(() => {
      setKartlar(karisikKartlar);
      setSecilenKartlar([]);
      setHamle(0);
      setOyunBitti(false);
      setKalanSure(SURE);
      setOyunBasladi(true);
      setGameLoading(false);
    }, 500);
  };

  const kartTikla = (kartIndex: number) => {
    if (secilenKartlar.length === 2) return;
    if (kartlar[kartIndex].acik || kartlar[kartIndex].eslesti) return;
    if (oyunBitti) return;

    if (!ilkKartAcildiRef.current) {
      ilkKartAcildiRef.current = true;
      markAsPlayed();
    }

    const yeniKartlar = [...kartlar];
    yeniKartlar[kartIndex].acik = true;
    setKartlar(yeniKartlar);

    const yeniSecilenler = [...secilenKartlar, kartIndex];
    setSecilenKartlar(yeniSecilenler);

    if (yeniSecilenler.length === 2) {
      setHamle(hamle + 1);
      const [birinci, ikinci] = yeniSecilenler;
      if (kartlar[birinci].eslestirmeId === kartlar[ikinci].eslestirmeId) {
        playSound("correctWord");
        setTimeout(() => {
          const eslesmisKartlar = [...yeniKartlar];
          eslesmisKartlar[birinci].eslesti = true;
          eslesmisKartlar[ikinci].eslesti = true;
          setKartlar(eslesmisKartlar);
          setSecilenKartlar([]);
          if (eslesmisKartlar.every((kart) => kart.eslesti)) {
            setOyunBitti(true);
            setOyunBasladi(false);
          }
        }, 600);
      } else {
        playSound("wrongWord");
        setTimeout(() => {
          const kapaliKartlar = [...yeniKartlar];
          kapaliKartlar[birinci].acik = false;
          kapaliKartlar[ikinci].acik = false;
          setKartlar(kapaliKartlar);
          setSecilenKartlar([]);
        }, 1000);
      }
    }
  };

  const kazandi = oyunBitti && kartlar.length > 0 && kartlar.every((k) => k.eslesti);

  // FLIP: puzzleAciliyor true olduğunda kartlar 4x6 grid'e geçer; ilk pozisyondan
  // yeni hedef pozisyona doğru yumuşakça uçar
  useLayoutEffect(() => {
    if (!puzzleAciliyor) return;
    const firstRects = firstRectsRef.current;
    if (!firstRects || Object.keys(firstRects).length === 0) return;

    // Yeni (last) pozisyonları ölç ve invert uygula
    Object.entries(cardRefs.current).forEach(([id, el]) => {
      if (!el) return;
      const first = firstRects[Number(id)];
      if (!first) return;
      const last = el.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      const sx = first.width / Math.max(last.width, 1);
      const sy = first.height / Math.max(last.height, 1);

      el.style.transition = "none";
      el.style.transformOrigin = "top left";
      el.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
    });

    // Sonraki frame'de hedefe doğru kayma animasyonu (kelime yüzleri görünür)
    const slideDuration = 900;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        Object.values(cardRefs.current).forEach((el) => {
          if (!el) return;
          const delay = Math.random() * 180;
          el.style.transition = `transform ${slideDuration}ms cubic-bezier(0.34, 1.2, 0.4, 1) ${delay}ms`;
          el.style.transform = "translate(0px, 0px) scale(1, 1)";
        });
      });
    });

    // Kayma bittikten sonra sırayla (gorselParca 0 → 23) kartları çevir → resim açılsın
    const timeouts: ReturnType<typeof setTimeout>[] = [];
    const startFlipsAfter = slideDuration + 250;
    const sorted = [...kartlar].sort((a, b) => a.gorselParca - b.gorselParca);
    sorted.forEach((kart, i) => {
      timeouts.push(
        setTimeout(() => {
          setFlipRevealedIds((prev) => {
            const next = new Set(prev);
            next.add(kart.id);
            return next;
          });
          playSound("buttonClick");
        }, startFlipsAfter + i * 110)
      );
    });

    return () => timeouts.forEach(clearTimeout);
  }, [puzzleAciliyor]);



  if (challengeLoading) {
    return (
      <div className="kpuzzle-page memory-page fixed inset-0 flex items-center justify-center overflow-hidden">
        <MatchBackground />
        <div className="kpuzzle-spinner relative z-10" />
      </div>
    );
  }

  const goHome = () => {
    playSound("buttonClick");
    navigate(homeBackPath());
  };

  // İki açık kart eşleşmediyse kapanmadan önce sallanır
  const yanlisCift =
    secilenKartlar.length === 2 &&
    kartlar[secilenKartlar[0]]?.eslestirmeId !== kartlar[secilenKartlar[1]]?.eslestirmeId;

  const eslesenCift = kartlar.filter((k) => k.eslesti).length / 2;

  return (
    <div className="kpuzzle-page memory-page fixed inset-0 flex flex-col overflow-hidden">
      <MatchBackground />

      {/* Header */}
      <div className="kpuzzle-header flex-none relative z-30">
        <div className="kpuzzle-content px-4 pt-3 pb-2">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => {
                playSound("buttonClick");
                requestExit(() => navigate(homeBackPath()), !oyunBasladi || oyunBitti);
              }}
              className="match-chip inline-flex items-center"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Geri
            </button>
            <div className="flex items-center gap-2">
              <GameMuteButton gameId="memory" size={40} className="match-chip match-chip-icon" />
              <button
                type="button"
                aria-label="Sıralama"
                onClick={() => setShowLeaderboard(!showLeaderboard)}
                className="match-chip match-chip-icon inline-flex items-center justify-center"
              >
                <Trophy className="w-5 h-5" />
              </button>
            </div>
          </div>
          {(showLeaderboard || kartlar.length === 0) && <h1 className="kpuzzle-title">Kelime Hafıza</h1>}
        </div>
      </div>

      <div className="kpuzzle-content relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden px-4 pb-6">
        {showLeaderboard ? (
          <div className="flex-1 flex flex-col min-h-0 mt-2">
            <div className="kpuzzle-rank-panel flex-1 min-h-0 flex flex-col">
              <ChallengeLeaderboard
                leaderboard={leaderboard}
                title="Günlük Hafıza Sıralaması"
                scrollable
                showCompletionOnly
              />
            </div>
            <button
              type="button"
              onClick={() => setShowLeaderboard(false)}
              className="kpuzzle-action kpuzzle-action-secondary mt-3 shrink-0"
            >
              Oyuna Dön
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 mt-2 flex-1 overflow-y-auto pb-2">
            {/* Start screen */}
            {!oyunBasladi && kartlar.length === 0 && !oyunBitti && (
              <div className="flex flex-col items-center gap-3">
                <div className="kpuzzle-card w-full text-center">
                  {beyinAnim && (
                    <div className="flex justify-center mb-1">
                      <Lottie animationData={beyinAnim} loop autoplay style={{ width: 110, height: 110 }} />
                    </div>
                  )}
                  <p className="kpuzzle-card-lead">Kelimeyi karışık haliyle eşleştir.</p>
                  <p className="kpuzzle-card-text">
                    {GRID_PAIRS} çift, {SURE} saniye. Hepsini bul, gizli görsel açılsın.
                  </p>
                  <div className="kpuzzle-prize">
                    <span>Tamamlama ödülü</span>
                    <strong>+1 çark hakkı</strong>
                  </div>
                </div>

                {hasPlayedToday ? (
                  <div className="kpuzzle-card w-full text-center flex flex-col items-center gap-2">
                    <p className="kpuzzle-card-lead">Bugün oynadın, yarın yine gel.</p>
                    {todayScore != null && todayScore > 0 && <p className="kpuzzle-score">Skor: {todayScore}</p>}
                    <p className="kpuzzle-card-text">Bugün açtığın görsel</p>
                    <div className="memory-daily-image w-full">
                      <img src={dailyImage} alt="Günün özlü sözü" className="w-full h-auto block" loading="lazy" />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      oyunuBaslat();
                      playSound("buttonClick");
                    }}
                    disabled={gameLoading || wordList.length === 0}
                    className="kpuzzle-action w-full"
                  >
                    {gameLoading ? "Hazırlanıyor..." : "Başla"}
                  </button>
                )}

                <button type="button" onClick={goHome} className="kpuzzle-action kpuzzle-action-secondary w-full">
                  Ana Sayfa
                </button>
              </div>
            )}

            {/* Stats */}
            {oyunBasladi && (
              <div className="flex items-center justify-center gap-2 shrink-0">
                <div className={`kpuzzle-stat ${kalanSure <= 10 ? "memory-stat-low" : ""}`}>
                  <Clock size={15} />
                  <span style={{ minWidth: "3ch", display: "inline-block" }}>
                    {Math.floor(kalanSure / 60)}:{(kalanSure % 60).toString().padStart(2, "0")}
                  </span>
                </div>
                <div className="kpuzzle-stat">
                  <span>{hamle} hamle</span>
                </div>
                <div className="kpuzzle-stat">
                  <span>
                    {eslesenCift}/{GRID_PAIRS} çift
                  </span>
                </div>
              </div>
            )}

            {/* Game Over */}
            {oyunBitti && (
              <div className={`kpuzzle-card text-center shrink-0 ${kazandi ? "kpuzzle-card-good" : ""}`}>
                {kazandi ? (
                  <>
                    <Trophy className="kpuzzle-dialog-icon mx-auto" />
                    <p className="kpuzzle-card-lead">Tebrikler!</p>
                    <p className="kpuzzle-card-text">{hamle} hamlede tamamladın.</p>
                    <p className="kpuzzle-score">
                      Skor: {SURE - kalanSure > 0 ? (10000 / ((SURE - kalanSure) * hamle)).toFixed(2) : 0}
                    </p>
                    <p className="kpuzzle-card-text">Gün sonunda +1 çark hakkı kazanacaksın.</p>
                  </>
                ) : (
                  <>
                    <Clock className="kpuzzle-dialog-icon memory-icon-bad mx-auto" />
                    <p className="kpuzzle-card-lead">Süre doldu</p>
                    <p className="kpuzzle-card-text">{eslesenCift} çift eşleştirdin.</p>
                  </>
                )}
              </div>
            )}

            {/* ===================== KART GRİD ===================== */}
            {kartlar.length > 0 && (
              <div className={`memory-grid shrink-0 ${puzzleAciliyor ? "memory-grid-puzzle" : ""}`}>
                {kartlar.map((kart, index) => {
                  // Kart arka yüzü: görselin bu karta düşen karışık parçası
                  const imageSliceStyle = getImageSliceStyle(kart.gorselParca, dailyImage, 4, 6);

                  // Puzzle modunda kartı gorselParca pozisyonuna sabitle (4x6)
                  const puzzlePlacement: React.CSSProperties = puzzleAciliyor
                    ? {
                        gridColumnStart: (kart.gorselParca % 4) + 1,
                        gridRowStart: Math.floor(kart.gorselParca / 4) + 1,
                      }
                    : {};

                  const kelimeYuzu =
                    (!puzzleAciliyor && (kart.acik || kart.eslesti)) ||
                    (puzzleAciliyor && !flipRevealedIds.has(kart.id));
                  const sallan = yanlisCift && secilenKartlar.includes(index);

                  return (
                    <div
                      key={`${kart.kelime}-${kart.id}`}
                      ref={(el) => {
                        cardRefs.current[kart.id] = el;
                      }}
                      onClick={() => !puzzleAciliyor && kartTikla(index)}
                      className="memory-card"
                      style={puzzlePlacement}
                    >
                      <div className={`memory-card-press ${sallan ? "memory-card-wrong" : ""}`}>
                        <div className={`memory-card-flip ${kelimeYuzu ? "memory-card-flipped" : ""}`}>
                          {/* ===== KART ARKASI: Görselin parçası ===== */}
                          <div
                            className={`memory-face memory-back ${puzzleAciliyor ? "memory-back-puzzle" : ""}`}
                            style={imageSliceStyle}
                          >
                            {/* Resim açılmadan önce kapak (oyun ve kayma sırasında) */}
                            {!flipRevealedIds.has(kart.id) && (
                              <div className="memory-cover">
                                <span>?</span>
                              </div>
                            )}
                          </div>

                          {/* ===== KART ÖNÜ: Kelime ===== */}
                          <div
                            className={`memory-face memory-front ${kart.renk} ${
                              kart.eslesti && !puzzleAciliyor ? "memory-front-matched" : ""
                            }`}
                          >
                            <span
                              className="memory-word"
                              style={{ "--mm-fit": kelimeEn[kart.kelime] ?? kart.kelime.length * 0.85 } as React.CSSProperties}
                            >
                              {kart.kelime}
                            </span>
                            {kart.eslesti && !puzzleAciliyor && (
                              <span className="memory-check">
                                <Check size={12} strokeWidth={4} />
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Home button */}
            {oyunBitti && (
              <button type="button" onClick={goHome} className="kpuzzle-action kpuzzle-action-secondary shrink-0">
                Ana Sayfa
              </button>
            )}
          </div>
        )}
      </div>

      {ExitConfirmDialog}
    </div>
  );
};

export default WordMemoryGame;
