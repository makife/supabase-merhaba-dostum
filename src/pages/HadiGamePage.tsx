import { homeBackPath } from "@/utils/challengeBackPath";
import { useState, useEffect, useCallback, useRef } from "react";
import { playChallengeWinSound } from "@/utils/challengeWinSound";
import { playSwipeSwoosh } from "@/utils/genericBeep";
import { playNativeSound } from "@/services/nativeAudioService";

import { useNavigate } from "react-router-dom";
import { useGameMute } from "@/hooks/useGameMute";
import { GameMuteButton } from "@/components/GameMuteButton";
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Trophy, Zap } from "lucide-react";
import { toast } from "sonner";
import { useDailyChallenge } from "@/hooks/useDailyChallenge";
import { ChallengeLeaderboard } from "@/components/ChallengeLeaderboard";
import MatchBackground from "@/components/MatchBackground";
import { useExitGameConfirm } from "@/hooks/useExitGameConfirm";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/contexts/UserContext";
import Lottie from "lottie-react";
import abcHarflerHadiAnimation from "../assets/abcHarflerHadi.json";


/**
 * HADİ — 2048 mekaniği, sayı yerine har demiştik
 * 2=A, 4=B, 8=C, 16=D, 32=E, 64=F, 128=G, 256=H ...
 */
const SIZE = 4;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const valueToLetter = (v: number) => {
  if (!v) return "";
  const idx = Math.round(Math.log2(v)) - 1;
  return ALPHABET[idx] ?? "?";
};

// Harf kutusu renkleri src/index.css içindeki karma-tone-* sınıflarından gelir
const toneClass = (v: number) => (v <= 2048 ? `karma-tone-${v}` : "karma-tone-max");
const LADDER = [2, 4, 8, 16, 32, 64, 128, 256];

type Board = number[][];

const emptyBoard = (): Board => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

const cloneBoard = (b: Board): Board => b.map((row) => [...row]);

// Bir satırı sola kaydır + birleştir
const collapseRow = (row: number[]): { row: number[]; gained: number; moved: boolean } => {
  const nums = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < nums.length; i++) {
    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
      const merged = nums[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(nums[i]);
    }
  }
  while (out.length < SIZE) out.push(0);
  const moved = out.some((v, i) => v !== row[i]);
  return { row: out, gained, moved };
};

type Dir = "left" | "right" | "up" | "down";

const hasMoves = (b: Board): boolean => {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (!b[r][c]) return true;
      if (c + 1 < SIZE && b[r][c] === b[r][c + 1]) return true;
      if (r + 1 < SIZE && b[r][c] === b[r + 1][c]) return true;
    }
  return false;
};

/* ---------- Tile modeli (kayma animasyonu için) ---------- */
type Tile = { id: number; r: number; c: number; v: number; isNew?: boolean; merged?: boolean; ghost?: boolean };

let TILE_ID = 1;
const nextId = () => TILE_ID++;

// Grid geometrisi: container padding 8px, gap 8px, 4 kolon
const CELL = "calc((100% - 40px) / 4)";
const cellOffset = (i: number) => `calc(8px + ${i} * ((100% - 40px) / 4 + 8px))`;

const boardFromTiles = (ts: Tile[]): Board => {
  const b = emptyBoard();
  ts.forEach((t) => { b[t.r][t.c] = t.v; });
  return b;
};

const spawnTile = (b: Board): Tile | null => {
  const empties: [number, number][] = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!b[r][c]) empties.push([r, c]);
  if (!empties.length) return null;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  const v = Math.random() < 0.9 ? 2 : 4;
  b[r][c] = v;
  return { id: nextId(), r, c, v, isNew: true };
};

const posAt = (dir: Dir, k: number, i: number): [number, number] =>
  dir === "left" ? [k, i] : dir === "right" ? [k, SIZE - 1 - i] : dir === "up" ? [i, k] : [SIZE - 1 - i, k];

