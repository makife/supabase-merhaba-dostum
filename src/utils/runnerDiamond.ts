/** Harf Koşusu pembe elması: ekstra puan ve rastgele çıkış aralığı. */
export const DIAMOND_BONUS = 50;
export const DIAMOND_MIN_DELAY_MS = 6000;
export const DIAMOND_MAX_DELAY_MS = 14000;

/** Bir sonraki elmasa kadar geçecek rastgele süre (ms). */
export const nextDiamondDelayMs = (random: () => number = Math.random): number =>
  DIAMOND_MIN_DELAY_MS + random() * (DIAMOND_MAX_DELAY_MS - DIAMOND_MIN_DELAY_MS);

/** Elmas toplanınca yeni puan. */
export const scoreWithDiamond = (score: number): number => score + DIAMOND_BONUS;
