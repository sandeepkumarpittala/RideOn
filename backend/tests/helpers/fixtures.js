
import { randomUUID } from 'node:crypto';

import bcrypt from 'bcrypt';

import {
    assertTestDatabase,
} from '../setup/database.js';

export const TEST_PASSWORD = 'RideOnTest@2026';

let vehicleSequence = 0;

// ========================================
// Generate registration request data
// ========================================

export const buildUserPayload = (
    overrides = {},
) => {
    return {
        name: 'Ride On Test User',

        email: `test-${randomUUID()}@example.com`,

        password: TEST_PASSWORD,

        phone: '9876543210',

        ...overrides,
    };
};

// ========================================
// Generate vehicle request data
// ========================================

export const buildVehiclePayload = (
    overrides = {},
) => {
    vehicleSequence++;

    const registrationNumber =
        `TS00ZZ${String(vehicleSequence).padStart(4, '0')}`;

    return {
        vehicleType: 'motorcycle',

        brand: 'Honda',

        modelName: 'Shine',

        color: 'Black',

        registrationNumber,

        passengerCapacity: 1,

        ...overrides,
    };
};

// ========================================
// Generate future departure time
// ========================================

export const futureDeparture = (
    minutes = 120,
) => {
    return new Date(
        Date.now() + minutes * 60 * 1000,
    ).toISOString();
};

// ========================================
// Generate ride request data
// ========================================

export const buildRidePayload = (
    vehicleId,
    overrides = {},
) => {
    return {
        vehicle: String(vehicleId),

        origin: {
            address: 'Kukatpally, Hyderabad',
        },

        destination: {
            address: 'HITEC City, Hyderabad',
        },

        departureTime: futureDeparture(),

        price: 40,

        description: 'Automated ride test fixture',

        ...overrides,
    };
};

// ========================================
// Create temporary database user
// ========================================

export const createUserFixture = async (
    overrides = {},
) => {
    assertTestDatabase();

    const { default: User } =
        await import('../../dist/models/user.model.js');

    const payload = buildUserPayload(overrides);

    const plainPassword = payload.password;

    const passwordHash = await bcrypt.hash(
        plainPassword,
        12,
    );

    const user = await User.create({
        ...payload,

        password: passwordHash,

        role: overrides.role ?? 'user',

        isActive: overrides.isActive ?? true,
    });

    return {
        user,

        id: String(user._id),

        email: user.email,

        password: plainPassword,
    };
};

// ========================================
// Create temporary database vehicle
// ========================================

export const createVehicleFixture = async (
    ownerId,
    overrides = {},
) => {
    assertTestDatabase();

    const { default: Vehicle } =
        await import('../../dist/models/vehicle.model.js');

    const vehicle = await Vehicle.create({
        ...buildVehiclePayload(overrides),

        owner: ownerId,

        isActive: overrides.isActive ?? true,
    });

    return {
        vehicle,

        id: String(vehicle._id),
    };
};

// ========================================
// Create temporary database ride
// ========================================

export const createRideFixture = async (
    driverId,
    vehicleId,
    overrides = {},
) => {
    assertTestDatabase();

    const { default: Ride } =
        await import('../../dist/models/ride.model.js');

    const payload = buildRidePayload(
        vehicleId,
        overrides,
    );

    const status = overrides.status ?? 'published';

    const availableSeats =
        overrides.availableSeats ??
        (status === 'published' ? 1 : 0);

    const lifecycleFields = {};

    if (status === 'cancelled') {
        lifecycleFields.cancelledAt = new Date();

        lifecycleFields.cancellationReason =
            'Automated cancellation fixture';
    }

    if (status === 'expired') {
        lifecycleFields.expiredAt = new Date();
    }

    const ride = await Ride.create({
        ...payload,

        ...lifecycleFields,

        ...overrides,

        driver: driverId,

        vehicle: vehicleId,

        totalSeats: 1,

        availableSeats,

        status,
    });

    return {
        ride,

        id: String(ride._id),
    };
};
