import assert from 'node:assert/strict';

import {
  describe,
  it,
  before,
  after,
  beforeEach,
  afterEach,
} from 'node:test';

import { createServer } from 'node:http';

import { io as createClient } from 'socket.io-client';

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
  createTestToken,
  authHeaders,
} from '../helpers/auth.js';

describe('Chat functional integration', () => {
  let app;
  let httpServer;
  let io;
  let baseUrl;
  let Booking;
  let Message;
  let User;

  let driver;
  let passenger;
  let outsider;
  let bookingId;

  const clients = new Set();

  before(async () => {
    configureTestEnvironment();

    await startTestDatabase();

    assertTestDatabase();

    ({ default: app } =
      await import('../../dist/app.js'));

    ({ default: Booking } =
      await import('../../dist/models/booking.model.js'));

    ({ default: Message } =
      await import('../../dist/models/message.model.js'));

    ({ default: User } =
      await import('../../dist/models/user.model.js'));

    const { initializeSocket } =
      await import('../../dist/config/socket.js');

    await Booking.init();
    await Booking.createIndexes();

    await Message.init();
    await Message.createIndexes();

    httpServer = createServer(app);

    io = initializeSocket(httpServer);

    await new Promise((resolve, reject) => {
      httpServer.once('error', reject);

      httpServer.listen(0, '127.0.0.1', resolve);
    });

    baseUrl =
      `http://127.0.0.1:${httpServer.address().port}`;
  });

  beforeEach(async () => {
    assertTestDatabase();

    await clearTestDatabase();

    driver = await createUserFixture({
      name: 'Chat Test Driver',
    });

    passenger = await createUserFixture({
      name: 'Chat Test Passenger',
    });

    outsider = await createUserFixture({
      name: 'Chat Test Outsider',
    });

    const vehicle = await createVehicleFixture(
      driver.id,
    );

    const ride = await createRideFixture(
      driver.id,
      vehicle.id,
      {
        status: 'booked',
        availableSeats: 0,
      },
    );

    const booking = await Booking.create({
      ride: ride.id,
      driver: driver.id,
      passenger: passenger.id,
      price: 40,
      status: 'confirmed',
    });

    bookingId = String(booking._id);
  });

  afterEach(() => {
    for (const socket of clients) {
      socket.disconnect();
    }

    clients.clear();
  });

  after(async () => {
    for (const socket of clients) {
      socket.disconnect();
    }

    clients.clear();

    try {
      if (io) {
        await io.close();
      }
    } finally {
      await stopTestDatabase();
    }
  });

  const connectWithToken = async (token) => {
    const socket = createClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      autoConnect: false,
      timeout: 5000,
      forceNew: true,
    });

    clients.add(socket);

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Socket connection timed out'));
      }, 8000);

      socket.once('connect', () => {
        clearTimeout(timer);
        resolve();
      });

      socket.once('connect_error', (error) => {
        clearTimeout(timer);
        reject(error);
      });

      socket.connect();
    });

    return socket;
  };

  const connectUser = (userId) =>
    connectWithToken(createTestToken(userId));

  const emitAck = (
    socket,
    event,
    payload,
  ) => new Promise((resolve, reject) => {
    socket.timeout(10000).emit(
      event,
      payload,
      (error, response) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(response);
      },
    );
  });

  const waitForMessage = (socket) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off('chat:message', handler);

        reject(
          new Error('Real-time delivery timed out'),
        );
      }, 10000);

      const handler = (message) => {
        clearTimeout(timer);
        resolve(message);
      };

      socket.once('chat:message', handler);
    });

  const send = (socket, content) =>
    emitAck(socket, 'chat:send', {
      bookingId,
      content,
    });

  const history = (userId, query = {}) =>
    request(app)
      .get(`/api/chat/${bookingId}/messages`)
      .query(query)
      .set(authHeaders(userId));

  // =====================================
  // Authentication
  // =====================================

  it('accepts a valid JWT', async () => {
    const socket = await connectUser(driver.id);

    assert.equal(socket.connected, true);
  });

  it('rejects an expired JWT', async () => {
    const token = createTestToken(
      driver.id,
      { expiresIn: -60 },
    );

    await assert.rejects(
      connectWithToken(token),
      /Authentication failed/,
    );
  });

  it('rejects an inactive account', async () => {
    await User.findByIdAndUpdate(
      driver.id,
      { isActive: false },
    );

    await assert.rejects(
      connectUser(driver.id),
      /Authentication failed/,
    );
  });

  // =====================================
  // Conversation authorization
  // =====================================

  it('allows the driver to access the conversation', async () => {
    const socket = await connectUser(driver.id);

    const result = await emitAck(
      socket,
      'chat:join',
      { bookingId },
    );

    assert.equal(result.success, true);
    assert.equal(result.data.bookingId, bookingId);
    assert.equal(result.data.canSend, true);
  });

  it('allows the passenger to access the conversation', async () => {
    const socket = await connectUser(passenger.id);

    const result = await emitAck(
      socket,
      'chat:join',
      { bookingId },
    );

    assert.equal(result.success, true);
  });

  it('rejects an outsider joining the conversation', async () => {
    const socket = await connectUser(outsider.id);

    const result = await emitAck(
      socket,
      'chat:join',
      { bookingId },
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 404);
  });

  it('rejects an outsider sending messages', async () => {
    const socket = await connectUser(outsider.id);

    const result = await send(
      socket,
      'Unauthorized message',
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 404);

    assert.equal(
      await Message.countDocuments(),
      0,
    );
  });

  it('rejects an outsider retrieving history', async () => {
    const response = await history(outsider.id);

    assert.equal(response.status, 404);
  });

  // =====================================
  // Real-time messaging and persistence
  // =====================================

  it('delivers a driver message to the passenger', async () => {
    const driverSocket = await connectUser(driver.id);

    const passengerSocket =
      await connectUser(passenger.id);

    const [result, received] = await Promise.all([
      send(driverSocket, 'I reached the pickup point'),
      waitForMessage(passengerSocket),
    ]);

    assert.equal(result.success, true);

    assert.equal(
      received.content,
      'I reached the pickup point',
    );

    assert.equal(received.senderId, driver.id);
    assert.equal(received.recipientId, passenger.id);
    assert.equal(received.id, result.data.id);
  });

  it('delivers a passenger message to the driver', async () => {
    const driverSocket = await connectUser(driver.id);

    const passengerSocket =
      await connectUser(passenger.id);

    const [result, received] = await Promise.all([
      send(passengerSocket, 'I will arrive shortly'),
      waitForMessage(driverSocket),
    ]);

    assert.equal(result.success, true);

    assert.equal(received.senderId, passenger.id);
    assert.equal(received.recipientId, driver.id);
  });

  it('persists the message in MongoDB', async () => {
    const socket = await connectUser(driver.id);

    const result = await send(
      socket,
      'Persistent test message',
    );

    assert.equal(result.success, true);

    const stored = await Message.findById(
      result.data.id,
    ).lean();

    assert.ok(stored);

    assert.equal(
      stored.content,
      'Persistent test message',
    );

    assert.equal(
      String(stored.booking),
      bookingId,
    );

    assert.equal(
      String(stored.sender),
      driver.id,
    );

    assert.equal(
      String(stored.recipient),
      passenger.id,
    );
  });

  it('retrieves messages through the history API', async () => {
    const socket = await connectUser(driver.id);

    const result = await send(
      socket,
      'History test message',
    );

    assert.equal(result.success, true);

    const response = await history(passenger.id);

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.messages.length,
      1,
    );

    assert.equal(
      response.body.data.messages[0].content,
      'History test message',
    );
  });

  it('preserves messages when the recipient is offline', async () => {
    const socket = await connectUser(driver.id);

    const result = await send(
      socket,
      'Offline delivery test',
    );

    assert.equal(result.success, true);

    socket.disconnect();

    await connectUser(passenger.id);

    const response = await history(passenger.id);

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.messages[0].content,
      'Offline delivery test',
    );
  });

  it('does not deliver private messages to outsiders', async () => {
    const driverSocket = await connectUser(driver.id);

    const passengerSocket =
      await connectUser(passenger.id);

    const outsiderSocket =
      await connectUser(outsider.id);

    let unauthorizedDelivery = false;

    outsiderSocket.on('chat:message', () => {
      unauthorizedDelivery = true;
    });

    const [result] = await Promise.all([
      send(driverSocket, 'Private message'),
      waitForMessage(passengerSocket),
    ]);

    assert.equal(result.success, true);

    await new Promise((resolve) =>
      setTimeout(resolve, 500),
    );

    assert.equal(unauthorizedDelivery, false);
  });

  // =====================================
  // Unread message handling
  // =====================================

  it('counts unread messages for the recipient only', async () => {
    const socket = await connectUser(driver.id);

    assert.equal(
      (await send(socket, 'Unread test')).success,
      true,
    );

    const recipientResponse = await request(app)
      .get(`/api/chat/${bookingId}/unread`)
      .set(authHeaders(passenger.id));

    const senderResponse = await request(app)
      .get(`/api/chat/${bookingId}/unread`)
      .set(authHeaders(driver.id));

    assert.equal(recipientResponse.status, 200);
    assert.equal(senderResponse.status, 200);

    assert.equal(
      recipientResponse.body.data.unreadCount,
      1,
    );

    assert.equal(
      senderResponse.body.data.unreadCount,
      0,
    );
  });

  it('marks received messages as read', async () => {
    const socket = await connectUser(driver.id);

    assert.equal(
      (await send(socket, 'Read test')).success,
      true,
    );

    const response = await request(app)
      .patch(`/api/chat/${bookingId}/read`)
      .set(authHeaders(passenger.id));

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.updatedCount,
      1,
    );

    const stored = await Message.findOne({
      booking: bookingId,
    }).lean();

    assert.ok(stored.readAt instanceof Date);

    const unread = await request(app)
      .get(`/api/chat/${bookingId}/unread`)
      .set(authHeaders(passenger.id));

    assert.equal(unread.body.data.unreadCount, 0);
  });

  it('prevents a sender marking outgoing messages as read', async () => {
    const socket = await connectUser(driver.id);

    assert.equal(
      (await send(socket, 'Outgoing test')).success,
      true,
    );

    const response = await request(app)
      .patch(`/api/chat/${bookingId}/read`)
      .set(authHeaders(driver.id));

    assert.equal(response.status, 200);
    assert.equal(response.body.data.updatedCount, 0);

    const stored = await Message.findOne({
      booking: bookingId,
    }).lean();

    assert.ok(!stored.readAt);
  });

  // =====================================
  // Input validation
  // =====================================

  it('rejects empty messages', async () => {
    const socket = await connectUser(driver.id);

    const result = await send(socket, '');

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 400);
    assert.equal(await Message.countDocuments(), 0);
  });

  it('rejects whitespace-only messages', async () => {
    const socket = await connectUser(driver.id);

    const result = await send(socket, '   ');

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 400);
  });

  it('rejects messages exceeding 1000 characters', async () => {
    const socket = await connectUser(driver.id);

    const result = await send(
      socket,
      'a'.repeat(1001),
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 400);
  });

  it('rejects malformed booking IDs', async () => {
    const socket = await connectUser(driver.id);

    const result = await emitAck(
      socket,
      'chat:send',
      {
        bookingId: 'invalid-id',
        content: 'Hello',
      },
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 400);
  });

  it('rejects sender impersonation fields', async () => {
    const socket = await connectUser(driver.id);

    const result = await emitAck(
      socket,
      'chat:send',
      {
        bookingId,
        content: 'Impersonation attempt',
        senderId: passenger.id,
      },
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 400);
    assert.equal(await Message.countDocuments(), 0);
  });

  it('rejects invalid history pagination', async () => {
    const response = await history(
      driver.id,
      { page: 0, limit: 500 },
    );

    assert.equal(response.status, 400);
  });

  // =====================================
  // Booking lifecycle
  // =====================================

  it('allows messaging during an in-progress booking', async () => {
    await Booking.findByIdAndUpdate(
      bookingId,
      {
        status: 'in_progress',
        startedAt: new Date(),
      },
    );

    const socket = await connectUser(driver.id);

    const result = await send(
      socket,
      'Journey started',
    );

    assert.equal(result.success, true);
  });

  it('rejects new messages after booking cancellation', async () => {
    await Booking.findByIdAndUpdate(
      bookingId,
      {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledBy: passenger.id,
        cancellationReason: 'Test cancellation',
      },
    );

    const socket = await connectUser(driver.id);

    const result = await send(
      socket,
      'Cancelled booking message',
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 409);
    assert.equal(await Message.countDocuments(), 0);
  });

  it('rejects new messages after journey completion', async () => {
    await Booking.findByIdAndUpdate(
      bookingId,
      {
        status: 'completed',
        startedAt: new Date(Date.now() - 60000),
        completedAt: new Date(),
      },
    );

    const socket = await connectUser(driver.id);

    const result = await send(
      socket,
      'Completed booking message',
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 409);
  });

  it('preserves read-only history after cancellation', async () => {
    const socket = await connectUser(driver.id);

    assert.equal(
      (await send(socket, 'Previous conversation')).success,
      true,
    );

    await Booking.findByIdAndUpdate(
      bookingId,
      {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledBy: passenger.id,
        cancellationReason: 'Test cancellation',
      },
    );

    const response = await history(passenger.id);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.canSend, false);

    assert.equal(
      response.body.data.messages.length,
      1,
    );
  });

  // =====================================
  // Account security
  // =====================================

  it('rejects messaging after sender deactivation', async () => {
    const socket = await connectUser(driver.id);

    await User.findByIdAndUpdate(
      driver.id,
      { isActive: false },
    );

    const result = await send(
      socket,
      'Inactive sender message',
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 403);
    assert.equal(await Message.countDocuments(), 0);
  });

  it('rejects messaging to an inactive recipient', async () => {
    const socket = await connectUser(driver.id);

    await User.findByIdAndUpdate(
      passenger.id,
      { isActive: false },
    );

    const result = await send(
      socket,
      'Inactive recipient message',
    );

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 409);
    assert.equal(await Message.countDocuments(), 0);
  });

  // =====================================
  it('handles concurrent cancellation and message creation', async () => {
    const socket = await connectUser(driver.id);

    const [result] = await Promise.all([
      send(socket, 'Concurrent message'),

      Booking.findOneAndUpdate(
        {
          _id: bookingId,
          status: 'confirmed',
        },
        {
          $set: {
            status: 'cancelled',
            cancelledAt: new Date(),
            cancelledBy: passenger.id,
            cancellationReason: 'Concurrent cancellation test',
          },
        },
        {
          returnDocument: 'after',
        },
      ),
    ]);

    const booking = await Booking.findById(
      bookingId,
    ).lean();

    assert.equal(booking.status, 'cancelled');

    const count = await Message.countDocuments({
      booking: bookingId,
    });

    if (result.success) {
      assert.equal(count, 1);
    } else {
      assert.equal(result.statusCode, 409);
      assert.equal(count, 0);
    }

    const subsequent = await send(
      socket,
      'Message after cancellation',
    );

    assert.equal(subsequent.success, false);
    assert.equal(subsequent.statusCode, 409);

    assert.equal(
      await Message.countDocuments({
        booking: bookingId,
      }),
      count,
    );
  });

  it('disconnects a socket when its JWT expires', async () => {
    const token = createTestToken(
      driver.id,
      { expiresIn: 5 },
    );

    const socket = await connectWithToken(token);

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error('Expired socket was not disconnected'),
        );
      }, 8000);

      socket.once('disconnect', () => {
        clearTimeout(timer);
        resolve();
      });
    });

    assert.equal(socket.connected, false);
  });

  // =====================================
  // Rate limiting
  // =====================================

  it('rate limits excessive message attempts', async () => {
    const socket = await connectUser(driver.id);

    for (let i = 0; i < 30; i++) {
      const result = await send(socket, '');

      assert.equal(result.statusCode, 400);
    }

    const blocked = await send(
      socket,
      'Rate limited message',
    );

    assert.equal(blocked.success, false);
    assert.equal(blocked.statusCode, 429);
    assert.equal(await Message.countDocuments(), 0);
  });
});
