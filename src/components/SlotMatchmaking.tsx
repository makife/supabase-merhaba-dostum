import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Lottie, { LottieRefCurrentProps } from "lottie-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { User } from "lucide-react";
import { useMatchmaking } from "@/contexts/NewMatchmakingContext";
import { useAuth } from "@/contexts/AuthContext";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import modalBg from "@/assets/rakipAraniyorModal.webp";
import rakipBulundu from "@/assets/rakipBulundu.webp";
import dunyaHaritasiArama from "@/assets/dunyaHaritasiArama.json";
import versusBulundu from "@/assets/versusBulundu.json";
import robotAvatar from "@/assets/robot-avatar.webp";
import MatchBackground from "@/components/MatchBackground";
import { PressableZone } from "@/components/ui/pressable-zone";
import {
  playMatchmakingSearchSound,
  stopMatchmakingSearchSound,
  playMatchFoundSound,
} from "@/utils/matchmakingSounds";


interface SlotMatchmakingProps {
  onCancel: () => void;
  searchProgress: number;
}

interface Player {
  avatar: string | null;
  name: string;
}

const EMPTY_PLAYER: Player = { avatar: null, name: "Oyuncu" };
const EMPTY_POOL: Player[] = [];

const SLOT_COUNT = 2;
const INITIAL_SPEED = 30;
const SLOT_ITEM_HEIGHT = 80;
const REEL_LENGTH = 30;

// Normalized coordinates measured from rakipAraniyorModal.webp (832 x 1248)
const BOXES = [
  { left: 15.4, top: 24.8, width: 32.7, height: 21.3 },
  { left: 52.3, top: 24.8, width: 32.7, height: 21.3 },
];
const CANCEL_ZONE = { left: 22.8, top: 82.5, width: 54.5, height: 7.2 };
const MAP_ZONE = { left: 12, top: 48, width: 76, height: 32 };

// Fit the complete animation inside the existing 1.8s navigation window.
const FOUND_ANIMATION_SPEED = ((versusBulundu.op - versusBulundu.ip) / versusBulundu.fr) / 1.5;

