import { z } from 'zod';

// Validate individual geographic locations
const routingCoordinatesSchema = z.strictObject({
  latitude: z
    .number()
    .min(-90)
    .max(90),

  longitude: z
    .number()
    .min(-180)
    .max(180),
});

// Validate the complete routing request
export const routingRequestSchema = z
  .strictObject({
    origin: routingCoordinatesSchema,

    destination: routingCoordinatesSchema,
  })
  .refine(
    ({ origin, destination }) =>
      origin.latitude !== destination.latitude ||
      origin.longitude !== destination.longitude,
    {
      message:
        'Pickup and destination must be different.',

      path: ['destination'],
    },
  );

// Infer TypeScript type from Zod schema
export type RoutingRequest = z.infer<
  typeof routingRequestSchema
>;