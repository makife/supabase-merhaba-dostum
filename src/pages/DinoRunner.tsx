import { homeBackPath } from "@/utils/challengeBackPath";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";

import { playChallengeWinSound } from "@/utils/challengeWinSound";
import { ArrowLeft, Trophy, X } from "lucide-react";
import MatchBackground from "@/components/MatchBackground";
import Lottie from "lottie-react";
import { useDailyChallenge } from "@/hooks/useDailyChallenge";
import { useGameMute } from "@/hooks/useGameMute";
import { GameMuteButton } from "@/components/GameMuteButton";
import { useExitGameConfirm } from "@/hooks/useExitGameConfirm";
import { toast } from "sonner";
import { playJumpBeep, playGenericTone } from "@/utils/genericBeep";
import { Capacitor } from "@capacitor/core";
import { DIAMOND_BONUS, nextDiamondDelayMs, scoreWithDiamond } from "@/utils/runnerDiamond";

const ROCK_IMAGES = ["/DinoRunners/rocks/rock-grey.webp", "/DinoRunners/rocks/rock-moss.webp", "/DinoRunners/rocks/rock-brown.webp"];
const DIAMOND_SIZE = 30;
const IS_IOS_NATIVE = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";


const DINO_RUNNER_ASSET_VERSION = "20260625-portal-center-entry-fix";

// --- Karakter sprite tanımları ---
type CharacterId = "adventure" | "dinosour" | "jack" | "robot";
const CHARACTERS: Record<CharacterId, { folder: string; runFrames: number; jumpFrames: number; label: string; previewSrc: string }> = {
  adventure: { folder: "adventureSprite", runFrames: 8, jumpFrames: 10, label: "Kaşif", previewSrc: "/DinoRunners/previews/adventure.webp" },
  dinosour:  { folder: "dinosourSprite",  runFrames: 8, jumpFrames: 12, label: "Dinozor", previewSrc: "/DinoRunners/previews/dinosour.webp" },
  jack:      { folder: "jackSprite",      runFrames: 8, jumpFrames: 10, label: "Jack", previewSrc: "/DinoRunners/previews/jack.webp" },
  robot:     { folder: "robotSprite",     runFrames: 8, jumpFrames: 10, label: "Robot", previewSrc: "/DinoRunners/previews/robot.webp" },
};

const DinoCharacterSprite: React.FC<{ character: CharacterId; isJumping: boolean; size: number }> = React.memo(
  ({ character, isJumping, size }) => {
    const cfg = CHARACTERS[character];
    const wrapRef = useRef<HTMLDivElement | null>(null);
    const runRefs = useRef<(HTMLImageElement | null)[]>([]);
    const jumpRefs = useRef<(HTMLImageElement | null)[]>([]);
    const frameRef = useRef(1);
    const jumpingRef = useRef(isJumping);
    const visibleRef = useRef<HTMLImageElement | null>(null);

    const runFrames = Array.from({ length: cfg.runFrames }, (_, i) => i + 1);
    const jumpFrames = Array.from({ length: cfg.jumpFrames }, (_, i) => i + 1);

    // Tüm frameleri önceden decode et → ilk zıplamada GPU/CPU decode hitch'i olmaz
    useEffect(() => {
      let cancelled = false;
      const urls = [
        ...runFrames.map((n) => `/DinoRunners/${cfg.folder}/Run (${n}).webp`),
        ...jumpFrames.map((n) => `/DinoRunners/${cfg.folder}/Jump (${n}).webp`),
      ];
      urls.forEach((src) => {
        const img = new Image();
        img.src = src;
        // decode() tarayıcı desteklemezse sessizce geç
        (img as any).decode?.().catch?.(() => {});
        if (cancelled) img.src = "";
      });
      return () => {
        cancelled = true;
      };
    }, [cfg.folder, cfg.runFrames, cfg.jumpFrames]);

    // Frame gösterimi tamamen imperative: React re-render yok → zıplamada donma yok
    const showFrame = useCallback(() => {
      const list = jumpingRef.current ? jumpRefs.current : runRefs.current;
      const el = list[frameRef.current - 1];
      if (!el || el === visibleRef.current) return;
      if (visibleRef.current) visibleRef.current.style.visibility = "hidden";
      el.style.visibility = "visible";
      visibleRef.current = el;
    }, []);

    useEffect(() => {
      if (jumpingRef.current === isJumping) return;
      jumpingRef.current = isJumping;
      frameRef.current = 1;
      showFrame();
    }, [isJumping, showFrame]);

    useEffect(() => {
      showFrame();
      const id = setInterval(() => {
        const total = jumpingRef.current ? cfg.jumpFrames : cfg.runFrames;
        frameRef.current = frameRef.current >= total ? 1 : frameRef.current + 1;
        showFrame();
      }, 70);
      return () => clearInterval(id);
    }, [character, cfg.jumpFrames, cfg.runFrames, showFrame]);

    const imgStyle: React.CSSProperties = {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      objectFit: "contain",
      userSelect: "none",
      visibility: "hidden",
      transform: "translateZ(0)",
      backfaceVisibility: "hidden",
    };

    return (
      <div ref={wrapRef} style={{ position: "relative", width: size, height: size, pointerEvents: "none" }}>
        {runFrames.map((n, i) => (
          <img
            key={`r${n}`}
            ref={(el) => {
              runRefs.current[i] = el;
            }}
            src={`/DinoRunners/${cfg.folder}/Run (${n}).webp`}
            alt=""
            draggable={false}
            decoding="sync"
            style={imgStyle}
          />
        ))}
        {jumpFrames.map((n, i) => (
          <img
            key={`j${n}`}
            ref={(el) => {
              jumpRefs.current[i] = el;
            }}
            src={`/DinoRunners/${cfg.folder}/Jump (${n}).webp`}
            alt=""
            draggable={false}
            decoding="sync"
            style={imgStyle}
          />
        ))}
      </div>
    );
  },
);
DinoCharacterSprite.displayName = "DinoCharacterSprite";


// --- Parallax arka plan katmanları (her level için, uzak → yakın sırada) ---
type LevelBg = "level1" | "level2" | "level3" | "level4" | "level5" | "level6" | "level7" | "level8";

// 5 katmanlı (1..5.webp) yeni pack'ler için ortak parallax hızları.
// 1 = en uzak (gökyüzü), 5 = en yakın (zemin) varsayımı.
const FIVE_LAYER_SPEEDS = [0.03, 0.15, 0.35, 0.6, 1.0];
const buildFiveLayerConfig = (folder: string) =>
  FIVE_LAYER_SPEEDS.map((speed, i) => ({
    src: `/DinoRunners/${folder}/${i + 1}.webp`,
    speed,
  }));

const PARALLAX_CONFIGS: Record<LevelBg, { src: string; speed: number }[]> = {
  level1: [
    { src: "/DinoRunners/DinoRunnerArkaPlan11/layer07_Sky.webp", speed: 0.03 },
    { src: "/DinoRunners/DinoRunnerArkaPlan11/layer06_Rocks.webp", speed: 0.08 },
    { src: "/DinoRunners/DinoRunnerArkaPlan11/layer05_Hills.webp", speed: 0.18 },
    { src: "/DinoRunners/DinoRunnerArkaPlan11/layer04_Clouds.webp", speed: 0.12 },
    { src: "/DinoRunners/DinoRunnerArkaPlan11/layer03_Hills_Castle.webp", speed: 0.3 },
    { src: "/DinoRunners/DinoRunnerArkaPlan11/layer02_Trees_rocks.webp", speed: 0.55 },
    { src: "/DinoRunners/DinoRunnerArkaPlan11/layer01_Ground.webp", speed: 1.0 },
  ],
  level2: [
    { src: "/DinoRunners/DinoRunnerArkaPlan22/layer07_Sky.webp", speed: 0.03 },
    { src: "/DinoRunners/DinoRunnerArkaPlan22/layer06_Rocks.webp", speed: 0.08 },
    { src: "/DinoRunners/DinoRunnerArkaPlan22/layer05_Clouds.webp", speed: 0.12 },
    { src: "/DinoRunners/DinoRunnerArkaPlan22/layer04_Hills_2.webp", speed: 0.22 },
    { src: "/DinoRunners/DinoRunnerArkaPlan22/layer03_Hills_1.webp", speed: 0.38 },
    { src: "/DinoRunners/DinoRunnerArkaPlan22/layer02_Trees.webp", speed: 0.6 },
    { src: "/DinoRunners/DinoRunnerArkaPlan22/layer01_Ground.webp", speed: 1.0 },
  ],
  level3: [
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer09_Sky.webp", speed: 0.0 },
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer08_Stars_1.webp", speed: 0.04 },
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer07_Stars_2.webp", speed: 0.07 },
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer06_Stars_3.webp", speed: 0.11 },
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer05_Castle.webp", speed: 0.25 },
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer03_Clouds_3.webp", speed: 0.35 },
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer02_Clouds_2.webp", speed: 0.5 },
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer01_Clouds_1.webp", speed: 0.7 },
    { src: "/DinoRunners/DinoRunnerArkaPlan33/layer04_Path.webp", speed: 1.0 },
  ],
  level4: [
    { src: "/DinoRunners/DinoRunnerArkaPlan44/layer06_sky.webp", speed: 0.03 },
    { src: "/DinoRunners/DinoRunnerArkaPlan44/layer05_rocks.webp", speed: 0.12 },
    { src: "/DinoRunners/DinoRunnerArkaPlan44/layer04_clouds.webp", speed: 0.18 },
    { src: "/DinoRunners/DinoRunnerArkaPlan44/layer03_trees.webp", speed: 0.42 },
    { src: "/DinoRunners/DinoRunnerArkaPlan44/layer02_cake.webp", speed: 0.65 },
    { src: "/DinoRunners/DinoRunnerArkaPlan44/layer01_ground.webp", speed: 1.0 },
  ],
  level5: buildFiveLayerConfig("DinoRunnerArkaPlan55"),
  level6: buildFiveLayerConfig("DinoRunnerArkaPlan66"),
  level7: buildFiveLayerConfig("DinoRunnerArkaPlan77"),
  level8: buildFiveLayerConfig("DinoRunnerArkaPlan88"),
};