export const SlotMatchmaking = ({ onCancel, searchProgress }: SlotMatchmakingProps) => {
  const { user } = useAuth();
  const { profile } = useUser();
  const { restartSearch, currentGameType, matchFound, currentRoom } = useMatchmaking();
  // Read only the same public-facing profile fields used elsewhere in the app.
  const { data: searchPlayers = EMPTY_POOL } = useQuery({
    queryKey: ["matchmaking-avatar-pool", user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async (): Promise<Player[]> => {
      const { data, error } = await supabase.from("profiles")
        .select("username, avatar_url")
        .not("avatar_url", "is", null)
        .neq("avatar_url", "")
        .order("last_seen", { ascending: false, nullsFirst: false })
        .limit(40);
      if (error) throw error;
      return (data ?? []).map((p) => ({ avatar: p.avatar_url, name: p.username || "Oyuncu" }));
    },
  });
  const { data: roomPlayers = [] } = useQuery({
    queryKey: ["matchmaking-room-avatars", currentRoom?.id],
    enabled: Boolean(currentRoom?.id),
    refetchInterval: matchFound ? 500 : 1500,
    queryFn: async () => {
      const { data, error } = await supabase.from("game_participants")
        .select("user_id, is_bot, profiles(username, avatar_url)")
        .eq("room_id", currentRoom!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const ownPlayer: Player = {
    avatar: profile?.avatar_url || user?.user_metadata?.avatar_url || null,
    name: profile?.username || "Sen",
  };
  const opponent = roomPlayers.find((p) => p.user_id !== user?.id || p.is_bot);
  const matchedPlayers: Player[] = [ownPlayer, opponent?.is_bot
    ? { avatar: robotAvatar, name: "Bilgisayar" }
    : { avatar: opponent?.profiles?.avatar_url || null, name: opponent?.profiles?.username || "Rakip" }];
  return <SlotMatchmakingView
    onCancel={onCancel}
    searchProgress={searchProgress}
    searchPlayers={searchPlayers}
    matchedPlayers={matchedPlayers}
    matchFound={matchFound}
    onRetry={() => restartSearch(currentGameType)}
  />;
};

interface SlotMatchmakingViewProps extends SlotMatchmakingProps {
  searchPlayers: Player[];
  matchedPlayers: Player[];
  matchFound: boolean;
  onRetry: () => void;
}

export const SlotMatchmakingView = ({
  onCancel, searchProgress, searchPlayers, matchedPlayers, matchFound, onRetry,
}: SlotMatchmakingViewProps) => {
  const slots = useMemo<Player[][]>(() => {
    const pool = searchPlayers.length ? searchPlayers : [EMPTY_PLAYER];
    return (
    Array(SLOT_COUNT)
      .fill(null)
      .map(() =>
        Array(REEL_LENGTH)
          .fill(null)
          .map(() => pool[Math.floor(Math.random() * pool.length)]),
      )
    );
  }, [searchPlayers]);
  const [positions, setPositions] = useState<number[]>(Array(SLOT_COUNT).fill(0));
  const [stopped, setStopped] = useState<boolean[]>(Array(SLOT_COUNT).fill(false));
  const [isSpinning, setIsSpinning] = useState(true);
  const [showFound, setShowFound] = useState(false);
  const [foundComplete, setFoundComplete] = useState(false);
  const lottieRef = useRef<LottieRefCurrentProps | null>(null);
  const foundLottieRef = useRef<LottieRefCurrentProps | null>(null);

  useEffect(() => {
    setPositions(Array(SLOT_COUNT).fill(0));
    setStopped(Array(SLOT_COUNT).fill(false));
    setIsSpinning(true);
    setShowFound(false);
    setFoundComplete(false);
    playMatchmakingSearchSound();

    return () => {
      stopMatchmakingSearchSound();
    };
  }, []);

  useEffect(() => {
    if (!isSpinning) return;
    const interval = setInterval(() => {
      setPositions((prev) =>
        prev.map((pos, i) => (stopped[i] ? pos : (pos + INITIAL_SPEED) % (REEL_LENGTH * SLOT_ITEM_HEIGHT))),
      );
    }, 50);
    return () => clearInterval(interval);
  }, [isSpinning, stopped]);

  // Rakip bulunduğu an haritayı durdur, söndür ve tek seferlik VS göster.
  useEffect(() => {
    if (!matchFound) return;

    stopMatchmakingSearchSound();
    playMatchFoundSound();

    lottieRef.current?.pause();
    setStopped([true, true]);
    setIsSpinning(false);
    setShowFound(true);
  }, [matchFound]);

  useEffect(() => {
    if (showFound) foundLottieRef.current?.setSpeed(FOUND_ANIMATION_SPEED);
  }, [showFound]);




  const handleCancel = () => {
    stopMatchmakingSearchSound();
    setIsSpinning(false);
    onCancel();
  };

  const handleRetry = () => {
    stopMatchmakingSearchSound();
    setPositions(Array(SLOT_COUNT).fill(0));
    setStopped(Array(SLOT_COUNT).fill(false));
    setIsSpinning(true);
    setShowFound(false);
    setFoundComplete(false);
    onRetry();
    playMatchmakingSearchSound();
  };


  return (
    <div className="fixed inset-0 flex items-center justify-center p-4 z-[9999] overflow-hidden">
      <MatchBackground animated />
      <div
        className={cn(
          "relative z-[1] w-full max-w-[380px] animate-in fade-in zoom-in-95 duration-300 transition-transform duration-300",
          showFound && "-translate-y-[12%]"
        )}
      >
        <img src={modalBg} alt="Rakip aranıyor" className="w-full h-auto select-none pointer-events-none" />

        {/* Slot reels inside the white boxes */}
        {BOXES.map((box, slotIndex) => (
          <div
            key={slotIndex}
            data-testid={`matchmaking-avatar-${slotIndex}`}
            className="absolute overflow-hidden rounded-[14%]"
            style={{
              left: `${box.left}%`,
              top: `${box.top}%`,
              width: `${box.width}%`,
              height: `${box.height}%`,
            }}
          >
            {showFound ? (
              <div className="flex h-full w-full items-center justify-center">
                <Avatar className="h-[72%] w-auto aspect-square border-2 border-primary/30 shadow-md">
                  <AvatarImage src={matchedPlayers[slotIndex].avatar || undefined} alt={matchedPlayers[slotIndex].name} />
                  <AvatarFallback className="bg-primary/20">
                    <User className="w-10 h-10 text-foreground" />
                  </AvatarFallback>
                </Avatar>
              </div>
            ) : <div
              className="flex flex-col items-center"
              style={{
                transform: `translateY(-${positions[slotIndex]}px)`,
                transition: stopped[slotIndex] ? "transform 1.2s cubic-bezier(0.22, 0.61, 0.36, 1)" : "none",
              }}
            >
              {slots[slotIndex].map((player, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-center w-full"
                  style={{ height: `${SLOT_ITEM_HEIGHT}px` }}
                >
                  <Avatar className="w-14 h-14 border-2 border-primary/30 shadow-md">
                    <AvatarImage src={player.avatar || undefined} alt={player.name} />
                    <AvatarFallback className="bg-primary/20">
                      <User className="w-7 h-7 text-foreground" />
                    </AvatarFallback>
                  </Avatar>
                </div>
              ))}
            </div>}
          </div>
        ))}

        {/* World map searching animation */}
        <div
          className="absolute pointer-events-none flex items-center justify-center"
          style={{
            left: `${MAP_ZONE.left}%`,
            top: `${MAP_ZONE.top}%`,
            width: `${MAP_ZONE.width}%`,
            height: `${MAP_ZONE.height}%`,
          }}
        >
          <div
            data-testid="matchmaking-map"
            className="absolute inset-0 transition-opacity duration-200"
            style={{ opacity: showFound ? 0 : 1 }}
            aria-hidden={showFound}
          >
          {/* Haritanın kartın mor zemininde kaybolmaması için yumuşak, kenarsız açık ışık */}
          <div
            aria-hidden
            className="absolute"
            style={{
              inset: "-14% -8%",
              borderRadius: "50%",
              background:
                "radial-gradient(58% 56% at 50% 62%, rgba(247,243,255,0.75) 0%, rgba(247,243,255,0.5) 38%, rgba(247,243,255,0.22) 66%, rgba(247,243,255,0.06) 85%, rgba(247,243,255,0) 100%)",
            }}
          />

          <Lottie
            lottieRef={lottieRef}
            animationData={dunyaHaritasiArama}
            loop
            autoplay
            rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
            style={{
              width: "100%",
              height: "100%",
              filter: "brightness(1.3) saturate(1.15)",
            }}
          />

          </div>

          {showFound && (
            <div
              className="absolute inset-0 animate-in fade-in duration-200 flex items-center justify-center"
              role="img"
              aria-label="Eşleşme VS animasyonu"
              data-testid="matchmaking-found-animation"
              data-playback={foundComplete ? "completed" : "playing"}
            >
              <Lottie
                lottieRef={foundLottieRef}
                animationData={versusBulundu}
                loop={false}
                autoplay
                onComplete={() => setFoundComplete(true)}
                rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
                style={{ width: "100%", height: "100%" }}
              />
            </div>
          )}
        </div>

        {/* Rakip bulundu görseli - arama kartının altında, arka plan kararmadan */}
        {showFound && (
          <img
            src={rakipBulundu}
            alt="Rakip bulundu"
            className="absolute top-[92%] left-0 w-full h-auto select-none pointer-events-none animate-in zoom-in-95 duration-200 drop-shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
            draggable={false}
          />
        )}

        {/* Cancel / retry hot zone over the "Aramadan Vazgeç" button */}
        <PressableZone
          label={searchProgress >= 100 ? "Tekrar ara" : "Aramadan vazgeç"}
          onPress={searchProgress >= 100 ? handleRetry : handleCancel}
          className="z-10 rounded-2xl"
          style={{
            left: `${CANCEL_ZONE.left}%`,
            top: `${CANCEL_ZONE.top}%`,
            width: `${CANCEL_ZONE.width}%`,
            height: `${CANCEL_ZONE.height}%`,
          }}
        />
      </div>
    </div>
  );
};
