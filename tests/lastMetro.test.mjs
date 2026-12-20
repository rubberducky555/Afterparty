import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { evaluateLastMetroWarning, lastMetroWarningMin } from "../.test-dist/lastMetro.js";

const metroConfig = JSON.parse(fs.readFileSync(new URL("../data/metro_last_trains.json", import.meta.url), "utf8"));
const stations = metroConfig.stations;

test("metro_last_trains.json explicitly marks timings as unverified against official DMRC timings", () => {
  assert.equal(metroConfig.verified, false);
  assert.match(metroConfig.verificationNote, /needs verification against official dmrc timings/i);
  assert.equal(metroConfig.source, "estimate");
});

test("lastMetroWarningMin defaults to 45 and respects NEXT_PUBLIC_LAST_METRO_WARNING_MIN", () => {
  assert.equal(lastMetroWarningMin({}), 45);
  assert.equal(lastMetroWarningMin({ NEXT_PUBLIC_LAST_METRO_WARNING_MIN: "30" }), 30);
  assert.equal(lastMetroWarningMin({ NEXT_PUBLIC_LAST_METRO_WARNING_MIN: "0" }), 45);
  assert.equal(lastMetroWarningMin({ NEXT_PUBLIC_LAST_METRO_WARNING_MIN: "abc" }), 45);
});

test('shows "Your leave-by is X min before the last metro" within the default 45-min window (including boundary)', () => {
  const nightStart = "2026-12-31T20:00:00+05:30";
  // Hauz Khas lastTrainIst = 23:15
  const atBoundary = evaluateLastMetroWarning({
    stationName: "Hauz Khas",
    leaveByIso: "2026-12-31T22:30:00+05:30",
    nightStartIso: nightStart,
    stations,
  });
  assert.equal(atBoundary?.kind, "soon");
  assert.equal(atBoundary?.minutesUntilLastTrain, 45);
  assert.equal(atBoundary?.message, "Your leave-by is 45 min before the last metro");
  assert.equal(atBoundary?.source, "estimate");

  const midWindow = evaluateLastMetroWarning({
    stationName: "Hauz Khas",
    leaveByIso: "2026-12-31T22:55:00+05:30",
    nightStartIso: nightStart,
    stations,
  });
  assert.equal(midWindow?.kind, "soon");
  assert.equal(midWindow?.minutesUntilLastTrain, 20);
  assert.equal(midWindow?.message, "Your leave-by is 20 min before the last metro");
});

test("hides banner when leave-by time is earlier than the warning window", () => {
  const warning = evaluateLastMetroWarning({
    stationName: "Hauz Khas",
    leaveByIso: "2026-12-31T22:29:00+05:30",
    nightStartIso: "2026-12-31T20:00:00+05:30",
    stations,
  });
  assert.equal(warning, null);

  // Custom smaller window hides a 30-min warning
  const custom = evaluateLastMetroWarning({
    stationName: "Hauz Khas",
    leaveByIso: "2026-12-31T22:45:00+05:30",
    nightStartIso: "2026-12-31T20:00:00+05:30",
    stations,
    warningWindowMin: 20,
  });
  assert.equal(custom, null);
});

test("suggests a cab when leave-by time is after the last train (same evening and post-midnight IST)", () => {
  const nightStart = "2026-12-31T20:00:00+05:30";
  const sameEvening = evaluateLastMetroWarning({
    stationName: "Hauz Khas", // 23:15
    leaveByIso: "2026-12-31T23:20:00+05:30",
    nightStartIso: nightStart,
    stations,
  });
  assert.equal(sameEvening?.kind, "missed");
  assert.match(sameEvening?.message ?? "", /cab/i);
  assert.equal(sameEvening?.source, "estimate");

  // Post-midnight leave-by without explicit nightStart still resolves against the previous evening's 23:15 train.
  const postMidnight = evaluateLastMetroWarning({
    stationName: "Hauz Khas",
    leaveByIso: "2027-01-01T00:15:00+05:30",
    stations,
  });
  assert.equal(postMidnight?.kind, "missed");
  assert.equal(postMidnight?.minutesUntilLastTrain, -60);
  assert.match(postMidnight?.message ?? "", /cab/i);
});

test("changing the station changes the banner, and unknown stations return null", () => {
  const nightStart = "2026-12-31T20:00:00+05:30";
  const leaveBy = "2026-12-31T22:50:00+05:30";

  // Noida Electronic City (22:45) -> already missed at 22:50
  const noida = evaluateLastMetroWarning({
    stationName: "Noida Electronic City",
    leaveByIso: leaveBy,
    nightStartIso: nightStart,
    stations,
  });
  assert.equal(noida?.kind, "missed");

  // Rajiv Chowk (23:25) -> 35 min left at 22:50
  const rajiv = evaluateLastMetroWarning({
    stationName: "Rajiv Chowk",
    leaveByIso: leaveBy,
    nightStartIso: nightStart,
    stations,
  });
  assert.equal(rajiv?.kind, "soon");
  assert.equal(rajiv?.minutesUntilLastTrain, 35);

  // Route metro leg overrides venue station
  const fromLeg = evaluateLastMetroWarning({
    stationName: "Noida Electronic City",
    routeLegs: [{ mode: "metro", from: "Rajiv Chowk" }],
    leaveByIso: leaveBy,
    nightStartIso: nightStart,
    stations,
  });
  assert.equal(fromLeg?.stationName, "Rajiv Chowk");
  assert.equal(fromLeg?.kind, "soon");

  // Unknown station -> null (never invents times)
  const unknown = evaluateLastMetroWarning({
    stationName: "Nonexistent Station",
    leaveByIso: leaveBy,
    nightStartIso: nightStart,
    stations,
  });
  assert.equal(unknown, null);
});
