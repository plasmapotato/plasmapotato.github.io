import assert from "node:assert/strict";
import { test } from "node:test";
import { tabsAt } from "../scripts/board.mjs";

test("every piece on the board fits its neighbours and the edge", () => {
  for (const [count, columns] of [
    [6, 3],
    [6, 2],
    [12, 3],
    [12, 2],
  ]) {
    for (let i = 0; i < count; i++) {
      const [top, right, bottom, left] = tabsAt(i, count, columns);
      const column = i % columns;
      // A tab that points out of one piece (1) points into the next (-1).
      if (column === columns - 1) assert.equal(right, 0);
      else assert.equal(right, -tabsAt(i + 1, count, columns)[3]);
      if (i + columns >= count) assert.equal(bottom, 0);
      else assert.equal(bottom, -tabsAt(i + columns, count, columns)[0]);
      if (column === 0) assert.equal(left, 0);
      if (i < columns) assert.equal(top, 0);
    }
  }
});
