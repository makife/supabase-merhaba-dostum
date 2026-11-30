export type MatchWordFeedbackTone = "success" | "success-long" | "success-xlong" | "error" | "bonus";

interface MatchWordFeedbackProps {
  word: string;
  tone: MatchWordFeedbackTone;
  label: string;
}

export default function MatchWordFeedback({ word, tone, label }: MatchWordFeedbackProps) {
  return (
    <div className={`match-word-tiles match-word-feedback match-word-feedback-${tone}`} role="status" aria-label={label}>
      {Array.from(word).map((letter, index) => (
        <span
          key={`${index}-${letter}`}
          className={`match-word-tile match-word-feedback-tile ${word.length > 9 ? "match-word-tile-small" : ""}`}
        >
          {letter}
        </span>
      ))}
    </div>
  );
}