import type { LetterBonus } from "@/utils/letterBonuses";

export default function MatchLetterBonus({ bonus }: { bonus?: LetterBonus }) {
  if (!bonus) return null;
  return <span
    className={`match-letter-bonus ${bonus.spent ? "match-letter-bonus-spent" : ""}`}
    aria-label={bonus.spent ? "Harf bonusu kullanıldı" : `Harf bonusu +${bonus.points} puan`}
    data-spent={bonus.spent}
  >+{bonus.points}</span>;
}