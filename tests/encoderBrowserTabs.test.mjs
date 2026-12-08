import assert from "node:assert/strict";
import test from "node:test";
import {
  getActiveEncoderNumber,
  getEncoderTabChanges,
  getEncoderTabs,
  getEncoderViewLabel,
  groupEncoderTabs,
} from "../src/utils/encoderBrowserTabs.ts";

test("takes all encoders in match order and keeps their titles", () => {
  const tabs = getEncoderTabs(
    [
      { id: "a", title: "Partido A", encoderNumbers: ["77"] },
      { id: "b", title: "Partido B", encoderNumbers: ["32", "40"] },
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
      ["40", "Partido B"],
    ],
  );
});

test("ignores repeat assignments and missing or invalid catalog URLs", () => {
  const tabs = getEncoderTabs(
    [
      {
        id: "a",
        title: "Partido A",
        encoderNumbers: ["1", "2", "3", "3", "4"],
      },
    ],
    { 1: "local", 2: "file:///local.html", 3: "https://example.test/3" },
  );

  assert.deepEqual(
    tabs.map(({ number }) => number),
    ["3"],
  );
  assert.deepEqual(getEncoderTabs([], {}), []);
});

const url = (number) => `https://example.test/${number}`;

test("uses a stable native label for a number and URL across UI reloads", async () => {
  const original = {
    number: "7",
    url: "https://example.test/encoder?session=example",
  };
  const label = await getEncoderViewLabel(original);
  assert.match(label, /^encoder-page-[0-9a-f]{64}$/);
  assert.equal(await getEncoderViewLabel({ ...original }), label);
  assert.notEqual(
    await getEncoderViewLabel({ ...original, number: "8" }),
    label,
  );
  assert.notEqual(
    await getEncoderViewLabel({ ...original, url: url("new") }),
    label,
  );
});
const tab = (number, match = "A") => ({
  number,
  url: url(number),
  matchId: match,
  match,
});

test("groups encoders by match ID, even if two matches have the same title", () => {
  const first = { ...tab("1", "first"), match: "Final" };
  const second = { ...tab("2", "second"), match: "Final" };
  const third = { ...tab("3", "first"), match: "Final" };
  assert.deepEqual(groupEncoderTabs([first, second, third]), [
    { id: "first", title: "Final", tabs: [first, third] },
    { id: "second", title: "Final", tabs: [second] },
  ]);
});

test("title or order changes leave existing webviews alone", () => {
  const previous = [tab("1"), tab("2", "B")];
  const next = [tab("2", "B"), { ...tab("1"), match: "Final" }];
  assert.deepEqual(getEncoderTabChanges(previous, next), {
    close: [],
    open: [],
  });
  assert.equal(getActiveEncoderNumber("1", previous, next), "1");
});

test("opens only additions and replacements, closes removals, and keeps the next selection", () => {
  const previous = [tab("1"), tab("2"), tab("3")];
  const replacement = { ...tab("2"), url: url("2-new") };
  const next = [replacement, tab("3"), tab("4", "B")];
  assert.deepEqual(getEncoderTabChanges(previous, next), {
    close: [tab("1"), tab("2")],
    open: [replacement, tab("4", "B")],
  });
  assert.equal(getActiveEncoderNumber("2", previous, next), "2");
  assert.equal(getActiveEncoderNumber("1", previous, next), "2");
  assert.deepEqual(getEncoderTabChanges(next, []), { close: next, open: [] });
  assert.equal(getActiveEncoderNumber("2", next, []), null);
});
