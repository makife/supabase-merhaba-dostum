export type CountedWord = { word: string; counts: Record<string, number> };

// Match rules allow any tile order, but each copy of a letter can be used once.
export function longestGridWordLength(grid: string[][], entries: CountedWord[]): number {
  const letters = grid.flat();
  if (!letters.length || letters.some(letter => !letter)) return 0;
  const available: Record<string, number> = {};
  for (const letter of letters) available[letter] = (available[letter] || 0) + 1;
  let longest = 0;
  for (const { word, counts } of entries) {
    if (word.length <= longest || word.length > letters.length || !/^[A-ZÇĞIİÖŞÜ]{3,}$/.test(word)) continue;
    if (Object.entries(counts).every(([letter, count]) => (available[letter] || 0) >= count)) longest = word.length;
  }
  return longest;
}

export function isLongestGridWord(word: string, grid: string[][], longest: number, accepted: boolean): boolean {
  const normalized = word.trim().toLocaleUpperCase('tr-TR');
  if (!accepted || longest < 3 || normalized.length !== longest) return false;
  const available = [...grid.flat()];
  for (const letter of normalized) {
    const index = available.indexOf(letter);
    if (index < 0) return false;
    available.splice(index, 1);
  }
  return true;
}
