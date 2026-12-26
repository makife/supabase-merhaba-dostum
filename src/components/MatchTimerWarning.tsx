import { useEffect, useRef, useState, type ReactNode } from "react";
import Lottie from "lottie-react";
import sureAzaliyorAnim from "@/assets/sureAzaliyor.json";
import { MATCH_WARNING_TOTAL_MS } from "@/utils/matchTimeWarning";

export default function MatchTimerWarning({ triggered, children, onShowingChange }: { triggered: boolean; children: ReactNode; onShowingChange?: (showing: boolean) => void }) {
  const played = useRef(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!triggered || played.current) return;
    played.current = true;
    setVisible(true);
    const timeout = window.setTimeout(() => setVisible(false), MATCH_WARNING_TOTAL_MS);
    return () => window.clearTimeout(timeout);
  }, [triggered]);

  const showing = triggered && visible;
  useEffect(() => {
    onShowingChange?.(showing);
    return () => onShowingChange?.(false);
  }, [showing, onShowingChange]);
  return (
    <div className={`relative${showing ? " match-time-warning-active" : ""}`}>
      {children}
      {showing && (
        <div className="match-time-warning" role="status" aria-label="Son 30 saniye">
          <div className="match-time-warning-lottie" aria-hidden="true">
            <Lottie animationData={sureAzaliyorAnim} loop autoplay />
          </div>
          <div className="match-time-warning-label"><span>Süre</span><span>Azalıyor!</span></div>
        </div>
      )}
    </div>
  );
}