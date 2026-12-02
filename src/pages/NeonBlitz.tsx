import { homeBackPath } from "@/utils/challengeBackPath";
import React, { useState, useRef, useEffect, useCallback } from "react";
import { playChallengeWinSound } from "@/utils/challengeWinSound";
import Lottie from "lottie-react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Play, RefreshCw, Trophy, BookOpen, X } from "lucide-react";
import { useDailyChallenge } from "@/hooks/useDailyChallenge";
import { ChallengeLeaderboard } from "@/components/ChallengeLeaderboard";
import { useGameMute } from "@/hooks/useGameMute";
import { GameMuteButton } from "@/components/GameMuteButton";
import { useExitGameConfirm } from "@/hooks/useExitGameConfirm";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import MatchBackground from "@/components/MatchBackground";

type GameState = "MENU" | "PLAYING" | "GAMEOVER";

const GRID_SIZE = 9;
const INITIAL_TIME = 2500; // ms
const POINTS_PER_LETTER = 5;
const WORD_BONUS = 20;

const SAFE_FALLBACK = [
  "ELMAS",
  "KALEM",
  "SABAH",
  "DENIZ",
  "BAHAR",
  "ORMAN",
  "FENER",
  "ARABA",
  "EVLER",
  "KAPAK",
  "TARAF",
  "KITAP",
  "YAŞAM",
  "SEZON",
  "ÇIZGI",
];

const generateColor = () => {
  return `reflex-tone-${Math.floor(Math.random() * 8)}`;
};

