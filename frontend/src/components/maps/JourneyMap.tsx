import { Clock, Route, MapPin } from 'lucide-react';

import RideMap from './RideMap';

import type {
  GeoLineString,
} from '../../types/location.types';

import type {
  RideLocation,
} from '../../types/ride.types';

import {
  getRideCoordinates,
  routeToMapCoordinates,
  formatRouteDistance,
  formatRouteDuration,
} from '../../utils/geo.utils';

interface JourneyMapProps {
  origin: RideLocation;
  destination: RideLocation;

  routeGeometry?: GeoLineString;
  routeDistanceMeters?: number;
  routeDurationSeconds?: number;

  height?: number;
}

export default function JourneyMap({
  origin,
  destination,
  routeGeometry,
  routeDistanceMeters,
  routeDurationSeconds,
  height = 360,
}: JourneyMapProps) {
  const originCoordinates =
    getRideCoordinates(origin);

  const destinationCoordinates =
    getRideCoordinates(destination);

  const routeCoordinates =
    routeToMapCoordinates(routeGeometry);

  const hasRoadRoute =
    Boolean(originCoordinates) &&
    Boolean(destinationCoordinates) &&
    routeCoordinates.length >= 2;

  const hasBothLocations =
    Boolean(originCoordinates) &&
    Boolean(destinationCoordinates);

  if (
    !originCoordinates &&
    !destinationCoordinates
  ) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />

        <div>
          <p className="text-sm font-semibold text-heading">
            Map preview unavailable
          </p>

          <p className="mt-1 text-sm text-muted">
            Geographic coordinates have not been
            provided for this ride. Refer to the
            pickup and destination addresses.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">

      <RideMap
        origin={
          originCoordinates
            ? {
                ...originCoordinates,
                address: origin.address,
              }
            : null
        }
        destination={
          destinationCoordinates
            ? {
                ...destinationCoordinates,
                address: destination.address,
              }
            : null
        }
        route={
          hasRoadRoute
            ? routeCoordinates
            : undefined
        }
        height={height}
      />

      {hasRoadRoute ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-light">
                <Route className="h-5 w-5 text-primary" />
              </div>

              <div>
                <p className="text-xs text-muted">
                  Road distance
                </p>

                <p className="mt-1 text-lg font-bold text-heading">
                  {formatRouteDistance(
                    routeDistanceMeters,
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-light">
                <Clock className="h-5 w-5 text-primary" />
              </div>

              <div>
                <p className="text-xs text-muted">
                  Estimated duration
                </p>

                <p className="mt-1 text-lg font-bold text-heading">
                  {formatRouteDuration(
                    routeDurationSeconds,
                  )}
                </p>
              </div>
            </div>

          </div>

          <p className="text-xs leading-relaxed text-muted">
            Road distance and duration are routing
            estimates. Actual travel time may vary
            depending on traffic and road conditions.
          </p>
        </>
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-medium text-amber-800">
            {hasBothLocations
              ? 'Road route unavailable'
              : 'Incomplete geographic information'}
          </p>

          <p className="mt-1 text-xs leading-relaxed text-amber-700">
            {hasBothLocations
              ? 'The dashed line connects the selected locations directly. It does not represent an actual road route.'
              : 'Only the available geographic location is displayed on the map.'}
          </p>
        </div>
      )}

    </div>
  );
}