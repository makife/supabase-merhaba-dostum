export const emptyMatchGrid = (): string[][] =>
  Array.from({ length: 4 }, () => Array<string>(4).fill(""));

export function readMatchGrid(value: unknown): string[][] | null {
  if (!Array.isArray(value) || value.length !== 16 ||
      !value.every((letter) => typeof letter === "string" && letter.length > 0)) return null;
  return Array.from({ length: 4 }, (_, row) => value.slice(row * 4, row * 4 + 4));
}

export function roomMatchesGridTarget(
  room: { id: string; room_code?: string | null }, target: string | null,
): boolean {
  return !target || room.id === target || room.room_code === target;
}