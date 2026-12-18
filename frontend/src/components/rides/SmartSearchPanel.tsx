import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  Search,
  Route,
  MapPin,
  RefreshCw,
} from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';

import AddressSearch from '../maps/AddressSearch';
import LocationPicker from '../maps/LocationPicker';

import Card from '../ui/Card';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Alert from '../ui/Alert';
import Spinner from '../ui/Spinner';

import RideCard from './RideCard';

import {
  smartSearchRides,
} from '../../services/smart-search.service';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

import type {
  Coordinates,
} from '../../types/location.types';

import type {
  SmartSearchResponse,
} from '../../types/smart-search.types';

// ========================================
// Search configuration
// ========================================

const DEFAULT_RADIUS = 1000;
const RESULT_LIMIT = 20;

const RADIUS_OPTIONS = [
  { value: 100, label: '100 metres' },
  { value: 250, label: '250 metres' },
  { value: 500, label: '500 metres' },
  { value: 1000, label: '1 kilometre' },
  { value: 2000, label: '2 kilometres' },
  { value: 3000, label: '3 kilometres' },
  { value: 5000, label: '5 kilometres' },
];

function getISTToday(): string {
  return new Date(
    Date.now() + 330 * 60 * 1000,
  ).toISOString().slice(0, 10);
}

// ========================================
// Component
// ========================================

