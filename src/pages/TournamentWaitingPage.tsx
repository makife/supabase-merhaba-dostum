import { useEffect, useCallback, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Lottie from "lottie-react";
import { Bot, ArrowLeft, Trophy, UserPlus, Play, LogOut } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { TournamentCountdown } from "@/components/TournamentCountdown";
import { useTournament } from "@/hooks/useTournament";
import { useTournamentContext } from "@/contexts/TournamentContext";
import { usePageResync } from "@/hooks/useGlobalResync";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import TournamentInviteDialog from "@/components/TournamentInviteDialog";
import { useSounds } from "@/hooks/useSounds";
import MatchBackground from "@/components/MatchBackground";

const TournamentWaitingPage = () => {
  const { tournamentId } = useParams();
  const navigate = useNavigate();
  const { playSound } = useSounds();
  const [yukleniyorAnim, setYukleniyorAnim] = useState<any>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const { startPrivateCountdown, joinTournament: ctxJoinTournament } = useTournamentContext();
  const autoJoinedRef = useRef(false);

  useEffect(() => {
    fetch("/turnuvaYukleniyor.json")
      .then((r) => r.json())
      .then(setYukleniyorAnim)
      .catch(console.error);
  }, []);

  const {
    currentTournament,
    participants,
    loading,
    timeLeft,
    isCreator,
    hasJoined,
    realPlayerCount,
    fetchTournamentDetails,
    leaveTournament,
    joinTournament,
  } = useTournament(tournamentId);

  // 🔄 Global Resync Hook
  const handleResync = useCallback(() => {
    if (tournamentId) {
      console.log("🔄 [TournamentWaitingPage] Resync triggered");
      fetchTournamentDetails(tournamentId);
    }
  }, [tournamentId, fetchTournamentDetails]);

  usePageResync(handleResync, "TournamentWaitingPage", true);

  useEffect(() => {
    if (tournamentId) {
      fetchTournamentDetails(tournamentId);
    }
  }, [tournamentId]);

  // Davet linkiyle giren kullanıcıyı turnuvaya otomatik dahil et
  useEffect(() => {
    if (!tournamentId || !currentTournament || autoJoinedRef.current) return;
    if (currentTournament.status !== "waiting") return;
    if (hasJoined) return;
    autoJoinedRef.current = true;
    ctxJoinTournament(tournamentId).then(() => fetchTournamentDetails(tournamentId));
  }, [tournamentId, currentTournament, hasJoined, ctxJoinTournament, fetchTournamentDetails]);

  // Turnuva başladıysa bracket sayfasına yönlendir
  useEffect(() => {
    if (currentTournament?.status === "in_progress" && tournamentId) {
      navigate(`/tournament/bracket/${tournamentId}`);
    }
  }, [currentTournament?.status, tournamentId, navigate]);

  const handleLeave = async () => {
    playSound("buttonClick");
    await leaveTournament();
  };

  // Loading ekranı
  if (loading || !currentTournament) {
    return (
      <div className="tournament-page tournament-waiting-page fixed inset-0 flex flex-col items-center justify-center overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <MatchBackground animated />
      </div>
        {yukleniyorAnim ? (
          <Lottie animationData={yukleniyorAnim} loop autoplay className="tournament-layer" style={{ width: 80, height: 80 }} />
        ) : (
          <div className="tournament-layer tournament-spinner w-12 h-12 animate-spin mb-4" />
        )}
        <p className="tournament-layer tournament-loading-text text-sm">Turnuva yükleniyor</p>
      </div>
    );
  }

  const realPlayers = participants.filter((p) => !p.is_bot);
  const isBotTournament = Boolean(currentTournament.is_bot_tournament);
  const isPrivate = Boolean((currentTournament as any).is_private);
  const tournamentAvatar = (currentTournament as any).avatar_url as string | null | undefined;
  const displayParticipants = isBotTournament ? participants : realPlayers;
  const emptySlots = isBotTournament ? 0 : Math.max(0, 8 - realPlayers.length);
  const countdownPending = isPrivate && !currentTournament.expires_at;

  const handleStartPrivate = async () => {
    if (!tournamentId || starting) return;
    playSound("buttonClick");
    setStarting(true);
    const ok = await startPrivateCountdown(tournamentId, 5);
    if (!ok) setStarting(false);
  };

  return (
    <div className="tournament-page tournament-waiting-page fixed inset-0 flex flex-col overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <MatchBackground animated />
      </div>

      {/* ── HEADER ── */}
      <header className="tournament-header flex-none relative z-10 px-5 pb-2">
        <div className="flex items-center justify-between gap-3">
          <button onClick={handleLeave} className="match-chip tournament-back-chip">
            <ArrowLeft className="w-4 h-4" strokeWidth={3} /> Geri
          </button>
          <button onClick={handleLeave} className="match-chip tournament-leave-chip">
            <LogOut className="w-4 h-4" strokeWidth={3} /> Ayrıl
          </button>
        </div>
        <h1 className="tournament-title tournament-subpage-title text-center mt-3">{currentTournament.name}</h1>
      </header>

      {/* ── İÇERİK ── */}
      <div className="tournament-content flex-1 min-h-0 overflow-hidden px-5 pt-2 pb-6 space-y-3 relative z-10 flex flex-col">
        {/* Turnuva Avatarı */}
        {tournamentAvatar && (
          <div className="tournament-banner h-12 flex-shrink-0 flex items-center justify-evenly overflow-hidden px-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <img key={i} src={tournamentAvatar} alt="" className="w-8 h-8 object-contain flex-shrink-0" />
            ))}
          </div>
        )}

        {/* Countdown / Özel Kontrol */}
        {countdownPending ? (
          <div className="tournament-surface-card flex-shrink-0 p-5 text-center space-y-2">
            <span className="tournament-pill">Özel Turnuva</span>
            <h2 className="tournament-surface-title text-lg">Arkadaşlarını davet et</h2>
            <p className="tournament-surface-muted text-xs">
              {isCreator
                ? "Hazır olduğunda manuel olarak başlatabilirsin. Boş slotlar botlarla doldurulur."
                : "Kurucunun turnuvayı başlatması bekleniyor."}
            </p>
          </div>
        ) : (
          <div className="flex-shrink-0">
            <TournamentCountdown
              timeLeft={timeLeft}
              realPlayerCount={realPlayerCount}
              isCreator={isCreator}
              isBotTournament={isBotTournament}
            />
          </div>
        )}

        {/* Özel turnuva aksiyon butonları (sadece kurucu) */}
        {isPrivate && isCreator && (
          <div className="grid grid-cols-2 gap-3 flex-shrink-0">
            <button
              onClick={() => { playSound("buttonClick"); setInviteOpen(true); }}
              className="tournament-join tournament-action rounded-lg active:scale-95 transition-transform"
            >
              <UserPlus className="w-4 h-4" />
              Davet Et
            </button>
            <button
              onClick={handleStartPrivate}
              disabled={!countdownPending || starting}
              className="tournament-create-action tournament-action active:scale-95 transition-transform"
            >
              <Play className="w-4 h-4" />
              {!countdownPending ? "Başlatılıyor..." : "Başlat"}
            </button>
          </div>
        )}

        {/* Katılımcılar */}
        <div className="tournament-surface-card overflow-hidden flex-1 min-h-0 flex flex-col">
          <div className="tournament-surface-head px-4 py-3 flex items-center justify-between flex-shrink-0">
            <h3 className="tournament-surface-title text-base">Katılımcılar</h3>
            <span className="tournament-pill tabular-nums">{displayParticipants.length}/8</span>
          </div>

          <div className="px-3 py-3 space-y-2 flex-1 overflow-y-auto">
            {displayParticipants.map((participant) => (
              <div
                key={participant.id}
                className={`tournament-row flex items-center gap-3 px-3 py-2 ${participant.is_bot ? "" : "tournament-row-strong"}`}
              >
                {participant.is_bot ? (
                  <div className="tournament-row-avatar w-10 h-10 rounded-full overflow-hidden flex items-center justify-center flex-shrink-0">
                    {participant.profiles?.avatar_url ? (
                      <img src={participant.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Bot className="w-4 h-4" />
                    )}
                  </div>
                ) : (
                  <Avatar className="w-10 h-10 flex-shrink-0" showFrame={true}>
                    <AvatarImage src={participant.profiles?.avatar_url || undefined} />
                    <AvatarFallback className="tournament-row-avatar text-sm font-bold">
                      {participant.profiles?.username?.charAt(0)?.toUpperCase() || "?"}
                    </AvatarFallback>
                  </Avatar>
                )}
                <span className="flex-1 min-w-0 text-base font-bold truncate">
                  {participant.profiles?.username || (participant.is_bot ? "Bot" : "Oyuncu")}
                </span>
              </div>
            ))}

            {/* Boş slotlar */}
            {Array.from({ length: emptySlots }, (_, i) => (
              <div key={`empty-${i}`} className="tournament-row tournament-row-empty flex items-center gap-3 px-3 py-2">
                <div className="tournament-row-slot w-9 h-9 flex-shrink-0" />
                <span className="text-sm">Boş Slot</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── İPTAL DİALOG ──
          Sadece bu sayfanın turnuvası iptal olursa açılsın (currentTournament.id === tournamentId)
          Önceki cancelled turnuva cache'de kalsa bile tetiklenmez
      */}
      <Dialog
        open={currentTournament?.status === "cancelled" && currentTournament?.id === tournamentId}
        onOpenChange={() => navigate("/tournament")}
      >
        <DialogContent className="tournament-theme tournament-dialog w-[calc(100%-2rem)] max-w-sm rounded-lg p-0 gap-0 overflow-hidden">
          <div className="tournament-dialog-header px-5 pt-6 pb-4">
            <h2 className="tournament-title tournament-dialog-title pr-5">Turnuva İptal Edildi</h2>
            <p className="tournament-dialog-muted text-xs mt-2">Turnuva yeterli oyuncu olmadığı için iptal edildi.</p>
          </div>
          <div className="px-5 py-5">
            <button
              onClick={() => navigate("/tournament")}
              className="tournament-create-action tournament-action w-full active:scale-95 transition-transform"
            >
              <Trophy className="w-4 h-4" />
              Turnuvalara Dön
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <TournamentInviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        tournamentId={tournamentId || ""}
        tournamentName={currentTournament.name}
      />
    </div>
  );
};

export default TournamentWaitingPage;
