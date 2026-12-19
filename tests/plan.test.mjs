import assert from "node:assert/strict";
import test from "node:test";
import { loadPairingConfig } from "../.test-dist/pairingConfig.js";
import {
  applyWomenCoachHint,
  computeLeaveBy,
  estimateFallbackRoute,
  pairBuddies,
} from "../.test-dist/plan.js";

const STATIONS = [
  { name: "Hauz Khas", lines: ["Yellow", "Magenta"], lat: 28.5431, lng: 77.2067, lastTrainIst: "23:15" },
  { name: "Rajiv Chowk", lines: ["Yellow", "Blue"], lat: 28.6328, lng: 77.2197, lastTrainIst: "23:25" },
  { name: "Dwarka Sector 21", lines: ["Blue"], lat: 28.5522, lng: 77.0586, lastTrainIst: "22:50" },
  { name: "Lajpat Nagar", lines: ["Violet", "Pink"], lat: 28.5677, lng: 77.2374, lastTrainIst: "23:10" },
];

const HAUZ_KHAS = { lat: 28.5535, lng: 77.1945 };
const CONNAUGHT_PLACE = { lat: 28.6315, lng: 77.2167 };
const DWARKA_HOME = { lat: 28.555, lng: 77.06 };
const LAJPAT_HOME = { lat: 28.567, lng: 77.24 };
const NIGHT_START = "2026-12-31T20:00:00+05:30";
const HOME_BY = "2026-12-31T23:55:00+05:30";

test("changing venue or home changes leave-by time", () => {
  const config = loadPairingConfig({});
  const r1 = estimateFallbackRoute(HAUZ_KHAS, DWARKA_HOME, HOME_BY, NIGHT_START, STATIONS, config);
  const r2 = estimateFallbackRoute(HAUZ_KHAS, LAJPAT_HOME, HOME_BY, NIGHT_START, STATIONS, config);
  const r3 = estimateFallbackRoute(CONNAUGHT_PLACE, DWARKA_HOME, HOME_BY, NIGHT_START, STATIONS, config);

  assert.equal(r1.source, "estimate");
  assert.notEqual(r1.durationMin, r2.durationMin);

  const t1 = computeLeaveBy(NIGHT_START, r1, { homeByIso: HOME_BY, safetyMode: false, config });
  const t2 = computeLeaveBy(NIGHT_START, r2, { homeByIso: HOME_BY, safetyMode: false, config });
  const t3 = computeLeaveBy(NIGHT_START, r3, { homeByIso: HOME_BY, safetyMode: false, config });

  assert.notEqual(t1.leaveBy, t2.leaveBy);
  assert.notEqual(t1.leaveBy, t3.leaveBy);
});

test("safety mode shortens deadline buffer after expected home", () => {
  const config = loadPairingConfig({});
  const route = {
    mode: "cab",
    source: "estimate",
    durationMin: 30,
    legs: [{ mode: "cab", from: "Venue", to: "Home", durationMin: 30 }],
  };
  const normal = computeLeaveBy(NIGHT_START, route, { homeByIso: HOME_BY, safetyMode: false, config });
  const safety = computeLeaveBy(NIGHT_START, route, { homeByIso: HOME_BY, safetyMode: true, config });

  const diffMin = (Date.parse(normal.deadline) - Date.parse(safety.deadline)) / 60_000;
  assert.equal(diffMin, config.deadlineBufferMin - config.deadlineBufferSafetyMin);
});

test("buddy pairing pairs same area first and avoids leaving odd member solo", () => {
  const config = loadPairingConfig({});
  const members = [
    { userId: "w1", home: { lat: 28.55, lng: 77.05 }, inviteDepth: 0, safetyMode: false },
    { userId: "w2", home: { lat: 28.56, lng: 77.06 }, inviteDepth: 1, safetyMode: false },
    { userId: "e1", home: { lat: 28.57, lng: 77.33 }, inviteDepth: 1, safetyMode: false },
  ];
  const pairs = pairBuddies(HAUZ_KHAS, members, config);
  assert.equal(pairs.get("w1"), "w2");
  assert.equal(pairs.get("w2"), "w1");
  assert.ok(pairs.has("e1"), "odd member must still get a buddy (trio)");
});

test("safety-mode member is never paired with a depth-2 non-inviter", () => {
  const config = loadPairingConfig({});
  const members = [
    { userId: "riya", home: { lat: 28.55, lng: 77.05 }, inviteDepth: 1, invitedBy: "creator", safetyMode: true },
    { userId: "fof", home: { lat: 28.551, lng: 77.051 }, inviteDepth: 2, invitedBy: "other", safetyMode: false },
    { userId: "creator", home: { lat: 28.60, lng: 77.30 }, inviteDepth: 0, safetyMode: false },
  ];
  const pairs = pairBuddies(HAUZ_KHAS, members, config);
  assert.equal(pairs.get("riya"), "creator");
  assert.notEqual(pairs.get("riya"), "fof");
});

test("safety-mode member may pair with a depth-2 member who is their own inviter or invitee", () => {
  const config = loadPairingConfig({});
  const members = [
    { userId: "inviter", home: { lat: 28.55, lng: 77.05 }, inviteDepth: 1, safetyMode: true },
    { userId: "invitee", home: { lat: 28.551, lng: 77.051 }, inviteDepth: 2, invitedBy: "inviter", safetyMode: false },
  ];
  const pairs = pairBuddies(HAUZ_KHAS, members, config);
  assert.equal(pairs.get("inviter"), "invitee");
  assert.equal(pairs.get("invitee"), "inviter");
});

test("women's-coach hint only appears for metro routes with safetyMode enabled", () => {
  const config = loadPairingConfig({});
  const metroRoute = {
    mode: "metro",
    source: "estimate",
    durationMin: 40,
    legs: [
      { mode: "walk", from: "Venue", to: "Hauz Khas", durationMin: 5 },
      { mode: "metro", from: "Hauz Khas", to: "Dwarka Sector 21", durationMin: 30 },
      { mode: "walk", from: "Dwarka Sector 21", to: "Home", durationMin: 5 },
    ],
  };
  const cabRoute = {
    mode: "cab",
    source: "estimate",
    durationMin: 35,
    legs: [{ mode: "cab", from: "Venue", to: "Home", durationMin: 35 }],
  };

  const withHint = applyWomenCoachHint(metroRoute, true, config);
  assert.equal(withHint.legs[1].hint, config.womenCoachHintText);
  assert.equal(withHint.legs[0].hint, undefined);

  const withoutSafety = applyWomenCoachHint(metroRoute, false, config);
  assert.equal(withoutSafety.legs[1].hint, undefined);

  const cabSafety = applyWomenCoachHint(cabRoute, true, config);
  assert.equal(cabSafety.legs[0].hint, undefined);
});
