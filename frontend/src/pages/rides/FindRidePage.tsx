import SmartSearchPanel from '../../components/rides/SmartSearchPanel';
import AddressSearch from '../../components/maps/AddressSearch';
import LocationPicker from '../../components/maps/LocationPicker';

import { useAuth } from '../../hooks/useAuth';

import type {
  Coordinates,
} from '../../types/location.types';


import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import {
  Search,
  Bike,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  ArrowRight,
} from 'lucide-react';

import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';

import RideCard from '../../components/rides/RideCard';

import { searchRides } from '../../services/ride.service';

import {
  rideSearchSchema,
  getLocalDate,
  type RideSearchInput,
} from '../../validators/ride.validator';

import type {
  PublicRide,
  RidePagination,
  RideSearchParams,
} from '../../types/ride.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

const PAGE_SIZE = 10;

type SortOption =
  | 'departureTime-asc'
  | 'departureTime-desc'
  | 'price-asc'
  | 'price-desc';

function getSortOption(
  value: string | null,
): SortOption {
  switch (value) {
    case 'departureTime-desc':
    case 'price-asc':
    case 'price-desc':
      return value;

    default:
      return 'departureTime-asc';
  }
}

function getPageNumber(
  value: string | null,
): number {
  const page = Number(value ?? '1');

  return Number.isInteger(page) &&
    page >= 1 &&
    page <= 10000
    ? page
    : 1;
}

function getSortParams(
  sort: SortOption,
): Pick<RideSearchParams, 'sortBy' | 'sortOrder'> {
  return {
    sortBy: sort.startsWith('price')
      ? 'price'
      : 'departureTime',

    sortOrder: sort.endsWith('-desc')
      ? 'desc'
      : 'asc',
  };
}

export default function FindRidePage() {
  const [searchMode, setSearchMode] =
    useState<'normal' | 'smart'>('normal');

  const [searchParams, setSearchParams] =
    useSearchParams();

  const pickup =
    searchParams.get('pickup') ?? '';

  const destination =
    searchParams.get('destination') ?? '';

  const date =
    searchParams.get('date') ?? '';

  const sort = getSortOption(
    searchParams.get('sort'),
  );

  const page = getPageNumber(
    searchParams.get('page'),
  );

  const hasFilters = Boolean(
    pickup || destination || date,
  );

  const validation = rideSearchSchema.safeParse({
    pickup,
    destination,
    date,
  });

  const invalidSearch =
    hasFilters && !validation.success;

  const searchKey = JSON.stringify([
    pickup,
    destination,
    date,
  ]);

  function handleSearch(data: RideSearchInput) {
    const params = new URLSearchParams({
      pickup: data.pickup,
      destination: data.destination,
      date: data.date,
      sort,
      page: '1',
    });

    setSearchParams(params);
  }

  function handleClearSearch() {
    setSearchParams({});
  }

  function handleSortChange(value: string) {
    const params = new URLSearchParams(searchParams);

    params.set('sort', getSortOption(value));
    params.set('page', '1');

    setSearchParams(params);
  }

  function handlePageChange(nextPage: number) {
    const params = new URLSearchParams(searchParams);

    params.set('page', String(nextPage));

    setSearchParams(params);

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

      {/* Page heading */}
      <div className="mb-8">

        <h1 className="text-3xl font-bold text-heading sm:text-4xl">
          Find your next ride
        </h1>

        <p className="mt-2 text-muted">
          Discover people travelling in the same direction
          and share your journey.
        </p>

      </div>

      {/* Search mode selection */}
      <div
        className="mb-6 flex flex-wrap gap-3"
        role="group"
        aria-label="Ride search mode"
      >
        <Button
          type="button"
          variant={searchMode === 'normal' ? 'primary' : 'outline'}
          aria-pressed={searchMode === 'normal'}
          onClick={() => setSearchMode('normal')}
        >
          Normal Search
        </Button>

        <Button
          type="button"
          variant={searchMode === 'smart' ? 'primary' : 'outline'}
          aria-pressed={searchMode === 'smart'}
          onClick={() => setSearchMode('smart')}
        >
          Smart Search
        </Button>
      </div>

      {searchMode === 'smart' ? (
        <SmartSearchPanel />
      ) : (
        <>
      {/* Search form */}
      <RideSearchPanel
        key={searchKey}
        pickup={pickup}
        destination={destination}
        date={date}
        hasFilters={hasFilters}
        onSearch={handleSearch}
        onClear={handleClearSearch}
      />

      {/* Invalid URL search parameters */}
      {invalidSearch ? (
        <Alert
          variant="warning"
          title="Invalid search parameters"
          className="mt-8"
        >
          Enter a valid pickup, destination and travel
          date to search for rides.
        </Alert>
      ) : (
        <RideResults
          key={JSON.stringify([
            pickup,
            destination,
            date,
            sort,
            page,
          ])}
          pickup={pickup}
          destination={destination}
          date={date}
          sort={sort}
          page={page}
          hasFilters={hasFilters}
          onSortChange={handleSortChange}
          onPageChange={handlePageChange}
          onClear={handleClearSearch}
        />
      )}

        </>
      )}

    </section>
  );
}

