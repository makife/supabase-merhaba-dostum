import React, { useState, useEffect } from "react";
import Lottie from "lottie-react";

interface TournamentCountdownProps {
  timeLeft: number;
  realPlayerCount: number;
  isCreator: boolean;
  isBotTournament?: boolean;
}

export const TournamentCountdown: React.FC<TournamentCountdownProps> = ({
  timeLeft,
  realPlayerCount,
  isCreator,
  isBotTournament = false,
}) => {
  const [baslamakUzereAnim, setBaslamakUzereAnim] = useState<any>(null);

  useEffect(() => {
    fetch("/turnuvaBaslamakUzere.json")
      .then((r) => r.json())
      .then(setBaslamakUzereAnim)
      .catch(console.error);
  }, []);
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const getStatusMessage = () => {
    if (realPlayerCount < 2) {
      return {
        text: isBotTournament ? null : "Oyuncular bekleniyor",
        color: isBotTournament ? "tournament-status-info" : "tournament-status-warn",
        emoji: isBotTournament ? "⏳" : "⚠️",
      };
    }

    if (realPlayerCount >= 8) {
      return {
        text: "TAM KADRO! 8 oyunculu turnuva",
        color: "tournament-status-good",
        emoji: "🔥",
      };
    }

    if (realPlayerCount >= 4) {
      return {
        text: "Yeterli oyuncu var, harika bir turnuva olacak!",
        color: "tournament-status-good",
        emoji: "✅",
      };
    }

    return {
      text: null,
      color: "tournament-status-info",
      emoji: "⏳",
    };
  };

  const status = getStatusMessage();

  return (
    <div className="tournament-surface-card px-5 py-4 text-center">
        {baslamakUzereAnim ? (
          <Lottie animationData={baslamakUzereAnim} loop autoplay style={{ width: 96, height: 96, margin: '0 auto -32px', transform: 'translateY(-20px)' }} />
        ) : (
          <div className="w-12 h-12 mx-auto mb-4" />
        )}
        <h2 className="tournament-surface-title text-xl mb-1">Turnuva Başlıyor!</h2>

        <div className="tournament-timer mb-3">{formatTime(timeLeft)}</div>

        <div className="space-y-2">
          {status.text && (
            <p className={`text-sm font-medium ${status.color}`}>
              {status.emoji} {status.text}
            </p>
          )}

          {!isCreator && <p className="tournament-surface-muted text-sm">Turnuvanın başlaması bekleniyor...</p>}

          {isCreator && !isBotTournament && realPlayerCount < 2 && (
            <p className="tournament-status-warn text-sm font-bold">⏱️ Süre bittiğinde turnuva iptal edilecek</p>
          )}
        </div>
    </div>
  );
};
