import assert from 'node:assert/strict';

import {
  describe,
  it,
  before,
  after,
  beforeEach,
} from 'node:test';

import { Types } from 'mongoose';
import request from 'supertest';

import {
  configureTestEnvironment,
} from '../setup/environment.js';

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
} from '../helpers/fixtures.js';

import {
  authHeaders,
} from '../helpers/auth.js';

import {
  assertSuccessResponse,
  assertErrorResponse,
  assertNoSensitiveFields,
} from '../helpers/assertions.js';

describe('Review and safety report integration', () => {
  let app;
  let Booking;
  let Review;
  let Report;
  let User;

  let driver;
  let passenger;
  let outsider;
  let vehicle;
  let bookingId;

  before(async () => {
    configureTestEnvironment();

    await startTestDatabase();

    assertTestDatabase();

    ({ default: app } =
      await import('../../dist/app.js'));

    ({ default: Booking } =
      await import('../../dist/models/booking.model.js'));

    ({ default: Review } =
      await import('../../dist/models/review.model.js'));

    ({ default: Report } =
      await import('../../dist/models/report.model.js'));

    ({ default: User } =
      await import('../../dist/models/user.model.js'));

    for (const model of [Booking, Review, Report]) {
      await model.init();
      await model.createIndexes();
    }
  });

  after(async () => {
    await stopTestDatabase();
  });

  const createBooking = async (
    status = 'completed',
    driverId = driver.id,
    passengerId = passenger.id,
    vehicleId = vehicle.id,
  ) => {
    assertTestDatabase();

    const now = Date.now();

    const rideStatus =
      status === 'confirmed'
        ? 'booked'
        : status;

    const ride = await createRideFixture(
      driverId,
      vehicleId,
      {
        status: rideStatus,
        availableSeats: 0,
        departureTime: new Date(
          now - 7200000,
        ).toISOString(),
      },
    );

    const lifecycle = {};

    if (
      status === 'completed' ||
      status === 'in_progress'
    ) {
      lifecycle.startedAt =
        new Date(now - 3600000);
    }

    if (status === 'completed') {
      lifecycle.completedAt =
        new Date(now - 1800000);
    }

    if (status === 'cancelled') {
      lifecycle.cancelledAt = new Date();
      lifecycle.cancelledBy = passengerId;
      lifecycle.cancellationReason =
        'Automated cancellation fixture';
    }

    const booking = await Booking.create({
      ride: ride.id,
      driver: driverId,
      passenger: passengerId,
      price: 40,
      status,
      ...lifecycle,
    });

    return String(booking._id);
  };

  beforeEach(async () => {
    assertTestDatabase();

    await clearTestDatabase();

    driver = await createUserFixture({
      name: 'Review Test Driver',
    });

    passenger = await createUserFixture({
      name: 'Review Test Passenger',
    });

    outsider = await createUserFixture({
      name: 'Review Test Outsider',
    });

    vehicle = await createVehicleFixture(
      driver.id,
    );

    bookingId = await createBooking();
  });

  const reviewPayload = (overrides = {}) => ({
    bookingId,
    rating: 5,
    comment: 'Safe driving and friendly behaviour.',
    ...overrides,
  });

  const reportPayload = (overrides = {}) => ({
    bookingId,
    category: 'unsafe_driving',
    description: 'Unsafe behaviour during the journey.',
    ...overrides,
  });

  const submitReview = (
    userId,
    overrides = {},
  ) =>
    request(app)
      .post('/api/reviews')
      .set(authHeaders(userId))
      .send(reviewPayload(overrides));

  const submitReport = (
    userId,
    overrides = {},
  ) =>
    request(app)
      .post('/api/reports')
      .set(authHeaders(userId))
      .send(reportPayload(overrides));

  const reviewEligibility = (
    userId,
    id = bookingId,
  ) =>
    request(app)
      .get(`/api/reviews/booking/${id}/eligibility`)
      .set(authHeaders(userId));

  const reportEligibility = (
    userId,
    id = bookingId,
  ) =>
    request(app)
      .get(`/api/reports/booking/${id}/eligibility`)
      .set(authHeaders(userId));

  const reputation = (
    userId,
    targetId,
  ) =>
    request(app)
      .get(`/api/reviews/user/${targetId}/reputation`)
      .set(authHeaders(userId));

  const reviewHistory = (
    userId,
    targetId,
    query = {},
  ) =>
    request(app)
      .get(`/api/reviews/user/${targetId}`)
      .query(query)
      .set(authHeaders(userId));

  const myReports = (
    userId,
    query = {},
  ) =>
    request(app)
      .get('/api/reports/my')
      .query(query)
      .set(authHeaders(userId));

  const reportDetails = (
    userId,
    reportId,
  ) =>
    request(app)
      .get(`/api/reports/my/${reportId}`)
      .set(authHeaders(userId));

  // =====================================
  // Database indexes
  // =====================================

  it('creates the unique review index', async () => {
    const indexes = await Review.collection.indexes();

    const index = indexes.find(
      (item) => item.name === 'unique_booking_reviewer',
    );

    assert.ok(index);
    assert.equal(index.unique, true);

    assert.deepEqual(index.key, {
      booking: 1,
      reviewer: 1,
    });
  });

  it('creates the unique report index', async () => {
    const indexes = await Report.collection.indexes();

    const index = indexes.find(
      (item) => item.name === 'unique_booking_reporter',
    );

    assert.ok(index);
    assert.equal(index.unique, true);

    assert.deepEqual(index.key, {
      booking: 1,
      reporter: 1,
    });
  });

  // =====================================
  // Review authentication and eligibility
  // =====================================

  it('rejects unauthenticated review submission', async () => {
    const response = await request(app)
      .post('/api/reviews')
      .send(reviewPayload());

    assertErrorResponse(response, 401);
  });

  it('allows eligible completed booking participants', async () => {
    const response =
      await reviewEligibility(passenger.id);

    assertSuccessResponse(response);

    assert.equal(response.body.data.canReview, true);
    assert.equal(response.body.data.hasReviewed, false);
    assert.equal(response.body.data.recipient.id, driver.id);
    assert.equal(response.body.data.recipient.role, 'driver');
  });

  it('rejects outsider review eligibility access', async () => {
    const response =
      await reviewEligibility(outsider.id);

    assertErrorResponse(response, 404);
  });

  it('rejects outsider review submission', async () => {
    const response =
      await submitReview(outsider.id);

    assertErrorResponse(response, 404);
    assert.equal(await Review.countDocuments(), 0);
  });

  for (const status of [
    'confirmed',
    'in_progress',
    'cancelled',
  ]) {
    it(`rejects reviews for ${status} bookings`, async () => {
      const id = await createBooking(status);

      const eligibility =
        await reviewEligibility(passenger.id, id);

      assertSuccessResponse(eligibility);
      assert.equal(
        eligibility.body.data.canReview,
        false,
      );

      const response = await submitReview(
        passenger.id,
        { bookingId: id },
      );

      assertErrorResponse(response, 409);
      assert.equal(await Review.countDocuments(), 0);
    });
  }

  it('rejects reviews from inactive accounts', async () => {
    await User.updateOne(
      { _id: passenger.id },
      { $set: { isActive: false } },
    );

    const response =
      await submitReview(passenger.id);

    assertErrorResponse(response, 403);
  });

  // =====================================
  // Review creation and persistence
  // =====================================

  it('creates a passenger-to-driver review', async () => {
    const response =
      await submitReview(passenger.id);

    assertSuccessResponse(response, 201);

    const review = response.body.data.review;

    assert.equal(review.reviewerId, passenger.id);
    assert.equal(review.recipientId, driver.id);
    assert.equal(review.recipientRole, 'driver');
    assert.equal(review.rating, 5);

    const saved = await Review.findById(review.id);

    assert.ok(saved);
    assert.equal(String(saved.booking), bookingId);
    assert.equal(saved.rating, 5);
    assertNoSensitiveFields(response.body);
  });

  it('creates a driver-to-passenger review', async () => {
    const response =
      await submitReview(driver.id, { rating: 4 });

    assertSuccessResponse(response, 201);

    const review = response.body.data.review;

    assert.equal(review.reviewerId, driver.id);
    assert.equal(review.recipientId, passenger.id);
    assert.equal(review.recipientRole, 'passenger');
    assert.equal(review.rating, 4);
  });

  it('allows both participants to review the same booking', async () => {
    assertSuccessResponse(
      await submitReview(passenger.id),
      201,
    );

    assertSuccessResponse(
      await submitReview(driver.id),
      201,
    );

    assert.equal(
      await Review.countDocuments({ booking: bookingId }),
      2,
    );
  });

  it('accepts a rating without a written comment', async () => {
    const response = await submitReview(
      passenger.id,
      { comment: undefined },
    );

    assertSuccessResponse(response, 201);
    assert.equal(response.body.data.review.comment, '');
  });

  it('trims written review comments', async () => {
    const response = await submitReview(
      passenger.id,
      { comment: '  Good journey  ' },
    );

    assertSuccessResponse(response, 201);

    assert.equal(
      response.body.data.review.comment,
      'Good journey',
    );
  });

  it('rejects duplicate reviews', async () => {
    assertSuccessResponse(
      await submitReview(passenger.id),
      201,
    );

    assertErrorResponse(
      await submitReview(passenger.id),
      409,
    );

    assert.equal(await Review.countDocuments(), 1);
  });

  it('prevents concurrent duplicate reviews', async () => {
    const responses = await Promise.all([
      submitReview(passenger.id),
      submitReview(passenger.id),
    ]);

    assert.deepEqual(
      responses.map((item) => item.status).sort(),
      [201, 409],
    );

    assert.equal(await Review.countDocuments(), 1);
  });

  it('returns the existing review after submission', async () => {
    const created =
      await submitReview(passenger.id);

    assertSuccessResponse(created, 201);

    const response =
      await reviewEligibility(passenger.id);

    assertSuccessResponse(response);

    assert.equal(response.body.data.canReview, false);
    assert.equal(response.body.data.hasReviewed, true);

    assert.equal(
      response.body.data.existingReview.id,
      created.body.data.review.id,
    );
  });

  // =====================================
  // Review validation
  // =====================================

  for (const rating of [0, 6, 2.5, '5', null]) {
    it(`rejects invalid rating ${JSON.stringify(rating)}`, async () => {
      const response = await submitReview(
        passenger.id,
        { rating },
      );

      assertErrorResponse(response, 400);
    });
  }

  it('rejects missing ratings', async () => {
    assertErrorResponse(
      await submitReview(passenger.id, {
        rating: undefined,
      }),
      400,
    );
  });

  it('rejects comments longer than 500 characters', async () => {
    assertErrorResponse(
      await submitReview(passenger.id, {
        comment: 'a'.repeat(501),
      }),
      400,
    );
  });

  it('rejects malformed booking IDs for reviews', async () => {
    assertErrorResponse(
      await submitReview(passenger.id, {
        bookingId: 'invalid-id',
      }),
      400,
    );
  });

  it('rejects nonexistent review bookings', async () => {
    assertErrorResponse(
      await submitReview(passenger.id, {
        bookingId: new Types.ObjectId().toString(),
      }),
      404,
    );
  });

  for (const field of [
    'reviewer',
    'reviewerId',
    'recipient',
    'recipientId',
    'recipientRole',
  ]) {
    it(`rejects review field injection: ${field}`, async () => {
      assertErrorResponse(
        await submitReview(passenger.id, {
          [field]: outsider.id,
        }),
        400,
      );

      assert.equal(await Review.countDocuments(), 0);
    });
  }

  it('rejects self-reviews at model validation level', async () => {
    const review = new Review({
      booking: bookingId,
      reviewer: driver.id,
      recipient: driver.id,
      recipientRole: 'driver',
      rating: 5,
    });

    await assert.rejects(
      review.validate(),
      /Users cannot review themselves/,
    );
  });

  // =====================================
  // Reputation and review history
  // =====================================

  it('returns null average for users without reviews', async () => {
    const response = await reputation(
      passenger.id,
      driver.id,
    );

    assertSuccessResponse(response);

    assert.deepEqual(response.body.data.overall, {
      averageRating: null,
      reviewCount: 0,
    });
  });

  it('calculates overall and role-specific averages', async () => {
    assertSuccessResponse(
      await submitReview(passenger.id, { rating: 5 }),
      201,
    );

    const secondBooking = await createBooking();

    assertSuccessResponse(
      await submitReview(passenger.id, {
        bookingId: secondBooking,
        rating: 3,
      }),
      201,
    );

    const outsiderVehicle =
      await createVehicleFixture(outsider.id);

    const thirdBooking = await createBooking(
      'completed',
      outsider.id,
      driver.id,
      outsiderVehicle.id,
    );

    assertSuccessResponse(
      await submitReview(outsider.id, {
        bookingId: thirdBooking,
        rating: 5,
      }),
      201,
    );

    const response = await reputation(
      passenger.id,
      driver.id,
    );

    assertSuccessResponse(response);

    const data = response.body.data;

    assert.deepEqual(data.overall, {
      averageRating: 4.33,
      reviewCount: 3,
    });

    assert.deepEqual(data.asDriver, {
      averageRating: 4,
      reviewCount: 2,
    });

    assert.deepEqual(data.asPassenger, {
      averageRating: 5,
      reviewCount: 1,
    });
  });

  it('returns paginated received reviews', async () => {
    assertSuccessResponse(
      await submitReview(passenger.id),
      201,
    );

    const secondBooking = await createBooking();

    assertSuccessResponse(
      await submitReview(passenger.id, {
        bookingId: secondBooking,
        rating: 4,
      }),
      201,
    );

    const first = await reviewHistory(
      outsider.id,
      driver.id,
      { page: 1, limit: 1 },
    );

    const second = await reviewHistory(
      outsider.id,
      driver.id,
      { page: 2, limit: 1 },
    );

    assertSuccessResponse(first);
    assertSuccessResponse(second);

    assert.equal(first.body.data.reviews.length, 1);
    assert.equal(first.body.data.pagination.total, 2);
    assert.equal(first.body.data.pagination.hasMore, true);
    assert.equal(second.body.data.pagination.hasMore, false);

    assert.notEqual(
      first.body.data.reviews[0].id,
      second.body.data.reviews[0].id,
    );
  });

  it('filters received reviews by recipient role', async () => {
    assertSuccessResponse(
      await submitReview(passenger.id),
      201,
    );

    const response = await reviewHistory(
      outsider.id,
      driver.id,
      { role: 'passenger' },
    );

    assertSuccessResponse(response);
    assert.equal(response.body.data.reviews.length, 0);
    assert.equal(response.body.data.pagination.total, 0);
  });

  it('does not expose private fields in review history', async () => {
    assertSuccessResponse(
      await submitReview(passenger.id),
      201,
    );

    const response = await reviewHistory(
      outsider.id,
      driver.id,
    );

    assertSuccessResponse(response);

    const review = response.body.data.reviews[0];

    for (const field of [
      'reviewer',
      'reviewerId',
      'booking',
      'bookingId',
      'email',
      'phone',
    ]) {
      assert.equal(Object.hasOwn(review, field), false);
    }

    assertNoSensitiveFields(response.body);
  });

  it('rejects invalid review pagination', async () => {
    assertErrorResponse(
      await reviewHistory(
        passenger.id,
        driver.id,
        { page: 0, limit: 100 },
      ),
      400,
    );
  });

  it('rejects reputation access for inactive target accounts', async () => {
    await User.updateOne(
      { _id: driver.id },
      { $set: { isActive: false } },
    );

    assertErrorResponse(
      await reputation(passenger.id, driver.id),
      404,
    );
  });

  it('requires authentication for review history', async () => {
    const response = await request(app)
      .get(`/api/reviews/user/${driver.id}`);

    assertErrorResponse(response, 401);
  });

  // =====================================
  // Report authentication and eligibility
  // =====================================

  it('rejects unauthenticated report submission', async () => {
    const response = await request(app)
      .post('/api/reports')
      .send(reportPayload());

    assertErrorResponse(response, 401);
  });

  it('returns report eligibility to participants', async () => {
    const response =
      await reportEligibility(passenger.id);

    assertSuccessResponse(response);
    assert.equal(response.body.data.canReport, true);
    assert.equal(response.body.data.hasReported, false);
    assert.equal(
      response.body.data.reportedUser.id,
      driver.id,
    );
  });

  it('rejects outsider report eligibility access', async () => {
    assertErrorResponse(
      await reportEligibility(outsider.id),
      404,
    );
  });

  it('rejects outsider report submission', async () => {
    assertErrorResponse(
      await submitReport(outsider.id),
      404,
    );

    assert.equal(await Report.countDocuments(), 0);
  });

  it('rejects reports from inactive reporters', async () => {
    await User.updateOne(
      { _id: passenger.id },
      { $set: { isActive: false } },
    );

    assertErrorResponse(
      await submitReport(passenger.id),
      403,
    );
  });

  // =====================================
  // Report creation and persistence
  // =====================================

  it('creates a passenger report with pending status', async () => {
    const response =
      await submitReport(passenger.id);

    assertSuccessResponse(response, 201);

    const report = response.body.data.report;

    assert.equal(report.reportedUserId, driver.id);
    assert.equal(report.status, 'pending');
    assert.equal(report.bookingId, bookingId);

    const saved = await Report.findById(report.id);

    assert.ok(saved);
    assert.equal(String(saved.reporter), passenger.id);
    assert.equal(String(saved.reportedUser), driver.id);

    assertNoSensitiveFields(response.body);
  });

  it('allows the driver to report the passenger', async () => {
    const response = await submitReport(driver.id, {
      category: 'harassment',
    });

    assertSuccessResponse(response, 201);

    assert.equal(
      response.body.data.report.reportedUserId,
      passenger.id,
    );
  });

  for (const status of [
    'confirmed',
    'in_progress',
    'cancelled',
  ]) {
    it(`allows reporting ${status} bookings`, async () => {
      const id = await createBooking(status);

      const response = await submitReport(
        passenger.id,
        { bookingId: id },
      );

      assertSuccessResponse(response, 201);
    });
  }

  it('allows reporting an inactive target account', async () => {
    await User.updateOne(
      { _id: driver.id },
      { $set: { isActive: false } },
    );

    assertSuccessResponse(
      await submitReport(passenger.id),
      201,
    );
  });

  it('does not automatically suspend a reported account', async () => {
    assertSuccessResponse(
      await submitReport(passenger.id),
      201,
    );

    const user = await User.findById(driver.id);

    assert.equal(user.isActive, true);
  });

  it('allows both participants to submit separate reports', async () => {
    assertSuccessResponse(
      await submitReport(passenger.id),
      201,
    );

    assertSuccessResponse(
      await submitReport(driver.id),
      201,
    );

    assert.equal(await Report.countDocuments(), 2);
  });

  it('rejects duplicate reports', async () => {
    assertSuccessResponse(
      await submitReport(passenger.id),
      201,
    );

    assertErrorResponse(
      await submitReport(passenger.id),
      409,
    );

    assert.equal(await Report.countDocuments(), 1);
  });

  it('prevents concurrent duplicate reports', async () => {
    const responses = await Promise.all([
      submitReport(passenger.id),
      submitReport(passenger.id),
    ]);

    assert.deepEqual(
      responses.map((item) => item.status).sort(),
      [201, 409],
    );

    assert.equal(await Report.countDocuments(), 1);
  });

  it('returns existing report after submission', async () => {
    const created =
      await submitReport(passenger.id);

    assertSuccessResponse(created, 201);

    const response =
      await reportEligibility(passenger.id);

    assertSuccessResponse(response);

    assert.equal(response.body.data.canReport, false);
    assert.equal(response.body.data.hasReported, true);

    assert.equal(
      response.body.data.existingReport.id,
      created.body.data.report.id,
    );
  });

  // =====================================
  // Report validation
  // =====================================

  it('rejects invalid report categories', async () => {
    assertErrorResponse(
      await submitReport(passenger.id, {
        category: 'invalid_category',
      }),
      400,
    );
  });

  for (const description of [
    '',
    'short',
    '          ',
    'a'.repeat(1001),
  ]) {
    it(`rejects invalid report description length ${description.length}`, async () => {
      assertErrorResponse(
        await submitReport(passenger.id, {
          description,
        }),
        400,
      );
    });
  }

  it('rejects malformed report booking IDs', async () => {
    assertErrorResponse(
      await submitReport(passenger.id, {
        bookingId: 'invalid-id',
      }),
      400,
    );
  });

  for (const [field, value] of [
    ['reporter', outsiderIdPlaceholder()],
    ['reportedUser', outsiderIdPlaceholder()],
    ['status', 'resolved'],
    ['adminNotes', 'Injected admin notes'],
    ['reviewedBy', outsiderIdPlaceholder()],
    ['reviewedAt', new Date().toISOString()],
  ]) {
    it(`rejects report field injection: ${field}`, async () => {
      assertErrorResponse(
        await submitReport(passenger.id, {
          [field]: value,
        }),
        400,
      );

      assert.equal(await Report.countDocuments(), 0);
    });
  }

  function outsiderIdPlaceholder() {
    return '507f1f77bcf86cd799439011';
  }

  it('rejects self-reporting at model validation level', async () => {
    const report = new Report({
      booking: bookingId,
      reporter: driver.id,
      reportedUser: driver.id,
      category: 'other',
      description: 'Self-report validation fixture.',
    });

    await assert.rejects(
      report.validate(),
      /Users cannot report themselves/,
    );
  });

  // =====================================
  // Report ownership and confidentiality
  // =====================================

  it('returns only reports submitted by the caller', async () => {
    assertSuccessResponse(
      await submitReport(passenger.id),
      201,
    );

    assertSuccessResponse(
      await submitReport(driver.id),
      201,
    );

    const response = await myReports(passenger.id);

    assertSuccessResponse(response);

    assert.equal(response.body.data.reports.length, 1);

    assert.equal(
      response.body.data.reports[0].reportedUserId,
      driver.id,
    );
  });

  it('allows the reporter to retrieve their report', async () => {
    const created =
      await submitReport(passenger.id);

    assertSuccessResponse(created, 201);

    const response = await reportDetails(
      passenger.id,
      created.body.data.report.id,
    );

    assertSuccessResponse(response);

    assert.equal(
      response.body.data.report.id,
      created.body.data.report.id,
    );
  });

  it('prevents the reported user from accessing the report', async () => {
    const created =
      await submitReport(passenger.id);

    assertSuccessResponse(created, 201);

    assertErrorResponse(
      await reportDetails(
        driver.id,
        created.body.data.report.id,
      ),
      404,
    );
  });

  it('prevents outsiders from accessing reports', async () => {
    const created =
      await submitReport(passenger.id);

    assertSuccessResponse(created, 201);

    assertErrorResponse(
      await reportDetails(
        outsider.id,
        created.body.data.report.id,
      ),
      404,
    );
  });

  it('does not expose administrative report notes', async () => {
    const created =
      await submitReport(passenger.id);

    assertSuccessResponse(created, 201);

    const id = created.body.data.report.id;

    await Report.updateOne(
      { _id: id },
      {
        $set: {
          status: 'under_review',
          adminNotes: 'Confidential investigation notes',
          reviewedBy: outsider.id,
          reviewedAt: new Date(),
        },
      },
    );

    const responses = await Promise.all([
      reportDetails(passenger.id, id),
      myReports(passenger.id),
      reportEligibility(passenger.id),
    ]);

    for (const response of responses) {
      assertSuccessResponse(response);

      const json = JSON.stringify(response.body);

      assert.equal(json.includes('adminNotes'), false);
      assert.equal(json.includes('reviewedBy'), false);
      assert.equal(
        json.includes('Confidential investigation notes'),
        false,
      );

      assertNoSensitiveFields(response.body);
    }

    assert.equal(
      responses[0].body.data.report.status,
      'under_review',
    );
  });

  it('supports report history pagination', async () => {
    assertSuccessResponse(
      await submitReport(passenger.id),
      201,
    );

    const secondBooking = await createBooking();

    assertSuccessResponse(
      await submitReport(passenger.id, {
        bookingId: secondBooking,
      }),
      201,
    );

    const first = await myReports(passenger.id, {
      page: 1,
      limit: 1,
    });

    const second = await myReports(passenger.id, {
      page: 2,
      limit: 1,
    });

    assertSuccessResponse(first);
    assertSuccessResponse(second);

    assert.equal(first.body.data.pagination.total, 2);
    assert.equal(first.body.data.reports.length, 1);
    assert.equal(first.body.data.pagination.hasMore, true);
    assert.equal(second.body.data.pagination.hasMore, false);

    assert.notEqual(
      first.body.data.reports[0].id,
      second.body.data.reports[0].id,
    );
  });

  it('rejects invalid report pagination', async () => {
    assertErrorResponse(
      await myReports(passenger.id, {
        page: -1,
        limit: 100,
      }),
      400,
    );
  });

  it('requires authentication for report history', async () => {
    const response = await request(app)
      .get('/api/reports/my');

    assertErrorResponse(response, 401);
  });

  it('does not allow users to modify report status', async () => {
    const created =
      await submitReport(passenger.id);

    assertSuccessResponse(created, 201);

    const id = created.body.data.report.id;

    const response = await request(app)
      .patch(`/api/reports/my/${id}`)
      .set(authHeaders(passenger.id))
      .send({ status: 'resolved' });

    assertErrorResponse(response, 404);

    const saved = await Report.findById(id);

    assert.equal(saved.status, 'pending');
  });

  it('keeps safety reports separate from public reputation', async () => {
    assertSuccessResponse(
      await submitReport(passenger.id),
      201,
    );

    const response = await reviewHistory(
      outsider.id,
      driver.id,
    );

    assertSuccessResponse(response);

    assert.equal(response.body.data.reviews.length, 0);

    assert.deepEqual(
      response.body.data.reputation.overall,
      {
        averageRating: null,
        reviewCount: 0,
      },
    );

    assert.equal(
      JSON.stringify(response.body)
        .includes('Unsafe behaviour during the journey.'),
      false,
    );
  });
});