const ParallaxBackground: React.FC<{
  bg: LevelBg;
  speedRef: React.MutableRefObject<number>;
  multRef: React.MutableRefObject<number>;
}> = ({ bg, speedRef, multRef }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const layersRef = useRef<(HTMLDivElement | null)[]>([]);
  const offsetsRef = useRef<number[]>([]);
  const tileWidthsRef = useRef<number[]>([]); // her katmanın gerçek render genişliği
  const naturalSizeRef = useRef<{ w: number; h: number }[]>([]);
  const config = PARALLAX_CONFIGS[bg];

  // Görüntülerin doğal boyutlarını yükle
  useEffect(() => {
    naturalSizeRef.current = config.map(() => ({ w: 0, h: 0 }));
    tileWidthsRef.current = config.map(() => 0);
    offsetsRef.current = config.map(() => 0);

    config.forEach((layer, i) => {
      const img = new Image();
      img.onload = () => {
        naturalSizeRef.current[i] = { w: img.naturalWidth, h: img.naturalHeight };
        recomputeTileWidths();
      };
      img.src = layer.src;
    });

    const recomputeTileWidths = () => {
      const h = containerRef.current?.clientHeight || window.innerHeight;
      for (let i = 0; i < config.length; i++) {
        const nat = naturalSizeRef.current[i];
        if (nat.h > 0) {
          // backgroundSize: auto 100% => render width = naturalW * (containerH / naturalH)
          tileWidthsRef.current[i] = (nat.w * h) / nat.h;
          const el = layersRef.current[i];
          if (el) el.style.width = `${(containerRef.current?.clientWidth || 600) + tileWidthsRef.current[i]}px`;
        }
      }
    };

    const onResize = () => recomputeTileWidths();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [bg, config]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 16.6667, 3);
      last = now;
      const baseSpeed = speedRef.current * multRef.current;
      for (let i = 0; i < config.length; i++) {
        const tileW = tileWidthsRef.current[i];
        let next = offsetsRef.current[i] + baseSpeed * config[i].speed * dt;
        // Tile genişliğine göre sarmala — kopukluk olmaz
        if (tileW > 0) {
          // negatif kalmasına gerek yok; sadece % al
          next = next % tileW;
          if (next < 0) next += tileW;
        }
        offsetsRef.current[i] = next;
        const el = layersRef.current[i];
        if (el) {
          // Move the cached layer; changing background-position repaints all pixels on WebKit.
          el.style.transform = `translate3d(${-next}px, 0, 0)`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [bg, config, speedRef, multRef]);

  return (
    <div ref={containerRef} style={{ position: "absolute", inset: 0, zIndex: 0, pointerEvents: "none", overflow: "hidden", background: "#000" }}>
      {config.map((layer, i) => (
        <div
          key={layer.src}
          ref={(el) => { layersRef.current[i] = el; }}
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: `url(${layer.src})`,
            backgroundRepeat: "repeat-x",
            backgroundPosition: "0 bottom",
            backgroundSize: "auto 100%",
            willChange: "transform",
          }}
        />
      ))}
    </div>
  );
};