// Search form component

interface RideSearchPanelProps {
  pickup: string;
  destination: string;
  date: string;
  hasFilters: boolean;
  onSearch: (data: RideSearchInput) => void;
  onClear: () => void;
}

function RideSearchPanel({
  pickup,
  destination,
  date,
  hasFilters,
  onSearch,
  onClear,
}: RideSearchPanelProps) {
  const { token } = useAuth();

  const [showMap, setShowMap] = useState(false);

  const [originCoordinates, setOriginCoordinates] =
    useState<Coordinates | null>(null);

  const [destinationCoordinates, setDestinationCoordinates] =
    useState<Coordinates | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<RideSearchInput>({
    resolver: zodResolver(rideSearchSchema),

    defaultValues: {
      pickup,
      destination,
      date: date || getLocalDate(),
    },
  });

  function handleClear() {
    setOriginCoordinates(null);
    setDestinationCoordinates(null);
    setShowMap(false);

    reset({
      pickup: '',
      destination: '',
      date: getLocalDate(),
    });

    onClear();
  }

  return (
    <Card className="space-y-5">

      <form
        noValidate
        onSubmit={handleSubmit(onSearch)}
        className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-4"
      >

        <Input
          label="Leaving from"
          placeholder="Enter pickup location"
          maxLength={100}
          error={errors.pickup?.message}
          {...register('pickup', {
            onChange: () => {
              setOriginCoordinates(null);
            },
          })}
        />

        <Input
          label="Going to"
          placeholder="Enter destination"
          maxLength={100}
          error={errors.destination?.message}
          {...register('destination', {
            onChange: () => {
              setDestinationCoordinates(null);
            },
          })}
        />

        <Input
          label="Travel date"
          type="date"
          min={getLocalDate()}
          error={errors.date?.message}
          {...register('date')}
        />

        <div className="sm:pt-6">

          <Button
            type="submit"
            size="lg"
            className="w-full"
          >
            <Search
              className="h-5 w-5"
              aria-hidden="true"
            />

            Search rides
          </Button>

        </div>

      </form>

      <div className="space-y-4 border-t border-slate-100 pt-4">
        <Button
          type="button"
          variant="outline"
          aria-expanded={showMap}
          onClick={() => setShowMap((previous) => !previous)}
        >
          {showMap
            ? 'Hide location map'
            : 'Select locations on map'}
        </Button>

        {showMap && (
          <div className="space-y-4">
            <Alert
              variant="info"
              title="Map selection preview"
            >
              You can select pickup and destination points.
              Ride search currently uses the address fields
              above. Geographic matching is available
              in Smart Search mode.
            </Alert>

            {token ? (
              <div className="grid gap-4 md:grid-cols-2">
                <AddressSearch
                  label="Search pickup location"
                  token={token}
                  onSelect={(location) => {
                    setValue(
                      'pickup',
                      location.address.slice(0, 100),
                      {
                        shouldDirty: true,
                        shouldValidate: true,
                      },
                    );

                    setOriginCoordinates({
                      latitude: location.latitude,
                      longitude: location.longitude,
                    });
                  }}
                />

                <AddressSearch
                  label="Search destination"
                  token={token}
                  onSelect={(location) => {
                    setValue(
                      'destination',
                      location.address.slice(0, 100),
                      {
                        shouldDirty: true,
                        shouldValidate: true,
                      },
                    );

                    setDestinationCoordinates({
                      latitude: location.latitude,
                      longitude: location.longitude,
                    });
                  }}
                />
              </div>
            ) : (
              <p className="text-sm text-muted">
                Sign in to search addresses.
                Manual map selection and normal ride
                search are available without signing in.
              </p>
            )}

            <LocationPicker
              origin={originCoordinates}
              destination={destinationCoordinates}
              onOriginChange={setOriginCoordinates}
              onDestinationChange={setDestinationCoordinates}
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">

        <p className="text-sm text-muted">
          {hasFilters
            ? 'Showing rides matching your search.'
            : 'Browse all upcoming available rides.'}
        </p>

        {hasFilters && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleClear}
          >
            Clear search
          </Button>
        )}

      </div>

    </Card>
  );
}

// Search results component

interface RideResultsProps {
  pickup: string;
  destination: string;
  date: string;
  sort: SortOption;
  page: number;
  hasFilters: boolean;
  onSortChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onClear: () => void;
}

