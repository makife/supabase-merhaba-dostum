import { useEffect, useRef } from 'react';
import Lottie from 'lottie-react';
import animationData from '@/assets/uzunKelimeBulundu.json';
import { LONGEST_WORD_BONUS_POINTS } from '@/utils/longestGridWord';

export default function LongestWordCelebration({ onComplete, onStart }: { onComplete: () => void; onStart?: () => void }) {
  const soundStarted = useRef(false);
  useEffect(() => {
    if (soundStarted.current) return;
    soundStarted.current = true;
    onStart?.();
  }, [onStart]);
  const duration = (animationData.op - animationData.ip) / animationData.fr;
  return (
    <div className="match-longest-word" data-testid="longest-word-celebration" aria-hidden="true">
      <span className="match-longest-reward">En uzun kelime +{LONGEST_WORD_BONUS_POINTS}</span>
      <div className="match-longest-word-fall" style={{ animationDuration: `${duration}s` }}>
        <Lottie animationData={animationData} loop={false} autoplay onComplete={onComplete}
          rendererSettings={{ preserveAspectRatio: 'xMidYMid meet' }} />
      </div>
    </div>
  );
}
