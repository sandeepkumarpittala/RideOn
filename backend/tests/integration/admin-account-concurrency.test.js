import assert from 'node:assert/strict';

import {
  describe,
  it,
  before,
  beforeEach,
  after,
} from 'node:test';

import request from 'supertest';

import {
  startTestDatabase,
  stopTestDatabase,
  clearTestDatabase,
  assertTestDatabase,
} from '../setup/database.js';

import {
  createUserFixture,
  createVehicleFixture,
  createRideFixture,
  buildRidePayload,
} from '../helpers/fixtures.js';

import {
  authHeaders,
} from '../helpers/auth.js';

let app;
let User;
let Ride;
let Booking;
let AdminAudit;

let admin;
let driver;
let passenger;
let vehicle;

const suspend = (userId) =>
  request(app)
    .patch(`/api/admin/users/${userId}/status`)
    .set(authHeaders(admin.id))
    .send({
      isActive: false,
      reason: 'Account concurrency test',
    });

const publish = () =>
  request(app)
    .post('/api/rides')
    .set(authHeaders(driver.id))
    .send(buildRidePayload(vehicle.id));

const book = (rideId) =>
  request(app)
    .post('/api/bookings')
    .set(authHeaders(passenger.id))
    .send({
      ride: rideId,
    });

describe('Account suspension concurrency', () => {
  before(async () => {
    await startTestDatabase();

    assertTestDatabase();

    ({ default: app } =
      await import('../../dist/app.js'));

    ({ default: User } =
      await import('../../dist/models/user.model.js'));

    ({ default: Ride } =
      await import('../../dist/models/ride.model.js'));

    ({ default: Booking } =
      await import('../../dist/models/booking.model.js'));

    ({ default: AdminAudit } =
      await import('../../dist/models/admin-audit.model.js'));

    await Promise.all([
      User.init(),
      Ride.init(),
      Booking.init(),
      AdminAudit.init(),
    ]);
  });

  beforeEach(async () => {
    assertTestDatabase();

    await clearTestDatabase();

    admin = await createUserFixture({
      role: 'admin',
    });

    driver = await createUserFixture();

    passenger = await createUserFixture();

    vehicle = await createVehicleFixture(
      driver.id,
    );
  });

  after(async () => {
    await stopTestDatabase();
  });

  it('prevents publishing and suspension from both succeeding', async () => {
    const [publishResponse, suspendResponse] =
      await Promise.all([
        publish(),
        suspend(driver.id),
      ]);

    const user = await User.findById(driver.id);

    const rideCount = await Ride.countDocuments({
      driver: driver.id,
      status: 'published',
    });

    const auditCount = await AdminAudit.countDocuments({
      targetId: driver.id,
      action: 'user.status_changed',
    });

    if (publishResponse.status === 201) {
      assert.equal(suspendResponse.status, 409);

      assert.equal(user.isActive, true);

      assert.equal(rideCount, 1);
      assert.equal(auditCount, 0);
    } else {
      assert.equal(publishResponse.status, 403);

      assert.equal(suspendResponse.status, 200);

      assert.equal(user.isActive, false);

      assert.equal(rideCount, 0);
      assert.equal(auditCount, 1);
    }
  });

  it('prevents booking and passenger suspension from both succeeding', async () => {
    const ride = await createRideFixture(
      driver.id,
      vehicle.id,
    );

    const [bookingResponse, suspendResponse] =
      await Promise.all([
        book(ride.id),
        suspend(passenger.id),
      ]);

    const user = await User.findById(passenger.id);

    const bookingCount = await Booking.countDocuments({
      passenger: passenger.id,
      status: 'confirmed',
    });

    const storedRide = await Ride.findById(ride.id);

    const auditCount = await AdminAudit.countDocuments({
      targetId: passenger.id,
      action: 'user.status_changed',
    });

    if (bookingResponse.status === 201) {
      assert.equal(suspendResponse.status, 409);

      assert.equal(user.isActive, true);

      assert.equal(bookingCount, 1);

      assert.equal(storedRide.status, 'booked');
      assert.equal(storedRide.availableSeats, 0);

      assert.equal(auditCount, 0);
    } else {
      assert.equal(bookingResponse.status, 403);

      assert.equal(suspendResponse.status, 200);

      assert.equal(user.isActive, false);

      assert.equal(bookingCount, 0);

      assert.equal(storedRide.status, 'published');
      assert.equal(storedRide.availableSeats, 1);

      assert.equal(auditCount, 1);
    }
  });

  it('prevents suspension of the driver of a published ride during booking', async () => {
    const ride = await createRideFixture(
      driver.id,
      vehicle.id,
    );

    const [bookingResponse, suspendResponse] =
      await Promise.all([
        book(ride.id),
        suspend(driver.id),
      ]);

    assert.equal(bookingResponse.status, 201);

    assert.equal(suspendResponse.status, 409);

    const user = await User.findById(driver.id);

    assert.equal(user.isActive, true);
  });

  it('increments the driver activity revision after publishing', async () => {
    const response = await publish();

    assert.equal(response.status, 201);

    const user = await User.findById(driver.id)
      .select('+activityRevision');

    assert.equal(user.activityRevision, 1);
  });

  it('increments both account revisions after booking', async () => {
    const ride = await createRideFixture(
      driver.id,
      vehicle.id,
    );

    const response = await book(ride.id);

    assert.equal(response.status, 201);

    const storedDriver = await User.findById(driver.id)
      .select('+activityRevision');

    const storedPassenger = await User.findById(passenger.id)
      .select('+activityRevision');

    assert.equal(storedDriver.activityRevision, 1);

    assert.equal(storedPassenger.activityRevision, 1);
  });

  it('supports legacy accounts without an activity revision', async () => {
    await User.collection.updateOne(
      {
        _id: driver.user._id,
      },
      {
        $unset: {
          activityRevision: '',
        },
      },
    );

    const response = await publish();

    assert.equal(response.status, 201);

    const user = await User.findById(driver.id)
      .select('+activityRevision');

    assert.equal(user.activityRevision, 1);
  });

  it('does not publish rides after account suspension', async () => {
    await suspend(driver.id).expect(200);

    await publish().expect(403);

    assert.equal(
      await Ride.countDocuments({
        driver: driver.id,
      }),
      0,
    );
  });

  it('does not create bookings after passenger suspension', async () => {
    const ride = await createRideFixture(
      driver.id,
      vehicle.id,
    );

    await suspend(passenger.id).expect(200);

    await book(ride.id).expect(403);

    assert.equal(
      await Booking.countDocuments({
        passenger: passenger.id,
      }),
      0,
    );

    const storedRide = await Ride.findById(ride.id);

    assert.equal(storedRide.status, 'published');
    assert.equal(storedRide.availableSeats, 1);
  });
});