const moveTiles = (ts: Tile[], dir: Dir): { tiles: Tile[]; ghosts: Tile[]; gained: number; moved: boolean } => {
  const at = (r: number, c: number) => ts.find((t) => t.r === r && t.c === c);
  const out: Tile[] = [];
  const ghosts: Tile[] = [];
  let gained = 0;
  let moved = false;

  for (let k = 0; k < SIZE; k++) {
    const line: Tile[] = [];
    for (let i = 0; i < SIZE; i++) {
      const [r, c] = posAt(dir, k, i);
      const t = at(r, c);
      if (t) line.push(t);
    }
    let idx = 0;
    for (let i = 0; i < line.length; i++) {
      const [tr, tc] = posAt(dir, k, idx);
      if (i + 1 < line.length && line[i].v === line[i + 1].v) {
        const nv = line[i].v * 2;
        gained += nv;
        moved = true;
        out.push({ ...line[i], r: tr, c: tc, v: nv, merged: true, isNew: false });
        ghosts.push({ ...line[i + 1], r: tr, c: tc, merged: false, isNew: false, ghost: true });
        i++;
      } else {
        if (line[i].r !== tr || line[i].c !== tc) moved = true;
        out.push({ ...line[i], r: tr, c: tc, merged: false, isNew: false });
      }
      idx++;
    }
  }

  return { tiles: out, ghosts, gained, moved };
};


