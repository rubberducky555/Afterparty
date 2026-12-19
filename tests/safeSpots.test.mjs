import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWalkingDirectionsUrl,
  extractOpeningHours,
  formatDistance,
  resolveSafeSpotOrigin,
  safeSpotsCacheKey,
  selectTopSafeSpots,
} from "../.test-dist/safeSpots.js";

test("resolveSafeSpotOrigin prefers live shared location only when consent is on and fresh", () => {
  const nowMs = Date.parse("2026-12-31T20:00:00Z");
  const freshAt = new Date(nowMs - 5 * 60_000).toISOString();
  const expiredAt = new Date(nowMs - 120 * 60_000).toISOString();

  const live = resolveSafeSpotOrigin(
    {
      consentLocation: true,
      lastLat: 28.55,
      lastLng: 77.21,
      lastLocationAt: freshAt,
      venueLat: 28.56,
      venueLng: 77.22,
      venueLabel: "Hauz Khas",
      homeLat: 28.57,
      homeLng: 77.23,
    },
    nowMs,
  );
  assert.equal(live?.source, "location");
  assert.equal(live?.lat, 28.55);

  const consentOff = resolveSafeSpotOrigin(
    {
      consentLocation: false,
      lastLat: 28.55,
      lastLng: 77.21,
      lastLocationAt: freshAt,
      venueLat: 28.56,
      venueLng: 77.22,
      venueLabel: "Hauz Khas",
      homeLat: 28.57,
      homeLng: 77.23,
    },
    nowMs,
  );
  assert.equal(consentOff?.source, "venue");
  assert.match(consentOff?.label ?? "", /location sharing is off/i);

  const expired = resolveSafeSpotOrigin(
    {
      consentLocation: true,
      lastLat: 28.55,
      lastLng: 77.21,
      lastLocationAt: expiredAt,
      venueLat: null,
      venueLng: null,
      homeLat: 28.57,
      homeLng: 77.23,
    },
    nowMs,
  );
  assert.equal(expired?.source, "home");

  const none = resolveSafeSpotOrigin({ consentLocation: false }, nowMs);
  assert.equal(none, null);
});

test("safeSpotsCacheKey rounds to ~110 m so moving location misses the old cache entry", () => {
  assert.equal(safeSpotsCacheKey(28.5501, 77.2102, 5000), safeSpotsCacheKey(28.5504, 77.2103, 5000));
  assert.notEqual(safeSpotsCacheKey(28.55, 77.21, 5000), safeSpotsCacheKey(28.56, 77.21, 5000));
});

test("extractOpeningHours never invents hours when absent", () => {
  assert.deepEqual(extractOpeningHours(undefined), { hours: null, openNow: null });
  assert.deepEqual(extractOpeningHours([{ Display: [] }]), { hours: null, openNow: null });
  assert.deepEqual(
    extractOpeningHours([{ Display: ["Mo-Su 09:00-22:00", "Mo-Su 09:00-22:00"], OpenNow: true }]),
    { hours: "Mo-Su 09:00-22:00", openNow: true },
  );
});

test("selectTopSafeSpots sorts nearest first, deduplicates, caps at 2, and uses haversine fallback", () => {
  const origin = { lat: 28.55, lng: 77.20 };
  const spots = selectTopSafeSpots(
    [
      { PlaceId: "p3", Title: "Far Pharmacy", Position: [77.22, 28.55], Distance: 1900 },
      { PlaceId: "p1", Title: "Close Pharmacy", Position: [77.201, 28.55], OpeningHours: [{ Display: ["Open 24h"] }] },
      { PlaceId: "p1", Title: "Duplicate Close Pharmacy", Position: [77.201, 28.55] },
      { PlaceId: "p2", Title: "Mid Pharmacy", Position: [77.205, 28.55], Distance: 480 },
      { PlaceId: "bad", Title: "No Coords" },
    ],
    origin,
    2,
  );

  assert.equal(spots.length, 2);
  assert.equal(spots[0].name, "Close Pharmacy");
  assert.equal(spots[0].hours, "Open 24h");
  assert.equal(spots[1].name, "Mid Pharmacy");
  assert.equal(spots[1].hours, null);
  assert.equal(spots[1].distanceLabel, "480 m");
  assert.equal(formatDistance(1460), "1.5 km");
  assert.equal(formatDistance(1400), "1.4 km");
  assert.match(spots[0].directionsUrl, /travelmode=walking/);
});

test("buildWalkingDirectionsUrl supports custom template base URLs", () => {
  const url = buildWalkingDirectionsUrl(
    { lat: 28.55, lng: 77.2 },
    { lat: 28.56, lng: 77.21 },
    "https://maps.example.test/walk?from={origin}&to={destination}",
  );
  assert.equal(
    url,
    "https://maps.example.test/walk?from=28.550000%2C77.200000&to=28.560000%2C77.210000",
  );
});
