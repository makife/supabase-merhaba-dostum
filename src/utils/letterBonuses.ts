export type LetterBonus = { letter: string; points: number; spent: boolean };
export type LetterBonuses = Record<number, LetterBonus>;
export type TilePosition = { row: number; col: number; letter: string };
const SPECIAL = new Set(["Ç", "Ğ", "İ", "Ö", "Ş", "Ü", "J", "Z"]);

// Shared match identity + initial letters gives both players identical opportunities.
export function seededBonusRandom(seed: string): () => number {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const points = (random: () => number) => 8 + Math.floor(random() * 8);

export function initialLetterBonuses(grid: string[][], seed: string): LetterBonuses {
  const letters = grid.flat();
  if (letters.length !== 16 || letters.some(letter => !letter)) return {};
  const random = seededBonusRandom(`${seed}:${letters.join("")}`);
  const count = 1 + Math.floor(random() * 2);
  // Special letters are favoured, never guaranteed; ordinary letters remain eligible.
  const candidates = letters.map((letter, index) => ({
    index, priority: Math.pow(random(), 1 / (SPECIAL.has(letter) ? 2 : 1)),
  })).sort((a, b) => b.priority - a.priority).slice(0, count);
  return Object.fromEntries(candidates.map(({ index }) => [index, {
    letter: letters[index], points: points(random), spent: false,
  }]));
}

export function replaceLetterBonuses(
  bonuses: LetterBonuses, grid: string[][], changed: number[], random = Math.random,
): LetterBonuses {
  const next = { ...bonuses };
  for (const index of changed) delete next[index];
  for (const index of changed) {
    const letter = grid.flat()[index];
    if (!letter || Object.values(next).filter(b => !b.spent).length >= 2) continue;
    if (random() < (SPECIAL.has(letter) ? 0.5 : 0.3)) {
      next[index] = { letter, points: points(random), spent: false };
    }
  }
  return next;
}

export function claimLetterBonuses(bonuses: LetterBonuses, positions: TilePosition[], accepted = true) {
  if (!accepted) return { bonuses, amount: 0 };
  const next = { ...bonuses };
  let amount = 0;
  for (const { row, col, letter } of positions) {
    const index = row * 4 + col;
    const bonus = next[index];
    if (bonus && !bonus.spent && bonus.letter === letter) {
      amount += bonus.points;
      next[index] = { ...bonus, spent: true };
    }
  }
  return { bonuses: next, amount };
}

export function wordTilePositions(word: string, grid: string[][]): TilePosition[] {
  const used = new Set<number>();
  const positions: TilePosition[] = [];
  for (const letter of word.toLocaleUpperCase("tr-TR")) {
    const index = grid.flat().findIndex((value, i) => value === letter && !used.has(i));
    if (index < 0) return [];
    used.add(index);
    positions.push({ letter, row: Math.floor(index / 4), col: index % 4 });
  }
  return positions;
}