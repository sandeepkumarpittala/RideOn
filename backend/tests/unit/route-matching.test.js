import test from 'node:test';
import assert from 'node:assert/strict';

import {
  haversineDistance,
} from '../../dist/utils/distance.utils.js';

import {
  projectPointOntoRoute,
} from '../../dist/utils/route-distance.utils.js';

import {
  evaluateRouteDirection,
} from '../../dist/utils/route-direction.utils.js';

import {
  calculateRouteMatchScore,
} from '../../dist/utils/route-scoring.utils.js';

import {
  findMatchingRoutes,
} from '../../dist/services/route-matching.service.js';

// ========================================
// Test fixtures
// ========================================

const pickup = {
  latitude: 17.40,
  longitude: 78.42,
};

const destination = {
  latitude: 17.40,
  longitude: 78.48,
};

function createRoute(latitude = 17.40, reverse = false) {
  const coordinates = [
    [78.40, latitude],
    [78.45, latitude],
    [78.50, latitude],
  ];

  return {
    type: 'LineString',
    coordinates: reverse
      ? coordinates.reverse()
      : coordinates,
  };
}

function createCandidates() {
  return [
    {
      rideId: 'weak',
      routeGeometry: createRoute(17.406),
    },
    {
      rideId: 'perfect',
      routeGeometry: createRoute(),
    },
    {
      rideId: 'nearby',
      routeGeometry: createRoute(17.402),
    },
    {
      rideId: 'reverse',
      routeGeometry: createRoute(17.40, true),
    },
    {
      rideId: 'distant',
      routeGeometry: createRoute(17.45),
    },
    {
      rideId: 'address-only',
    },
    {
      rideId: 'invalid',
      routeGeometry: {
        type: 'LineString',
        coordinates: [[78.40, 17.40]],
      },
    },
  ];
}

// ========================================
// Geographic distance tests
// ========================================

test('Haversine returns zero for identical locations', () => {
  assert.equal(
    haversineDistance(pickup, pickup),
    0,
  );
});

test('Haversine rejects invalid coordinates', () => {
  assert.throws(
    () => haversineDistance(
      { latitude: 95, longitude: 78 },
      destination,
    ),
    RangeError,
  );
});

// ========================================
// Route projection tests
// ========================================

test('Point directly on route has zero proximity distance', () => {
  const result = projectPointOntoRoute(
    pickup,
    createRoute(),
  );

  assert.ok(result.distanceMeters < 0.01);
});

test('Route projection calculates nearby distance', () => {
  const result = projectPointOntoRoute(
    {
      latitude: 17.405,
      longitude: 78.42,
    },
    createRoute(),
  );

  assert.ok(result.distanceMeters > 550);
  assert.ok(result.distanceMeters < 560);
});

test('Zero-length route is rejected', () => {
  assert.throws(
    () => projectPointOntoRoute(
      pickup,
      {
        type: 'LineString',
        coordinates: [
          [78.40, 17.40],
          [78.40, 17.40],
        ],
      },
    ),
    RangeError,
  );
});

// ========================================
// Direction and scoring tests
// ========================================

test('Forward journey is accepted', () => {
  const result = evaluateRouteDirection(
    pickup,
    destination,
    createRoute(),
  );

  assert.equal(result.isMatch, true);
  assert.equal(result.sameDirection, true);
});

test('Reverse journey is rejected', () => {
  const result = evaluateRouteDirection(
    destination,
    pickup,
    createRoute(),
  );

  assert.equal(result.isMatch, false);
  assert.equal(result.reason, 'opposite_direction');
});

test('Perfect geographic match receives maximum score', () => {
  const direction = evaluateRouteDirection(
    pickup,
    destination,
    createRoute(),
  );

  const match = calculateRouteMatchScore(direction);

  assert.ok(match);
  assert.ok(Math.abs(match.score - 100) < 0.001);
});

// ========================================
// Route matching service tests
// ========================================

test('Service filters and ranks suitable candidates', () => {
  const result = findMatchingRoutes(
    pickup,
    destination,
    createCandidates(),
  );

  assert.deepEqual(
    result.matches.map(item => item.rideId),
    ['perfect', 'nearby', 'weak'],
  );

  assert.equal(result.totalMatches, 3);
});

test('Service returns accurate matching statistics', () => {
  const result = findMatchingRoutes(
    pickup,
    destination,
    createCandidates(),
  );

  assert.equal(result.totalCandidates, 7);
  assert.equal(result.evaluatedCandidates, 5);
  assert.equal(result.skippedWithoutGeometry, 1);
  assert.equal(result.skippedInvalidGeometry, 1);
  assert.equal(result.rejectedCandidates, 2);
  assert.equal(result.totalMatches, 3);
});

test('Result limit is applied after ranking', () => {
  const result = findMatchingRoutes(
    pickup,
    destination,
    createCandidates(),
    { limit: 1 },
  );

  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].rideId, 'perfect');
  assert.equal(result.totalMatches, 3);
});

test('Custom matching radius is respected', () => {
  const result = findMatchingRoutes(
    pickup,
    destination,
    createCandidates(),
    { maxDistanceMeters: 300 },
  );

  assert.deepEqual(
    result.matches.map(item => item.rideId),
    ['perfect', 'nearby'],
  );
});

test('Empty candidate list returns empty matches', () => {
  const result = findMatchingRoutes(
    pickup,
    destination,
    [],
  );

  assert.deepEqual(result.matches, []);
  assert.equal(result.totalCandidates, 0);
  assert.equal(result.totalMatches, 0);
});

test('Identical passenger locations are rejected', () => {
  assert.throws(
    () => findMatchingRoutes(
      pickup,
      pickup,
      createCandidates(),
    ),
    RangeError,
  );
});

test('Invalid passenger coordinates are rejected', () => {
  assert.throws(
    () => findMatchingRoutes(
      { latitude: 100, longitude: 78 },
      destination,
      createCandidates(),
    ),
    RangeError,
  );
});

test('Invalid matching options are rejected', () => {
  for (const options of [
    { limit: 0 },
    { limit: 51 },
    { limit: 1.5 },
    { maxDistanceMeters: -100 },
    { maxDistanceMeters: 5001 },
    { minJourneyMeters: 0 },
    { maxDistanceMeters: NaN },
  ]) {
    assert.throws(
      () => findMatchingRoutes(
        pickup,
        destination,
        [],
        options,
      ),
      RangeError,
    );
  }
});

test('Matching does not modify original candidates', () => {
  const candidates = createCandidates();

  const original = structuredClone(candidates);

  findMatchingRoutes(
    pickup,
    destination,
    candidates,
  );

  assert.deepEqual(candidates, original);
});

test('Projected pickup occurs before projected destination', () => {
  const result = findMatchingRoutes(
    pickup,
    destination,
    createCandidates(),
  );

  for (const item of result.matches) {
    assert.ok(
      item.destinationAlongRouteMeters >
      item.pickupAlongRouteMeters,
    );

    assert.ok(
      item.match.journeyDistanceMeters >= 100,
    );
  }
});