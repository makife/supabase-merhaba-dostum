import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { prefetch, getCached, setCached, LB_KEYS } from "@/utils/pageDataCache";
import { usePageSwipeNav } from "@/hooks/usePageSwipeNav";
import Lottie from "lottie-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { usePageResync } from "@/hooks/useGlobalResync";
import { useSounds } from "@/hooks/useSounds";
import { IN_GAME_STATUS_POLL_MS } from "@/utils/playerActivityStatus";
import {
  ArrowLeft,
  Trophy,
  Crown,
  Medal,
  Target,
  Calendar,
  Users,
  Star,
  TrendingUp,
  CalendarRange,
  TrendingDown,
  Minus,
  RefreshCw,
} from "lucide-react";
import MatchBackground from "@/components/MatchBackground";
import { leaderboardLevel } from "@/utils/leaderboardLevel";
import LeaderboardPrizeReveal from "@/components/LeaderboardPrizeReveal";
import { leaderboardWindow } from "@/utils/leaderboardWindow";
import { isBotOnline, isBotPlaying, isLeaderboardBotId } from "@/utils/botBehavior";
import { fetchBotTotalScores } from "@/utils/leaderboardBots";
import { leaderboardBotMovement } from "@/utils/leaderboardMovement";

import { VipBadge, isUserPremium } from "@/components/VipBadge";
import liderArmaLoadingAnim from "@/assets/liderArmaLoading.json";
import { UserActionMenu, type AnchorRect } from "@/components/UserActionMenu";

