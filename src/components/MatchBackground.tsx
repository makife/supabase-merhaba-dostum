import { memo, useMemo } from "react";

const ALPHABET = Array.from("ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ");

interface MatchBackgroundProps {
  /** Mavi geçiş varyantı (0-2). */
  variant?: number;
  /** Değişince harf deseni yeniden üretilir; aksi halde rerender'da sabit kalır. */
  seed?: string | number;
  /** Harfler sağ üstten sol alta yavaşça akar. */
  animated?: boolean;
}

/** Maç ekranının mavi geçişli arka planı + çok soluk rastgele harfler. */
const MatchBackground = memo(({ variant = 0, seed, animated = false }: MatchBackgroundProps) => {
  const letters = useMemo(
    () =>
      Array.from({ length: 40 }, (_, index) => ({
        letter: ALPHABET[Math.floor(Math.random() * ALPHABET.length)],
        left: `${(index % 5) * 20 + 3 + Math.random() * 12}%`,
        top: `${Math.floor(index / 5) * 12.5 + 2 + Math.random() * 7}%`,
        transform: `translate(-50%, -50%) rotate(${Math.random() * 60 - 30}deg) scale(${0.7 + Math.random() * 0.6})`,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seed],
  );

  const spans = letters.map(({ letter, ...position }, index) => (
    <span key={index} className="match-background-letter" style={position}>
      {letter}
    </span>
  ));

  return (
    <>
      <div className={`match-background match-background-${Math.max(0, variant) % 3}`} aria-hidden="true" />
      <div className="match-background-letters" aria-hidden="true">
        {animated ? (
          <div className="match-background-flow">
            {[0, 1, 2, 3].map((tile) => (
              <div key={tile} className="match-background-flow-tile">
                {spans}
              </div>
            ))}
          </div>
        ) : (
          spans
        )}
      </div>
    </>
  );
});

MatchBackground.displayName = "MatchBackground";

export default MatchBackground;
