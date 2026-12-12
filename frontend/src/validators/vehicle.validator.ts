import { z } from 'zod';

export const vehicleSchema = z.strictObject({
  vehicleType: z.enum(
    ['motorcycle', 'scooter'],
    {
      error: 'Please select a valid vehicle type',
    },
  ),

  brand: z
    .string()
    .trim()
    .min(
      2,
      'Brand must contain at least 2 characters',
    )
    .max(
      50,
      'Brand cannot exceed 50 characters',
    ),

  modelName: z
    .string()
    .trim()
    .min(
      1,
      'Vehicle model is required',
    )
    .max(
      50,
      'Model cannot exceed 50 characters',
    ),

  registrationNumber: z
    .string()
    .trim()
    .transform((value) =>
      value
        .replace(/[\s-]/g, '')
        .toUpperCase(),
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
    .min(
      2,
      'Color must contain at least 2 characters',
    )
    .max(
      30,
      'Color cannot exceed 30 characters',
    ),

  passengerCapacity: z.literal(1, {
    error: 'Only one passenger is allowed',
  }),
});

export type VehicleFormInput = z.input<
  typeof vehicleSchema
>;

export type VehicleFormData = z.output<
  typeof vehicleSchema
>;