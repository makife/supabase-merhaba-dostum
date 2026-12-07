import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { useSounds } from "@/hooks/useSounds";
import { useNativeGameplay } from "@/hooks/useNativeGameplay";
import { matchResultImages } from "@/assets/matchResultImages";
import { RESULT_BUTTON_BOUNDS, resultButtonStyle, selectResultVariant, type MatchResultKind } from "@/utils/matchResultArtwork";

interface MatchResultCardProps {
  won: boolean;
  result?: MatchResultKind;
  playerScore: number | string;
  opponentScore: number | string;
  onWatchAd?: () => void;
  adLoading?: boolean;
  onPlayAgain?: () => void;
  onHome?: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
}

const CARD_ALTS = { win: "Kazandın", lose: "Kaybettin", draw: "Berabere" };

const MatchResultCard: React.FC<MatchResultCardProps> = ({
  won, result, playerScore, opponentScore, onWatchAd, adLoading, onPlayAgain, onHome, disabled, children,
}) => {
  const kind = result ?? (won ? "win" : "lose");
  const [variants] = useState(() => ({ win: selectResultVariant("win"), lose: selectResultVariant("lose"), draw: 0 }));
  const { playSound } = useSounds();
  const { triggerHapticFeedback } = useNativeGameplay();
  const actions = [
    { label: "Reklam İzle → +1 Hak", handler: onWatchAd, loading: adLoading },
    { label: "Tekrar Oyna", handler: onPlayAgain, loading: false },
    { label: "Ana Menüye Dön", handler: onHome, loading: false },
  ];

  return (
    <div className="match-result-artwork" role="group" aria-label={CARD_ALTS[kind]}>
      <img src={matchResultImages[kind][variants[kind]]} alt={CARD_ALTS[kind]} width={896} height={1200} draggable={false} />
      <span className="match-result-score match-result-player-score" aria-label={`Senin puanın: ${playerScore}`}>{playerScore}</span>
      <span className="match-result-score match-result-opponent-score" aria-label={`Rakip puanı: ${opponentScore}`}>{opponentScore}</span>
      {actions.map((action, index) => {
        const bounds = RESULT_BUTTON_BOUNDS[kind][index];
        if (!bounds) return null;
        return (
          <Button
            key={action.label}
            type="button"
            variant="ghost"
            className="match-result-hit-zone"
            aria-label={action.label}
            aria-busy={action.loading || undefined}
            disabled={disabled || action.loading || !action.handler}
            style={resultButtonStyle(bounds)}
            onClick={() => {
              playSound("buttonClick");
              triggerHapticFeedback(index === 2 ? "heavy" : "medium");
              action.handler?.();
            }}
          >
            {action.loading && <span className="match-result-ad-spinner" />}
          </Button>
        );
      })}
      {children}
    </div>
  );
};

export default MatchResultCard;
