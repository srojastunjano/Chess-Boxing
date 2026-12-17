import assert from "node:assert/strict";
import { test } from "node:test";
import { baseShieldSeconds } from "./draw";

test("baseShieldSeconds rounds up to whole seconds", () => {
  assert.equal(baseShieldSeconds(10_000), 10);
  assert.equal(baseShieldSeconds(9001), 10);
  assert.equal(baseShieldSeconds(1000), 1);
  assert.equal(baseShieldSeconds(1), 1);
});

test("baseShieldSeconds is hidden when there is no shield", () => {
  assert.equal(baseShieldSeconds(0), null);
  assert.equal(baseShieldSeconds(-5), null);
  assert.equal(baseShieldSeconds(undefined), null);
});
