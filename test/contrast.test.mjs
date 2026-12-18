import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast, level } from "../src/contrast.js";

test("contrast matches known WCAG ratios", () => {
  assert.equal(contrast("#000000", "#ffffff"), 21);
  assert.equal(contrast("#3c6e8f", "#3c6e8f"), 1);
  // The well-known lightest grey that passes AA on white, and the one just after it.
  assert.equal(level(contrast("#767676", "#ffffff")), "AA");
  assert.equal(level(contrast("#777777", "#ffffff")), "Fail");
  assert.equal(level(contrast("#595959", "#ffffff")), "AAA");
});