const HadiGamePage = () => {
  const navigate = useNavigate();
  const { requestExit, ExitConfirmDialog } = useExitGameConfirm();
  const { muted, playSound } = useGameMute("kelime_avi");
  const { profile, refreshProfile } = useUser();
  const { hasPlayedToday, todayScore, leaderboard, loading: challengeLoading, saveScore, markAsPlayed } =
    useDailyChallenge("kelime_avi" as any);

  const [gameState, setGameState] = useState<"ready" | "playing" | "finished">("ready");
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [ghosts, setGhosts] = useState<Tile[]>([]);
  const [score, setScore] = useState(0);
  const [bestLetter, setBestLetter] = useState("");
  const [bestValue, setBestValue] = useState(2);
  const [gain, setGain] = useState<{ id: number; v: number } | null>(null);
  const [moves, setMoves] = useState(0);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [nowTs, setNowTs] = useState(Date.now());

  // Boost Animasyon State'leri
  const [rocketAnim, setRocketAnim] = useState<any>(null);
  const [boostButtonAnim, setBoostButtonAnim] = useState<any>(null);
  const [boostEnergyAnim, setBoostEnergyAnim] = useState<any>(null);
  const [playButtonAnim, setPlayButtonAnim] = useState(false);
  const [playEnergyAnim, setPlayEnergyAnim] = useState(false);

  const tilesRef = useRef<Tile[]>([]);
  const ghostTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef(gameState);
  const gridElRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { stateRef.current = gameState; }, [gameState]);
  useEffect(() => () => { if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current); }, []);

  // Animasyon JSON Dosyalarının Yüklenmesi
  useEffect(() => {
    fetch("/boostRoket.json").then(r => r.json()).then(setRocketAnim).catch(() => {});
    fetch("/boostButonBasildi.json").then(r => r.json()).then(setBoostButtonAnim).catch(() => {});
    fetch("/boostButonBasildiEnerji.json").then(r => r.json()).then(setBoostEnergyAnim).catch(() => {});
  }, []);

  const pendingMin = Number((profile as any)?.pending_boost_minutes || 0);
  const boostUntilDate = (profile as any)?.score_boost_until ? new Date((profile as any).score_boost_until) : null;
  const boostSource = (profile as any)?.score_boost_source;
  const boostActivated = !!boostUntilDate && boostUntilDate.getTime() > nowTs && boostSource === "kelime_avi";

  useEffect(() => {
    if (!boostUntilDate || boostUntilDate.getTime() <= Date.now()) return;
    const t = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [boostUntilDate?.getTime()]);

  const handleClaimBoost = async () => {
    if (claiming || pendingMin <= 0) return;
    setClaiming(true);
    playSound("buttonClick");
    const { data, error } = await supabase.rpc("claim_score_boost" as any);
    if (error || !(data as any)?.success) {
      toast.error("Boost aktif edilemedi");
      setClaiming(false);
    } else {
      setNowTs(Date.now());
      
      // Boost aktif sesi çal
      if (!muted) {
        try { playNativeSound('boost_aktif'); } catch {}
      }
      
      // 1. ADIM: Buton içi animasyonu başlat (roket yerine buton animasyonu oynar)
      setPlayButtonAnim(true);
      
      // 2. ADIM: 300 milisaniye sonra tam ekran enerji animasyonunu patlat
      setTimeout(() => {
        setPlayEnergyAnim(true);
      }, 300);

      // 3. ADIM: 2.5 saniye sonra tüm animasyonları temizle, profili yenile ve bildirimi göster
      setTimeout(async () => {
        toast.success(`⚡ ${(data as any).minutes_added} dakikalık x2 boost aktif!`);
        await refreshProfile(true);
        setPlayButtonAnim(false);
        setPlayEnergyAnim(false);
        setClaiming(false);
      }, 2500);
    }
  };

  const startGame = useCallback(() => {
    if (hasPlayedToday) {
      toast.error("Bugün zaten oynadın! Yarın tekrar gel 🕐");
      return;
    }
    const b = emptyBoard();
    const t1 = spawnTile(b);
    const t2 = spawnTile(b);
    const initial = [t1, t2].filter(Boolean) as Tile[];
    tilesRef.current = initial;
    setTiles(initial);
    setGhosts([]);
    setScore(0);
    setMoves(0);
    setBestLetter("A");
    setBestValue(2);
    setGain(null);
    setGameState("playing");
    markAsPlayed();
    playSound("buttonClick");
  }, [hasPlayedToday, markAsPlayed, playSound]);

  const doMove = useCallback((dir: Dir) => {
    if (stateRef.current !== "playing") return;
    const res = moveTiles(tilesRef.current, dir);
    if (!res.moved) return;

    const nb = boardFromTiles(res.tiles);
    const spawn = spawnTile(nb);
    const nextTiles = spawn ? [...res.tiles, spawn] : res.tiles;

    tilesRef.current = nextTiles;
    setTiles(nextTiles);
    setGhosts(res.ghosts);
    // Kayma animasyonu bitince birleşen taşın hayaletini kaldır
    if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
    ghostTimerRef.current = setTimeout(() => setGhosts([]), 170);

    setMoves((m) => m + 1);
    // Kaydırma sesi: WebAudio ile sentezlenmiş kısa swoosh (arka plan müziği kesilmez)
    if (!muted) {
      try { playSwipeSwoosh(); } catch {}
    }
    const gained = res.gained;

    if (gained > 0) {
      setTimeout(() => {
        try { playSound("buttonClick"); } catch {}
      }, 0);
    }
    if (res.gained > 0) {
      setScore((s) => s + res.gained);
      setGain((g) => ({ id: (g?.id ?? 0) + 1, v: res.gained }));
    }


    const finalBoard = boardFromTiles(nextTiles);
    const top = Math.max(...finalBoard.flat());
    setBestLetter(valueToLetter(top));
    setBestValue(top);
    if (!hasMoves(finalBoard)) {
      setGameState("finished");
    }
  }, [playSound, muted]);

  // Save score on finish
  useEffect(() => {
    if (gameState !== "finished") return;
    if (score > 0) {
      saveScore(score, moves);
      if (!muted) playChallengeWinSound();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState]);

  // Klavye
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Dir> = {
        ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
      };
      const dir = map[e.key];
      if (!dir) return;
      e.preventDefault();
      doMove(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doMove]);

  // Native touch swipe (iOS WKWebView güvenli)
  useEffect(() => {
    const el = gridElRef.current;
    if (!el || gameState !== "playing") return;
    let sx = 0, sy = 0, active = false;
    const onTS = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      active = true;
      sx = t.clientX; sy = t.clientY;
    };
    const onTM = (e: TouchEvent) => { if (active) e.preventDefault(); };
    const onTE = (e: TouchEvent) => {
      if (!active) return;
      active = false;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      const absX = Math.abs(dx), absY = Math.abs(dy);
      if (Math.max(absX, absY) < 24) return;
      doMove(absX > absY ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    };
    el.addEventListener("touchstart", onTS, { passive: false });
    el.addEventListener("touchmove", onTM, { passive: false });
    el.addEventListener("touchend", onTE, { passive: false });
    el.addEventListener("touchcancel", () => { active = false; }, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTS);
      el.removeEventListener("touchmove", onTM);
      el.removeEventListener("touchend", onTE);
    };
  }, [gameState, doMove]);

  // Mouse swipe (masaüstü)
  const mouseStart = useRef<{ x: number; y: number } | null>(null);
  const onMouseDown = (e: React.MouseEvent) => { mouseStart.current = { x: e.clientX, y: e.clientY }; };
  const onMouseUp = (e: React.MouseEvent) => {
    const s = mouseStart.current;
    mouseStart.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    const absX = Math.abs(dx), absY = Math.abs(dy);
    if (Math.max(absX, absY) < 24) return;
    doMove(absX > absY ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  if (challengeLoading) {
    return (
      <div className="kpuzzle-page karma-page fixed inset-0 flex items-center justify-center overflow-hidden">
        <MatchBackground />
        <div className="kpuzzle-spinner relative z-10" />
      </div>
    );
  }

  const goHome = () => {
    playSound("buttonClick");
    navigate(homeBackPath());
  };

  return (
    <div className="kpuzzle-page karma-page fixed inset-0 flex flex-col overflow-hidden">
      <MatchBackground />

      {/* Header */}
      <div className="kpuzzle-header flex-none relative z-30">
        <div className="kpuzzle-content px-4 pt-3 pb-2">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => {
                playSound("buttonClick");
                requestExit(() => {
                  if (gameState === "playing") setGameState("finished");
                  else navigate(homeBackPath());
                }, gameState !== "playing");
              }}
              className="match-chip inline-flex items-center"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Geri
            </button>
            <div className="flex items-center gap-2">
              <GameMuteButton gameId="kelime_avi" size={40} className="match-chip match-chip-icon" />
              {gameState !== "playing" && (
                <button
                  type="button"
                  aria-label="Sıralama"
                  onClick={() => { playSound("buttonClick"); setShowLeaderboard(!showLeaderboard); }}
                  className="match-chip match-chip-icon inline-flex items-center justify-center"
                >
                  <Trophy className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
          {gameState !== "playing" && <h1 className="kpuzzle-title">Karma</h1>}
        </div>
      </div>

      <div className="kpuzzle-content relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden px-4 pb-6">
        {showLeaderboard && gameState !== "playing" ? (
          <div className="flex-1 flex flex-col min-h-0 mt-2">
            <div className="kpuzzle-rank-panel flex-1 min-h-0 flex flex-col">
              <ChallengeLeaderboard leaderboard={leaderboard} title="Günlük Karma Sıralaması" scrollable />
            </div>
            <button
              type="button"
              onClick={() => { playSound("buttonClick"); setShowLeaderboard(false); }}
              className="kpuzzle-action kpuzzle-action-secondary mt-3 shrink-0"
            >
              Oyuna Dön
            </button>
          </div>
        ) : (
          <>
            {gameState === "ready" && (
              <div className="flex flex-col items-center gap-3 mt-2 flex-1 min-h-0 overflow-y-auto pb-2">
                <div className="kpuzzle-card w-full text-center">
                  <div className="flex justify-center">
                    <Lottie animationData={abcHarflerHadiAnimation} loop style={{ width: 96, height: 96 }} />
                  </div>
                  <p className="kpuzzle-card-lead">Kaydır, aynı harfleri birleştir.</p>
                  <p className="kpuzzle-card-text">A + A = B, B + B = C. Hamle kalmayınca oyun biter.</p>
                  <div className="karma-ladder">
                    {LADDER.map((v, i) => (
                      <div
                        key={v}
                        className={`karma-tile karma-ladder-tile ${toneClass(v)}`}
                        style={{ animationDelay: `${i * 0.12}s` }}
                      >
                        {valueToLetter(v)}
                      </div>
                    ))}
                  </div>
                  <div className="kpuzzle-prize">
                    <span>1.lik ödülü</span>
                    <strong>1 saat x2 puan</strong>
                  </div>
                </div>

                {hasPlayedToday ? (
                  <div className="kpuzzle-card w-full text-center">
                    <p className="kpuzzle-card-lead">Bugün oynadın, yarın yine gel.</p>
                    <p className="kpuzzle-score">{todayScore} puan</p>
                  </div>
                ) : (
                  <button type="button" onClick={startGame} className="kpuzzle-action w-full shrink-0">
                    Başla
                  </button>
                )}

                {(pendingMin > 0 || boostActivated) && (
                  <div className="kpuzzle-card karma-boost w-full shrink-0">
                    <button
                      type="button"
                      onClick={handleClaimBoost}
                      disabled={pendingMin <= 0 || claiming}
                      className={`flex-1 inline-flex items-center justify-center gap-2 ${
                        pendingMin > 0 ? "kpuzzle-action" : "karma-boost-on"
                      }`}
                    >
                      <Zap className="w-4 h-4" />
                      {boostActivated && pendingMin <= 0
                        ? "Boost Aktif"
                        : pendingMin > 0
                        ? `Boostu Aktif Et (${pendingMin} dk)`
                        : "Boost yok"}
                    </button>
                    <div className="w-14 h-14 shrink-0">
                      {playButtonAnim && boostButtonAnim ? (
                        <Lottie animationData={boostButtonAnim} loop={false} autoplay={true} style={{ width: "100%", height: "100%" }} />
                      ) : rocketAnim ? (
                        <Lottie
                          animationData={rocketAnim}
                          loop={boostActivated}
                          autoplay={boostActivated}
                          style={{ width: "100%", height: "100%" }}
                        />
                      ) : null}
                    </div>
                  </div>
                )}

                <button type="button" onClick={goHome} className="kpuzzle-action kpuzzle-action-secondary w-full shrink-0">
                  Ana Sayfa
                </button>
              </div>
            )}

            {gameState === "playing" && (
              <div className="karma-play">
                <div className="flex items-center justify-center gap-2 shrink-0">
                  <div className="kpuzzle-stat karma-stat-score">
                    <Trophy size={15} />
                    <span>{score} puan</span>
                    {gain && (
                      <span key={gain.id} className="karma-gain" aria-hidden="true">
                        +{gain.v}
                      </span>
                    )}
                  </div>
                  <div className="kpuzzle-stat">
                    <span>En büyük</span>
                    <span key={bestLetter} className="karma-best">{bestLetter}</span>
                  </div>
                  <div className="kpuzzle-stat">
                    <span>{moves} hamle</span>
                  </div>
                </div>

                <div
                  ref={gridElRef}
                  onMouseDown={onMouseDown}
                  onMouseUp={onMouseUp}
                  className="karma-board relative mx-auto select-none touch-none"
                >
                  {/* Boş hücre katmanı */}
                  <div className="absolute inset-0 grid grid-cols-4 gap-2 p-2">
                    {Array.from({ length: SIZE * SIZE }).map((_, i) => (
                      <div key={i} className="karma-slot" />
                    ))}
                  </div>

                  {/* Kayan harf taşları */}
                  {[...ghosts, ...tiles].map((t) => {
                    const isGhost = (t as any).ghost;
                    return (
                      <div
                        key={(isGhost ? "g" : "t") + t.id}
                        className="absolute"
                        style={{
                          width: CELL,
                          height: CELL,
                          left: 8,
                          top: 8,
                          transform: `translate3d(calc(${t.c} * (100% + 8px)), calc(${t.r} * (100% + 8px)), 0)`,
                          transition: "transform 130ms ease-in-out",
                          zIndex: isGhost ? 1 : 2,
                          willChange: "transform",
                          backfaceVisibility: "hidden",
                        }}
                      >
                        <div
                          className={`karma-tile karma-board-tile ${toneClass(t.v)} ${
                            t.isNew ? "karma-tile-new" : t.merged ? "karma-tile-merged" : ""
                          }`}
                        >
                          {valueToLetter(t.v)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Yön butonları */}
                <div className="karma-keys shrink-0">
                  <button type="button" aria-label="Yukarı" onClick={() => doMove("up")} className="karma-key karma-key-up"><ChevronUp /></button>
                  <button type="button" aria-label="Sola" onClick={() => doMove("left")} className="karma-key"><ChevronLeft /></button>
                  <button type="button" aria-label="Aşağı" onClick={() => doMove("down")} className="karma-key"><ChevronDown /></button>
                  <button type="button" aria-label="Sağa" onClick={() => doMove("right")} className="karma-key"><ChevronRight /></button>
                </div>
              </div>
            )}

            {gameState === "finished" && (
              <div className="flex flex-col items-center gap-3 mt-2 flex-1 min-h-0">
                <div className="kpuzzle-card kpuzzle-card-good w-full text-center shrink-0">
                  <div className="flex items-center justify-center gap-3">
                    <div className={`karma-tile karma-result-tile ${toneClass(bestValue)}`}>{bestLetter || "A"}</div>
                    <div className="text-left">
                      <p className="kpuzzle-card-lead">Oyun Bitti</p>
                      <p className="karma-result-score">{score} puan</p>
                    </div>
                  </div>
                  <p className="kpuzzle-card-text mt-2">En büyük harf {bestLetter || "A"} · {moves} hamle</p>
                  <div className="kpuzzle-prize">
                    <span>Gece 00:00'da 1. olana</span>
                    <strong>1 saat x2 puan</strong>
                  </div>
                </div>

                <div className="kpuzzle-rank-panel w-full flex-1 min-h-0 flex flex-col">
                  <ChallengeLeaderboard leaderboard={leaderboard} scrollable />
                </div>

                <button type="button" onClick={goHome} className="kpuzzle-action kpuzzle-action-secondary w-full shrink-0">
                  Ana Sayfa
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Sayfayı komple kaplayan Enerji Animasyonu Katmanı */}
      {playEnergyAnim && boostEnergyAnim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 pointer-events-none animate-fade-in">
          <div className="w-full h-full">
            <Lottie
              animationData={boostEnergyAnim}
              loop={false}
              autoplay={true}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
        </div>
      )}

      {ExitConfirmDialog}
    </div>
  );
};

export default HadiGamePage;