const NeonBlitz: React.FC = () => {
  const navigate = useNavigate();
  const { requestExit, ExitConfirmDialog } = useExitGameConfirm();
  const { muted } = useGameMute("neon_blitz");
  const { hasPlayedToday, todayScore, leaderboard, loading, saveScore, markAsPlayed } = useDailyChallenge("neon_blitz");

  const [gameState, setGameState] = useState<GameState>("MENU");
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [activeTile, setActiveTile] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(100);
  const [themeColor, setThemeColor] = useState("reflex-tone-0");
  const [currentWord, setCurrentWord] = useState("");
  const [letterIndex, setLetterIndex] = useState(0);
  const [completedWords, setCompletedWords] = useState<string[]>([]);
  const [bonusVisible, setBonusVisible] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [simsekAnim, setSimsekAnim] = useState<any>(null);

  useEffect(() => {
    fetch("/simsekReflex.json").then(r => r.json()).then(setSimsekAnim).catch(() => {});
  }, []);

  const wordListRef = useRef<string[]>(SAFE_FALLBACK);
  const usedWordsRef = useRef<Set<string>>(new Set());
  const scoreRef = useRef(0);
  const levelRef = useRef(1);
  const currentWordRef = useRef("");
  const letterIndexRef = useRef(0);
  const activeTileRef = useRef<number | null>(null);
  const completedWordsRef = useRef<string[]>([]);
  const maxTimeRef = useRef(INITIAL_TIME);
  const isPlayingRef = useRef(false);

  const rafRef = useRef<number | null>(null);
  const turnStartRef = useRef<number>(0);
  const timeLeftRef = useRef(100);

  useEffect(() => {
    fetch("/wordlist.txt")
      .then((r) => r.text())
      .then((text) => {
        const words = text
          .split(/\r?\n/)
          .map((w) => w.trim().toUpperCase())
          .filter((w) => w.length === 5);
        if (words.length > 0) wordListRef.current = words;
      })
      .catch(() => {});
  }, []);

  const clearTimer = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const pickWord = () => {
    const list = wordListRef.current;
    const available = list.filter((w) => !usedWordsRef.current.has(w));
    const pool = available.length > 0 ? available : list;
    if (available.length === 0) usedWordsRef.current.clear();
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const pickTile = (exclude: number | null): number => {
    let t: number;
    do {
      t = Math.floor(Math.random() * GRID_SIZE);
    } while (t === exclude);
    return t;
  };

  const beginTurn = useCallback(() => {
    clearTimer();
    const tile = pickTile(activeTileRef.current);
    activeTileRef.current = tile;
    setActiveTile(tile);
    timeLeftRef.current = 100;
    setTimeLeft(100);
    turnStartRef.current = Date.now();

    const tick = () => {
      if (!isPlayingRef.current) {
        clearTimer();
        return;
      }
      const elapsed = Date.now() - turnStartRef.current;
      const remaining = maxTimeRef.current - elapsed;
      if (remaining <= 0) {
        clearTimer();
        timeLeftRef.current = 0;
        setTimeLeft(0);
        isPlayingRef.current = false;
        setGameState("GAMEOVER");
      } else {
        const pct = (remaining / maxTimeRef.current) * 100;
        timeLeftRef.current = pct;
        setTimeLeft(pct);
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startGame = useCallback(() => {
    if (hasPlayedToday) return;
    markAsPlayed();

    clearTimer();
    isPlayingRef.current = false;
    usedWordsRef.current.clear();
    scoreRef.current = 0;
    levelRef.current = 1;
    completedWordsRef.current = [];
    maxTimeRef.current = INITIAL_TIME;
    activeTileRef.current = null;

    const word = pickWord();
    usedWordsRef.current.add(word);
    currentWordRef.current = word;
    letterIndexRef.current = 0;
    const color = generateColor();

    setScore(0);
    setLevel(1);
    setCompletedWords([]);
    setActiveTile(null);
    setTimeLeft(100);
    setCurrentWord(word);
    setLetterIndex(0);
    setThemeColor(color);
    setGameState("PLAYING");
    setShowLeaderboard(false);

    setTimeout(() => {
      isPlayingRef.current = true;
      beginTurn();
    }, 50);
  }, [beginTurn, hasPlayedToday, markAsPlayed]);

  // Save score on game over
  useEffect(() => {
    if (gameState === "GAMEOVER") {
      const finalLevel = levelRef.current;
      const finalWords = completedWordsRef.current.length;
      if (!muted) playChallengeWinSound();
      saveScore(finalLevel, finalWords).then((saved) => {

        if (saved) {
          if (finalLevel >= 25) {
            toast.success("🎉 Harika! 2 Fısılda + 2 Değiştir + 2 Senyaz kazandın!", { duration: 5000 });
          } else if (finalLevel >= 20) {
            toast.success("🎉 Süper! 2 Fısılda + 2 Değiştir kazandın!", { duration: 5000 });
          } else if (finalLevel >= 15) {
            toast.success("🎉 İyi oyun! 2 Fısılda kazandın!", { duration: 5000 });
          }
        }
      });
    }
  }, [gameState]);

  const handleTileClick = useCallback(
    (id: number) => {
      if (!isPlayingRef.current) return;
      if (id !== activeTileRef.current) {
        isPlayingRef.current = false;
        clearTimer();
        setGameState("GAMEOVER");
        return;
      }

      clearTimer();
      const newScore = scoreRef.current + POINTS_PER_LETTER;
      scoreRef.current = newScore;
      setScore(newScore);

      const word = currentWordRef.current;
      const nextIdx = letterIndexRef.current + 1;

      if (nextIdx >= word.length) {
        const bonusScore = newScore + WORD_BONUS;
        scoreRef.current = bonusScore;
        setScore(bonusScore);
        const newCompleted = [...completedWordsRef.current, word];
        completedWordsRef.current = newCompleted;
        setCompletedWords([...newCompleted]);
        levelRef.current += 1;
        setLevel(levelRef.current);
        maxTimeRef.current = Math.max(500, maxTimeRef.current * 0.9);
        setBonusVisible(true);
        setTimeout(() => setBonusVisible(false), 900);
        const newWord = pickWord();
        usedWordsRef.current.add(newWord);
        currentWordRef.current = newWord;
        letterIndexRef.current = 0;
        setCurrentWord(newWord);
        setLetterIndex(0);
        setThemeColor(generateColor());
      } else {
        letterIndexRef.current = nextIdx;
        setLetterIndex(nextIdx);
      }
      beginTurn();
    },
    [beginTurn],
  );

  const returnToMenu = () => {
    clearTimer();
    isPlayingRef.current = false;
    setGameState("MENU");
  };

  useEffect(
    () => () => {
      clearTimer();
      isPlayingRef.current = false;
    },
    [],
  );

  const renderHeader = (playing = false) => (
    <header className="reflex-header">
      <Button variant="ghost" className="match-chip" onClick={() => {
        if (playing) requestExit(() => returnToMenu());
        else requestExit(() => navigate(homeBackPath()), true);
      }}><ArrowLeft size={18} /> Geri</Button>
      {playing && <div className="reflex-header-stats"><span>Seviye {level}</span><strong>{score} puan</strong></div>}
      <GameMuteButton gameId="neon_blitz" size={40} className="match-chip reflex-mute" />
    </header>
  );

  const renderWords = () => completedWords.length > 0 && (
    <section className="reflex-words">
      <h3><BookOpen size={14} /> Tamamlananlar</h3>
      <div className="reflex-tags">{completedWords.map((word, i) => <span key={i}>{word}</span>)}</div>
    </section>
  );

  const renderMenu = () => (
    <>
      {renderHeader()}
      <main className="reflex-menu">
        {simsekAnim && <div className="reflex-lightning"><Lottie animationData={simsekAnim} loop autoplay /></div>}
        <h1 className="reflex-title">Refleks</h1>
        <section className="reflex-rewards">
          <h2><Trophy size={18} /> Seviye Ödülleri</h2>
          <div className="reflex-reward-row"><strong>15–19</strong><span>2 Fısılda</span></div>
          <div className="reflex-reward-row"><strong>20–24</strong><span>2 Fısılda · 2 Değiştir</span></div>
          <div className="reflex-reward-row"><strong>25+</strong><span>2 Fısılda · 2 Değiştir · 2 Sen Yaz</span></div>
        </section>
        {hasPlayedToday ? <section className="reflex-summary">
          <h2>Bugünkü oyun tamamlandı</h2>
          <p>Ulaştığın seviye <strong>{todayScore}</strong></p>
          <p>Yarın yeniden!</p>
        </section> : <Button className="reflex-action" onClick={startGame}><Play size={20} /> Başla</Button>}
        <Button variant="ghost" className="reflex-action reflex-action-secondary" onClick={() => setShowLeaderboard(true)}><Trophy size={18} /> Sıralama</Button>
      </main>
    </>
  );

  const renderPlaying = () => {
    const activeLetter = currentWord[letterIndex] ?? "";
    return <>
      {renderHeader(true)}
      <main className="reflex-game">
        <div className="reflex-timer" role="progressbar" aria-label="Kalan süre" aria-valuenow={Math.round(timeLeft)} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${timeLeft}%` }} />
        </div>
        <div className="reflex-word">{currentWord.split("").map((letter, i) => <div key={i} className={`reflex-letter ${i < letterIndex ? "reflex-letter-done" : i === letterIndex ? "reflex-letter-current" : ""}`}>{letter}</div>)}</div>
        <p className="reflex-target">Hedef <strong>{activeLetter}</strong></p>
        <div className="reflex-grid">{Array.from({ length: GRID_SIZE }).map((_, i) => {
          const isActive = i === activeTile;
          return <Button key={i} variant="ghost" aria-label={isActive ? `Hedef harf ${activeLetter}` : `Boş kutu ${i + 1}`} className={`reflex-tile ${isActive ? "reflex-tile-active" : ""}`} onClick={() => handleTileClick(i)}>{isActive && activeLetter}</Button>;
        })}</div>
        {bonusVisible && <div className="reflex-bonus">+{WORD_BONUS}</div>}
        {renderWords()}
      </main>
    </>;
  };

  const renderGameOver = () => (
    <>
      {renderHeader()}
      <main className="reflex-menu reflex-result">
        <Trophy className="reflex-result-trophy" size={54} />
        <h1 className="reflex-title">Oyun Bitti</h1>
        <section className="reflex-summary">
          <div className="reflex-result-score">{score}<span>puan</span></div>
          <div className="reflex-result-stats"><div><strong>{level}</strong><span>Seviye</span></div><div><strong>{completedWords.length}</strong><span>Kelime</span></div></div>
        </section>
        {renderWords()}
        {!hasPlayedToday && <Button className="reflex-action" onClick={startGame}><RefreshCw size={18} /> Tekrar Dene</Button>}
        <div className="reflex-result-actions">
          <Button variant="ghost" className="reflex-action reflex-action-secondary" onClick={() => setShowLeaderboard(true)}><Trophy size={18} /> Sıralama</Button>
          <Button variant="ghost" className="reflex-action reflex-action-secondary" onClick={() => navigate(homeBackPath())}><ArrowLeft size={18} /> Ana Sayfa</Button>
        </div>
        {hasPlayedToday && <p className="reflex-saved">Bugünkü oyun kaydedildi</p>}
      </main>
    </>
  );

  return <div className={`reflex-page ${themeColor}`}>
    <MatchBackground />
    <div className="reflex-content">
      {loading ? <div className="reflex-loading">Yükleniyor…</div> : <>
        {gameState === "MENU" && renderMenu()}
        {gameState === "PLAYING" && renderPlaying()}
        {gameState === "GAMEOVER" && renderGameOver()}
      </>}
    </div>
    {showLeaderboard && <div className="reflex-overlay" onClick={() => setShowLeaderboard(false)}>
      <section role="dialog" aria-modal="true" aria-label="Günlük Refleks Sıralaması" className="reflex-rank" onClick={(e) => e.stopPropagation()}>
        <div className="reflex-rank-heading"><h2><Trophy size={18} /> Günlük Sıralama</h2><Button variant="ghost" size="icon" aria-label="Sıralamayı kapat" onClick={() => setShowLeaderboard(false)}><X size={20} /></Button></div>
        <div className="reflex-rank-list"><ChallengeLeaderboard leaderboard={leaderboard} title="Refleks" showLevel /></div>
      </section>
    </div>}
    {ExitConfirmDialog}
  </div>;
};

export default NeonBlitz;
