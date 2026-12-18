import { useState } from 'react';

import type { RoadRoute } from '../../types/location.types';

import { useAuth } from '../../hooks/useAuth';
import { useRoutePreview } from '../../hooks/useRoutePreview';

import {
  routeToMapCoordinates,
  formatRouteDistance,
  formatRouteDuration,
} from '../../utils/geo.utils';

import {
  MapPin,
  CircleDot,
  CheckCircle,
  X,
} from 'lucide-react';

import RideMap, {
  type MapCoordinates,
} from './RideMap';

type SelectionMode = 'origin' | 'destination';

interface LocationPickerProps {
  origin: MapCoordinates | null;

  destination: MapCoordinates | null;

  onOriginChange: (
    coordinates: MapCoordinates | null,
  ) => void;

  onDestinationChange: (
    coordinates: MapCoordinates | null,
  ) => void;

  disabled?: boolean;

  savedRoute?: RoadRoute | null;
}

export default function LocationPicker({
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  disabled = false,
  savedRoute = null,
}: LocationPickerProps) {
  const [selectionMode, setSelectionMode] =
    useState<SelectionMode>('origin');

  const { token } = useAuth();

  const {
    canPreview,
    previewRoute,
    route: previewedRoute,
    isLoading,
    error,
  } = useRoutePreview(
    origin,
    destination,
    token ?? null,
  );

  const route =
    previewedRoute ?? savedRoute;

  const routeCoordinates =
    routeToMapCoordinates(route?.geometry);

  function handleLocationSelect(
    coordinates: MapCoordinates,
  ) {
    if (disabled) {
      return;
    }

    if (selectionMode === 'origin') {
      onOriginChange(coordinates);

      if (!destination) {
        setSelectionMode('destination');
      }

      return;
    }

    onDestinationChange(coordinates);
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div>
        <h3 className="font-semibold text-heading">
          Select locations on map
        </h3>

        <p className="mt-1 text-sm text-muted">
          Optional: select accurate public pickup and
          destination points to improve ride matching.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={disabled}
          aria-pressed={selectionMode === 'origin'}
          onClick={() => setSelectionMode('origin')}
          className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-medium transition-colors ${
            selectionMode === 'origin'
              ? 'border-primary bg-primary text-white'
              : 'border-slate-300 bg-white text-heading'
          }`}
        >
          <CircleDot className="h-4 w-4 shrink-0" />
          Select pickup
        </button>

        <button
          type="button"
          disabled={disabled}
          aria-pressed={selectionMode === 'destination'}
          onClick={() =>
            setSelectionMode('destination')
          }
          className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-medium transition-colors ${
            selectionMode === 'destination'
              ? 'border-red-600 bg-red-600 text-white'
              : 'border-slate-300 bg-white text-heading'
          }`}
        >
          <MapPin className="h-4 w-4 shrink-0" />
          Select destination
        </button>
      </div>

      <div
        aria-live="polite"
        className="rounded-lg bg-white px-3 py-2 text-sm text-muted"
      >
        {disabled
          ? 'Location selection is disabled.'
          : selectionMode === 'origin'
            ? 'Click the map to select your pickup point.'
            : 'Click the map to select your destination point.'}
      </div>

      <RideMap
        origin={origin}
        destination={destination}
        onLocationSelect={
          disabled
            ? undefined
            : handleLocationSelect
        }
        route={routeCoordinates}
        height={340}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-heading">
              Pickup coordinates
            </span>

            {origin && (
              <button
                type="button"
                disabled={disabled}
                aria-label="Clear pickup coordinates"
                onClick={() => {
                  onOriginChange(null);
                  setSelectionMode('origin');
                }}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {origin ? (
            <div className="mt-2 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-green-700">
                <CheckCircle className="h-4 w-4" />
                Location selected
              </div>

              <p className="break-all text-xs text-muted">
                Lat: {origin.latitude.toFixed(6)}
              </p>

              <p className="break-all text-xs text-muted">
                Lng: {origin.longitude.toFixed(6)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted">
              No pickup point selected
            </p>
          )}
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-heading">
              Destination coordinates
            </span>

            {destination && (
              <button
                type="button"
                disabled={disabled}
                aria-label="Clear destination coordinates"
                onClick={() => {
                  onDestinationChange(null);
                  setSelectionMode('destination');
                }}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {destination ? (
            <div className="mt-2 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-green-700">
                <CheckCircle className="h-4 w-4" />
                Location selected
              </div>

              <p className="break-all text-xs text-muted">
                Lat: {destination.latitude.toFixed(6)}
              </p>

              <p className="break-all text-xs text-muted">
                Lng: {destination.longitude.toFixed(6)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted">
              No destination point selected
            </p>
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="font-semibold text-heading">
          Road-route preview
        </h3>

        <p className="text-sm text-muted">
          Preview the estimated road distance and
          journey duration between your selected points.
        </p>

        <button
          type="button"
          disabled={
            disabled ||
            !canPreview ||
            isLoading
          }
          onClick={() => void previewRoute()}
          className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading
            ? 'Generating road route...'
            : 'Preview road route'}
        </button>

        {!canPreview && (
          <p className="text-xs text-muted">
            Select two different map locations
            to preview a road route.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
          >
            {error}
          </div>
        )}

        {savedRoute && !previewedRoute && (
          <p className="text-xs font-medium text-green-700">
            Showing the previously saved road route.
          </p>
        )}

        {route && routeCoordinates.length >= 2 && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-muted">
                Road distance
              </p>

              <p className="mt-1 text-lg font-bold text-heading">
                {formatRouteDistance(
                  route.distanceMeters,
                )}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-muted">
                Estimated duration
              </p>

              <p className="mt-1 text-lg font-bold text-heading">
                {formatRouteDuration(
                  route.durationSeconds,
                )}
              </p>
            </div>
          </div>
        )}

        <p className="text-xs text-muted">
          Route previews are optional. Actual
          travel time may vary.
        </p>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        Ensure the selected points match the addresses
        entered above. Avoid selecting private home
        addresses. You can publish an address-only ride
        without selecting map coordinates.
      </p>
    </div>
  );
}