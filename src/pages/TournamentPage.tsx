import { useCallback, useEffect, useState } from "react";
import Lottie from "lottie-react";
import { homeBackPath } from "@/utils/challengeBackPath";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Users, Plus, RefreshCw } from "lucide-react";
import MatchBackground from "@/components/MatchBackground";
import { Button } from "@/components/ui/button";
import { TournamentCard } from "@/components/TournamentCard";
import CreateTournamentDialog from "@/components/CreateTournamentDialog";
import { useTournamentContext } from "@/contexts/TournamentContext";
import { useUser } from "@/contexts/UserContext";
import { usePageResync } from "@/hooks/useGlobalResync";
import { useSounds } from "@/hooks/useSounds";
import { toast } from "sonner";

const TournamentPage = () => {
  const navigate = useNavigate();
  const { playSound } = useSounds();
  const { tournaments, loading, createTournament, joinTournament, fetchTournaments, hasLeftTournament } =
    useTournamentContext();
  const { profile, isPremium } = useUser();

  const [kupaAnim, setKupaAnim] = useState<any>(null);
  const [isListRefreshing, setIsListRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  useEffect(() => {
    fetch("/kupajson.json").then(r => r.json()).then(setKupaAnim).catch(console.error);
  }, []);
  useEffect(() => {
    fetchTournaments();
  }, []);

  // 🔄 Global Resync Hook
  usePageResync(fetchTournaments, "TournamentPage", true);

  const handleOpenCreate = () => {
    playSound("buttonClick");
    const totalCredits = (profile?.game_credits || 0) + (profile?.bonus_credits || 0);
    if (!isPremium && totalCredits < 3) {
      toast.error("Yetersiz oyun sayfası!", {
        description: `Turnuva için en az 3 sayfa gerekli. Mevcut: ${totalCredits}`,
        duration: 4000,
      });
      return;
    }
    setCreateOpen(true);
  };

  const handleConfirmCreate = async (opts: { name: string; avatarUrl: string | null; isPrivate: boolean }) => {
    const tournamentId = await createTournament(opts);
    if (tournamentId) {
      setCreateOpen(false);
      navigate(`/tournament/waiting/${tournamentId}`);
    }
  };

  const handleJoinTournament = async (tournamentId: string) => {
    const totalCredits = (profile?.game_credits || 0) + (profile?.bonus_credits || 0);
    if (!isPremium && totalCredits < 3) {
      toast.error("Yetersiz oyun sayfası!", {
        description: `Turnuva için en az 3 sayfa gerekli. Mevcut: ${totalCredits}`,
        duration: 4000,
      });
      return;
    }
    const success = await joinTournament(tournamentId);
    if (success) {
      navigate(`/tournament/waiting/${tournamentId}`);
    }
  };

  const handleTournamentExpired = useCallback(() => {
    void fetchTournaments();
  }, [fetchTournaments]);

  const handleRefreshTournaments = useCallback(async () => {
    if (isListRefreshing) return;
    playSound("buttonClick");
    setIsListRefreshing(true);
    try {
      await fetchTournaments();
    } finally {
      setIsListRefreshing(false);
    }
  }, [fetchTournaments, isListRefreshing, playSound]);

  return (
    <div className="tournament-page fixed inset-0 flex flex-col overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <MatchBackground />
      </div>

      <header className="tournament-header flex-none relative z-10 px-5 pb-3">
        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => { playSound("buttonClick"); navigate(homeBackPath()); }} className="match-chip">
            <ArrowLeft strokeWidth={3} /> Geri
          </Button>
          <Button variant="ghost" size="icon" onClick={handleRefreshTournaments} disabled={isListRefreshing}
            className="match-chip match-chip-icon" aria-label="Turnuvaları yenile">
            <RefreshCw className={isListRefreshing ? "animate-spin" : ""} />
          </Button>
        </div>
        <h1 className="tournament-title text-center mt-4">Turnuvalar</h1>
        <p className="tournament-subtitle text-xs text-center mt-2">8 oyunculu heyecan dolu turnuvalara katıl!</p>
      </header>

      <div className="tournament-content flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-7 pb-8 relative z-10">
        <section className="tournament-create-section">
          <div className="flex items-center gap-4 mb-4">
            <div className="tournament-cup shrink-0" aria-hidden="true">
              {kupaAnim && <Lottie animationData={kupaAnim} loop autoplay />}
            </div>
            <div className="min-w-0">
              <h2 className="tournament-heading text-lg">Kupaya ilk adım</h2>
              <p className="tournament-subtitle text-xs mt-1.5 leading-relaxed">Kendi turnuvanı kur, rakiplerini davet et.</p>
            </div>
          </div>
          <Button variant="ghost" onClick={handleOpenCreate} disabled={loading}
            className="tournament-create-action w-full h-auto min-h-12 whitespace-normal px-4 py-3 gap-2 text-sm font-bold">
            <Plus className="w-5 h-5 shrink-0" strokeWidth={3} />
            {loading ? "Oluşturuluyor..." : "Yeni Turnuva Oluştur"}
          </Button>
        </section>

        <section aria-labelledby="active-tournaments-heading">
          <div className="tournament-list-heading flex items-center justify-between gap-3 mb-4">
            <h2 id="active-tournaments-heading" className="tournament-heading text-base">Aktif Turnuvalar</h2>
            <span className="tournament-list-count text-xs tabular-nums">{tournaments.length}</span>
          </div>
          {loading && tournaments.length === 0 ? (
            <div className="flex flex-col items-center py-8 gap-3">
              <RefreshCw className="w-8 h-8 animate-spin" />
              <p className="tournament-subtitle text-xs">Yükleniyor</p>
            </div>
          ) : tournaments.length === 0 ? (
            <div className="tournament-empty flex flex-col items-center py-8 gap-3">
              <Users className="w-9 h-9" strokeWidth={1.5} />
              <div className="text-center">
                <p className="font-bold text-sm mb-1">Aktif Turnuva Yok</p>
                <p className="tournament-subtitle text-xs">İlk turnuvayı sen oluştur!</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {tournaments.map((tournament) => (
                <TournamentCard key={tournament.id} tournament={tournament} onJoin={handleJoinTournament}
                  disabled={loading} hasLeft={hasLeftTournament(tournament.id)} onExpired={handleTournamentExpired} />
              ))}
            </div>
          )}
        </section>
      </div>
      <CreateTournamentDialog open={createOpen} onOpenChange={setCreateOpen} loading={loading} onCreate={handleConfirmCreate} />
    </div>
  );
};

export default TournamentPage;