const DinoRunner = () => {
  const routerNavigate = useNavigate();
  const { requestExit, ExitConfirmDialog } = useExitGameConfirm();
  const doNavigate = () => {
    routerNavigate(homeBackPath(), { replace: true });
  };

  // navigate, gameState tanımından sonra aşağıda tanımlanıyor.

  const { hasPlayedToday, todayScore, leaderboard, loading: challengeLoading, saveScore: saveChallengeScore, markAsPlayed } = useDailyChallenge("reaktor");
  const { muted: gameMuted, playSound: playButtonSound } = useGameMute("reaktor");
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [reaktorAnim, setReaktorAnim] = useState<any>(null);
  const [arkaPlanAnim, setArkaPlanAnim] = useState<any>(null);
  const [arkaPlanAnim2, setArkaPlanAnim2] = useState<any>(null);
  const [arkaPlanAnim3, setArkaPlanAnim3] = useState<any>(null);
  const [arkaPlanAnim4, setArkaPlanAnim4] = useState<any>(null);
  const [arkaPlanAnim5, setArkaPlanAnim5] = useState<any>(null);
  const [portalAnim, setPortalAnim] = useState<any>(null);
  const [activeBg, setActiveBg] = useState<LevelBg>("level1");
  const [showLevelUpText, setShowLevelUpText] = useState(false);
  const [levelUpMessage, setLevelUpMessage] = useState("");
  const arkaPlanLottieRef = useRef<any>(null);
  const bgSpeedMultRef = useRef(1); // Parallax bg için ekstra çarpan (portal eşiğinde 0'a iner)
  const portalGecisAudioRef = useRef<HTMLAudioElement | null>(null);
  const playPortalGecisSound = () => {
    if (isMutedRef.current) return;
    try {
      if (!portalGecisAudioRef.current) {
        portalGecisAudioRef.current = new Audio(`/DinoRunnerPortalGecis.mp3?v=${DINO_RUNNER_ASSET_VERSION}`);
        portalGecisAudioRef.current.volume = 0.7;
      }
      const a = portalGecisAudioRef.current;
      a.currentTime = 0;
      a.play().catch(() => {});
    } catch {}
  };

  // Her bg lottie'sinin temel hız çarpanı. ArkaPlan2 JSON içinde yavaşlatıldı,
  // bu yüzden diğer arka planlarla aynı çarpanı kullanıyor.
  const BG_BASE_SPEED: Record<LevelBg, number> = {
    level1: 1,
    level2: 1,
    level3: 1,
    level4: 1,
    level5: 1,
    level6: 1,
    level7: 1,
    level8: 1,
  };

  const computeBgSpeed = (bg: LevelBg, lvl: number) =>
    Math.min((BG_BASE_SPEED[bg] ?? 1) * (1 + (lvl - 1) * 0.2), 4);

  useEffect(() => {
    fetch(`/reaktorKosma.json?v=${DINO_RUNNER_ASSET_VERSION}`).then(r => r.json()).then(setReaktorAnim).catch(() => {});
    fetch(`/DinoRunnerArkaPlanPortal.json?v=${DINO_RUNNER_ASSET_VERSION}`).then(r => r.json()).then(setPortalAnim).catch(() => {});
    (Object.keys(CHARACTERS) as CharacterId[]).forEach((id) => {
      const img = new Image();
      img.src = CHARACTERS[id].previewSrc;
    });
  }, []);

  // --- RENK PALETLERİ ---
  const getRandomGradient = () => {
    const gradients = [
      "linear-gradient(180deg, #1a2a6c 0%, #b21f1f 100%)", // Klasik
      "linear-gradient(180deg, #000428 0%, #004e92 100%)", // Gece
      "linear-gradient(180deg, #16222A 0%, #3A6073 100%)", // Metalik
      "linear-gradient(180deg, #134E5E 0%, #71B280 100%)", // Orman
      "linear-gradient(180deg, #2C3E50 0%, #FD746C 100%)", // Gün Batımı
      "linear-gradient(180deg, #403B4A 0%, #E7E9BB 100%)", // Sisli
      "linear-gradient(180deg, #FF512F 0%, #DD2476 100%)", // Ateş
    ];
    return gradients[Math.floor(Math.random() * gradients.length)];
  };

  // --- OYUN STATE'LERİ ---
  const [gameState, setGameState] = useState("waiting");
  const navigate = () => requestExit(doNavigate, gameState !== "playing");
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId | null>(null);
  const [showCharacterPicker, setShowCharacterPicker] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [completedWords, setCompletedWords] = useState<string[]>([]);
  // Level ve Görünüm State'leri
  const [level, setLevel] = useState(1);
  const [bgGradient, setBgGradient] = useState("linear-gradient(180deg, #1a2a6c 0%, #b21f1f 100%)");

  // Fiziksel Render State'leri - TEK BATCH STATE
  const [renderState, setRenderState] = useState({
    dinoX: 50,
    dinoY: 0,
    dinoRotation: 0,
    dinoOpacity: 1,
    obstacles: [] as any[],
    letters: [] as any[],
    diamonds: [] as any[],
    clouds: [] as any[],
    groundOffset: 0,
    portal: null as null | { x: number },
    entryPortal: null as null | { x: number },
  });

  // --- KELİME VE FEEDBACK SİSTEMİ ---
  const [wordList, setWordList] = useState<string[]>([]);
  const [targetWord, setTargetWord] = useState("");
  
  // YENİ: Hangi indekslerin toplandığını tutan Set (Sıralı değil, slot bazlı)
  const [collectedIndices, setCollectedIndices] = useState<Set<number>>(new Set());
  
  const [wordNotification, setWordNotification] = useState("");
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "fail" } | null>(null);

  // --- OYUN MOTORU REF'LERİ ---
  const gameStateRef = useRef("waiting");
  const dinoXRef = useRef(50);
  const dinoYRef = useRef(0);
  const dinoRotationRef = useRef(0);
  const velocityRef = useRef(0);
  const speedRef = useRef(4);
  const obstaclesRef = useRef([]);
  const lettersRef = useRef([]);
  const diamondsRef = useRef<any[]>([]);
  const nextDiamondTimeRef = useRef(0);
  const diamondPopupTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const [diamondPopup, setDiamondPopup] = useState<number | null>(null);
  const cloudsRef = useRef([]);
  const scoreRef = useRef(0);
  const isMutedRef = useRef(false);
  const groundOffsetRef = useRef(0);

  // Kelime Mantığı Ref'leri
  const targetWordRef = useRef("");
  const collectedIndicesRef = useRef<Set<number>>(new Set());
  const wordsClearedRef = useRef(0);
  const completedWordsRef = useRef<string[]>([]);
  const wordBonusRef = useRef(0);
  const spawnIndexRef = useRef(0);

  const nextObstacleTimeRef = useRef(0);
  const lastObstacleKindRef = useRef<"ceiling" | "ground" | null>(null);
  const sameKindStreakRef = useRef(0);
  const nextLetterTimeRef = useRef(0);
  const gameLoopRef = useRef<number>();
  const lastFrameTimeRef = useRef<number>(0);
  const movingElementsRef = useRef(new Map<string, HTMLDivElement>());
  const renderSignatureRef = useRef("");
  const bindMovingElement = (key: string, el: HTMLDivElement | null) => {
    if (el) movingElementsRef.current.set(key, el);
    else movingElementsRef.current.delete(key);
  };

  // Portal Ref'leri: her 500 puanda sağ portal, sonraki level başlangıcında sol portal
  const levelRef = useRef(1);
  const portalTriggeredRef = useRef(false); // Portal spawn gecikmesi sırasında tekrar kurulum olmasın
  const nextPortalScoreRef = useRef(750);
  const portalRef = useRef<{ x: number; targetLevel: number } | null>(null);
  const entryPortalRef = useRef<{ x: number } | null>(null);
  const entryAnimationRef = useRef<{ startTime: number; fromX: number; toX: number; fromY: number; toY: number; duration: number } | null>(null);
  const exitFadeRef = useRef(0); // 0 → 1, reaktör çıkış portalından geçerken artar
  const pendingLevelRef = useRef(2);
  const levelUpTimeoutRef = useRef<any>(null);
  const PORTAL_WIDTH = 300;
  const PORTAL_VERTICAL_OVERSCAN = 24;
  const PORTAL_DOOR_CENTER_RATIO = 0.63;
  const ENTRY_PORTAL_X = -PORTAL_WIDTH * PORTAL_DOOR_CENTER_RATIO;
  const ENTRY_DINO_START_X = 4;
  // Üst leveldeki giriş portalı dikeyde yukarı kaydırılır;
  // reaktör portalın merkezinden görünmez başlayıp yere doğru fade-in ile düşer.
  const ENTRY_PORTAL_Y_OFFSET = 180;

  const PRAISE_WORDS = [
    "🫵", "Süper", "Çok iyi!", "👏", 
    "👌", "Güzel", "👍", "💯", 
    "İyi", "🤙"
  ];

  // --- AYARLAR ---
  const GRAVITY = 0.6;
  const JUMP_FORCE = 10;
  const GAME_WIDTH = 600;
  const GAME_HEIGHT = 350;
  const GROUND_HEIGHT = 30;
  const DINO_LEFT = 50;
  const DINO_WIDTH = 40;
  const DINO_HEIGHT = 40;
  const OBSTACLE_WIDTH = 30;
  const LETTER_SIZE = 35;

  const getBgForLevel = (lvl: number): LevelBg => {
    if (lvl <= 1) return "level1";
    if (lvl === 2) return "level2";
    if (lvl === 3) return "level3";
    if (lvl === 4) return "level4";
    if (lvl === 5) return "level5";
    if (lvl === 6) return "level6";
    if (lvl === 7) return "level7";
    return "level8";
  };


  const restoreBackgroundSpeed = (targetLevel = levelRef.current) => {
    const bg = getBgForLevel(targetLevel);
    if (arkaPlanLottieRef.current) arkaPlanLottieRef.current.setSpeed(computeBgSpeed(bg, targetLevel));
    // Parallax arka plan çarpanını anında geri aç
    bgSpeedMultRef.current = 1;
  };

  // Arka planı, portalın oyuncuya yaklaşma oranıyla orantılı olarak yavaşlatır.
  // Portal sağdan girip reaktör merkezine ulaştığında çarpan 0 olur.
  const updateBgMultFromPortal = (portalX: number, reactorCenterX: number) => {
    const startX = GAME_WIDTH; // portal spawn x
    const endX = reactorCenterX; // hedef (level geçişi)
    const range = Math.max(1, startX - endX);
    const progress = Math.min(Math.max((startX - portalX) / range, 0), 1); // 0 → 1
    const mult = 1 - progress; // 1 → 0 doğrusal
    bgSpeedMultRef.current = mult;
    if (arkaPlanLottieRef.current) {
      const startSpeed = computeBgSpeed(getBgForLevel(levelRef.current), levelRef.current);
      arkaPlanLottieRef.current.setSpeed(startSpeed * mult);
    }
  };

  useEffect(() => {
    // NOT: Burada ayrı bir AudioContext AÇMIYORUZ. iOS'ta ikinci bir context
    // AVAudioSession'ı resetliyor ve sayfadan çıkınca arka plan müziği kesilip
    // bir süre sonra sıradaki parçadan başlıyor. Tüm tonlar paylaşımlı
    // genericBeep context'i üzerinden çalınır.



    fetch("/wordlist.txt")
      .then((r) => r.text())
      .then((t) =>
        setWordList(
          t.split("\n")
           .map((w) => w.trim().toUpperCase())
           .filter((w) => w.length >= 6 && w.length <= 8),
        ),
      )
      .catch(() => setWordList(["REAKTÖR", "FİSYON", "URANYUM", "KARBON", "PLUTONYUM"]));
  }, []);

  useEffect(() => {
    targetWordRef.current = targetWord;
  }, [targetWord]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // GameMuteButton toggle → local mute ile senkron (oyun içi jenerik sesler dahil)
  useEffect(() => {
    setIsMuted(gameMuted);
  }, [gameMuted]);

  useEffect(() => {
    levelRef.current = level;
  }, [level]);

  const toggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const playSound = (freq, type = "sine", vol = 0.1) => {
    if (isMutedRef.current) return;
    playGenericTone(freq, type as OscillatorType, vol);
  };


  const pickNewWord = useCallback(() => {
    if (wordList.length === 0) return;
    const newWord = wordList[Math.floor(Math.random() * wordList.length)];

    setTargetWord(newWord);
    
    // Set'i sıfırla
    setCollectedIndices(new Set());
    collectedIndicesRef.current = new Set();
    
    setWordNotification(`HEDEF: ${newWord}`);
    setTimeout(() => setWordNotification(""), 2000);

    targetWordRef.current = newWord;
    spawnIndexRef.current = 0;
    nextLetterTimeRef.current = Date.now() + 1000;
  }, [wordList]);

  const showFeedback = (isSuccess: boolean) => {
    if (isSuccess) {
      const randomPraise = PRAISE_WORDS[Math.floor(Math.random() * PRAISE_WORDS.length)];
      setFeedback({ text: randomPraise, type: "success" });
      playSound(800, "square", 0.2);
    } else {
      setFeedback({ text: "Olmadı!", type: "fail" });
      playSound(150, "sawtooth", 0.3);
    }
    setTimeout(() => setFeedback(null), 1500);
  };

  // Refs to read latest values inside callbacks/event listeners
  const hasPlayedTodayRef = useRef(false);
  const challengeLoadingRef = useRef(true);
  useEffect(() => { hasPlayedTodayRef.current = hasPlayedToday; }, [hasPlayedToday]);
  useEffect(() => { challengeLoadingRef.current = challengeLoading; }, [challengeLoading]);

  const startGame = () => {
    // Block if challenge data is still loading or already played today
    if (challengeLoadingRef.current) return;
    if (hasPlayedTodayRef.current) return;
    // Mark immediately (also flips local state synchronously)
    hasPlayedTodayRef.current = true;
    markAsPlayed();

    gameStateRef.current = "playing";

    dinoXRef.current = ENTRY_DINO_START_X;
    dinoRotationRef.current = 0;
    velocityRef.current = 0;
    speedRef.current = 2;
    scoreRef.current = 0;
    lastFrameTimeRef.current = 0;
    renderSignatureRef.current = "";
    setScore(0);
    
    // Level Sıfırlama
    setLevel(1);
    levelRef.current = 1;
    wordsClearedRef.current = 0;
    setBgGradient("linear-gradient(180deg, #1a2a6c 0%, #b21f1f 100%)");
    if (arkaPlanLottieRef.current) arkaPlanLottieRef.current.setSpeed(1);

    // Level 2 Portal Sıfırlama
    setActiveBg("level1");
    portalTriggeredRef.current = false;
    nextPortalScoreRef.current = 750;
    portalRef.current = null;
    exitFadeRef.current = 0;

    // Giriş portalı (level 1 için de portaldan giriş yap)
    entryPortalRef.current = { x: ENTRY_PORTAL_X };
    const portalCenterDinoY = GAME_HEIGHT / 2 - DINO_HEIGHT / 2 - GROUND_HEIGHT + ENTRY_PORTAL_Y_OFFSET;
    dinoYRef.current = portalCenterDinoY;
    entryAnimationRef.current = {
      startTime: performance.now(),
      fromX: ENTRY_DINO_START_X,
      toX: DINO_LEFT,
      fromY: portalCenterDinoY,
      toY: 0,
      duration: 1400,
    };

    if (levelUpTimeoutRef.current) clearTimeout(levelUpTimeoutRef.current);
    setShowLevelUpText(false);
    setLevelUpMessage("");

    completedWordsRef.current = [];
    setCompletedWords([]);
    wordBonusRef.current = 0;
    obstaclesRef.current = [];
    lastObstacleKindRef.current = null;
    sameKindStreakRef.current = 0;
    lettersRef.current = [];
    diamondsRef.current = [];
    nextDiamondTimeRef.current = Date.now() + nextDiamondDelayMs();
    cloudsRef.current = [];
    setRenderState({
      dinoX: ENTRY_DINO_START_X,
      dinoY: portalCenterDinoY,
      dinoRotation: 0,
      dinoOpacity: 0,
      obstacles: [],
      letters: [],
      diamonds: [],
      clouds: [],
      groundOffset: 0,
      portal: null,
      entryPortal: entryPortalRef.current,
    });
    setFeedback(null);

    nextObstacleTimeRef.current = Date.now() + 1800;

    pickNewWord();
    playPortalGecisSound();
    playSound(440, "triangle");
    setGameState("playing");
  };

  const startLevel = (targetLevel: number) => {
    playButtonSound("buttonClick");
    playPortalGecisSound();
    const targetBg = getBgForLevel(targetLevel);
    setActiveBg(targetBg);
    setLevel(targetLevel);
    levelRef.current = targetLevel;
    wordsClearedRef.current = 0;
    restoreBackgroundSpeed(targetLevel);
    setBgGradient(getRandomGradient());

    obstaclesRef.current = [];
    lettersRef.current = [];
    diamondsRef.current = [];
    nextDiamondTimeRef.current = Date.now() + nextDiamondDelayMs();
    lastObstacleKindRef.current = null;
    sameKindStreakRef.current = 0;
    portalRef.current = null;
    portalTriggeredRef.current = false;
    exitFadeRef.current = 0;
    entryPortalRef.current = { x: ENTRY_PORTAL_X };
    dinoXRef.current = ENTRY_DINO_START_X;
    // Portalın dikey ortasından çıksın: portal yukarı kaydırıldığı için dinoY de yukarı kayar
    const portalCenterDinoY = GAME_HEIGHT / 2 - DINO_HEIGHT / 2 - GROUND_HEIGHT + ENTRY_PORTAL_Y_OFFSET;
    dinoYRef.current = portalCenterDinoY;
    velocityRef.current = 0;
    entryAnimationRef.current = {
      startTime: performance.now(),
      fromX: ENTRY_DINO_START_X,
      toX: DINO_LEFT,
      fromY: portalCenterDinoY,
      toY: 0,
      duration: 1400,
    };
    nextObstacleTimeRef.current = Date.now() + 1800;
    nextLetterTimeRef.current = Date.now() + 1400;
    lastFrameTimeRef.current = 0;

    setRenderState((prev) => ({
      ...prev,
      dinoX: ENTRY_DINO_START_X,
      dinoY: portalCenterDinoY,
      dinoOpacity: 0,
      obstacles: [],
      letters: [],
      diamonds: [],
      portal: null,
      entryPortal: entryPortalRef.current,
    }));

    pickNewWord();

    gameStateRef.current = "playing";
    setGameState("playing");
  };

  useEffect(() => {
    if (!arkaPlanLottieRef.current) return;
    const id = requestAnimationFrame(() => {
      arkaPlanLottieRef.current?.setSpeed(computeBgSpeed(activeBg, level));
    });
    return () => cancelAnimationFrame(id);
  }, [activeBg, level]);

  const handleJump = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    // Zıplama sadece aktif oyunda çalışsın; oyunu başlatma görevi BAŞLA butonlarına kalsın.
    if (gameStateRef.current !== "playing") return;
    velocityRef.current = JUMP_FORCE;
    // Ses, input frame'ini bloklamasın: fizik hemen uygulanır, ses bir sonraki
    // frame'den sonra (idle) çalınır. Böylece basış anında donma olmaz.
    if (!isMutedRef.current) {
      const fire = () => playJumpBeep();
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(fire, 0));
      else setTimeout(fire, 0);
    }
  };


  const checkCollision = (rect1, rect2) => {
    return (
      rect1.x < rect2.x + rect2.width &&
      rect1.x + rect1.width > rect2.x &&
      rect1.y < rect2.y + rect2.height &&
      rect1.y + rect1.height > rect2.y
    );
  };

  // --- GAME LOOP ---
  const gameLoop = (timestamp?: number) => {
    if (gameStateRef.current !== "playing") return;

    // Delta-time hesaplama (iOS WebView ilk frame'lerde düşük FPS verir, bu normalize eder)
    const now = timestamp || performance.now();
    if (lastFrameTimeRef.current === 0) lastFrameTimeRef.current = now;
    const rawDelta = now - lastFrameTimeRef.current;
    lastFrameTimeRef.current = now;
    // 60fps = 16.67ms referans, max 3 frame atlama (50ms) ile sınırla
    const dt = Math.min(rawDelta, 50) / 16.667;

    // Fizik (delta-time normalized) — entry animasyonu sırasında yerçekimi devre dışı
    if (!entryAnimationRef.current) {
      velocityRef.current -= GRAVITY * dt;
      dinoYRef.current += velocityRef.current * dt;
      if (dinoYRef.current <= 0) {
        dinoYRef.current = 0;
        velocityRef.current = 0;
      }
      if (dinoYRef.current > GAME_HEIGHT - DINO_HEIGHT) {
        dinoYRef.current = GAME_HEIGHT - DINO_HEIGHT;
        velocityRef.current = -2;
      }
    }

    dinoRotationRef.current += speedRef.current * 4 * dt;
    speedRef.current += 0.001 * dt;

    if (entryAnimationRef.current) {
      const entry = entryAnimationRef.current;
      const progress = Math.min((now - entry.startTime) / entry.duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      dinoXRef.current = entry.fromX + (entry.toX - entry.fromX) * eased;
      dinoYRef.current = entry.fromY + (entry.toY - entry.fromY) * eased;
      if (progress >= 1) {
        dinoXRef.current = entry.toX;
        dinoYRef.current = entry.toY;
        velocityRef.current = 0;
        entryAnimationRef.current = null;
        entryPortalRef.current = null;
      }
    }

    groundOffsetRef.current = (groundOffsetRef.current + speedRef.current * dt) % 40;

    const dinoRect = {
      x: dinoXRef.current + 5,
      y: dinoYRef.current + 5,
      width: DINO_WIDTH - 10,
      height: DINO_HEIGHT - 10,
    };

    // Engeller (in-place update, düşük GC, delta-time normalized)
    for (let i = obstaclesRef.current.length - 1; i >= 0; i--) {
      obstaclesRef.current[i].x -= speedRef.current * dt;
      if (obstaclesRef.current[i].x <= -OBSTACLE_WIDTH) obstaclesRef.current.splice(i, 1);
    }

    if (Date.now() > nextObstacleTimeRef.current) {
      // Karışık dağılım: temel oran %45 tavan / %55 zemin,
      // aynı tip 2 kez üst üste geldiyse 3.'sünde tipi zorla değiştir,
      // 1 kez üst üste geldiyse karşı tipe doğru ağırlık ver.
      const last = lastObstacleKindRef.current;
      const streak = sameKindStreakRef.current;
      let isCeiling: boolean;
      if (last && streak >= 2) {
        // 2 aynı tip arka arkaya geldi → kesin değiştir
        isCeiling = last !== "ceiling";
      } else if (last && streak === 1) {
        // 1 aynı tip → karşıya %75 ağırlık
        isCeiling = last === "ceiling" ? Math.random() < 0.25 : Math.random() < 0.75;
      } else {
        isCeiling = Math.random() < 0.45;
      }
      const kind: "ceiling" | "ground" = isCeiling ? "ceiling" : "ground";
      sameKindStreakRef.current = last === kind ? streak + 1 : 1;
      lastObstacleKindRef.current = kind;
      if (isCeiling) {
        const height = 20 + Math.floor(Math.random() * 111); // 20-130
        obstaclesRef.current.push({
          id: Math.random(),
          x: GAME_WIDTH,
          y: GAME_HEIGHT - GROUND_HEIGHT - height, // tavandan sarkar
          width: OBSTACLE_WIDTH,
          height,
          type: "ceiling",
          rock: 2,
        });
      } else {
        const height = 20 + Math.floor(Math.random() * 111); // 20-130
        const type = height <= 45 ? "short" : height >= 100 ? "tall" : "box";
        obstaclesRef.current.push({
          id: Math.random(),
          x: GAME_WIDTH,
          y: 0,
          width: OBSTACLE_WIDTH,
          height,
          type: type,
          rock: Math.floor(Math.random() * ROCK_IMAGES.length),
        });
      }
      nextObstacleTimeRef.current = Date.now() + 1000 + Math.random() * 1500;
    }

    for (let obs of obstaclesRef.current) {
      const obsRect = { x: obs.x + 5, y: obs.y, width: obs.width - 10, height: obs.height - 5 };
      if (checkCollision(dinoRect, obsRect)) {
        setGameState("gameOver");
        gameStateRef.current = "gameOver";
        playSound(150, "sawtooth", 0.5);
        const letterScore = Math.floor(scoreRef.current);
        const wordBonus = wordBonusRef.current;
        const finalScore = letterScore + wordBonus;
        setScore(finalScore);
        if (finalScore > highScore) setHighScore(finalScore);
        // Save to daily challenge
        if (!isMutedRef.current) playChallengeWinSound();
        saveChallengeScore(finalScore, completedWordsRef.current.length).then((saved) => {

          if (saved) {
            toast.success(`🎯 Challenge puanın kaydedildi: ${finalScore}`);
          }
        });
        return;
      }
    }
    // obstacles updated via ref, will batch render below

    // --- PORTAL: Her 500 puanda sağdan portal belirir, merkeze girince level atlanır ---
    const currentTotalScore = Math.floor(scoreRef.current) + wordBonusRef.current;
    if (!portalTriggeredRef.current && !portalRef.current && currentTotalScore >= nextPortalScoreRef.current) {
      portalTriggeredRef.current = true;
      const targetLevel = levelRef.current + 1;
      obstaclesRef.current = [];
      lettersRef.current = [];
      diamondsRef.current = [];
      nextDiamondTimeRef.current = Date.now() + 5000 + nextDiamondDelayMs();
      nextObstacleTimeRef.current = Date.now() + 5000;
      nextLetterTimeRef.current = Date.now() + 5000;
      // Arka plan, portal sağdan gelmeye başladığında oransal olarak yavaşlayacak.
      setTimeout(() => {
        if (gameStateRef.current === "playing") {
          portalRef.current = { x: GAME_WIDTH, targetLevel };
        }
      }, 900);
    }

    if (portalRef.current) {
      portalRef.current.x -= speedRef.current * dt;

      const portalDoorCenterX = portalRef.current.x + PORTAL_WIDTH * PORTAL_DOOR_CENTER_RATIO;
      const reactorCenterX = dinoXRef.current + DINO_WIDTH / 2;
      updateBgMultFromPortal(portalDoorCenterX, reactorCenterX);

      // Reaktör portal kapısına yaklaştıkça yavaşça solar (fade-out)
      const fadeStart = portalDoorCenterX - DINO_WIDTH / 2;
      const fadeEnd = portalDoorCenterX + DINO_WIDTH;
      const fadeRange = Math.max(1, fadeEnd - fadeStart);
      exitFadeRef.current = Math.min(Math.max((reactorCenterX - fadeStart) / fadeRange, 0), 1);

      // Reaktör tamamen solduktan sonra level atlasın
      if (reactorCenterX >= portalDoorCenterX + DINO_WIDTH) {
        const reachedLevel = portalRef.current.targetLevel;
        portalRef.current = null;
        playPortalGecisSound();
        pendingLevelRef.current = reachedLevel;
        nextPortalScoreRef.current += 750;
        gameStateRef.current = "transition";
        setGameState("transition");
        setLevelUpMessage(`🎉 Tebrikler ${reachedLevel}. Levele geçtiniz!`);
        setShowLevelUpText(true);
        playSound(900, "sine", 0.3);
        levelUpTimeoutRef.current = setTimeout(() => {
          setShowLevelUpText(false);
          setGameState("levelStart");
        }, 2200);
        return;
      } else if (portalRef.current.x < -PORTAL_WIDTH) {
        // Güvenlik: bir şekilde çarpışma tetiklenmeden ekranı terk ederse temizle
        portalRef.current = null;
        portalTriggeredRef.current = false;
        restoreBackgroundSpeed();
      }
    }

    // Harfler (in-place update, düşük GC)
    for (let i = lettersRef.current.length - 1; i >= 0; i--) {
      lettersRef.current[i].x -= speedRef.current * dt;
      if (lettersRef.current[i].x <= -LETTER_SIZE) lettersRef.current.splice(i, 1);
    }

    const currentWord = targetWordRef.current;

    if (currentWord && spawnIndexRef.current < currentWord.length && Date.now() > nextLetterTimeRef.current) {
      const charToSpawn = currentWord[spawnIndexRef.current];

      // Engellerle çakışmayan bir Y konumu bul.
      // Engeller ve harfler aynı hızda hareket ettiği için spawn anındaki
      // dikey çakışma kalıcı olur; o yüzden mevcut engellerin yakınında
      // (yatay olarak spawn noktasına yakın) olanların Y bandını dışla.
      const spawnX = GAME_WIDTH;
      // Geniş yatay pencere: yakın zamanda spawn edilen engelleri de yakala
      // (aynı hızda olduklarından yatay mesafe sabit kalır, kalıcı çakışma riski var)
      const HORIZONTAL_SAFETY = 80;
      const dangerObstacles = obstaclesRef.current.filter((o: any) => {
        return o.x + o.width + HORIZONTAL_SAFETY > spawnX - LETTER_SIZE &&
               o.x < spawnX + LETTER_SIZE + HORIZONTAL_SAFETY;
      });

      // Yakında bir engel spawn olacaksa (aynı hız → sabit yakın mesafe oluşur)
      // harf spawnını biraz ertele ki engelle çakışmasın.
      const msUntilNextObstacle = nextObstacleTimeRef.current - Date.now();
      let skipSpawn = false;
      if (msUntilNextObstacle >= 0 && msUntilNextObstacle < 350) {
        nextLetterTimeRef.current = Date.now() + 400;
        skipSpawn = true;
      }

      let randomY = 0;
      let foundClearY = false;
      if (!skipSpawn) {
        const yMin = 30;
        const yMax = 180;
        randomY = yMin + Math.random() * (yMax - yMin);
        // En fazla 20 deneme yap; engelle çakışmayan Y bul
        for (let attempt = 0; attempt < 20; attempt++) {
          const collides = dangerObstacles.some((o: any) => {
            return randomY < o.y + o.height + 6 && randomY + LETTER_SIZE + 6 > o.y;
          });
          if (!collides) { foundClearY = true; break; }
          randomY = yMin + Math.random() * (yMax - yMin);
        }

        // Hiç temiz Y bulunamadıysa şu an spawn etme, kısa süre sonra tekrar dene
        if (!foundClearY) {
          nextLetterTimeRef.current = Date.now() + 300;
          skipSpawn = true;
        }
      }

      if (!skipSpawn) {
        lettersRef.current.push({
          id: Math.random(),
          x: spawnX,
          y: randomY,
          char: charToSpawn,
          indexInWord: spawnIndexRef.current,
          width: LETTER_SIZE,
          height: LETTER_SIZE,
          collected: false,
        });
        spawnIndexRef.current++;
        nextLetterTimeRef.current = Date.now() + 800 + Math.random() * 600;
      }
    }


    // Harf Toplama (Set Mantığı)
    lettersRef.current.forEach((letter) => {
      if (letter.collected) return;
      const hitBox = { x: letter.x - 15, y: letter.y - 15, width: letter.width + 30, height: letter.height + 30 };
      
      if (checkCollision(dinoRect, hitBox)) {
        letter.collected = true;
        playSound(1000, "square", 0.1);
        
        // Her toplanan harf = 10 puan
        scoreRef.current += 10;

        // Yeni: Set güncelleme
        const newSet = new Set(collectedIndicesRef.current);
        newSet.add(letter.indexInWord);
        collectedIndicesRef.current = newSet;
        setCollectedIndices(new Set(newSet));
      }
    });

    const activeLetters = lettersRef.current.filter((l) => !l.collected);

    // Pembe elmas: rastgele mesafelerde çıkar, toplanınca ekstra puan verir
    for (let i = diamondsRef.current.length - 1; i >= 0; i--) {
      const d = diamondsRef.current[i];
      d.x -= speedRef.current * dt;
      if (d.x <= -DIAMOND_SIZE) { diamondsRef.current.splice(i, 1); continue; }
      const hitBox = { x: d.x - 12, y: d.y - 12, width: DIAMOND_SIZE + 24, height: DIAMOND_SIZE + 24 };
      if (checkCollision(dinoRect, hitBox)) {
        diamondsRef.current.splice(i, 1);
        scoreRef.current = scoreWithDiamond(scoreRef.current);
        playSound(1320, "sine", 0.15);
        setDiamondPopup(d.id);
        clearTimeout(diamondPopupTimerRef.current);
        diamondPopupTimerRef.current = setTimeout(() => setDiamondPopup(null), 900);
      }
    }
    if (!portalTriggeredRef.current && !portalRef.current && Date.now() > nextDiamondTimeRef.current) {
      const blockers = [...obstaclesRef.current, ...lettersRef.current].filter((o: any) => o.x + o.width + 80 > GAME_WIDTH - DIAMOND_SIZE);
      const msUntilNextObstacle = nextObstacleTimeRef.current - Date.now();
      let y = -1;
      if (!(msUntilNextObstacle >= 0 && msUntilNextObstacle < 350)) {
        for (let attempt = 0; attempt < 20 && y < 0; attempt++) {
          const candidate = 40 + Math.random() * 140;
          if (!blockers.some((o: any) => candidate < o.y + o.height + 8 && candidate + DIAMOND_SIZE + 8 > o.y)) y = candidate;
        }
      }
      if (y >= 0) {
        diamondsRef.current.push({ id: Math.random(), x: GAME_WIDTH, y });
        nextDiamondTimeRef.current = Date.now() + nextDiamondDelayMs();
      } else {
        nextDiamondTimeRef.current = Date.now() + 400;
      }
    }
    // letters updated via ref, will batch render below

    // Kelime Bitiş Kontrolü
    if (currentWord && spawnIndexRef.current >= currentWord.length && activeLetters.length === 0) {
      
      const isWordComplete = collectedIndicesRef.current.size === currentWord.length;

      if (isWordComplete) {
        // Track completed word for bonus scoring
        completedWordsRef.current.push(currentWord);
        wordBonusRef.current += currentWord.length * 10;
        setCompletedWords([...completedWordsRef.current]);
        showFeedback(true);
        
        wordsClearedRef.current += 1;

      } else {
        showFeedback(false);
      }
      pickNewWord();
    }

    // Bulutlar kaldırıldı - gereksiz DOM + paint yükü

    // --- HER FRAME RENDER (60FPS) ---
    // Entry animasyonu sırasında reaktör görünmezden görünür hale gelir
    let dinoOpacity = 1;
    if (entryAnimationRef.current) {
      const ea = entryAnimationRef.current;
      const p = Math.min((performance.now() - ea.startTime) / ea.duration, 1);
      dinoOpacity = Math.min(1, p * 1.2);
    }
    // Çıkış portalından geçerken solma
    if (exitFadeRef.current > 0) {
      dinoOpacity = Math.min(dinoOpacity, 1 - exitFadeRef.current);
    }
    const move = (key: string, x: number, y: number) => {
      const el = movingElementsRef.current.get(key);
      if (el) el.style.transform = `translate3d(${x}px, ${-(y + GROUND_HEIGHT)}px, 0)`;
    };
    move("reactor", dinoXRef.current, dinoYRef.current);
    const reactor = movingElementsRef.current.get("reactor");
    if (reactor) {
      if (!selectedCharacter) reactor.style.transform += ` rotate(${dinoRotationRef.current}deg)`;
      reactor.style.opacity = String(dinoOpacity);
    }
    for (const o of obstaclesRef.current) move(`obstacle:${o.id}`, o.x, o.y);
    for (const l of activeLetters) move(`letter:${l.id}`, l.x, l.y);
    for (const d of diamondsRef.current) move(`diamond:${d.id}`, d.x, d.y);
    for (const [key, portal] of [["portal", portalRef.current], ["entryPortal", entryPortalRef.current]] as const) {
      const el = movingElementsRef.current.get(key);
      if (el && portal) el.style.transform = `translate3d(${portal.x}px, 0, 0)`;
    }
    // React only mounts/removes objects or updates HUD/jump state; motion stays on the frame loop.
    const signature = JSON.stringify([
      obstaclesRef.current.map(o => o.id), activeLetters.map(l => l.id),
      diamondsRef.current.map(d => d.id), !!portalRef.current, !!entryPortalRef.current,
      dinoYRef.current > 2, Math.floor(scoreRef.current) + wordBonusRef.current,
    ]);
    if (signature !== renderSignatureRef.current) {
      renderSignatureRef.current = signature;
      setRenderState({
        dinoX: dinoXRef.current, dinoY: dinoYRef.current,
        dinoRotation: dinoRotationRef.current, dinoOpacity,
        obstacles: obstaclesRef.current.map(o => ({ ...o })),
        letters: activeLetters.map(l => ({ ...l })), diamonds: diamondsRef.current.map(d => ({ ...d })),
        clouds: [], groundOffset: groundOffsetRef.current,
        portal: portalRef.current ? { x: portalRef.current.x } : null,
        entryPortal: entryPortalRef.current ? { x: entryPortalRef.current.x } : null,
      });
    }

    gameLoopRef.current = requestAnimationFrame(gameLoop);
  };

  useEffect(() => {
    if (gameState === "playing") gameLoopRef.current = requestAnimationFrame(gameLoop);
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    };
  }, [gameState]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.code === "Space" || e.code === "ArrowUp") handleJump(e);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [gameState]);

  const liveScore = Math.floor(scoreRef.current) + wordBonusRef.current;
  const shownScore = gameState === "gameOver" ? score : liveScore;

  return (
    <div className="kpuzzle-page page-wrapper">
      <MatchBackground />
      <div className="game-container">
        {/* ÜST BAR */}
        <div className="top-bar">
          <button onClick={() => { playButtonSound("buttonClick"); navigate(); }} className="match-chip runner-back" aria-label="Geri">
            <ArrowLeft size={18} />
            <span className="btn-text">Geri</span>
          </button>

          <div className="score-board">
            <div className="score-item">
              <span className="label">SEVİYE</span>
              <span className="value">{level}</span>
            </div>
            <div className="score-item">
              <span className="label">PUAN</span>
              <span className="value">{shownScore}</span>
            </div>
            <div className="score-item">
              <span className="label">REKOR</span>
              <span className="value">{highScore}</span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <GameMuteButton gameId="reaktor" size={40} className="match-chip match-chip-icon" />
            <button onClick={() => { playButtonSound("buttonClick"); setShowLeaderboard(true); }} className="match-chip match-chip-icon runner-icon-chip" aria-label="Sıralama">
              <Trophy size={20} />
            </button>
          </div>
        </div>

        {/* OYUN ALANI */}
        <div 
          className="game-stage" 
          data-no-sfx
          onPointerDown={handleJump}
          style={{ background: "transparent" }}
        >
          {/* Parallax Arka Plan */}
          <ParallaxBackground bg={activeBg} speedRef={speedRef} multRef={bgSpeedMultRef} />


          {/* Level başlangıç portalı (yukarıda, dikeyde kaydırılmış) */}
          {renderState.entryPortal && portalAnim && (
            <div ref={el => bindMovingElement("entryPortal", el)}
              style={{
                position: "absolute",
                left: 0,
                top: -PORTAL_VERTICAL_OVERSCAN - ENTRY_PORTAL_Y_OFFSET,
                width: PORTAL_WIDTH,
                height: `calc(100% + ${PORTAL_VERTICAL_OVERSCAN * 2}px)`,
                transform: `translate3d(${renderState.entryPortal.x}px, 0, 0)`,
                zIndex: 6,
                pointerEvents: "none",
              }}
            >
              <Lottie animationData={portalAnim} loop autoplay style={{ width: "100%", height: "100%" }} rendererSettings={{ preserveAspectRatio: "none" }} />
            </div>
          )}

          {/* Sağ level geçiş portalı */}
          {renderState.portal && portalAnim && (
            <div ref={el => bindMovingElement("portal", el)}
              style={{
                position: "absolute",
                left: 0,
                top: -PORTAL_VERTICAL_OVERSCAN,
                width: PORTAL_WIDTH,
                height: `calc(100% + ${PORTAL_VERTICAL_OVERSCAN * 2}px)`,
                transform: `translate3d(${renderState.portal.x}px, 0, 0)`,
                zIndex: 6,
                pointerEvents: "none",
              }}
            >
              <Lottie animationData={portalAnim} loop={false} autoplay style={{ width: "100%", height: "100%" }} rendererSettings={{ preserveAspectRatio: "none" }} />
            </div>
          )}

          {showLevelUpText && (
            <div className="level-up-banner">{levelUpMessage}</div>
          )}

          {feedback && <div className={`feedback-popup ${feedback.type}`}>{feedback.text}</div>}

          {renderState.letters.map((l) => (
            <div
              key={l.id}
              ref={el => bindMovingElement(`letter:${l.id}`, el)}
              className="letter-box"
              style={{
                width: l.width,
                height: l.height,
                transform: `translate3d(${l.x}px, ${-(l.y + GROUND_HEIGHT)}px, 0)`,
              }}
            >
              <div className={`letter-inner ${level === 2 ? "neon-pink" : level === 3 ? "neon-green" : level === 4 ? "neon-blue" : level === 5 ? "letter-black" : level === 6 ? "letter-purple" : level === 7 ? "letter-red" : level === 8 ? "letter-blue" : ""}`}>{l.char}</div>
            </div>
          ))}

          {renderState.diamonds.map((d) => (
            <div
              key={d.id}
              ref={el => bindMovingElement(`diamond:${d.id}`, el)}
              className="runner-diamond"
              style={{ width: DIAMOND_SIZE, height: DIAMOND_SIZE, transform: `translate3d(${d.x}px, ${-(d.y + GROUND_HEIGHT)}px, 0)` }}
            >
              <svg viewBox="0 0 32 32" aria-hidden="true">
                <path d="M9 4h14l7 8-14 17L2 12z" fill="#ff5fb2" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
                <path d="M9 4l-7 8h28l-7-8z" fill="#ff9ad0" />
                <path d="M11 12l5 17 5-17z" fill="#ff7cc2" />
                <path d="M9 4l2 8 5-8zM23 4l-2 8-5-8z" fill="#ffc4e4" />
              </svg>
            </div>
          ))}

          {diamondPopup !== null && <div key={diamondPopup} className="runner-diamond-popup">+{DIAMOND_BONUS}</div>}

          {renderState.obstacles.map((o) => {
            const visualWidth = o.type === "ceiling"
              ? Math.min(64, Math.max(36, o.height * 0.8))
              : Math.min(80, Math.max(64, o.height * 0.8));
            return (
              <div
                key={o.id}
                ref={el => bindMovingElement(`obstacle:${o.id}`, el)}
                className="obstacle"
                style={{
                  width: o.width,
                  height: o.height,
                  transform: `translate3d(${o.x}px, ${-(o.y + GROUND_HEIGHT)}px, 0)`,
                }}
              >
                <img
                  src={ROCK_IMAGES[o.rock ?? 0]}
                  alt=""
                  draggable={false}
                  className={o.type === "ceiling" ? "rock-img rock-img-ceiling" : "rock-img"}
                  style={{ width: visualWidth, left: (o.width - visualWidth) / 2 }}
                />
              </div>
            );
          })}

          <div
            ref={el => bindMovingElement("reactor", el)}
            className="reactor"
            style={{
              width: DINO_WIDTH,
              height: DINO_HEIGHT,
              opacity: renderState.dinoOpacity,
              transform: `translate3d(${renderState.dinoX}px, ${-(renderState.dinoY + GROUND_HEIGHT)}px, 0)${selectedCharacter ? "" : ` rotate(${renderState.dinoRotation}deg)`}`,
            }}
          >
            {selectedCharacter ? (
              <div
                style={{
                  position: "absolute",
                  left: "50%",
                  bottom: 0,
                  transform: "translateX(-50%)",
                  width: DINO_WIDTH * 2.5,
                  height: DINO_WIDTH * 2.5,
                  pointerEvents: "none",
                }}
              >
                <DinoCharacterSprite
                  character={selectedCharacter}
                  isJumping={renderState.dinoY > 2}
                  size={DINO_WIDTH * 2.5}
                />
              </div>
            ) : (
              "☢️"
            )}
          </div>

          <div className="ground" />

          <div className="hud">
            {wordNotification ? (
              <div className="notification">{wordNotification}</div>
            ) : (
              <div className="word-display">
                {targetWord.split("").map((char, i) => {
                  // YENİ: Set.has ile kontrol
                  const isFound = collectedIndices.has(i);
                  return (
                    <span key={i} className={`char-slot ${isFound ? "found" : ""}`}>
                      {char}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {(gameState === "waiting" || gameState === "gameOver") && !showCharacterPicker && (
            <div className="overlay">
              <div className="card">
                {gameState === "waiting" && reaktorAnim && (
                  <div style={{ width: 100, height: 100, margin: "0 auto 8px" }}>
                    <Lottie animationData={reaktorAnim} loop autoplay style={{ width: "100%", height: "100%" }} />
                  </div>
                )}
                <h2>{gameState === "waiting" ? "Harf Koşusu" : "Oyun Bitti"}</h2>
                {gameState === "gameOver" ? (
                  <div>
                    <p>Mesafe Puanı: {Math.floor(scoreRef.current / 5)}</p>
                    {completedWords.length > 0 && (
                      <p>Kelime Bonusu: +{wordBonusRef.current}</p>
                    )}
                    <p className="kpuzzle-score">Toplam: {score}</p>
                    {todayScore !== null && (
                      <p className="kpuzzle-card-text">Bugünkü en iyi: {todayScore}</p>
                    )}
                  </div>
                ) : hasPlayedToday ? (
                  <div>
                    <p>Bugün oynadın, yarın yine gel.</p>
                    <p className="kpuzzle-score">Puanın: {todayScore}</p>
                    <div className="kpuzzle-prize"><span>1.lik ödülü</span><strong>3 Oyun Sayfası</strong></div>
                  </div>
                ) : (
                  <div>
                    <p>Harfleri topla, engellerden kaç!</p>
                    <div className="kpuzzle-prize"><span>1.lik ödülü</span><strong>3 Oyun Sayfası</strong></div>
                  </div>
                )}
                {!hasPlayedToday && (
                  <button
                    className="start-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      playButtonSound("buttonClick");
                      if (gameState === "waiting" && !selectedCharacter) {
                        setShowCharacterPicker(true);
                      } else {
                        startGame();
                      }
                    }}
                  >
                    {gameState === "waiting"
                      ? (selectedCharacter ? "Başla" : "Giriş")
                      : "Tekrar Dene"}
                  </button>
                )}
              </div>
            </div>
          )}

          {showCharacterPicker && (
            <div className="overlay" onClick={(e) => e.stopPropagation()}>
              <div className="card character-picker-card">
                <h2>Karakter Seç</h2>
                <div className="character-grid">
                  {(Object.keys(CHARACTERS) as CharacterId[]).map((id) => {
                    const isSel = selectedCharacter === id;
                    return (
                      <button
                        key={id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCharacter(id);
                        }}
                        className={`runner-char ${isSel ? "runner-char-selected" : ""}`}
                      >
                        <img
                          src={CHARACTERS[id].previewSrc}
                          alt={CHARACTERS[id].label}
                          draggable={false}
                          loading="eager"
                          decoding="async"
                          className="runner-char-img"
                        />
                        <span>{CHARACTERS[id].label}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  className="start-btn"
                  disabled={!selectedCharacter}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!selectedCharacter) return;
                    playButtonSound("buttonClick");
                    setShowCharacterPicker(false);
                    if (!hasPlayedTodayRef.current && !challengeLoadingRef.current && gameStateRef.current !== "playing") {
                      startGame();
                    }
                  }}
                >
                  Başla
                </button>
              </div>
            </div>
          )}

          {gameState === "levelStart" && (
            <div className="overlay">
              <div className="card">
                <h2>{pendingLevelRef.current}. Seviye</h2>
                <div className="kpuzzle-prize"><span>Puanın</span><strong>{Math.floor(scoreRef.current) + wordBonusRef.current}</strong></div>
                <button
                  className="start-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    startLevel(pendingLevelRef.current);
                  }}
                >
                  Başla
                </button>
              </div>
            </div>
          )}
        </div>

        {/* MOBİL KONTROLLER */}
        <div className="mobile-controls">
          <button className="control-btn" data-no-sfx onPointerDown={(e) => handleJump(e)}>
            Zıpla
          </button>
          <button className="control-btn" data-no-sfx onPointerDown={(e) => handleJump(e)}>
            Zıpla
          </button>
        </div>
      </div>

      {/* LEADERBOARD MODAL */}
      {showLeaderboard && (
        <div className="runner-rank-overlay" onClick={() => setShowLeaderboard(false)}>
          <div className="runner-rank-panel" onClick={e => e.stopPropagation()}>
            <div className="runner-rank-head">
              <h3>Günlük Sıralama</h3>
              <button onClick={() => { playButtonSound("buttonClick"); setShowLeaderboard(false); }} className="match-chip match-chip-icon runner-icon-chip" aria-label="Kapat"><X size={18} /></button>
            </div>
            {leaderboard.length === 0 ? (
              <p className="runner-rank-empty">Henüz kimse oynamamış</p>
            ) : (
              leaderboard.map((entry, i) => (
                <div key={entry.id} className={`runner-rank-row ${i === 0 ? "runner-rank-row-first" : ""}`}>
                  <span className="runner-rank-pos">{i + 1}</span>
                  <div className="runner-rank-avatar">
                    {entry.avatar_url ? <img src={entry.avatar_url} alt="" /> : <span>{(entry.username || "?")[0]}</span>}
                  </div>
                  <span className="runner-rank-name">{entry.username}</span>
                  <span className="runner-rank-score">{entry.score}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <style>{`
        /* Sayfa Geneli */
        .page-wrapper {
            position: relative;
            min-height: 100vh;
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            padding: 12px;
            box-sizing: border-box;
        }

        .game-container {
            width: 100%;
            max-width: 600px;
            user-select: none;
            position: relative; z-index: 10;
            border: 2px solid hsl(var(--pz-title) / .35);
            box-shadow: 0 5px 0 hsl(var(--pz-shadow) / .7), 0 12px 24px hsl(var(--pz-shadow) / .45);
            border-radius: 12px;
            overflow: hidden;
        }
        
        .top-bar {
            display: flex;
            justify-content: space-between; align-items: center;
            gap: 8px;
            padding: 10px;
            color: hsl(var(--pz-title));
            background: linear-gradient(180deg, hsl(var(--pz-bg-middle)), hsl(var(--pz-tray)));
            border-bottom: 2px solid hsl(var(--pz-shadow));
            position: relative; z-index: 20;
        }
        
        .runner-back { display: inline-flex; align-items: center; gap: 6px; }
        .runner-icon-chip { display: inline-flex; align-items: center; justify-content: center; }
        @media(max-width: 399px) { button.match-chip.runner-back { width: 40px; padding: 0; justify-content: center; } }
        .btn-text { display: none; }
        @media(min-width: 400px) { .btn-text { display: inline; } }

        .score-board { display: flex; gap: 12px; }
        .score-item { display: flex; flex-direction: column; align-items: center; }
        .score-item .label { font-size: 9px; color: hsl(var(--pz-title) / .75); font-weight: 700; }
        .score-item .value { font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; color: hsl(var(--pz-accent)); }

        .game-stage {
            position: relative;
            width: 100%; height: 350px;
            background: transparent;
            overflow: hidden; cursor: pointer;
            border: none;
        }

        .mobile-controls {
            display: flex;
            background: linear-gradient(180deg, hsl(var(--pz-tray)), hsl(var(--pz-shadow)));
            padding: 12px 12px 16px;
            gap: 12px;
            border-top: 2px solid hsl(var(--pz-shadow));
        }
        
        .control-btn {
            flex: 1;
            color: hsl(var(--pz-ink));
            border: 2px solid hsl(var(--pz-accent-edge));
            background: linear-gradient(180deg, hsl(var(--pz-accent)), hsl(var(--pz-accent-deep)));
            padding: 16px;
            border-radius: 8px;
            font-size: 18px;
            font-weight: 700;
            cursor: pointer;
            box-shadow: 0 4px 0 hsl(var(--pz-accent-edge));
            transition: transform 0.1s, box-shadow 0.1s;
            touch-action: manipulation;
        }
        .control-btn:active {
            transform: translateY(4px);
            box-shadow: 0 0 0 hsl(var(--pz-accent-edge));
        }

        .reactor {
            position: absolute;
            left: 0;
            bottom: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 30px;
            z-index: 10;
            color: #00ff00;
        }
        .obstacle {
            position: absolute;
            left: 0;
            bottom: 0;
        }
        .rock-img {
            position: absolute;
            bottom: 0;
            height: 100%;
            max-width: none;
            pointer-events: none;
            filter: drop-shadow(0 2px 2px rgba(0,0,0,0.45));
        }
        .rock-img-ceiling { transform: scaleY(-1); filter: drop-shadow(0 -2px 2px rgba(0,0,0,0.45)); }
        .rock-img:not(.rock-img-ceiling) { min-height: 65px; }
        .runner-diamond {
            position: absolute;
            left: 0;
            bottom: 0;
            z-index: 6;
        }
        .runner-diamond svg {
            width: 100%; height: 100%;
            filter: drop-shadow(0 0 5px rgba(255, 95, 178, 0.9));
            animation: diamondBob 0.9s ease-in-out infinite alternate;
        }
        @keyframes diamondBob { from { transform: translateY(-2px) scale(0.94); } to { transform: translateY(2px) scale(1.06); } }
        .runner-diamond-popup {
            position: absolute; left: 70px; top: 38%; z-index: 41; pointer-events: none;
            font-size: 26px; font-weight: 700; color: #ff8cc8;
            -webkit-text-stroke: 1px #5a0b3a; paint-order: stroke fill;
            text-shadow: 0 2px 0 #5a0b3a;
            animation: diamondPop 0.9s ease-out forwards;
        }
        @keyframes diamondPop { 0% { transform: translateY(10px) scale(0.6); opacity: 0; } 25% { transform: translateY(0) scale(1.15); opacity: 1; } 100% { transform: translateY(-34px) scale(1); opacity: 0; } }

        .letter-box {
            position: absolute;
            left: 0;
            bottom: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 5;
        }
        .letter-inner {
            --lt-top: 46 100% 68%; --lt-bottom: 38 96% 52%; --lt-edge: 28 86% 32%; --lt-ink: 226 60% 17%;
            width: 34px;
            height: 34px;
            margin-bottom: 4px;
            border-radius: 9px;
            border: 2px solid hsl(0 0% 100% / .9);
            background: linear-gradient(180deg, hsl(var(--lt-top)), hsl(var(--lt-bottom)));
            box-shadow: inset 0 2px 0 hsl(0 0% 100% / .55), 0 4px 0 hsl(var(--lt-edge)), 0 6px 6px rgba(0,0,0,0.35);
            color: hsl(var(--lt-ink));
            display: flex; align-items: center;
            justify-content: center;
            font-weight: 700;
            font-size: 19px; line-height: 1;
            box-sizing: border-box;
        }
        .letter-inner.neon-pink { --lt-top: 322 100% 74%; --lt-bottom: 316 90% 56%; --lt-edge: 318 80% 30%; --lt-ink: 0 0% 100%; }
        .letter-inner.neon-green { --lt-top: 100 90% 68%; --lt-bottom: 112 76% 46%; --lt-edge: 120 70% 24%; }
        .letter-inner.neon-blue { --lt-top: 186 100% 72%; --lt-bottom: 192 96% 48%; --lt-edge: 198 90% 26%; }
        .letter-inner.letter-black { --lt-top: 224 30% 34%; --lt-bottom: 226 40% 16%; --lt-edge: 228 50% 6%; --lt-ink: 0 0% 100%; }
        .letter-inner.letter-purple { --lt-top: 274 100% 72%; --lt-bottom: 276 90% 52%; --lt-edge: 278 84% 28%; --lt-ink: 0 0% 100%; }
        .letter-inner.letter-red { --lt-top: 6 100% 68%; --lt-bottom: 0 86% 52%; --lt-edge: 356 80% 28%; --lt-ink: 0 0% 100%; }
        .letter-inner.letter-blue { --lt-top: 212 100% 68%; --lt-bottom: 218 92% 50%; --lt-edge: 224 84% 28%; --lt-ink: 0 0% 100%; }

        .ground {
            position: absolute;
            bottom: 0; left: 0; width: 100%;
            height: 30px;
            background: #222;
            border-top: 2px solid #555;
        }

        .hud {
            position: absolute;
            top: 15px; left: 0; width: 100%;
            display: flex; justify-content: center; pointer-events: none;
            padding: 0 10px; box-sizing: border-box;
        }
        
        .word-display {
            background: rgba(0,0,0,0.7);
            padding: 8px 12px;
            border-radius: 30px; border: 1px solid rgba(255,255,255,0.3);
            display: flex; flex-wrap: wrap; justify-content: center; gap: 4px;
            align-items: center;
            
            max-width: 100%;
        }

        .char-slot {
            font-size: 20px;
            font-weight: bold; color: #666;
            min-width: 15px; text-align: center; font-family: monospace;
            border-bottom: 2px solid #444;
        }
        
        @media (max-width: 400px) {
            .char-slot { font-size: 16px; border-bottom-width: 1px; }
            .word-display { gap: 2px; padding: 6px 10px; }
        }

        .char-slot.found { color: #00ff00; border-color: #00ff00; text-shadow: 0 0 10px #00ff00; transform: scale(1.1); transition: all 0.2s; }
        
        .notification {
            font-size: 28px;
            font-weight: bold; color: #fff;
            text-shadow: 0 0 20px #ff00de; animation: popIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            text-align: center;
        }

        .feedback-popup {
            position: absolute;
            top: 40%; left: 50%; transform: translate(-50%, -50%);
            font-size: 40px; font-weight: 900; z-index: 40;
            text-align: center; white-space: nowrap;
            animation: bounceIn 0.5s ease-out forwards, fadeOut 0.5s ease-in 1s forwards;
        }
        .feedback-popup.success {
            color: #FFD700;
            text-shadow: 0 0 10px rgba(255, 215, 0, 0.8), 2px 2px 0 #000;
            background: rgba(0,0,0,0.3); padding: 10px 20px; border-radius: 15px;
        }
        .feedback-popup.fail {
            color: #FF4444;
            text-shadow: 0 0 10px rgba(255, 68, 68, 0.8), 2px 2px 0 #000;
            background: rgba(0,0,0,0.3); padding: 10px 20px; border-radius: 15px;
        }

        @keyframes bounceIn {
            0% { transform: translate(-50%, -50%) scale(0); opacity: 0; }
            60% { transform: translate(-50%, -50%) scale(1.2); opacity: 1; }
            100% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
        }
        @keyframes fadeOut { to { opacity: 0; transform: translate(-50%, -60%) scale(1.1); } }
        @keyframes popIn { from { transform: scale(0); } to { transform: scale(1); } }

        .level-up-banner {
            position: absolute;
            top: 50%; left: 50%;
            transform: translate(-50%, -50%) scale(0);
            z-index: 61;
            /* 🔥 Küçük ekranlarda (iOS native) taşmayı önle: viewport'a göre ölçekle */
            font-size: clamp(14px, 4.6vw, 24px);
            line-height: 1.25;
            font-weight: 900;
            text-align: center;
            color: #fff;
            text-shadow: 0 0 10px #00eaff, 0 0 25px #00eaff, 2px 2px 0 #000;
            background: rgba(0,0,0,0.55);
            padding: 12px 16px;
            border-radius: 18px;
            border: 2px solid rgba(0,234,255,0.6);
            /* nowrap taşmaya sebep oluyordu → satır kırılmasına izin ver */
            white-space: normal;
            word-break: break-word;
            width: max-content;
            max-width: min(78%, 300px);
            box-sizing: border-box;
            animation:
              levelUpGrow 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards,
              levelUpPulse 0.9s ease-in-out 0.6s infinite;
        }
        @keyframes levelUpGrow {
            0% { transform: translate(-50%, -50%) scale(0); opacity: 0; }
            60% { transform: translate(-50%, -50%) scale(1.1); opacity: 1; }
            100% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
        }

        @keyframes levelUpPulse {
            0%, 100% { transform: translate(-50%, -50%) scale(1); }
            50% { transform: translate(-50%, -50%) scale(1.04); }
        }

        @media (max-width: 400px) {
            .level-up-banner { font-size: 17px; padding: 12px 16px; }
        }

        .overlay {
            position: absolute;
            inset: 0; background: hsl(var(--pz-shadow) / .72);
            display: flex; align-items: center; justify-content: center; z-index: 50;
        }
        .card {
            width: min(320px, calc(100% - 24px));
            padding: 16px 14px; border-radius: 8px;
            text-align: center; color: hsl(var(--pz-ink));
            border: 2px solid hsl(var(--pz-edge) / .85);
            background: linear-gradient(180deg, hsl(var(--pz-surface)), hsl(var(--pz-surface-deep)));
            box-shadow: 0 4px 0 hsl(var(--pz-shadow) / .6), 0 8px 16px hsl(var(--pz-shadow) / .35);
            max-height: calc(100% - 16px);
            overflow: hidden;
            box-sizing: border-box;
        }
        .card h2 { font-size: 1.35rem; line-height: 1.2; font-weight: 700; color: hsl(var(--pz-ink)); margin-bottom: 4px; }
        .card p { font-size: .85rem; font-weight: 700; line-height: 1.4; color: hsl(var(--pz-muted)); }
        .card p.kpuzzle-score { font-size: 1.15rem; color: hsl(var(--pz-accent-edge)); }
        .character-picker-card { width: min(420px, calc(100% - 16px)); padding: 12px 10px; }
        .character-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 6px;
            margin-top: 8px;
        }
        .runner-char {
            display: flex; flex-direction: column; align-items: center; gap: 4px;
            min-width: 0; padding: 8px 2px 6px; border-radius: 8px; cursor: pointer;
            font-size: 12px; font-weight: 700; color: hsl(var(--pz-ink));
            border: 2px solid hsl(var(--pz-surface-deep));
            background: hsl(var(--pz-edge));
            box-shadow: 0 3px 0 hsl(var(--pz-muted) / .45);
        }
        .runner-char-selected {
            border-color: hsl(var(--pz-accent-deep));
            background: hsl(var(--pz-accent) / .35);
            box-shadow: 0 3px 0 hsl(var(--pz-accent-edge));
        }
        .runner-char-img { width: 100%; max-width: 64px; height: 64px; object-fit: contain; }
        .start-btn {
            width: 100%; min-height: 46px; margin-top: 12px; padding: 0 20px;
            border-radius: 8px; font-size: 1.05rem; font-weight: 700; cursor: pointer;
            color: hsl(var(--pz-ink)); border: 2px solid hsl(var(--pz-accent-edge));
            background: linear-gradient(180deg, hsl(var(--pz-accent)), hsl(var(--pz-accent-deep)));
            box-shadow: 0 4px 0 hsl(var(--pz-accent-edge));
            transition: transform 0.1s, box-shadow 0.1s;
        }
        .start-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 hsl(var(--pz-accent-edge)); }
        .start-btn:disabled { opacity: .5; }

        .runner-rank-overlay { position: fixed; inset: 0; z-index: 100; display: flex; align-items: center; justify-content: center; padding: 20px; background: hsl(var(--pz-shadow) / .8); }
        .runner-rank-panel { width: 100%; max-width: 400px; max-height: 80vh; overflow: auto; padding: 14px 12px; border-radius: 12px; border: 2px solid hsl(var(--pz-edge) / .85); background: linear-gradient(180deg, hsl(var(--pz-surface)), hsl(var(--pz-surface-deep))); box-shadow: 0 5px 0 hsl(var(--pz-shadow) / .7); }
        .runner-rank-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
        .runner-rank-head h3 { font-size: 1.2rem; font-weight: 700; color: hsl(var(--pz-ink)); }
        .runner-rank-empty { padding: 20px; text-align: center; font-size: .85rem; font-weight: 700; color: hsl(var(--pz-muted)); }
        .runner-rank-row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; margin-bottom: 6px; border-radius: 8px; background: hsl(var(--pz-edge) / .8); border: 2px solid transparent; }
        .runner-rank-row-first { border-color: hsl(var(--pz-accent-deep)); background: hsl(var(--pz-accent) / .3); }
        .runner-rank-pos { width: 22px; text-align: center; font-size: .9rem; font-weight: 700; color: hsl(var(--pz-muted)); }
        .runner-rank-avatar { display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 32px; height: 32px; overflow: hidden; border-radius: 9999px; font-size: .85rem; font-weight: 700; color: hsl(var(--pz-title)); background: hsl(var(--pz-bg-middle)); }
        .runner-rank-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .runner-rank-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .85rem; font-weight: 700; color: hsl(var(--pz-ink)); }
        .runner-rank-score { font-size: .95rem; font-weight: 700; color: hsl(var(--pz-accent-edge)); }
      `}</style>
      {ExitConfirmDialog}
    </div>
  );
};

export default DinoRunner;
