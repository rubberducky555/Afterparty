import assert from "node:assert/strict";
import test from "node:test";
import { currentLiveGroups } from "../.test-dist/sos.js";

const START = "2026-12-31T20:00:00+05:30";
const HOUR = 3_600_000;
const kept = (night_start, nowMs) => currentLiveGroups([{ night_start }], nowMs).length === 1;

test("a live group is kept until 18 h after its start, then ignored", () => {
  const start = Date.parse(START);
  assert.ok(kept(START, start - 5 * HOUR)); // started early
  assert.ok(kept(START, start + 18 * HOUR));
  assert.ok(!kept(START, start + 18 * HOUR + 1));
});

test("a live group with no usable start time is kept, so its SOS still alerts someone", () => {
  assert.ok(kept(null, Date.now()));
  assert.ok(kept("not a date", Date.now()));
});

test("the order of the remaining groups doesn't change", () => {
  const now = Date.parse("2027-01-01T01:00:00+05:30");
  const groups = [
    { id: "tonight", night_start: START },
    { id: "last week", night_start: "2026-12-24T20:00:00+05:30" },
    { id: "no start", night_start: null },
  ];
  assert.deepEqual(
    currentLiveGroups(groups, now).map((g) => g.id),
    ["tonight", "no start"],
  );
});
