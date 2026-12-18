import { useEffect } from 'react';

import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polyline,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';

import {
  latLngBounds,
  type LatLngTuple,
} from 'leaflet';

// Geographic coordinates
export interface MapCoordinates {
  latitude: number;
  longitude: number;
}

// Location displayed on the map
export interface MapLocation extends MapCoordinates {
  address?: string;
}

// Reusable map component properties
interface RideMapProps {
  origin?: MapLocation | null;

  destination?: MapLocation | null;

  route?: MapCoordinates[];

  onLocationSelect?: (
    coordinates: MapCoordinates,
  ) => void;

  height?: number;

  className?: string;
}

// Default map center: Hyderabad
const DEFAULT_CENTER: LatLngTuple = [
  17.385,
  78.4867,
];

const DEFAULT_ZOOM = 12;

// Validate geographic coordinates
function isValidCoordinates(
  location: MapCoordinates,
): boolean {
  return (
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude) &&
    location.latitude >= -90 &&
    location.latitude <= 90 &&
    location.longitude >= -180 &&
    location.longitude <= 180
  );
}

// Convert coordinates into Leaflet format
function toLatLng(
  location: MapCoordinates,
): LatLngTuple {
  return [
    location.latitude,
    location.longitude,
  ];
}

// Handle user interaction with the map
interface MapClickHandlerProps {
  onLocationSelect?: (
    coordinates: MapCoordinates,
  ) => void;
}

function MapClickHandler({
  onLocationSelect,
}: MapClickHandlerProps) {
  useMapEvents({
    click(event) {
      if (!onLocationSelect) {
        return;
      }

      const coordinates = {
        latitude: Number(
          event.latlng.lat.toFixed(6),
        ),
        longitude: Number(
          event.latlng.lng.toFixed(6),
        ),
      };

      if (isValidCoordinates(coordinates)) {
        onLocationSelect(coordinates);
      }
    },
  });

  return null;
}

// Automatically position the map
interface MapViewportProps {
  origin?: MapLocation | null;

  destination?: MapLocation | null;

  route?: MapCoordinates[];
}

function MapViewport({
  origin,
  destination,
  route,
}: MapViewportProps) {
  const map = useMap();

  useEffect(() => {
    const points: LatLngTuple[] = [];

    if (
      origin &&
      isValidCoordinates(origin)
    ) {
      points.push(toLatLng(origin));
    }

    if (
      destination &&
      isValidCoordinates(destination)
    ) {
      points.push(toLatLng(destination));
    }

    if (
      route &&
      route.every(isValidCoordinates)
    ) {
      points.push(
        ...route.map(toLatLng),
      );
    }

    if (points.length === 1) {
      map.setView(points[0], 15);
      return;
    }

    if (points.length > 1) {
      map.fitBounds(
        latLngBounds(points),
        {
          padding: [40, 40],
          maxZoom: 16,
        },
      );
    }
  }, [
    map,
    origin,
    destination,
    route,
  ]);

  return null;
}

// Main reusable map component
export default function RideMap({
  origin,
  destination,
  route,
  onLocationSelect,
  height = 360,
  className = '',
}: RideMapProps) {
  const validOrigin =
    origin && isValidCoordinates(origin)
      ? origin
      : null;

  const validDestination =
    destination &&
    isValidCoordinates(destination)
      ? destination
      : null;

  const routePositions =
    route &&
    route.length >= 2 &&
    route.every(isValidCoordinates)
      ? route.map(toLatLng)
      : [];

  const center = validOrigin
    ? toLatLng(validOrigin)
    : validDestination
      ? toLatLng(validDestination)
      : DEFAULT_CENTER;

  return (
    <div
      className={`relative isolate overflow-hidden rounded-xl border border-slate-200 ${className}`}
    >
      <MapContainer
        center={center}
        zoom={DEFAULT_ZOOM}
        scrollWheelZoom={false}
        style={{
          height: `${height}px`,
          width: '100%',
        }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        <MapClickHandler
          onLocationSelect={onLocationSelect}
        />

        <MapViewport
          origin={validOrigin}
          destination={validDestination}
          route={route}
        />

        {validOrigin && (
          <CircleMarker
            center={toLatLng(validOrigin)}
            radius={10}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: '#16a34a',
              fillOpacity: 1,
            }}
          >
            <Popup>
              <strong>Pickup location</strong>

              <div>
                {validOrigin.address ||
                  'Selected pickup point'}
              </div>
            </Popup>
          </CircleMarker>
        )}

        {validDestination && (
          <CircleMarker
            center={toLatLng(validDestination)}
            radius={10}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: '#dc2626',
              fillOpacity: 1,
            }}
          >
            <Popup>
              <strong>Destination</strong>

              <div>
                {validDestination.address ||
                  'Selected destination point'}
              </div>
            </Popup>
          </CircleMarker>
        )}

        {routePositions.length >= 2 ? (
          <Polyline
            positions={routePositions}
            pathOptions={{
              color: '#16a34a',
              weight: 5,
              opacity: 0.85,
            }}
          />
        ) : (
          validOrigin &&
          validDestination && (
            <Polyline
              positions={[
                toLatLng(validOrigin),
                toLatLng(validDestination),
              ]}
              pathOptions={{
                color: '#64748b',
                weight: 3,
                dashArray: '8 8',
                opacity: 0.8,
              }}
            />
          )
        )}
      </MapContainer>

      <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-green-600" />
          Pickup
        </span>

        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-red-600" />
          Destination
        </span>

        {routePositions.length >= 2 ? (
          <span className="flex items-center gap-2">
            <span className="h-1 w-5 rounded bg-green-600" />
            Road route
          </span>
        ) : (
          validOrigin &&
          validDestination && (
            <span>
              Straight-line connection
            </span>
          )
        )}

        {onLocationSelect && (
          <span className="ml-auto">
            Click the map to select a location
          </span>
        )}
      </div>
    </div>
  );
}