const formatCompactNumber = (value: number | null | undefined) => {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}Mr`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (Math.abs(n) >= 100_000) return `${(n / 1_000).toFixed(0)}B`;
  return n.toLocaleString("tr-TR");
};

interface LeaderboardEntry {
  user_id: string;
  username: string;
  avatar_url: string | null;
  score: number;
  games_played: number;
  wins: number;
  best_word: string | null;
  best_word_score: number;
  rank: number;
  change?: number;
  isPremium?: boolean;
}

interface UserStats {
  allTime: LeaderboardEntry | null;
  weekly: LeaderboardEntry | null;
  monthly: LeaderboardEntry | null;
}

const LeaderboardPage = () => {
  const navigate = useNavigate();
  const { playSound } = useSounds();
  const { user } = useAuth();
  const { isUserOnline } = useUser();
  const { toast } = useToast();
  const [allTimeLeaders, setAllTimeLeaders] = useState<LeaderboardEntry[]>([]);
  const [weeklyLeaders, setWeeklyLeaders] = useState<LeaderboardEntry[]>([]);
  const [monthlyLeaders, setMonthlyLeaders] = useState<LeaderboardEntry[]>([]);
  const [userStats, setUserStats] = useState<UserStats>({
    allTime: null,
    weekly: null,
    monthly: null,
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all-time");
  // Sekmeler yatay swipe kullandığı için sayfa geçişi sadece ekran kenarından
  const { containerRef: pageSwipeRef, swipeHandlers: pageSwipeHandlers } = usePageSwipeNav({ route: "/leaderboard", edgeOnly: true });
  const swipeRef = useRef<{ x: number; y: number; dx: number; axis: "none" | "x" | "y" } | null>(null);
  const dragLayerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const TAB_ORDER = ["all-time", "monthly", "weekly"];



  const [playerLevels, setPlayerLevels] = useState<Record<string, number | null>>({});
  const [botLevels, setBotLevels] = useState<Record<string, number | null>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [premiumUsers, setPremiumUsers] = useState<Set<string>>(new Set());
  const [inGameUsers, setInGameUsers] = useState<Set<string>>(new Set());
  const [liderLoadingAnim, setLiderLoadingAnim] = useState<any>(null);
  const [menuTarget, setMenuTarget] = useState<LeaderboardEntry | null>(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState<AnchorRect | null>(null);
  const botRankBaselines = useRef<Record<string, Map<string, number>>>({});
  const withBotMovement = (entries: LeaderboardEntry[], period: string) => {
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const key = `${period}:${date}`;
    const baseline = botRankBaselines.current[key] ||= new Map();
    return leaderboardBotMovement(entries, baseline);
  };

  const openUserMenu = (leader: LeaderboardEntry, e: React.MouseEvent<HTMLElement>) => {
    playSound("buttonClick");
    setMenuAnchorRect(e.currentTarget.getBoundingClientRect());
    setMenuTarget(leader);
  };

  const fetchOwnEntry = async (period: "season" | "weekly" | "monthly"): Promise<LeaderboardEntry | null> => {
    if (!user) return null;
    const { data, error } = await supabase.rpc("get_my_leaderboard_entry", { period_type: period });
    if (error) throw error;
    const entry = data?.[0];
    return entry ? {
      user_id: entry.user_id, username: entry.username || "Anonim", avatar_url: entry.avatar_url,
      score: Number(entry.score), games_played: Number(entry.games_played), wins: Number(entry.games_won),
      rank: Number(entry.rank_position), best_word: null, best_word_score: 0, change: 0,
    } : null;
  };

  // Fetch premium status + in_game status for a list of user IDs
  const fetchPremiumStatus = async (userIds: string[]) => {
    if (userIds.length === 0) return;
    try {
      const now = new Date();

      // useActivityTracker maçtayken heartbeat'i profiles.last_seen'e yazıyor
      // (player_activities'e DEĞİL — o tablo bu akışla ilgisiz, bu yüzden eski
      // kontrol gerçek maçtaki oyuncuları da "stale" sayıyordu).
      // Heartbeat aralığı maçta 15sn, bu yüzden eşik onun biraz üstünde olmalı
      // (tam 12sn gibi dar bir eşik, iki heartbeat arası her an stale görünmesine yol açıyordu).
      const IN_GAME_LAST_SEEN_STALE_MS = 25_000;
      const staleThreshold = now.getTime() - IN_GAME_LAST_SEEN_STALE_MS;

      const { data } = await supabase
        .from("profiles")
        .select("id, premium_until, in_game, last_seen, total_score")
        .in("id", userIds);

      if (data) {
        const premSet = new Set<string>();
        const gameSet = new Set<string>();
        const levels: Record<string, number | null> = {};

        data.forEach((p: any) => {
          levels[p.id] = leaderboardLevel(p.total_score);
          // Premium kullanıcıları ekle
          if (p.premium_until && new Date(p.premium_until) > now) premSet.add(p.id);

          // in_game flag'i true VE last_seen yakın zamanda güncellenmişse neon mavi yap.
          // Sadece in_game'e bakmak, takılı kalmış (stale) flag'leri de maçtaymış gibi gösterir.
          const lastSeenMs = p.last_seen ? new Date(p.last_seen).getTime() : 0;
          if (p.in_game && lastSeenMs > staleThreshold) gameSet.add(p.id);
        });

        setPlayerLevels(levels);
        setPremiumUsers(premSet);
        setInGameUsers(gameSet);
      }
    } catch (e) {
      console.error("Error fetching premium status:", e);
    }
  };

  // 4-aylık sezon başlangıç tarihi hesapla (Ocak-Nisan, Mayıs-Ağustos, Eylül-Aralık)
  const getSeasonStart = (): string => {
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();
    const seasonStartMonth = month < 4 ? 0 : month < 8 ? 4 : 8;
    return new Date(year, seasonStartMonth, 1).toISOString();
  };

  // Genel sıralama (4 aylık sezon) - RPC ile
  const fetchAllTimeLeaders = async (force = false) => {
    try {
      const fetcher = async () => {
        const { data, error } = await supabase.rpc("get_season_leaderboard", { limit_count: 100 });
        if (error) throw error;
        return Array.isArray(data) ? data : [];
      };
      const data = force
        ? await fetcher().then((d) => { setCached(LB_KEYS.season, d); return d; })
        : await prefetch(LB_KEYS.season, fetcher);

      const allTimeData = Array.isArray(data)
        ? data.map((entry: any) => ({
            user_id: entry.user_id,
            username: entry.username || "Anonim",
            avatar_url: entry.avatar_url,
            score: entry.season_score || 0,
            games_played: entry.games_played || 0,
            wins: entry.games_won || 0,
            best_word: null,
            best_word_score: 0,
            rank: entry.rank_position || 0,
            change: 0,
          }))
        : [];

      setAllTimeLeaders(withBotMovement(allTimeData, "season"));

      if (user) {
        const userEntry = allTimeData.find((entry: LeaderboardEntry) => entry.user_id === user.id) || await fetchOwnEntry("season");
        setUserStats((prev) => ({ ...prev, allTime: userEntry || null }));
      }
    } catch (error) {
      console.error("Error fetching season leaders:", error);
      setAllTimeLeaders([]);
    }
  };

  // Haftalık sıralama
  const fetchWeeklyLeaders = async (force = false) => {
    try {
      const fetcher = async () => {
        const { data, error } = await supabase.rpc("get_weekly_leaderboard", { limit_count: 100 });
        if (error) throw error;
        return Array.isArray(data) ? data : [];
      };
      const data = force
        ? await fetcher().then((d) => { setCached(LB_KEYS.weekly, d); return d; })
        : await prefetch(LB_KEYS.weekly, fetcher);

      const weeklyData = Array.isArray(data)
        ? data.map((entry: any, index: number) => ({
            user_id: entry.user_id,
            username: entry.username || "Anonim",
            avatar_url: entry.avatar_url,
            score: entry.weekly_score || 0,
            games_played: entry.games_played || 0,
            wins: entry.games_won || 0,
            best_word: null,
            best_word_score: 0,
            rank: entry.rank_position || index + 1,
            change: entry.rank_change || 0,
          }))
        : [];

      setWeeklyLeaders(withBotMovement(weeklyData, "weekly"));

      if (user) {
        const userEntry = weeklyData.find((entry: LeaderboardEntry) => entry.user_id === user.id) || await fetchOwnEntry("weekly");
        setUserStats((prev) => ({ ...prev, weekly: userEntry || null }));
      }
    } catch (error) {
      console.error("Error fetching weekly leaders:", error);
      setWeeklyLeaders([]);
    }
  };

  // Aylık sıralama
  const fetchMonthlyLeaders = async (force = false) => {
    try {
      const fetcher = async () => {
        const { data, error } = await supabase.rpc("get_monthly_leaderboard", { limit_count: 100 });
        if (error) throw error;
        return Array.isArray(data) ? data : [];
      };
      const data = force
        ? await fetcher().then((d) => { setCached(LB_KEYS.monthly, d); return d; })
        : await prefetch(LB_KEYS.monthly, fetcher);

      const monthlyData = Array.isArray(data)
        ? data.map((entry: any, index: number) => ({
            user_id: entry.user_id,
            username: entry.username || "Anonim",
            avatar_url: entry.avatar_url,
            score: entry.monthly_score || 0,
            games_played: entry.games_played || 0,
            wins: entry.games_won || 0,
            best_word: null,
            best_word_score: 0,
            rank: entry.rank_position || index + 1,
            change: entry.rank_change || 0,
          }))
        : [];

      setMonthlyLeaders(withBotMovement(monthlyData, "monthly"));

      if (user) {
        const userEntry = monthlyData.find((entry: LeaderboardEntry) => entry.user_id === user.id) || await fetchOwnEntry("monthly");
        setUserStats((prev) => ({ ...prev, monthly: userEntry || null }));
      }
    } catch (error) {
      console.error("Error fetching monthly leaders:", error);
      setMonthlyLeaders([]);
    }
  };


  const handleLeaderboardResync = useCallback(async (force = false) => {
    await Promise.all([
      fetchAllTimeLeaders(force),
      fetchWeeklyLeaders(force),
      fetchMonthlyLeaders(force),
    ]);
  }, [user?.id]);

  // Fetch premium status whenever leaders change + poll every 15s for in_game updates
  useEffect(() => {
    const allUserIds = [
      ...allTimeLeaders.map(l => l.user_id),
      ...weeklyLeaders.map(l => l.user_id),
      ...monthlyLeaders.map(l => l.user_id),
      ...Object.values(userStats).filter(Boolean).map(l => l.user_id),
    ];
    const uniqueIds = [...new Set(allUserIds)];
    if (uniqueIds.length === 0) return;
    fetchPremiumStatus(uniqueIds);
    const interval = setInterval(() => fetchPremiumStatus(uniqueIds), IN_GAME_STATUS_POLL_MS);
    return () => clearInterval(interval);
  }, [allTimeLeaders, weeklyLeaders, monthlyLeaders, userStats]);

  // Hazır oyuncuların profil satırı yok; seviyeleri sunucudaki toplam puanlarından gelir.
  const botIdsKey = useMemo(() => [...new Set([
    ...allTimeLeaders, ...weeklyLeaders, ...monthlyLeaders,
  ].map((l) => l.user_id).filter(isLeaderboardBotId))].sort().join(","), [allTimeLeaders, weeklyLeaders, monthlyLeaders]);

  useEffect(() => {
    if (!botIdsKey) return;
    let cancelled = false;
    fetchBotTotalScores(botIdsKey.split(",")).then((scores) => {
      if (cancelled) return;
      setBotLevels(Object.fromEntries(Object.entries(scores).map(([id, score]) => [id, leaderboardLevel(score)])));
    });
    return () => { cancelled = true; };
  }, [botIdsKey]);

  usePageResync(() => handleLeaderboardResync(true), "LeaderboardPage", false);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void handleLeaderboardResync(true);
    }, 60_000);
    return () => clearInterval(interval);
  }, [handleLeaderboardResync]);

  useEffect(() => {
    fetch("/liderArmaLoading.json")
      .then((r) => r.json())
      .then(setLiderLoadingAnim)
      .catch(console.error);
  }, []);

  useEffect(() => {
    const loadData = async () => {
      // Prefetch edilmiş veri varsa spinner göstermeden anında aç
      const hasCache = !!(getCached(LB_KEYS.season) || getCached(LB_KEYS.weekly) || getCached(LB_KEYS.monthly));
      setLoading(!hasCache);
      await handleLeaderboardResync();
      setLoading(false);
    };
    loadData();
  }, [user]);

  useEffect(() => {
    const refetchActive = async () => {
      if (activeTab === "all-time") await fetchAllTimeLeaders();
      if (activeTab === "weekly") await fetchWeeklyLeaders();
      if (activeTab === "monthly") await fetchMonthlyLeaders();
    };
    refetchActive();
  }, [activeTab]);

  useEffect(() => {
    const onVisible = async () => {
      if (document.visibilityState === "visible") {
        await handleLeaderboardResync(true);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [handleLeaderboardResync]);

  const getRankIcon = (rank: number, _tab: LeaderboardTab) => (
    <div className="leaderboard-rank">{rank}</div>
  );

  const getRankChangeIcon = (change?: number, showNeutral = false) => {
    if (!change) return showNeutral ? <span className="leaderboard-change leaderboard-muted" role="img" aria-label="Sıra değişmedi"><Minus /></span> : null;
    return <span role="img" aria-label={`${Math.abs(change)} sıra ${change > 0 ? "yükseldi" : "düştü"}`} className={`leaderboard-change ${change > 0 ? "leaderboard-change-up" : "leaderboard-change-down"}`}>
      {change > 0 ? <TrendingUp /> : <TrendingDown />}{change > 0 ? `+${change}` : change}
    </span>;
  };

  const renderPlayerStatus = (id: string) => {
    const playing = isLeaderboardBotId(id) ? isBotPlaying(id, Date.now()) : inGameUsers.has(id);
    if (!playing && !isUserOnline(id) && !(isLeaderboardBotId(id) && isBotOnline(id, Date.now()))) return null;
    const label = playing ? "Oyunda" : "Çevrimiçi";
    return <span className={`leaderboard-status-dot ${playing ? "leaderboard-status-playing" : "leaderboard-status-online"}`} role="img" aria-label={label} title={label} />;
  };
  const renderLevel = (id: string) => <span className="leaderboard-level"><Star className="w-3 h-3" />Seviye {playerLevels[id] ?? botLevels[id] ?? "—"}</span>;

  type LeaderboardTab = "season" | "monthly" | "weekly";

  // sezon* ve aylik* çerçeve JSON'larının hepsi 1000x591 (KARE DEĞİL, ~1.69:1 en-boy oranında).
  // Bu yüzden kutuyu kare değil, bu orana göre dikdörtgen render ediyoruz - yoksa çerçeve görseli düşey eksende sıkışıp bozulur.
  const FRAME_ASPECT = 1000 / 591;

  // avatarPx: her çerçevenin GERÇEK iç boşluğuna göre ölçüldü (görselleri açıp piksel piksel kontrol ettim).
  //  - season (sezonBirinci/Ikinci/Ucuncu): temiz, dairesel "delik" olan altın/gümüş/bronz halka - delik canvas yüksekliğinin ~%52'si
  //  - monthly (aylikBirinci/Ikinci/Ucuncu): defne yaprağı (çelenk) tasarımı, keskin bir delik yok - iç boşluk canvas yüksekliğinin ~%38'i (tahmini, yapraklar organik olduğu için kesin sınır yok)
  // weekly: mevcut haftalık çerçeve - dokunmadım, eskisi gibi kare kutu.
  // Kanka: 3 sekmede de podyumdaki 1./2./3. avatar boyutları ve aralarındaki mesafe birebir aynı olsun.
  // Bu yüzden avatarPx tüm sekmelerde eşit; lottieH ise çerçeve tasarımına göre değişiyor (görsel çerçeve boyutu).
  const FRAME_CONFIG: Record<LeaderboardTab, { lg: { avatarPx: number; lottieH: number }; sm: { avatarPx: number; lottieH: number } }> = {
    season: {
      lg: { avatarPx: 68, lottieH: 120 },
      sm: { avatarPx: 50, lottieH: 90 },
    },
    monthly: {
      lg: { avatarPx: 68, lottieH: 120 },
      sm: { avatarPx: 50, lottieH: 90 },
    },
    weekly: {
      lg: { avatarPx: 68, lottieH: 120 },
      sm: { avatarPx: 50, lottieH: 90 },
    },
  };

  // Ekran görüntülerinde görüldüğü üzere, asıl sorun 2./3. kutuların TOPLAM satır genişliği değil,
  // aralarındaki BOŞLUĞUN kendisiydi: haftalıkta boşluk (eski 80px) sezon/aylığa (18px) göre çok
  // daha büyük görünüyordu, kutular kare olduğu için bu boşluk çıplak gözle daha da belirginleşiyordu.
  // Çözüm: kutu genişliği ne olursa olsun aynı sabit boşluğu kullanmak - böylece üç sekmede de
  // 2. ve 3. kart arasındaki boşluk birebir aynı görünüyor.
  // Aynı px'lik gap, farklı en-boy oranlı çerçevelerde AYNI görsel boşluk anlamına gelmiyor:
  // sezon/aylık çerçevesi geniş (152px) ve görseli muhtemelen kutu sınırları içinde kalıyor;
  // haftalık çerçeve kare (90px) ama kanatlar muhtemelen kutunun dışına taşıyor. Bu yüzden ikisini
  // ayrı sabit olarak tutup gözle ince ayar yapıyoruz - Lottie'nin gerçek çizim sınırlarını
  // koddan bilemediğimiz için kesin matematiksel eşitlik kurulamıyor.
  const [frameData, setFrameData] = useState<Record<LeaderboardTab, { first: any; second: any; third: any }>>({
    season: { first: null, second: null, third: null },
    monthly: { first: null, second: null, third: null },
    weekly: { first: null, second: null, third: null },
  });

  useEffect(() => {
    Promise.all([
      fetch("/sezonBirinci.json").then(r => r.json()),
      fetch("/sezonIkinci.json").then(r => r.json()),
      fetch("/sezonUcuncu.json").then(r => r.json()),
      fetch("/aylikBirinci.json").then(r => r.json()),
      fetch("/aylikIkinci.json").then(r => r.json()),
      fetch("/aylikUcuncu.json").then(r => r.json()),
      fetch("/birincijson.json").then(r => r.json()),
      fetch("/ikincijson.json").then(r => r.json()),
      fetch("/ucuncujson.json").then(r => r.json()),
    ])
      .then(([sezonB, sezonI, sezonU, aylikB, aylikI, aylikU, haftaB, haftaI, haftaU]) => {
        setFrameData({
          season: { first: sezonB, second: sezonI, third: sezonU },
          monthly: { first: aylikB, second: aylikI, third: aylikU },
          weekly: { first: haftaB, second: haftaI, third: haftaU },
        });
      })
      .catch(console.error);
  }, []);

  const renderPodiumItem = (leader: LeaderboardEntry, rank: number, size: "lg" | "sm", tab: LeaderboardTab) => {
    const isCurrentUser = leader.user_id === user?.id;
    const { avatarPx, lottieH } = FRAME_CONFIG[tab][size];
    // weekly kare kutuda kalıyor (mevcut davranış); season & monthly gerçek 1000x591 oranında render ediliyor
    const lottieW = tab === "weekly" ? lottieH : Math.round(lottieH * FRAME_ASPECT);
    const tabFrames = frameData[tab];
    const animData = rank === 1 ? tabFrames.first : rank === 2 ? tabFrames.second : tabFrames.third;
    return (
      <div className={`leaderboard-podium-item leaderboard-podium-${rank}`}>
        <div className={`leaderboard-podium-figure ${tab === "season" ? "" : `leaderboard-podium-figure-${tab}`}`} style={{ height: lottieH }}>
        <div className="leaderboard-podium-frame" style={{ width: lottieW, height: lottieH }}>
          {/* Lottie animation frame */}
          {animData && (
            <Lottie
              animationData={animData}
              loop
              autoplay
              style={{ position: 'absolute', inset: 0, width: lottieW, height: lottieH, pointerEvents: 'none' }}
            />
          )}
                    {/* Avatar centered inside lottie */}
          {/* Kapsayıcıya z-10 vererek lottie animasyonunun (z belirtilmemişse 0 sayılır) üzerine çıkartıyoruz */}
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div className="relative">
              <Avatar
                className="leaderboard-avatar cursor-pointer active:scale-95 transition-transform"
                style={{ width: avatarPx, height: avatarPx }}
                onClick={(e) => openUserMenu(leader, e)}
              >
                <AvatarImage src={leader.avatar_url || undefined} alt={leader.username} />
                <AvatarFallback className="leaderboard-avatar-fallback text-xs">
                  {leader.username.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              
              {premiumUsers.has(leader.user_id) && (
                // z-30 vererek hem avatarın hem de Lottie'nin en tepesinde kalmasını garanti ediyoruz
                <div className="absolute -top-1 -right-1 z-30">
                  <VipBadge size="xs" />
                </div>
              )}
            </div>
          </div>
        </div>
        </div>
        <div className="leaderboard-podium-block">
          <span className="leaderboard-podium-number" aria-label={`${rank}. sıra`}>{rank}</span>
          <div className="leaderboard-podium-name-row">
            <h3 className="leaderboard-name" onClick={(e) => openUserMenu(leader, e)} title={leader.username}>
              {leader.username}{isCurrentUser && <span className="leaderboard-you"> (Sen)</span>}
            </h3>
            {renderPlayerStatus(leader.user_id)}
          </div>
          {renderLevel(leader.user_id)}
          {isLeaderboardBotId(leader.user_id) && getRankChangeIcon(leader.change, true)}
          <div className="leaderboard-podium-stats">
            <span className="leaderboard-points"><Target />{formatCompactNumber(leader.score)}</span>
            {leader.games_played > 0 && <span title="Oyun"><Users />{leader.games_played}</span>}
            {leader.wins > 0 && <span title="Zafer"><Trophy />{leader.wins}</span>}
          </div>
        </div>

      </div>
    );
  };


  const renderLeaderboard = (leaders: LeaderboardEntry[], showChange: boolean, tab: LeaderboardTab) => {
    const own = tab === "weekly" ? userStats.weekly : tab === "monthly" ? userStats.monthly : userStats.allTime;
    leaders = leaderboardWindow(leaders, own);
    if (leaders.length === 0) {
      return (
        <div className="text-center py-12">
          <div className="leaderboard-empty-icon">
            <Trophy className="w-10 h-10" />
          </div>
          <p className="leaderboard-muted font-bold">Henüz oyun oynayan yok</p>
          <p className="leaderboard-muted text-sm mt-1">İlk sen ol!</p>
        </div>
      );
    }

    const top3 = leaders.slice(0, 3);
    const rest = leaders.slice(3);
    const first = top3[0];
    const second = top3[1];
    const third = top3[2];

    return (
      <div className="space-y-3">
        {/* Podium - Top 3: 2. solda, 1. ortada en yüksek, 3. sağda */}
        {top3.length > 0 && (
          <div className="leaderboard-podium">
            {second && renderPodiumItem(second, 2, "sm", tab)}
            {first && renderPodiumItem(first, 1, "lg", tab)}
            {third && renderPodiumItem(third, 3, "sm", tab)}
          </div>
        )}

        {/* Rest of leaderboard */}
        {rest.map((leader) => {
          const isCurrentUser = leader.user_id === user?.id;

          return (
            <div key={leader.user_id} data-testid="leaderboard-row" className={`leaderboard-row ${isCurrentUser ? "leaderboard-row-own" : ""}`}>
              {getRankIcon(leader.rank, tab)}
              <div className="relative flex-shrink-0">
                <Avatar className="leaderboard-avatar leaderboard-list-avatar cursor-pointer active:scale-95" onClick={(e) => openUserMenu(leader, e)}>
                  <AvatarImage src={leader.avatar_url || undefined} alt={leader.username} />
                  <AvatarFallback className="leaderboard-avatar-fallback">{leader.username.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                {premiumUsers.has(leader.user_id) && <div className="absolute -top-1 -right-1 z-20"><VipBadge size="xs" /></div>}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="leaderboard-name" title={leader.username} onClick={(e) => openUserMenu(leader, e)}>{leader.username}</h3>
                  {renderPlayerStatus(leader.user_id)}
                  {isCurrentUser && <Badge className="leaderboard-you-badge">Sen</Badge>}
                </div>
                {renderLevel(leader.user_id)}
                <div className="leaderboard-row-stats">
                  <span title="Oyun"><Users />{leader.games_played}</span>
                  <span title="Zafer"><Trophy />{leader.wins}</span>
                </div>
              </div>
              <div className="leaderboard-row-score">
                <strong>{formatCompactNumber(leader.score)}</strong>
                <span className="leaderboard-muted">puan</span>
                {(showChange || isLeaderboardBotId(leader.user_id)) && getRankChangeIcon(leader.change, isLeaderboardBotId(leader.user_id))}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const getCurrentUserStats = () => {
    switch (activeTab) {
      case "weekly":
        return userStats.weekly;
      case "monthly":
        return userStats.monthly;
      default:
        return userStats.allTime;
    }
  };

  if (loading) {
    return (
      <div
        className="leaderboard-page fixed inset-0 flex items-center justify-center"
      >
        <MatchBackground />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <Lottie animationData={liderArmaLoadingAnim} loop autoplay style={{ width: 160, height: 160 }} />
          <p className="leaderboard-muted font-bold">Yükleniyor...</p>
        </div>
      </div>
    );
  }

  const currentStats = getCurrentUserStats();

  return (
    <div
      ref={pageSwipeRef}
      {...pageSwipeHandlers}
      className="leaderboard-page fixed inset-0 flex flex-col overflow-hidden"
    >
      <MatchBackground />
      <div className="leaderboard-header flex-none relative z-30">
        <div className="leaderboard-content px-4 pt-3 pb-2">
          <div className="flex items-center justify-between mb-3">
            <Button onClick={() => { playSound("buttonClick"); navigate("/"); }} className="match-chip"><ArrowLeft className="w-4 h-4 mr-1.5" />Geri</Button>
            <Button className="match-chip match-chip-icon" aria-label="Sıralamayı yenile" title="Sıralamayı yenile" disabled={refreshing} onClick={async () => {
              playSound("buttonClick"); setRefreshing(true);
              try { await handleLeaderboardResync(true); } finally { setRefreshing(false); }
            }}><RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /></Button>
          </div>
          <h1 className="leaderboard-title">Liderlik</h1>
          {currentStats && <section className="leaderboard-performance">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="flex items-center gap-1.5 text-xs font-bold"><Star className="w-3.5 h-3.5" />Senin Performansın</span>
              <span className="leaderboard-period">{activeTab === "weekly" ? "Bu Hafta" : activeTab === "monthly" ? "Bu Ay" : "Sezon"}</span>
            </div>
            <div className="leaderboard-performance-stats">
              <div><strong>{currentStats.rank || "—"}</strong><span>Sıra</span></div>
              <div><strong>{formatCompactNumber(currentStats.score)}</strong><span>Puan</span></div>
              <div><strong>{formatCompactNumber(currentStats.games_played)}</strong><span>Oyun</span></div>
              <div><strong>{formatCompactNumber(currentStats.wins)}</strong><span>Zafer</span></div>
            </div>
          </section>}

          {/* Prize Banner (gizli — "ÖDÜL BURADA" kartına tıklanınca açılır) */}
          <div className="mt-3">
            <LeaderboardPrizeReveal tab={activeTab as "all-time" | "weekly" | "monthly"} />
          </div>



          {/* Tabs */}
          <div className="mt-3">
            <Tabs value={activeTab} onValueChange={(val) => { playSound("buttonClick"); setActiveTab(val); }} className="w-full">
              <TabsList className="leaderboard-tabs relative grid w-full grid-cols-3 p-1 h-auto">
                {/* Kayan aktif gösterge */}
                <div
                  ref={pillRef}
                  aria-hidden
                  className="leaderboard-tab-pill absolute top-1 bottom-1 left-1 pointer-events-none"
                  style={{
                    width: "calc((100% - 0.5rem) / 3)",
                    transform: `translate3d(${TAB_ORDER.indexOf(activeTab) * 100}%,0,0)`,
                    transition: "transform 240ms cubic-bezier(0.22,1,0.36,1), background-color 240ms ease-out",
                    willChange: "transform",
                  }}
                />
                <TabsTrigger
                  value="all-time"
                  className="leaderboard-tab relative z-10 text-sm font-bold py-2"
                >
                  <Trophy className="w-3.5 h-3.5 mr-1.5" />
                  <span>Genel</span>
                </TabsTrigger>
                <TabsTrigger
                  value="monthly"
                  className="leaderboard-tab relative z-10 text-sm font-bold py-2"
                >
                  <CalendarRange className="w-3.5 h-3.5 mr-1.5" />
                  <span>Aylık</span>
                </TabsTrigger>
                <TabsTrigger
                  value="weekly"
                  className="leaderboard-tab relative z-10 text-sm font-bold py-2"
                >
                  <Calendar className="w-3.5 h-3.5 mr-1.5" />
                  <span>Haftalık</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

        </div>
      </div>

      {/* Scrollable Content */}
      <div
        className="leaderboard-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-4 relative z-10"
        style={{ touchAction: "pan-y" }}
        onTouchStart={(e) => {
          swipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, axis: "none" };
          const el = dragLayerRef.current;
          if (el) el.style.transition = "none";
          if (pillRef.current) pillRef.current.style.transition = "none";
        }}
        onTouchMove={(e) => {
          const s = swipeRef.current;
          if (!s) return;
          const dx = e.touches[0].clientX - s.x;
          const dy = e.touches[0].clientY - s.y;
          if (s.axis === "none") {
            if (Math.abs(dx) < 14 && Math.abs(dy) < 14) return;
            s.axis = Math.abs(dx) > Math.abs(dy) * 2 ? "x" : "y";
          }
          if (s.axis !== "x") return;
          // Dikey kaçış olursa yatay geçişi iptal et
          if (Math.abs(dy) > 34) {
            s.axis = "y";
            s.dx = 0;
            const layer = dragLayerRef.current;
            if (layer) {
              layer.style.transition = "transform 180ms ease-out, opacity 180ms ease-out";
              layer.style.transform = "translate3d(0,0,0)";
              layer.style.opacity = "1";
            }
            if (pillRef.current) {
              pillRef.current.style.transition = "transform 180ms ease-out";
              pillRef.current.style.transform = `translate3d(${TAB_ORDER.indexOf(activeTab) * 100}%,0,0)`;
            }
            return;
          }
          const idx = TAB_ORDER.indexOf(activeTab);
          const atEdge = (dx < 0 && idx === TAB_ORDER.length - 1) || (dx > 0 && idx === 0);
          const eff = atEdge ? dx * 0.25 : dx;
          s.dx = eff;
          const el = dragLayerRef.current;
          if (el) {
            const w = el.offsetWidth || 1;
            el.style.transform = `translate3d(${eff}px,0,0)`;
            el.style.opacity = String(Math.max(0.45, 1 - Math.abs(eff) / w));
            // Aktif gösterge parmakla birlikte kaysın (ters yönde)
            if (pillRef.current) {
              const frac = Math.max(-1, Math.min(1, -eff / w * 1.6));
              pillRef.current.style.transform = `translate3d(${(idx + frac) * 100}%,0,0)`;
            }
          }
        }}
        onTouchEnd={() => {
  const s = swipeRef.current;
  swipeRef.current = null;
  const el = dragLayerRef.current;
  if (!s || !el) return;
  const w = el.offsetWidth || 1;
  const idx = TAB_ORDER.indexOf(activeTab);
  const dir = s.dx < 0 ? 1 : -1;
  const nextIdx = idx + dir;
  const commit = s.axis === "x" && Math.abs(s.dx) > Math.min(90, w * 0.22) && nextIdx >= 0 && nextIdx < TAB_ORDER.length;
  const pill = pillRef.current;
  
  const settlePill = (target: number) => {
    if (!pill) return;
    pill.style.transition = "transform 260ms cubic-bezier(0.22,1,0.36,1)";
    pill.style.transform = `translate3d(${target * 100}%,0,0)`;
  };

  if (!commit) {
    el.style.transition = "transform 220ms cubic-bezier(0.22,1,0.36,1), opacity 220ms ease-out";
    el.style.transform = "translate3d(0,0,0)";
    el.style.opacity = "1";
    settlePill(idx);
    return;
  }

  playSound("buttonClick");
  try { navigator.vibrate?.(8); } catch {}
  settlePill(nextIdx);

  // DÜZELTME 1: Yön hesabı
  const startX = s.dx < 0 ? Math.min(w * 0.4, 180) : -Math.min(w * 0.4, 180);

  setActiveTab(TAB_ORDER[nextIdx]);

  // DÜZELTME 2: Başlangıç konumunu oturtma
  el.style.transition = "none";
  el.style.transform = `translate3d(${startX}px,0,0)`;
  el.style.opacity = "0.5";

  // DÜZELTME 3: Merkeze kaydırma animasyonu
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const n2 = dragLayerRef.current;
      if (!n2) return;
      n2.style.transition = "transform 260ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease-out";
      n2.style.transform = "translate3d(0,0,0)";
      n2.style.opacity = "1";
    });
  });
}}

      >
        <div ref={dragLayerRef} className="leaderboard-content relative z-10" style={{ willChange: "transform, opacity" }}>
          {activeTab === "all-time" && renderLeaderboard(allTimeLeaders, false, "season")}
          {activeTab === "weekly" && renderLeaderboard(weeklyLeaders, true, "weekly")}
          {activeTab === "monthly" && renderLeaderboard(monthlyLeaders, true, "monthly")}

          {/* Bottom Spacer */}
          <div className="h-20" />
        </div>
      </div>


      <UserActionMenu
        open={!!menuTarget}
        onOpenChange={(o) => {
          if (!o) {
            setMenuTarget(null);
            setMenuAnchorRect(null);
          }
        }}
        userId={menuTarget?.user_id ?? null}
        username={menuTarget?.username}
        avatarUrl={menuTarget?.avatar_url ?? null}
        anchorRect={menuAnchorRect}
        fromRoute="/leaderboard"
      />
    </div>
  );
};

export default LeaderboardPage;
