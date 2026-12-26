import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { initialLetterBonuses, claimLetterBonuses, replaceLetterBonuses, wordTilePositions } from "./letterBonuses";

const grid = [["Ç", "I", "T", "A"], ["O", "J", "K", "L"], ["Z", "Ü", "Ö", "Ş"], ["E", "N", "R", "Ğ"]];
describe("single-use letter bonuses", () => {
  test("every match begins with 1–2 bonuses worth 8–15; both players get the same draw", () => {
    for (let i = 0; i < 100; i++) {
      const bonuses = initialLetterBonuses(grid, `room-${i}`);
      assert.ok(Object.keys(bonuses).length >= 1 && Object.keys(bonuses).length <= 2);
      assert.ok(Object.values(bonuses).every(b => b.points >= 8 && b.points <= 15));
      assert.deepEqual(bonuses, initialLetterBonuses(grid, `room-${i}`));
    }
  });
  test("ÇITA consumes Ç+8 and I+11 for +19, not O; a second use earns zero", () => {
    const bonuses = { 0: { letter: "Ç", points: 8, spent: false }, 1: { letter: "I", points: 11, spent: false }, 4: { letter: "O", points: 15, spent: false } };
    const result = claimLetterBonuses(bonuses, wordTilePositions("çıta", grid));
    assert.equal(result.amount, 19);
    assert.equal(result.bonuses[4].spent, false);
    assert.equal(claimLetterBonuses(result.bonuses, wordTilePositions("ÇITA", grid)).amount, 0);
    assert.equal(bonuses[0].spent, false); // opponent's independent allowance survives
  });
  test("the selected tile counts once, even with duplicate positions; other copies stay active", () => {
    const bonuses = { 0: { letter: "Ç", points: 8, spent: false }, 5: { letter: "Ç", points: 11, spent: false } };
    const p = { letter: "Ç", row: 0, col: 0 };
    const result = claimLetterBonuses(bonuses, [p, p]);
    assert.equal(result.amount, 8);
    assert.equal(result.bonuses[5].spent, false);
  });
  test("invalid or already-used words earn nothing and leave bonuses available", () => {
    const bonuses = { 0: { letter: "Ç", points: 8, spent: false } };
    for (const verdict of [{ isValid: false, used: false }, { isValid: true, used: true }]) {
      const result = claimLetterBonuses(bonuses, wordTilePositions("ÇITA", grid), verdict.isValid && !verdict.used);
      assert.equal(result.amount, 0);
      assert.equal(result.bonuses[0].spent, false);
    }
  });
  test("changed tiles discard old bonus and may gain a new one, including the same letter", () => {
    const bonuses = { 0: { letter: "Ç", points: 8, spent: true }, 1: { letter: "I", points: 11, spent: true } };
    const next = replaceLetterBonuses(bonuses, grid, [0], () => 0);
    assert.equal(next[0].spent, false);
    assert.deepEqual(next[1], bonuses[1]);
    assert.equal(replaceLetterBonuses(bonuses, grid, [0], () => 0.99)[0], undefined);
  });
  test("replacement keeps at most two active bonuses", () => {
    const bonuses = initialLetterBonuses(grid, "full");
    const next = replaceLetterBonuses(bonuses, grid, [0, 1, 2, 3, 4], () => 0);
    assert.equal(Object.values(next).filter(b => !b.spent).length, 2);
    const full = replaceLetterBonuses({}, grid, [0, 1], () => 0);
    assert.deepEqual(replaceLetterBonuses(full, grid, [2, 3, 4], () => 0), full);
    const spent = claimLetterBonuses(full, [{ row: 0, col: 0, letter: "Ç" }]).bonuses;
    const renewed = replaceLetterBonuses(spent, grid, [2, 3, 4], () => 0);
    assert.equal(Object.values(renewed).filter(b => !b.spent).length, 2);
  });
  test("placeholder waits; a new match renews allowances; unformable bot words claim nothing", () => {
    assert.deepEqual(initialLetterBonuses(Array.from({ length: 4 }, () => Array(4).fill("")), "room"), {});
    const initial = initialLetterBonuses(grid, "room");
    claimLetterBonuses(initial, wordTilePositions("ÇITA", grid));
    assert.ok(Object.values(initialLetterBonuses(grid, "next")).every(b => !b.spent));
    assert.deepEqual(wordTilePositions("ÇITAA", grid), []);
  });
});