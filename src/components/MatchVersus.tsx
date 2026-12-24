import { useEffect, useRef } from "react";
import Lottie, { type LottieRefCurrentProps } from "lottie-react";
import matchVsImg from "@/assets/match/match-vs.png";
import lightning from "@/assets/versusYildirim.json";

export default function MatchVersus({ active }: { active: boolean }) {
  const animation = useRef<LottieRefCurrentProps>(null);

  useEffect(() => {
    if (!active) {
      animation.current?.stop();
      return;
    }
    animation.current?.goToAndPlay(0, true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") animation.current?.goToAndPlay(0, true);
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [active]);

  return (
    <div className="match-vs">
      <img src={matchVsImg} alt="VS" draggable={false} />
      <div className="match-vs-lightning" aria-hidden="true">
        <Lottie
          lottieRef={animation}
          animationData={lightning}
          loop={false}
          autoplay={false}
          onDOMLoaded={() => { if (active) animation.current?.goToAndPlay(0, true); }}
        />
      </div>
    </div>
  );
}