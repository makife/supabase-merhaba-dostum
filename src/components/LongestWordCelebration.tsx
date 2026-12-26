import Lottie from 'lottie-react';
import animationData from '@/assets/uzunKelimeBulundu.json';

export default function LongestWordCelebration({ onComplete }: { onComplete: () => void }) {
  const duration = (animationData.op - animationData.ip) / animationData.fr;
  return (
    <div className="match-longest-word" data-testid="longest-word-celebration" aria-hidden="true">
      <div className="match-longest-word-fall" style={{ animationDuration: `${duration}s` }}>
        <Lottie animationData={animationData} loop={false} autoplay onComplete={onComplete}
          rendererSettings={{ preserveAspectRatio: 'xMidYMid meet' }} />
      </div>
    </div>
  );
}
