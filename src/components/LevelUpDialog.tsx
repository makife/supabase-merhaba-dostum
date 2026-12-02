import React, { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import MatchBackground from "@/components/MatchBackground";
import Lottie from "lottie-react";
import { X } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { isSoundEffectsEnabled } from "@/utils/soundSettings";
import { canDismissLevelUp, type CelebrationPhase } from "@/utils/levelUpCelebration";
import congratsAnimation from "@/assets/Congrats.json";
import seviyeDumanAnimation from "@/assets/seviyeDuman.json";

interface LevelUpDialogProps {
  open: boolean;
  onClose: () => void;
  newLevel: number;
}

const DIGIT_NAMES = ["sifir", "bir", "iki", "uc", "dort", "bes", "alti", "yedi", "sekiz", "dokuz"];
const CONGRATS_MS = (congratsAnimation.op - congratsAnimation.ip) / congratsAnimation.fr * 1000;
const SMOKE_MS = (seviyeDumanAnimation.op - seviyeDumanAnimation.ip) / seviyeDumanAnimation.fr * 1000;

export const LevelUpDialog: React.FC<LevelUpDialogProps> = ({ open, onClose, newLevel }) => {
  const reducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<CelebrationPhase>("opening");
  const [stage, setStage] = useState(0);
  const [congratsDone, setCongratsDone] = useState(false);
  const [smokeDone, setSmokeDone] = useState(false);
  const [numbersDone, setNumbersDone] = useState(false);
  const soundsRef = useRef<HTMLAudioElement[]>([]);
  const digits = String(newLevel).split("");

  const playSound = (src: string, volume = 0.6) => {
    if (!isSoundEffectsEnabled()) return;
    const audio = new Audio(src);
    audio.volume = volume;
    soundsRef.current.push(audio);
    audio.play().catch(() => {});
  };

  useEffect(() => {
    if (!open) return;
    setPhase("opening");
    setStage(0);
    setCongratsDone(false);
    setSmokeDone(false);
    setNumbersDone(false);
    const timer = setTimeout(() => setPhase("playing"), reducedMotion ? 0 : 550);
    return () => {
      clearTimeout(timer);
      soundsRef.current.forEach((audio) => audio.pause());
      soundsRef.current = [];
    };
  }, [open, reducedMotion]);

  useEffect(() => {
    if (!open || phase !== "playing") return;
    playSound("/seviyeAtlama.mp3", 0.7);
    const timers = [
      setTimeout(() => setStage(1), CONGRATS_MS * 0.5),
      setTimeout(() => { setStage(2); playSound("/dumanSes.mp3"); }, CONGRATS_MS * 0.5 + 600),
      setTimeout(() => setStage(3), CONGRATS_MS * 0.5 + 1200),
      setTimeout(() => setNumbersDone(true), CONGRATS_MS * 0.5 + 1200 + 800 + (digits.length - 1) * 250),
    ];
    // Reduced motion preserves the natural presentation time without relying on animation events.
    if (reducedMotion) {
      timers.push(setTimeout(() => setCongratsDone(true), CONGRATS_MS));
      timers.push(setTimeout(() => setSmokeDone(true), CONGRATS_MS * 0.5 + 600 + SMOKE_MS));
    }
    return () => timers.forEach(clearTimeout);
  }, [open, phase, reducedMotion, digits.length]);

  useEffect(() => {
    if (phase === "playing" && congratsDone && smokeDone && numbersDone) setPhase("ready");
  }, [phase, congratsDone, smokeDone, numbersDone]);

  useEffect(() => {
    if (phase !== "closing") return;
    const timer = setTimeout(onClose, reducedMotion ? 0 : 450);
    return () => clearTimeout(timer);
  }, [phase, reducedMotion, onClose]);

  return (
    <Dialog open={open}>
      <DialogContent className="levelup-dialog" aria-describedby={undefined}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}>
        <DialogTitle className="sr-only">Tebrikler, {newLevel}. seviyeye ulaştın</DialogTitle>
        <div className={`levelup-screen levelup-${phase}`}>
          <MatchBackground seed={`levelup-${newLevel}`} />
          {phase === "ready" && (
            <Button variant="ghost" size="icon" className="levelup-close" aria-label="Kapat" title="Kapat"
              onClick={() => { if (canDismissLevelUp(phase, "close-button")) setPhase("closing"); }}>
              <X size={24} />
            </Button>
          )}
          <div className="levelup-content">
            {phase !== "opening" && (
              <>
                <div className="levelup-congrats">
                  <Lottie animationData={congratsAnimation} loop={false} autoplay={!reducedMotion}
                    onComplete={() => setCongratsDone(true)} />
                </div>
                <div className="levelup-title-slot">
                  {stage >= 1 && <img src="/tebriklerText.svg" alt="Tebrikler" className="levelup-text" />}
                </div>
                <div className="levelup-subtitle-slot">
                  {stage >= 2 && <>
                    <div className="levelup-smoke">
                      <Lottie animationData={seviyeDumanAnimation} loop={false} autoplay={!reducedMotion}
                        onComplete={() => setSmokeDone(true)} />
                    </div>
                    <img src="/seviyeAtladinText.svg" alt="Seviye Atladın" className="levelup-text" />
                  </>}
                </div>
                <div className="levelup-digits">
                  {stage >= 3 && digits.map((digit, index) => (
                    <div key={`${digit}-${index}`} className={`levelup-digit ${index % 2 ? "from-right" : "from-left"}`}
                      style={{ animationDelay: `${index * 250}ms` }} onAnimationStart={() => playSound("/levelKayma.mp3")}>
                      <img src={`/${DIGIT_NAMES[Number(digit)]}Level.webp`} alt={digit} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};