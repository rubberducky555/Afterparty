import assert from "node:assert/strict";
import test from "node:test";
import { buildNightWrapped, firstNameOnly } from "../.test-dist/wrapped.js";

test("firstNameOnly strips last names and falls back safely", () => {
  assert.equal(firstNameOnly("Riya Sharma"), "Riya");
  assert.equal(firstNameOnly("  Aman   Verma "), "Aman");
  assert.equal(firstNameOnly(""), "Friend");
  assert.equal(firstNameOnly(null), "Friend");
});

test("buildNightWrapped hides opted-out members while counting them in totals", () => {
  const result = buildNightWrapped({
    groupName: "NYE Haus Khas",
    venueLabel: "Hauz Khas Social",
    nightDate: "2026-12-31",
    members: [
      {
        userId: "u1",
        name: "Riya Sharma",
        buddyId: "u2",
        reachedAt: "2027-01-01T01:20:00+05:30",
        status: "reached",
        optedIn: true,
      },
      {
        userId: "u2",
        name: "Aman Verma",
        buddyId: "u1",
        reachedAt: "2027-01-01T01:10:00+05:30",
        status: "reached",
        optedIn: true,
      },
      {
        userId: "u3",
        name: "Kavya Nair",
        buddyId: "u4",
        reachedAt: "2027-01-01T01:30:00+05:30",
        status: "reached",
        optedIn: false,
      },
      {
        userId: "u4",
        name: "Dev Patel",
        buddyId: "u3",
        reachedAt: "2027-01-01T01:40:00+05:30",
        status: "reached",
        optedIn: true,
      },
    ],
    rides: [
      { type: "cab", driverId: null, passengerIds: ["u1", "u2", "u3"], totalFare: 600 },
      { type: "car", driverId: "u4", passengerIds: ["u3"], totalFare: null },
      { type: "cab", driverId: null, passengerIds: ["u4"], totalFare: 400 }, // solo: not shared
    ],
    totalCheckIns: 6,
  });

  assert.equal(result.memberCount, 4);
  assert.equal(result.optedInCount, 3);
  assert.equal(result.nonOptedInCount, 1);
  assert.equal(result.reachedCount, 4);

  // First names only, sorted chronologically, excluding Kavya (opted out)
  assert.deepEqual(
    result.arrivals.map((a) => a.firstName),
    ["Aman", "Riya", "Dev"],
  );
  assert.equal(result.unnamedArrivalsCount, 1);

  // Only (Riya, Aman) appears — (Kavya, Dev) is hidden because Kavya opted out
  assert.deepEqual(result.buddyPairs, [["Riya", "Aman"]]);
  assert.equal(result.unnamedPairCount, 1);

  // Two shared rides; cab with 3 riders & ₹600 fare => estimated saving ₹1200
  assert.equal(result.ridesShared, 2);
  assert.equal(result.fareSaved, 1200);
  assert.equal(result.totalCheckIns, 6);

  // Privacy check: no full names, no IDs, no phone/emergency/location/late/sos keys
  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /Sharma|Verma|Kavya|Nair|Patel|u1|u2|u3|u4/i);
  assert.doesNotMatch(serialized, /phone|emergency|lat|lng|late|sos|escalat/i);
});
