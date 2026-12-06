export type MatchWordFeedbackTone = "success" | "success-long" | "success-xlong" | "error" | "bonus" | "joker-blue" | "joker-gold" | "joker-purple";

interface MatchWordFeedbackProps {
  word: string;
  tone: MatchWordFeedbackTone;
  label: string;
}

export default function MatchWordFeedback({ word, tone, label }: MatchWordFeedbackProps) {
  const isJoker = tone.startsWith("joker-");
  const letters = Array.from(word);
  const isSuccess = tone.startsWith("success") || tone === "bonus";
  // Complete even long-word waves before the shared 700ms feedback ends.
  const waveStep = Math.min(35, 180 / Math.max(1, letters.length - 1));
  return (
    <div className={`match-word-tiles match-word-feedback match-word-feedback-${tone} ${isJoker ? "match-joker-feedback" : ""} ${isSuccess ? "match-word-feedback-wave" : ""}`} role="status" aria-label={label}>
      {letters.map((letter, index) => (
        <span
          key={`${index}-${letter}`}
          className={letter === " " ? "match-feedback-space" : `match-word-tile match-word-feedback-tile ${word.length > 9 ? "match-word-tile-small" : ""}`}
          style={isSuccess ? { animationDelay: `${index * waveStep}ms` } : undefined}
        >
          {letter}
        </span>
      ))}
    </div>
  );
}