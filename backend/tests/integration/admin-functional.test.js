import assert from 'node:assert/strict';

import {
  describe,
  it,
  before,
  beforeEach,
  after,
} from 'node:test';

import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import request from 'supertest';

import {
  startTestDatabase,
  clearTestDatabase,
  stopTestDatabase,
  assertTestDatabase,
} from '../setup/database.js';

let app;
let User;
let Ride;
let Booking;
let Review;
let Report;
let AdminAudit;

let admin;
let driver;
let passenger;
let outsider;
let inactive;

let completedRide;
let activeRide;
let completedBooking;
let activeBooking;
let review;
let report;

const tokenFor = (user) =>
  jwt.sign(
    {
      userId: user._id.toString(),
    },
    process.env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '1h',
    },
  );

const adminRequest = (method, path) =>
  request(app)[method](path)
    .set(
      'Authorization',
      `Bearer ${tokenFor(admin)}`,
    );

const userRequest = (user, method, path) =>
  request(app)[method](path)
    .set(
      'Authorization',
      `Bearer ${tokenFor(user)}`,
    );

const createUser = async (
  name,
  email,
  role = 'user',
  isActive = true,
) => {
  return User.create({
    name,
    email,
    password: 'test-only-password-placeholder',
    role,
    isActive,
  });
};

