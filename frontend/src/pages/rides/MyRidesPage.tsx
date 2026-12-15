
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  ArrowLeft,
  Plus,
  Bike,
  CalendarDays,
  CircleDot,
  MapPin,
  Users,
  Pencil,
  Eye,
  XCircle,
  RefreshCw,
  Clock,
  List,
} from 'lucide-react';

import Card from '../../components/ui/Card';
import CancelRideButton from '../../components/rides/CancelRideButton';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';

import { useAuth } from '../../hooks/useAuth';

import { getMyRides } from '../../services/ride.service';

import { getApiErrorMessage } from '../../utils/apiError';

import type {
  MyRide,
  RideStatus,
} from '../../types/ride.types';

type RideFilter = 'all' | 'upcoming' | RideStatus;

const FILTERS: {
  value: RideFilter;
  label: string;
}[] = [
  { value: 'all', label: 'All rides' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'booked', label: 'Booked' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
];

const STATUS_LABELS: Record<RideStatus, string> = {
  published: 'Published',
  booked: 'Booked',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

const STATUS_STYLES: Record<RideStatus, string> = {
  published: 'bg-green-100 text-green-800',
  booked: 'bg-blue-100 text-blue-800',
  in_progress: 'bg-amber-100 text-amber-800',
  completed: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-red-100 text-red-800',
  expired: 'bg-slate-100 text-slate-700',
};

function formatDeparture(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function formatPrice(price: number): string {
  return price === 0
    ? 'Free'
    : new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(price);
}

function isUpcoming(
  ride: MyRide,
  now: number,
): boolean {
  return (
    (ride.status === 'published' ||
      ride.status === 'booked') &&
    new Date(ride.departureTime).getTime() > now
  );
}

function canManageRide(
  ride: MyRide,
  now: number,
): boolean {
  return (
    ride.status === 'published' &&
    ride.availableSeats === 1 &&
    new Date(ride.departureTime).getTime() > now
  );
}

export default function MyRidesPage() {
  const { token } = useAuth();

  if (!token) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-12">
        <Alert
          variant="warning"
          title="Authentication required"
        >
          Please sign in to manage your rides.
        </Alert>
      </section>
    );
  }

  return (
    <MyRidesContent
      key={token}
      token={token}
    />
  );
}

interface MyRidesContentProps {
  token: string;
}

function MyRidesContent({
  token,
}: MyRidesContentProps) {
  const [rides, setRides] =
    useState<MyRide[]>([]);

  const [filter, setFilter] =
    useState<RideFilter>('all');

  const [isLoading, setIsLoading] =
    useState(true);

  const [loadError, setLoadError] =
    useState('');

  const [reloadKey, setReloadKey] =
    useState(0);

  const [now, setNow] =
    useState(() => Date.now());

  // Keep time-based controls reasonably current.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 30000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  // Retrieve authenticated user's rides.
  useEffect(() => {
    let cancelled = false;

    async function loadRides() {
      setIsLoading(true);
      setLoadError('');

      try {
        const response = await getMyRides(token);

        if (!cancelled) {
          setRides(response.data.rides);
          setNow(Date.now());
        }

      } catch (error) {
        if (!cancelled) {
          setRides([]);

          setLoadError(
            getApiErrorMessage(error),
          );
        }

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

  }, [token, reloadKey]);

  function refreshRides() {
    setReloadKey((previous) => previous + 1);
  }

  // Derived statistics.
  const totalRides = rides.length;

  const upcomingRides = rides.filter(
    (ride) => isUpcoming(ride, now),
  ).length;

  const cancelledRides = rides.filter(
    (ride) => ride.status === 'cancelled',
  ).length;

  const expiredRides = rides.filter(
    (ride) => ride.status === 'expired',
  ).length;

  // Client-side status filtering.
  const filteredRides = rides.filter((ride) => {
    if (filter === 'all') {
      return true;
    }

    if (filter === 'upcoming') {
      return isUpcoming(ride, now);
    }

    return ride.status === filter;
  });

  const statistics = [
    {
      label: 'Total rides',
      value: totalRides,
      icon: List,
      color: 'text-heading',
      background: 'bg-slate-100',
    },
    {
      label: 'Upcoming',
      value: upcomingRides,
      icon: Bike,
      color: 'text-primary',
      background: 'bg-primary-light',
    },
    {
      label: 'Cancelled',
      value: cancelledRides,
      icon: XCircle,
      color: 'text-red-600',
      background: 'bg-red-50',
    },
    {
      label: 'Expired',
      value: expiredRides,
      icon: Clock,
      color: 'text-slate-600',
      background: 'bg-slate-100',
    },
  ];

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

      {/* Back navigation */}
      <Link
        to="/dashboard"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to dashboard
      </Link>

      {/* Page heading */}
      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h1 className="text-3xl font-bold text-heading sm:text-4xl">
            My rides
          </h1>

          <p className="mt-2 text-muted">
            Manage your published rides and view your ride history.
          </p>
        </div>

        <Link
          to="/rides/offer"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 font-semibold text-white hover:bg-primary-dark"
        >
          <Plus className="h-5 w-5" />
          Offer a ride
        </Link>

      </div>

      {isLoading ? (

        /* Loading state */
        <Card className="mt-8 flex flex-col items-center justify-center gap-4 py-16">

          <Spinner
            size="lg"
            label="Loading your rides"
          />

          <p className="text-sm text-muted">
            Loading your rides...
          </p>

        </Card>

      ) : loadError ? (

        /* API error state */
        <Card className="mt-8 space-y-5">

          <Alert
            variant="error"
            title="Unable to load your rides"
          >
            {loadError}
          </Alert>

          <Button
            variant="outline"
            onClick={refreshRides}
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>

        </Card>

      ) : (

        <div className="mt-8 space-y-8">

          {/* Summary statistics */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">

            {statistics.map((statistic) => {
              const Icon = statistic.icon;

              return (
                <Card
                  key={statistic.label}
                  className="p-4 sm:p-6"
                >

                  <div
                    className={`mb-4 flex h-10 w-10 items-center justify-center rounded-lg ${statistic.background}`}
                  >
                    <Icon
                      className={`h-5 w-5 ${statistic.color}`}
                      aria-hidden="true"
                    />
                  </div>

                  <p className="text-sm text-muted">
                    {statistic.label}
                  </p>

                  <p
                    className={`mt-2 text-3xl font-bold ${statistic.color}`}
                  >
                    {statistic.value}
                  </p>

                </Card>
              );
            })}

          </div>

          {/* Filters and refresh */}
          <Card className="space-y-4">

            <div className="flex flex-wrap items-center justify-between gap-3">

              <h2 className="text-lg font-bold text-heading">
                Ride history
              </h2>

              <Button
                variant="outline"
                size="sm"
                onClick={refreshRides}
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </Button>

            </div>

            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Filter rides by status"
            >

              {FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={filter === item.value}
                  onClick={() => setFilter(item.value)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                    filter === item.value
                      ? 'bg-primary text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}

            </div>

            <p
              className="text-sm text-muted"
              aria-live="polite"
            >
              Showing {filteredRides.length} of{' '}
              {totalRides} rides
            </p>

          </Card>

          {/* Empty state */}
          {filteredRides.length === 0 ? (

            <Card className="py-14 text-center">

              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-light">
                <Bike className="h-8 w-8 text-primary" />
              </div>

              <h3 className="mt-5 text-xl font-bold text-heading">
                {totalRides === 0
                  ? 'No rides published yet'
                  : 'No matching rides'}
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
                {totalRides === 0
                  ? 'Publish your first ride and share your journey with a passenger.'
                  : 'There are no rides matching the selected status.'}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-3">

                {totalRides > 0 && (
                  <Button
                    variant="outline"
                    onClick={() => setFilter('all')}
                  >
                    Show all rides
                  </Button>
                )}

                <Link
                  to="/rides/offer"
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
                >
                  <Plus className="h-4 w-4" />
                  Offer a ride
                </Link>

              </div>

            </Card>

          ) : (

            /* Ride history cards */
            <div className="grid gap-6 lg:grid-cols-2">

              {filteredRides.map((ride) => (
                <MyRideCard
                  key={ride._id}
                  ride={ride}
                  now={now}
                  onCancelled={refreshRides}
                />
              ))}

            </div>

          )}

        </div>

      )}

    </section>
  );
}

// Private ride management card.

interface MyRideCardProps {
  ride: MyRide;
  now: number;
  onCancelled: () => void;
}

function MyRideCard({
  ride,
  now,
  onCancelled,
}: MyRideCardProps) {
  const manageable = canManageRide(ride, now);

  const departurePassed =
    new Date(ride.departureTime).getTime() <= now;

  return (
    <Card className="flex h-full flex-col gap-5">

      {/* Status and price */}
      <div className="flex items-center justify-between gap-3">

        <span
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${STATUS_STYLES[ride.status]}`}
        >
          {STATUS_LABELS[ride.status]}
        </span>

        <div className="text-right">

          <p className="text-2xl font-bold text-primary">
            {formatPrice(ride.price)}
          </p>

          <p className="text-xs text-muted">
            per passenger
          </p>

        </div>

      </div>

      {/* Departure */}
      <div className="flex items-center gap-2 text-sm text-muted">

        <CalendarDays className="h-4 w-4 shrink-0" />

        <span>
          {formatDeparture(ride.departureTime)} IST
        </span>

      </div>

      {/* Journey */}
      <div className="rounded-xl bg-slate-50 p-4">

        <div className="flex items-start gap-3">

          <CircleDot className="mt-1 h-5 w-5 shrink-0 text-primary" />

          <div className="min-w-0">

            <p className="text-xs text-muted">
              Pickup
            </p>

            <p className="mt-1 wrap-break-word font-semibold text-heading">
              {ride.origin.address}
            </p>

          </div>

        </div>

        <div
          className="ml-2.5 h-7 border-l-2 border-dashed border-slate-300"
          aria-hidden="true"
        />

        <div className="flex items-start gap-3">

          <MapPin className="mt-1 h-5 w-5 shrink-0 text-red-500" />

          <div className="min-w-0">

            <p className="text-xs text-muted">
              Destination
            </p>

            <p className="mt-1 wrap-break-word font-semibold text-heading">
              {ride.destination.address}
            </p>

          </div>

        </div>

      </div>

      {/* Vehicle information */}
      <div className="flex items-start gap-3">

        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-light">
          <Bike className="h-5 w-5 text-primary" />
        </div>

        <div className="min-w-0">

          {ride.vehicle ? (
            <>
              <p className="wrap-break-word font-semibold text-heading">
                {ride.vehicle.brand}{' '}
                {ride.vehicle.modelName}
              </p>

              <p className="mt-1 wrap-break-word text-sm text-muted">
                {ride.vehicle.registrationNumber}
                {' · '}
                {ride.vehicle.color}
              </p>

              {!ride.vehicle.isActive && (
                <p className="mt-1 text-xs text-red-600">
                  Vehicle is inactive
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">
              Vehicle information unavailable
            </p>
          )}

        </div>

      </div>

      {/* Seat information */}
      <div className="flex items-center gap-2 text-sm text-muted">

        <Users className="h-4 w-4" />

        {ride.availableSeats} of {ride.totalSeats}{' '}
        passenger seats available

      </div>

      {/* Description */}
      {ride.description && (
        <p className="whitespace-pre-wrap wrap-break-word rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-muted">
          {ride.description}
        </p>
      )}

      {/* Cancellation information */}
      {ride.status === 'cancelled' && (
        <Alert
          variant="warning"
          title="Ride cancelled"
        >
          {ride.cancelledAt && (
            <p>
              Cancelled on{' '}
              {formatDeparture(ride.cancelledAt)} IST
            </p>
          )}

          <p>
            {ride.cancellationReason ||
              'No cancellation reason provided.'}
          </p>
        </Alert>
      )}

      {/* Expiration information */}
      {ride.status === 'expired' && (
        <Alert
          variant="info"
          title="Ride expired"
        >
          This ride departed without a booking.
        </Alert>
      )}

      {ride.status === 'published' &&
        departurePassed && (
          <Alert variant="warning">
            The departure time has passed.
            Refresh later to see the updated ride status.
          </Alert>
        )}

      {/* Management actions */}
      <div className="mt-auto border-t border-slate-200 pt-5">

        {manageable ? (

          <div className="flex flex-wrap gap-3">

            {ride.vehicle?.isActive && (
              <Link
                to={`/rides/${ride._id}`}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-primary px-4 py-2 text-sm font-medium text-primary hover:bg-primary-light"
              >
                <Eye className="h-4 w-4" />
                View
              </Link>
            )}

            <Link
  to={`/rides/${ride._id}/edit`}
  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-heading hover:bg-slate-50"
>
  <Pencil className="h-4 w-4" />
  Edit
</Link>

            <CancelRideButton
  rideId={ride._id}
  onCancelled={onCancelled}
/>

          </div>

        ) : (

          <p className="text-sm text-muted">
            This ride cannot currently be edited or cancelled.
          </p>

        )}

      </div>

    </Card>
  );
}
