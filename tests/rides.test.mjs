import assert from "node:assert/strict";
import test from "node:test";
import { loadPairingConfig } from "../.test-dist/pairingConfig.js";
import { checkRideJoinConflict, splitFareFairly } from "../.test-dist/rides.js";

const sumPaise = (shares) => Object.values(shares).reduce((acc, v) => acc + Math.round(v * 100), 0);

test("splitFareFairly shares sum exactly to total across uneven splits", () => {
  const cases = [
    { total: 100, riders: ["a", "b", "c"] },
    { total: 1000, riders: ["a", "b", "c"] },
    { total: 500, riders: ["a", "b", "c", "d", "e", "f", "g"] },
    { total: 10.01, riders: ["a", "b"] },
    { total: 0, riders: ["a", "b", "c"] },
    { total: 275.5, riders: ["solo"] },
  ];

  for (const { total, riders } of cases) {
    const shares = splitFareFairly(total, riders);
    assert.equal(Object.keys(shares).length, riders.length);
    assert.equal(sumPaise(shares), Math.round(total * 100), `sum mismatch for ${total}/${riders.length}`);
    const values = Object.values(shares).map((v) => Math.round(v * 100));
    assert.ok(Math.max(...values) - Math.min(...values) <= 1, "shares must differ by at most 1 paisa");
  }
});

test("splitFareFairly returns empty map when there are no riders", () => {
  assert.deepEqual(splitFareFairly(500, []), {});
});

test("safety-mode join conflict blocks depth-2 non-inviter bidirectionally without leaking who enabled it", () => {
  const config = loadPairingConfig({});
  const members = new Map([
    ["riya", { userId: "riya", inviteDepth: 1, invitedBy: "creator", safetyMode: true }],
    ["aman", { userId: "aman", inviteDepth: 1, invitedBy: "creator", safetyMode: false }],
    ["fof", { userId: "fof", inviteDepth: 2, invitedBy: "aman", safetyMode: false }],
  ]);

  // Depth-2 stranger trying to join Riya's cab pool
  const c1 = checkRideJoinConflict(members.get("fof"), { type: "cab", driverId: null, passengerIds: ["riya"], seats: 3 }, members, config);
  assert.equal(c1?.code, "pairing_conflict");
  assert.ok(!c1.message.toLowerCase().includes("riya"));
  assert.ok(!c1.message.toLowerCase().includes("safety mode"));

  // Riya trying to join a car driven by a depth-2 stranger
  const c2 = checkRideJoinConflict(members.get("riya"), { type: "car", driverId: "fof", passengerIds: [], seats: 3 }, members, config);
  assert.equal(c2?.code, "pairing_conflict");

  // Direct inviter/invitee exception: Aman invited fof -> allowed
  const c3 = checkRideJoinConflict(members.get("fof"), { type: "cab", driverId: null, passengerIds: ["aman"], seats: 3 }, members, config);
  assert.equal(c3, null);
});

test("safety-mode member can join a ride with a depth-2 member who is their own invitee", () => {
  const config = loadPairingConfig({});
  const members = new Map([
    ["riya", { userId: "riya", inviteDepth: 1, invitedBy: "creator", safetyMode: true }],
    ["fof", { userId: "fof", inviteDepth: 2, invitedBy: "riya", safetyMode: false }],
  ]);
  const conflict = checkRideJoinConflict(members.get("fof"), { type: "cab", driverId: null, passengerIds: ["riya"], seats: 3 }, members, config);
  assert.equal(conflict, null);
});

test("full, duplicate, and own-driver join checks return clear errors", () => {
  const config = loadPairingConfig({});
  const members = new Map([
    ["a", { userId: "a", inviteDepth: 0, safetyMode: false }],
    ["b", { userId: "b", inviteDepth: 1, safetyMode: false }],
  ]);

  assert.equal(
    checkRideJoinConflict(members.get("b"), { type: "cab", driverId: null, passengerIds: ["a"], seats: 1 }, members, config)?.code,
    "ride_full",
  );
  assert.equal(
    checkRideJoinConflict(members.get("a"), { type: "cab", driverId: null, passengerIds: ["a"], seats: 3 }, members, config)?.code,
    "already_joined",
  );
  assert.equal(
    checkRideJoinConflict(members.get("a"), { type: "car", driverId: "a", passengerIds: [], seats: 3 }, members, config)?.code,
    "is_driver",
  );
});
