import { useEffect, useRef, useState } from "react";
import { Trophy } from "lucide-react";
import { tournamentNoticeRemaining } from "@/utils/tournamentStartNotice";

interface TournamentStartNoticeProps {
  started: boolean;
  round: number;
}

export default function TournamentStartNotice({ started, round }: TournamentStartNoticeProps) {
  const firstShownAt = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!started) {
      setVisible(false);
      return;
    }
    const now = performance.now();
    firstShownAt.current ??= now;
    const remaining = tournamentNoticeRemaining(started, now - firstShownAt.current);
    setVisible(remaining > 0);
    if (remaining === 0) return;
    const timeout = window.setTimeout(() => setVisible(false), remaining);
    return () => window.clearTimeout(timeout);
  }, [started]);

  if (!visible) return null;

  return (
    <div className="match-tournament-notice" role="status" aria-live="polite">
      <Trophy aria-hidden="true" />
      <span>
        {round === 1
          ? "Çeyrek final maçı! Kazanırsan sonraki tura geçeceksin."
          : round === 2
            ? "Yarı final maçı! Kazanırsan sonraki tura geçeceksin."
            : "Final maçı! Kazanırsan sürpriz ödülün sahibi olacaksın."}
      </span>
    </div>
  );
}