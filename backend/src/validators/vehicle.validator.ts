import { z } from 'zod';

const vehicleFields = {
  vehicleType: z.enum([
    'motorcycle',
    'scooter',
  ]),

  brand: z
    .string()
    .trim()
    .min(2, 'Brand must contain at least 2 characters')
    .max(50, 'Brand cannot exceed 50 characters'),

  modelName: z
    .string()
    .trim()
    .min(1, 'Vehicle model is required')
    .max(50, 'Model cannot exceed 50 characters'),

  registrationNumber: z
    .string()
    .trim()
    .transform((value) =>
      value.replace(/[\s-]/g, '').toUpperCase(),
    )
    .pipe(
      z.string().regex(
        /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/,
        'Invalid vehicle registration number',
      ),
    ),

  color: z
    .string()
    .trim()
    .min(2, 'Color must contain at least 2 characters')
    .max(30, 'Color cannot exceed 30 characters'),

  passengerCapacity: z.literal(1),
};

// Create vehicle validation
export const createVehicleSchema = z.strictObject({
  ...vehicleFields,

  passengerCapacity:
    vehicleFields.passengerCapacity.default(1),
});

// Update vehicle validation
export const updateVehicleSchema = z
  .strictObject(vehicleFields)
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: 'Provide at least one field to update',
    },
  );

// Validate MongoDB vehicle ID
export const vehicleIdSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{24}$/,
    'Invalid vehicle ID',
  );

// TypeScript types
export type CreateVehicleInput = z.infer<
  typeof createVehicleSchema
>;

export type UpdateVehicleInput = z.infer<
  typeof updateVehicleSchema
>;