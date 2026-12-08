import assert from "node:assert/strict";
import test from "node:test";
import { getPrototypeEncoderTabs } from "../src/utils/encoderBrowserTabs.ts";

test("takes at most two encoders in match order and keeps their titles", () => {
  const tabs = getPrototypeEncoderTabs(
    [
      { title: "Partido A", encoderNumbers: ["77"] },
      { title: "Partido B", encoderNumbers: ["32", "40"] },
    ],
    {
      32: "http://example.test/32",
      40: "https://example.test/40",
      77: "https://example.test/77",
    },
  );

  assert.deepEqual(
    tabs.map(({ number, match }) => [number, match]),
    [
      ["77", "Partido A"],
      ["32", "Partido B"],
    ],
  );
});

test("ignores repeat assignments and missing or invalid catalog URLs", () => {
  const tabs = getPrototypeEncoderTabs(
    [{ title: "Partido A", encoderNumbers: ["1", "2", "3", "3", "4"] }],
    { 1: "local", 2: "file:///local.html", 3: "https://example.test/3" },
  );

  assert.deepEqual(
    tabs.map(({ number }) => number),
    ["3"],
  );
  assert.deepEqual(getPrototypeEncoderTabs([], {}), []);
});
