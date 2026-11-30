import Lottie from "lottie-react";
import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { reactionEmojiViewBoxes } from "./reactionEmojiViewBoxes";

const animations = new Map<string, Promise<object>>();

function loadAnimation(src: string) {
  const cached = animations.get(src);
  if (cached) return cached;
  const request = fetch(src).then(response => {
    if (!response.ok) throw new Error("İfade yüklenemedi");
    return response.json() as Promise<object>;
  }).catch(error => {
    animations.delete(src);
    throw error;
  });
  animations.set(src, request);
  return request;
}

export function AnimatedReactionEmoji({ src, label = "İfade", className }: {
  src: string;
  label?: string;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const [animationData, setAnimationData] = useState<object | null>(null);
  useEffect(() => {
    let active = true;
    setAnimationData(null);
    if (!/^\/ifadeEmojiler\/(?:[1-9]|10|11)emoji\.json$/.test(src)) return;
    loadAnimation(src).then(data => {
      if (active) setAnimationData(data);
    }).catch(() => {});
    return () => { active = false; };
  }, [src]);
  if (!animationData) return null;

  return (
    <div ref={containerRef} className={className} role="img" aria-label={label}>
      <Lottie
        animationData={animationData}
        autoplay={!reducedMotion}
        loop={!reducedMotion}
        onDOMLoaded={() => {
          const viewBox = reactionEmojiViewBoxes[src];
          const svg = containerRef.current?.querySelector("svg");
          if (svg && viewBox) svg.setAttribute("viewBox", viewBox);
        }}
        rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
        className="h-full w-full pointer-events-none"
      />
    </div>
  );
}