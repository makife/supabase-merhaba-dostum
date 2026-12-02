import { useEffect, useRef, useState } from "react";
import Lottie from "lottie-react";
import { useReducedMotion } from "framer-motion";

const LETTERS = ["A", "B", "C", "D", "D", "E", "F", "G", "H"];

export default function LoadingLetters({ active, step, duration }) {
  const [animations, setAnimations] = useState({});
  const lottieRef = useRef(null);
  const reducedMotion = useReducedMotion();
  const letter = LETTERS[Math.min(step, LETTERS.length - 1)];
  const animation = animations[letter];

  // Start fetching during the existing intro, before the loading screen appears.
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([...new Set(LETTERS)].map(async (name) => {
      try {
        const response = await fetch(`/Letter_${name}.json`, { signal: controller.signal });
        if (!response.ok) return null;
        return [name, await response.json()];
      } catch {
        return null;
      }
    })).then((entries) => {
      if (!controller.signal.aborted) setAnimations(Object.fromEntries(entries.filter(Boolean)));
    });
    return () => controller.abort();
  }, []);

  const configurePlayback = () => {
    if (!animation || !lottieRef.current) return;
    if (reducedMotion) {
      lottieRef.current.goToAndStop((animation.ip + animation.op) / 2, true);
    } else {
      const seconds = (animation.op - animation.ip) / animation.fr;
      lottieRef.current.setSpeed(seconds / (duration / 1000));
    }
  };

  useEffect(configurePlayback, [animation, duration, reducedMotion, step]);

  if (!active) return null;
  return <div className="entry-loading-letter" data-letter={letter} aria-hidden="true">
    {animation ? <Lottie
      key={step}
      lottieRef={lottieRef}
      animationData={animation}
      loop={false}
      autoplay={!reducedMotion}
      onDOMLoaded={configurePlayback}
      className="entry-loading-letter-animation"
    /> : <span className="entry-loading-letter-fallback">{letter}</span>}
  </div>;
}