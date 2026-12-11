import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { emptyMatchGrid, readMatchGrid, roomMatchesGridTarget } from "./matchGrid";

describe("match grid preparation", () => {
  test("preparation and match use the exact 16 server letters in order", () => {
    const letters = ["A", "B", "C", "Ç", "D", "E", "F", "G", "Ğ", "H", "I", "İ", "J", "K", "L", "M"];
    assert.deepEqual(readMatchGrid(letters)?.flat(), letters);
    assert.deepEqual(readMatchGrid([...letters]), readMatchGrid(letters));
  });
  test("a new room waits with empty tiles rather than invented letters", () => {
    assert.deepEqual(emptyMatchGrid(), Array.from({ length: 4 }, () => ["", "", "", ""]));
  });
  test("previous match grid cannot be shown for the next room", () => {
    assert.equal(roomMatchesGridTarget({ id: "previous" }, "next"), false);
    assert.equal(roomMatchesGridTarget({ id: "next" }, "next"), true);
  });
  test("private room codes identify the same authoritative room", () => {
    assert.equal(roomMatchesGridTarget({ id: "room-id", room_code: "ABC123" }, "ABC123"), true);
  });
  test("missing and incomplete room grids never become fake A tiles", () => {
    assert.equal(readMatchGrid(null), null);
    assert.equal(readMatchGrid(["A"]), null);
    assert.equal(readMatchGrid(Array(16).fill("")), null);
  });
});