export default function SmartSearchPanel() {
  const { token } = useAuth();

  const [pickup, setPickup] =
    useState<Coordinates | null>(null);

  const [destination, setDestination] =
    useState<Coordinates | null>(null);

  const [date, setDate] =
    useState(getISTToday);

  const [radius, setRadius] =
    useState(DEFAULT_RADIUS);

  const [isLoading, setIsLoading] =
    useState(false);

  const [error, setError] =
    useState('');

  const [result, setResult] =
    useState<SmartSearchResponse['data'] | null>(
      null,
    );

  const requestRef =
    useRef<AbortController | null>(null);

  // Cancel outstanding requests when
  // the component is unmounted.
  useEffect(() => {
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, []);

  // ======================================
  // Reset outdated results
  // ======================================

  function invalidateSearch() {
    requestRef.current?.abort();
    requestRef.current = null;

    setResult(null);
    setError('');
    setIsLoading(false);
  }

  function handlePickupChange(
    coordinates: Coordinates | null,
  ) {
    invalidateSearch();
    setPickup(coordinates);
  }

  function handleDestinationChange(
    coordinates: Coordinates | null,
  ) {
    invalidateSearch();
    setDestination(coordinates);
  }

  function handleDateChange(value: string) {
    invalidateSearch();
    setDate(value);
  }

  function handleRadiusChange(value: number) {
    invalidateSearch();
    setRadius(value);
  }

  function handleClear() {
    invalidateSearch();

    setPickup(null);
    setDestination(null);
    setDate(getISTToday());
    setRadius(DEFAULT_RADIUS);
  }

  // ======================================
  // Smart search request
  // ======================================

  async function handleSearch() {
    if (requestRef.current) {
      return;
    }

    setError('');
    setResult(null);

    if (!pickup || !destination) {
      setError(
        'Select both pickup and destination points.',
      );

      return;
    }

    if (
      pickup.latitude === destination.latitude &&
      pickup.longitude === destination.longitude
    ) {
      setError(
        'Pickup and destination must be different.',
      );

      return;
    }

    if (
      !date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date < getISTToday()
    ) {
      setError(
        'Select today or a future travel date.',
      );

      return;
    }

    const controller = new AbortController();

    requestRef.current = controller;

    setIsLoading(true);

    try {
      const response = await smartSearchRides(
        {
          pickup: {
            latitude: pickup.latitude,
            longitude: pickup.longitude,
          },

          destination: {
            latitude: destination.latitude,
            longitude: destination.longitude,
          },

          date,

          maxDistanceMeters: radius,

          limit: RESULT_LIMIT,
        },

        controller.signal,
      );

      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setResult(response.data);

    } catch (requestError) {
      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setError(
        getApiErrorMessage(requestError),
      );

    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setIsLoading(false);
      }
    }
  }

  // ======================================
  // Render
  // ======================================

  return (
    <div className="space-y-8">

      <Card className="space-y-6">

        <div className="flex items-start gap-3">

          <div className="rounded-xl bg-primary-light p-3">
            <Route
              className="h-6 w-6 text-primary"
              aria-hidden="true"
            />
          </div>

          <div>
            <h2 className="text-xl font-bold text-heading">
              Smart route search
            </h2>

            <p className="mt-1 text-sm leading-relaxed text-muted">
              Discover rides travelling near your
              pickup and destination in the same
              direction.
            </p>
          </div>

        </div>

        <Alert
          variant="info"
          title="How Smart Search works"
        >
          Select two points on the map. We compare
          your journey with available driver routes
          and rank geographically suitable rides.
        </Alert>

        {/* Address search */}

        {token ? (
          <div className="grid gap-4 md:grid-cols-2">

            <AddressSearch
              label="Search pickup location"
              token={token}
              onSelect={(location) => {
                handlePickupChange({
                  latitude: location.latitude,
                  longitude: location.longitude,
                });
              }}
            />

            <AddressSearch
              label="Search destination"
              token={token}
              onSelect={(location) => {
                handleDestinationChange({
                  latitude: location.latitude,
                  longitude: location.longitude,
                });
              }}
            />

          </div>
        ) : (
          <p className="text-sm text-muted">
            Sign in to search addresses, or select
            locations directly on the map without
            signing in.
          </p>
        )}

        {/* Interactive location picker */}

        <LocationPicker
          origin={pickup}
          destination={destination}
          onOriginChange={handlePickupChange}
          onDestinationChange={handleDestinationChange}
        />

        {/* Search settings */}

        <div className="grid items-start gap-5 sm:grid-cols-2">

          <Input
            label="Travel date"
            type="date"
            min={getISTToday()}
            value={date}
            onChange={(event) =>
              handleDateChange(event.target.value)
            }
          />

          <div className="space-y-2">

            <label
              htmlFor="smart-search-radius"
              className="block text-sm font-medium text-heading"
            >
              Matching radius
            </label>

            <select
              id="smart-search-radius"
              value={radius}
              onChange={(event) =>
                handleRadiusChange(
                  Number(event.target.value),
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-heading outline-none focus:border-primary focus:ring-2 focus:ring-green-100"
            >
              {RADIUS_OPTIONS.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                >
                  {option.label}
                </option>
              ))}
            </select>

            <p className="text-xs text-muted">
              Maximum distance from each selected
              point to the driver's route.
            </p>

          </div>

        </div>

        {/* Validation and request errors */}

        {error && (
          <Alert
            variant="error"
            title="Unable to search rides"
          >
            {error}
          </Alert>
        )}

        {/* Search actions */}

        <div className="flex flex-wrap gap-3">

          <Button
            type="button"
            size="lg"
            isLoading={isLoading}
            disabled={
              isLoading ||
              !pickup ||
              !destination ||
              !date
            }
            onClick={() => void handleSearch()}
          >
            <Search
              className="h-5 w-5"
              aria-hidden="true"
            />

            Find matching rides
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleClear}
          >
            <RefreshCw
              className="h-4 w-4"
              aria-hidden="true"
            />

            Reset search
          </Button>

        </div>

        <p className="text-xs leading-relaxed text-muted">
          Use public landmarks or junctions rather
          than private home addresses.
        </p>

      </Card>

      {/* Loading state */}

      {isLoading && (
        <Card className="flex flex-col items-center justify-center gap-4 py-16">

          <Spinner
            size="lg"
            label="Finding matching routes"
          />

          <p
            role="status"
            className="text-sm text-muted"
          >
            Comparing your journey with
            available driver routes...
          </p>

        </Card>
      )}

      {/* Search results */}

      {result && !isLoading && (
        <div className="space-y-6">

          <div>
            <h2
              className="text-xl font-bold text-heading"
              aria-live="polite"
            >
              {result.summary.totalMatches}{' '}
              {result.summary.totalMatches === 1
                ? 'matching ride'
                : 'matching rides'}
            </h2>

            <p className="mt-1 text-sm text-muted">
              Showing {result.summary.returnedMatches}
              {' '}results, ranked by geographic match.
            </p>
          </div>

          {result.summary.candidateLimitReached && (
            <Alert
              variant="warning"
              title="Search results are limited"
            >
              Some candidate routes were not evaluated.
              Try a smaller matching radius to narrow
              your search.
            </Alert>
          )}

          {result.rides.length === 0 ? (

            <Card className="py-14 text-center">

              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-light">
                <MapPin
                  className="h-8 w-8 text-primary"
                  aria-hidden="true"
                />
              </div>

              <h3 className="mt-5 text-xl font-bold text-heading">
                No matching rides found
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
                Try increasing the matching radius,
                changing your selected points or
                choosing another travel date.
                You can also use Normal Search.
              </p>

            </Card>

          ) : (

            <>
              <Alert
                variant="info"
                title="Route discovery only"
              >
                Prices and departure times refer to
                the driver's full ride. Intermediate
                pickup and drop-off booking is not
                supported yet.
              </Alert>

              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">

                {result.rides.map((ride) => (
                  <RideCard
                    key={ride._id}
                    ride={ride}
                  />
                ))}

              </div>
            </>

          )}

        </div>
      )}

    </div>
  );
}