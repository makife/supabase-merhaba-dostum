import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trophy, Clock, Swords, Ban } from 'lucide-react';
import { Tournament } from '@/types/tournament';
import { useServerTimeContext } from '@/contexts/ServerTimeContext';


interface TournamentCardProps {
  tournament: Tournament;
  onJoin: (tournamentId: string) => void;
  disabled?: boolean;
  hasLeft?: boolean; // Kullanıcı bu turnuvadan ayrılmış mı?
  onExpired?: (tournamentId: string) => void;
}

export const TournamentCard: React.FC<TournamentCardProps> = ({
  tournament,
  onJoin,
  disabled = false,
  hasLeft = false,
  onExpired,
}) => {
  const [timeRemaining, setTimeRemaining] = useState(0);
  const { serverNow } = useServerTimeContext();

  // Calculate time remaining
  useEffect(() => {
    if (!tournament.expires_at) {
      setTimeRemaining(0);
      return;
    }

    const expiresAt = new Date(tournament.expires_at).getTime();
    
    const tick = () => {
      const remaining = Math.max(0, Math.floor((expiresAt - serverNow()) / 1000));
      setTimeRemaining(remaining);
      if (remaining === 0) onExpired?.(tournament.id);
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [onExpired, serverNow, tournament.expires_at, tournament.id]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const isPrivate = Boolean((tournament as any).is_private);
  const isDisabled = disabled || isPrivate || timeRemaining === 0 || hasLeft;
  
  const getButtonContent = () => {
    if (isPrivate) {
      return "Özel";
    }
    if (hasLeft) {
      return (
        <>
          <Ban className="w-4 h-4 mr-2" />
          Ayrıldın
        </>
      );
    }
    return (
      <>
        <Swords className="w-4 h-4 mr-2" />
        Katıl
      </>
    );
  };

  return (
    <Card className={`tournament-open-card rounded-lg transition-all ${hasLeft || isPrivate ? 'opacity-70' : ''}`}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="tournament-card-avatar w-12 h-12 shrink-0 flex items-center justify-center overflow-hidden">
              {tournament.avatar_url ? (
                <img src={tournament.avatar_url} alt="" className="w-12 h-12 object-contain" />
              ) : (
                <Trophy className="w-6 h-6" />
              )}
            </div>
            
            <div className="min-w-0">
              <h3 className="tournament-card-title text-sm leading-relaxed font-bold mb-1">{tournament.name}</h3>
              
              <p className="tournament-card-meta text-[11px]">{isPrivate ? "Davetli oyuncular" : "Katılıma açık"}</p>
            </div>
          </div>
        </div>
        <div className="tournament-card-footer flex items-center justify-between gap-3 mt-3 pt-3">
          <div className="tournament-card-meta flex items-center gap-1.5 text-xs tabular-nums">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{isPrivate ? "Özel turnuva" : formatTime(timeRemaining)}</span>
          </div>
          <Button 
            onClick={() => !isPrivate && onJoin(tournament.id)}
            disabled={isDisabled}
            className={`${
              isPrivate
                ? 'tournament-join tournament-join-private cursor-not-allowed'
                : hasLeft
                  ? 'tournament-join tournament-join-left'
                  : 'tournament-join'
            }`}
            size="sm"
          >
            {getButtonContent()}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};