describe('Admin functional integration', () => {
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

    ({ default: Review } =
      await import('../../dist/models/review.model.js'));

    ({ default: Report } =
      await import('../../dist/models/report.model.js'));

    ({ default: AdminAudit } =
      await import('../../dist/models/admin-audit.model.js'));

    await Promise.all([
      User.init(),
      Ride.init(),
      Booking.init(),
      Review.init(),
      Report.init(),
      AdminAudit.init(),
    ]);
  });

  beforeEach(async () => {
    assertTestDatabase();

    await clearTestDatabase();

    [
      admin,
      driver,
      passenger,
      outsider,
      inactive,
    ] = await Promise.all([
      createUser(
        'Test Administrator',
        'admin@example.test',
        'admin',
      ),

      createUser(
        'Test Driver',
        'driver@example.test',
      ),

      createUser(
        'Test Passenger',
        'passenger@example.test',
      ),

      createUser(
        'Test Outsider',
        'outsider@example.test',
      ),

      createUser(
        'Inactive User',
        'inactive@example.test',
        'user',
        false,
      ),
    ]);

    completedRide = await Ride.create({
      driver: driver._id,
      vehicle: new mongoose.Types.ObjectId(),

      origin: {
        address: 'Karimnagar',
      },

      destination: {
        address: 'Hyderabad',
      },

      departureTime: new Date(
        Date.now() - 3600000,
      ),

      price: 100,
      totalSeats: 1,
      availableSeats: 0,
      status: 'completed',
    });

    activeRide = await Ride.create({
      driver: driver._id,
      vehicle: new mongoose.Types.ObjectId(),

      origin: {
        address: 'Hyderabad',
      },

      destination: {
        address: 'Karimnagar',
      },

      departureTime: new Date(
        Date.now() + 86400000,
      ),

      price: 150,
      totalSeats: 1,
      availableSeats: 0,
      status: 'booked',
    });

    completedBooking = await Booking.create({
      ride: completedRide._id,
      driver: driver._id,
      passenger: passenger._id,
      price: 100,
      status: 'completed',
      startedAt: new Date(Date.now() - 7200000),
      completedAt: new Date(Date.now() - 3600000),
    });

    activeBooking = await Booking.create({
      ride: activeRide._id,
      driver: driver._id,
      passenger: passenger._id,
      price: 150,
      status: 'confirmed',
    });

    review = await Review.create({
      booking: completedBooking._id,
      reviewer: passenger._id,
      recipient: driver._id,
      recipientRole: 'driver',
      rating: 5,
      comment: 'Excellent journey.',
    });

    report = await Report.create({
      booking: completedBooking._id,
      reporter: passenger._id,
      reportedUser: driver._id,
      category: 'other',
      description: 'Test safety report description.',
      status: 'pending',
    });
  });

  after(async () => {
    await stopTestDatabase();
  });

  // ========================================
  // Authentication and authorization
  // ========================================

  it('rejects unauthenticated admin requests', async () => {
    const response = await request(app)
      .get('/api/admin/dashboard');

    assert.equal(response.status, 401);
  });

  it('rejects invalid authentication tokens', async () => {
    const response = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', 'Bearer invalid-token');

    assert.equal(response.status, 401);
  });

  it('rejects an ordinary user accessing admin endpoints', async () => {
    const paths = [
      '/api/admin/dashboard',
      '/api/admin/users',
      `/api/admin/users/${driver._id}`,
      '/api/admin/rides',
      '/api/admin/bookings',
      '/api/admin/reports',
      `/api/admin/reports/${report._id}`,
      '/api/admin/reviews',
      '/api/admin/audit-logs',
    ];

    for (const path of paths) {
      const response = await userRequest(
        outsider,
        'get',
        path,
      );

      assert.equal(response.status, 403);
    }
  });

  it('rejects inactive accounts', async () => {
    const response = await userRequest(
      inactive,
      'get',
      '/api/admin/dashboard',
    );

    assert.equal(response.status, 403);
  });

  it('rejects an inactive administrator', async () => {
    await User.updateOne(
      { _id: admin._id },
      { $set: { isActive: false } },
    );

    const response = await adminRequest(
      'get',
      '/api/admin/dashboard',
    );

    assert.equal(response.status, 403);
  });

  it('rejects ordinary users attempting mutations', async () => {
    const operations = [
      [
        `/api/admin/users/${driver._id}/status`,
        {
          isActive: false,
          reason: 'Unauthorized test',
        },
      ],

      [
        `/api/admin/reports/${report._id}/status`,
        {
          status: 'under_review',
          reason: 'Unauthorized test',
        },
      ],

      [
        `/api/admin/reviews/${review._id}/visibility`,
        {
          isHidden: true,
          reason: 'Unauthorized test',
        },
      ],
    ];

    for (const [path, body] of operations) {
      const response = await userRequest(
        outsider,
        'patch',
        path,
      ).send(body);

      assert.equal(response.status, 403);
    }

    assert.equal(
      await AdminAudit.countDocuments(),
      0,
    );
  });

  // ========================================
  // Dashboard
  // ========================================

  it('returns correct dashboard statistics', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/dashboard',
    );

    assert.equal(response.status, 200);

    const data = response.body.data;

    assert.equal(data.users.total, 5);
    assert.equal(data.users.active, 4);
    assert.equal(data.users.inactive, 1);
    assert.equal(data.users.administrators, 1);

    assert.equal(data.rides.total, 2);
    assert.equal(data.rides.booked, 1);
    assert.equal(data.rides.completed, 1);

    assert.equal(data.bookings.total, 2);
    assert.equal(data.bookings.confirmed, 1);
    assert.equal(data.bookings.completed, 1);

    assert.equal(data.reviews.total, 1);
    assert.equal(data.reports.total, 1);
    assert.equal(data.reports.pending, 1);
  });

  // ========================================
  // User administration
  // ========================================

  it('lists users without exposing passwords', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/users',
    );

    assert.equal(response.status, 200);

    const items = response.body.data.items;

    assert.equal(items.length, 5);

    for (const user of items) {
      assert.equal('password' in user, false);
    }
  });

  it('supports user search', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/users?search=driver',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      1,
    );

    assert.equal(
      response.body.data.items[0]._id,
      driver._id.toString(),
    );
  });

  it('treats search characters literally', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/users?search=.*',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      0,
    );
  });

  it('filters inactive users', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/users?status=inactive',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      1,
    );

    assert.equal(
      response.body.data.items[0]._id,
      inactive._id.toString(),
    );
  });

  it('supports user pagination', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/users?page=1&limit=2',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      2,
    );

    assert.equal(
      response.body.data.pagination.total,
      5,
    );

    assert.equal(
      response.body.data.pagination.hasMore,
      true,
    );
  });

  it('rejects invalid pagination', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/users?page=0&limit=100',
    );

    assert.equal(response.status, 400);
  });

  it('rejects unexpected query parameters', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/users?unexpected=true',
    );

    assert.equal(response.status, 400);
  });

  it('returns individual user details', async () => {
    const response = await adminRequest(
      'get',
      `/api/admin/users/${driver._id}`,
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data._id,
      driver._id.toString(),
    );

    assert.equal(
      'password' in response.body.data,
      false,
    );
  });

  it('rejects invalid user IDs', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/users/invalid',
    );

    assert.equal(response.status, 400);
  });

  it('returns 404 for nonexistent users', async () => {
    const id = new mongoose.Types.ObjectId();

    const response = await adminRequest(
      'get',
      `/api/admin/users/${id}`,
    );

    assert.equal(response.status, 404);
  });

  it('suspends an ordinary user without active journeys', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/users/${outsider._id}/status`,
    ).send({
      isActive: false,
      reason: 'Test account suspension',
    });

    assert.equal(response.status, 200);

    const updated = await User.findById(
      outsider._id,
    );

    assert.equal(updated.isActive, false);

    const audit = await AdminAudit.findOne({
      targetId: outsider._id,
    });

    assert.ok(audit);

    assert.equal(
      audit.action,
      'user.status_changed',
    );

    assert.equal(audit.previousValue, 'active');
    assert.equal(audit.newValue, 'inactive');

    assert.equal(
      audit.actor.toString(),
      admin._id.toString(),
    );
  });

  it('blocks authenticated requests after suspension', async () => {
    await adminRequest(
      'patch',
      `/api/admin/users/${outsider._id}/status`,
    ).send({
      isActive: false,
      reason: 'Test account suspension',
    }).expect(200);

    const response = await userRequest(
      outsider,
      'get',
      `/api/reviews/user/${driver._id}/reputation`,
    );

    assert.equal(response.status, 403);
  });

  it('reactivates an inactive user', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/users/${inactive._id}/status`,
    ).send({
      isActive: true,
      reason: 'Test account reactivation',
    });

    assert.equal(response.status, 200);

    const updated = await User.findById(
      inactive._id,
    );

    assert.equal(updated.isActive, true);
  });

  it('prevents administrators suspending themselves', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/users/${admin._id}/status`,
    ).send({
      isActive: false,
      reason: 'Test self suspension',
    });

    assert.equal(response.status, 403);
  });

  it('prevents suspension of another administrator', async () => {
    const otherAdmin = await createUser(
      'Second Administrator',
      'admin2@example.test',
      'admin',
    );

    const response = await adminRequest(
      'patch',
      `/api/admin/users/${otherAdmin._id}/status`,
    ).send({
      isActive: false,
      reason: 'Test admin suspension',
    });

    assert.equal(response.status, 403);
  });

  it('prevents suspension of a driver with an active journey', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/users/${driver._id}/status`,
    ).send({
      isActive: false,
      reason: 'Test driver suspension',
    });

    assert.equal(response.status, 409);

    assert.equal(
      await AdminAudit.countDocuments(),
      0,
    );
  });

  it('prevents suspension of a passenger with an active booking', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/users/${passenger._id}/status`,
    ).send({
      isActive: false,
      reason: 'Test passenger suspension',
    });

    assert.equal(response.status, 409);
  });

  it('rejects unchanged account status', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/users/${outsider._id}/status`,
    ).send({
      isActive: true,
      reason: 'Unchanged status',
    });

    assert.equal(response.status, 409);
  });

  it('rejects role injection during account moderation', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/users/${outsider._id}/status`,
    ).send({
      isActive: false,
      reason: 'Injected role',
      role: 'admin',
    });

    assert.equal(response.status, 400);
  });

  it('requires a moderation reason', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/users/${outsider._id}/status`,
    ).send({
      isActive: false,
      reason: ' ',
    });

    assert.equal(response.status, 400);
  });

  // ========================================
  // Ride and booking management
  // ========================================

  it('lists platform rides', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/rides',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      2,
    );
  });

  it('filters rides by status', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/rides?status=completed',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      1,
    );

    assert.equal(
      response.body.data.items[0].status,
      'completed',
    );
  });

  it('lists platform bookings', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/bookings',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      2,
    );
  });

  it('filters bookings by status', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/bookings?status=confirmed',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      1,
    );
  });

  // ========================================
  // Safety report moderation
  // ========================================

  it('returns the pending report queue', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/reports?status=pending',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      1,
    );
  });

  it('returns report details', async () => {
    const response = await adminRequest(
      'get',
      `/api/admin/reports/${report._id}`,
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.description,
      report.description,
    );
  });

  it('moves pending reports to under review', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/reports/${report._id}/status`,
    ).send({
      status: 'under_review',
      reason: 'Investigation started',
    });

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.status,
      'under_review',
    );

    assert.equal(
      await AdminAudit.countDocuments({
        action: 'report.status_changed',
      }),
      1,
    );
  });

  it('resolves a report under review', async () => {
    const path =
      `/api/admin/reports/${report._id}/status`;

    await adminRequest('patch', path)
      .send({
        status: 'under_review',
        reason: 'Investigation started',
      })
      .expect(200);

    const response = await adminRequest(
      'patch',
      path,
    ).send({
      status: 'resolved',
      reason: 'Investigation completed',
    });

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.status,
      'resolved',
    );

    assert.equal(
      await AdminAudit.countDocuments(),
      2,
    );
  });

  it('dismisses a report under review', async () => {
    await Report.updateOne(
      { _id: report._id },
      { $set: { status: 'under_review' } },
    );

    const response = await adminRequest(
      'patch',
      `/api/admin/reports/${report._id}/status`,
    ).send({
      status: 'dismissed',
      reason: 'Insufficient evidence',
    });

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.status,
      'dismissed',
    );
  });

  it('rejects skipping the report review stage', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/reports/${report._id}/status`,
    ).send({
      status: 'resolved',
      reason: 'Invalid transition',
    });

    assert.equal(response.status, 409);

    assert.equal(
      await AdminAudit.countDocuments(),
      0,
    );
  });

  it('prevents reopening terminal reports', async () => {
    await Report.updateOne(
      { _id: report._id },
      { $set: { status: 'resolved' } },
    );

    const response = await adminRequest(
      'patch',
      `/api/admin/reports/${report._id}/status`,
    ).send({
      status: 'under_review',
      reason: 'Invalid reopening',
    });

    assert.equal(response.status, 409);
  });

  // ========================================
  // Review moderation
  // ========================================

  it('lists submitted reviews', async () => {
    const response = await adminRequest(
      'get',
      '/api/admin/reviews',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      1,
    );
  });

  it('hides a review without deleting it', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/reviews/${review._id}/visibility`,
    ).send({
      isHidden: true,
      reason: 'Test review moderation',
    });

    assert.equal(response.status, 200);

    const updated = await Review.findById(
      review._id,
    );

    assert.ok(updated);

    assert.equal(updated.isHidden, true);

    assert.equal(
      await AdminAudit.countDocuments({
        action: 'review.visibility_changed',
      }),
      1,
    );
  });

  it('excludes hidden reviews from reputation', async () => {
    await adminRequest(
      'patch',
      `/api/admin/reviews/${review._id}/visibility`,
    ).send({
      isHidden: true,
      reason: 'Test review moderation',
    }).expect(200);

    const response = await userRequest(
      outsider,
      'get',
      `/api/reviews/user/${driver._id}/reputation`,
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.overall.reviewCount,
      0,
    );

    assert.equal(
      response.body.data.overall.averageRating,
      null,
    );
  });

  it('excludes hidden reviews from received review history', async () => {
    await Review.updateOne(
      { _id: review._id },
      { $set: { isHidden: true } },
    );

    const response = await userRequest(
      outsider,
      'get',
      `/api/reviews/user/${driver._id}`,
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.reviews.length,
      0,
    );
  });

  it('preserves review eligibility after hiding a review', async () => {
    await Review.updateOne(
      { _id: review._id },
      { $set: { isHidden: true } },
    );

    const response = await userRequest(
      passenger,
      'get',
      `/api/reviews/booking/${completedBooking._id}/eligibility`,
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.canReview,
      false,
    );

    assert.equal(
      response.body.data.hasReviewed,
      true,
    );
  });

  it('restores a hidden review and its rating', async () => {
    await Review.updateOne(
      { _id: review._id },
      { $set: { isHidden: true } },
    );

    await adminRequest(
      'patch',
      `/api/admin/reviews/${review._id}/visibility`,
    ).send({
      isHidden: false,
      reason: 'Review restored after investigation',
    }).expect(200);

    const response = await userRequest(
      outsider,
      'get',
      `/api/reviews/user/${driver._id}/reputation`,
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.overall.reviewCount,
      1,
    );

    assert.equal(
      response.body.data.overall.averageRating,
      5,
    );
  });

  it('rejects invalid visibility values', async () => {
    const response = await adminRequest(
      'patch',
      `/api/admin/reviews/${review._id}/visibility`,
    ).send({
      isHidden: 'true',
      reason: 'Invalid visibility',
    });

    assert.equal(response.status, 400);
  });

  // ========================================
  // Audit history and concurrency
  // ========================================

  it('returns administrative audit records', async () => {
    await adminRequest(
      'patch',
      `/api/admin/users/${outsider._id}/status`,
    ).send({
      isActive: false,
      reason: 'Audit history test',
    }).expect(200);

    const response = await adminRequest(
      'get',
      '/api/admin/audit-logs?action=user.status_changed',
    );

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.items.length,
      1,
    );

    assert.equal(
      response.body.data.items[0].reason,
      'Audit history test',
    );
  });

  it('does not create audit records for failed actions', async () => {
    await adminRequest(
      'patch',
      `/api/admin/users/${admin._id}/status`,
    ).send({
      isActive: false,
      reason: 'Rejected operation',
    }).expect(403);

    assert.equal(
      await AdminAudit.countDocuments(),
      0,
    );
  });

  it('allows only one concurrent suspension', async () => {
    const path =
      `/api/admin/users/${outsider._id}/status`;

    const body = {
      isActive: false,
      reason: 'Concurrent suspension test',
    };

    const responses = await Promise.all([
      adminRequest('patch', path).send(body),
      adminRequest('patch', path).send(body),
    ]);

    const statuses = responses
      .map((response) => response.status)
      .sort((a, b) => a - b);

    assert.deepEqual(statuses, [200, 409]);

    assert.equal(
      await AdminAudit.countDocuments({
        targetId: outsider._id,
      }),
      1,
    );
  });

  it('allows only one concurrent report transition', async () => {
    const path =
      `/api/admin/reports/${report._id}/status`;

    const body = {
      status: 'under_review',
      reason: 'Concurrent report test',
    };

    const responses = await Promise.all([
      adminRequest('patch', path).send(body),
      adminRequest('patch', path).send(body),
    ]);

    const statuses = responses
      .map((response) => response.status)
      .sort((a, b) => a - b);

    assert.deepEqual(statuses, [200, 409]);

    assert.equal(
      await AdminAudit.countDocuments({
        targetId: report._id,
      }),
      1,
    );
  });
});