function RideResults({
  pickup,
  destination,
  date,
  sort,
  page,
  hasFilters,
  onSortChange,
  onPageChange,
  onClear,
}: RideResultsProps) {
  const [rides, setRides] =
    useState<PublicRide[]>([]);

  const [pagination, setPagination] =
    useState<RidePagination | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  const [loadError, setLoadError] =
    useState('');

  const [reloadKey, setReloadKey] =
    useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadRides() {
      setIsLoading(true);
      setLoadError('');

      try {
        const params: RideSearchParams = {
          page,
          limit: PAGE_SIZE,
          ...getSortParams(sort),
        };

        if (pickup.trim()) {
          params.pickup = pickup.trim();
        }

        if (destination.trim()) {
          params.destination = destination.trim();
        }

        if (date) {
          params.date = date;
        }

        const response = await searchRides(params);

        if (cancelled) {
          return;
        }

        setRides(response.data.rides);
        setPagination(response.data.pagination);

      } catch (error) {
        if (cancelled) {
          return;
        }

        setRides([]);
        setPagination(null);

        setLoadError(
          getApiErrorMessage(error),
        );

      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadRides();

    return () => {
      cancelled = true;
    };

  }, [
    pickup,
    destination,
    date,
    sort,
    page,
    reloadKey,
  ]);

  const totalRides =
    pagination?.totalRides ?? 0;

  return (
    <div className="mt-8 space-y-6">

      {/* Results heading and sorting */}
      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h2
            className="text-xl font-bold text-heading"
            aria-live="polite"
          >
            {isLoading
              ? 'Finding rides...'
              : loadError
                ? 'Search results'
                : `${totalRides} ${
                    totalRides === 1
                      ? 'ride'
                      : 'rides'
                  } available`}
          </h2>

          <p className="mt-1 text-sm text-muted">
            Choose a ride that suits your journey.
          </p>
        </div>

        <div className="flex items-center gap-2">

          <SlidersHorizontal
            className="h-4 w-4 text-muted"
            aria-hidden="true"
          />

          <label
            htmlFor="ride-sort"
            className="text-sm font-medium text-heading"
          >
            Sort by
          </label>

          <select
            id="ride-sort"
            value={sort}
            onChange={(event) =>
              onSortChange(event.target.value)
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-heading outline-none focus:border-primary focus:ring-2 focus:ring-green-100"
          >
            <option value="departureTime-asc">
              Earliest departure
            </option>

            <option value="departureTime-desc">
              Latest departure
            </option>

            <option value="price-asc">
              Lowest price
            </option>

            <option value="price-desc">
              Highest price
            </option>
          </select>

        </div>

      </div>

      {/* Loading state */}
      {isLoading ? (
        <Card className="flex flex-col items-center justify-center gap-4 py-16">

          <Spinner
            size="lg"
            label="Searching available rides"
          />

          <p className="text-sm text-muted">
            Searching available rides...
          </p>

        </Card>
      ) : loadError ? (

        /* API error state */
        <Card className="space-y-5">

          <Alert
            variant="error"
            title="Unable to load rides"
          >
            {loadError}
          </Alert>

          <Button
            variant="outline"
            onClick={() =>
              setReloadKey((previous) => previous + 1)
            }
          >
            <RefreshCw
              className="h-4 w-4"
              aria-hidden="true"
            />

            Try again
          </Button>

        </Card>
      ) : rides.length === 0 ? (

        /* Empty results state */
        <Card className="py-14 text-center">

          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-light">

            <Bike
              className="h-8 w-8 text-primary"
              aria-hidden="true"
            />

          </div>

          <h3 className="mt-5 text-xl font-bold text-heading">
            {totalRides > 0
              ? 'No rides on this page'
              : 'No rides found'}
          </h3>

          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            {totalRides > 0
              ? 'Return to the first page to see available rides.'
              : hasFilters
                ? 'Try changing your pickup, destination or travel date.'
                : 'There are no upcoming rides available right now. Check again later or publish your own ride.'}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">

            {totalRides > 0 ? (
              <Button
                variant="outline"
                onClick={() => onPageChange(1)}
              >
                First page
              </Button>
            ) : hasFilters ? (
              <Button
                variant="outline"
                onClick={onClear}
              >
                Browse all rides
              </Button>
            ) : null}

            <Link
              to="/rides/offer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              Offer a ride

              <ArrowRight
                className="h-4 w-4"
                aria-hidden="true"
              />
            </Link>

          </div>

        </Card>
      ) : (

        /* Ride cards */
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">

          {rides.map((ride) => (
            <RideCard
              key={ride._id}
              ride={ride}
            />
          ))}

        </div>

      )}

      {/* Server-side pagination */}
      {!isLoading &&
        !loadError &&
        pagination &&
        rides.length > 0 &&
        pagination.totalPages > 1 && (

          <Card className="flex flex-wrap items-center justify-between gap-4">

            <Button
              variant="outline"
              disabled={!pagination.hasPreviousPage}
              onClick={() =>
                onPageChange(pagination.page - 1)
              }
            >
              <ChevronLeft
                className="h-4 w-4"
                aria-hidden="true"
              />

              Previous
            </Button>

            <p className="text-sm font-medium text-muted">
              Page {pagination.page} of{' '}
              {pagination.totalPages}
            </p>

            <Button
              variant="outline"
              disabled={!pagination.hasNextPage}
              onClick={() =>
                onPageChange(pagination.page + 1)
              }
            >
              Next

              <ChevronRight
                className="h-4 w-4"
                aria-hidden="true"
              />
            </Button>

          </Card>
        )}

    </div>
  );
}
