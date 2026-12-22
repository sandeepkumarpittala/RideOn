import BookingChatButton from '../../components/bookings/BookingChatButton';
import BookingFeedbackActions from '../../components/bookings/BookingFeedbackActions';
import UserReputationLink from '../../components/reviews/UserReputationLink';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  Bike,
  CalendarDays,
  CalendarCheck,
  CheckCircle,
  CircleDot,
  Clock,
  MapPin,
  RefreshCw,
  Search,
  Ticket,
  User,
  XCircle,
} from 'lucide-react';

import CancelBookingButton from '../../components/bookings/CancelBookingButton';

import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';

import { useAuth } from '../../hooks/useAuth';

import {
  getMyBookings,
} from '../../services/booking.service';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

import type {
  BookingDetails,
  BookingStatus,
} from '../../types/booking.types';

type BookingFilter = 'all' | BookingStatus;

const filters: {
  value: BookingFilter;
  label: string;
}[] = [
  { value: 'all', label: 'All bookings' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const statusConfig: Record<
  BookingStatus,
  {
    label: string;
    className: string;
  }
> = {
  confirmed: {
    label: 'Confirmed',
    className: 'bg-emerald-100 text-emerald-700',
  },
  in_progress: {
    label: 'In progress',
    className: 'bg-blue-100 text-blue-700',
  },
  completed: {
    label: 'Completed',
    className: 'bg-slate-100 text-slate-700',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-red-100 text-red-700',
  },
};

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function formatPrice(price: number): string {
  if (price === 0) {
    return 'Free';
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(price);
}

export default function MyBookingsPage() {
  const { token, isLoading } = useAuth();

  if (isLoading) {
    return (
      <section className="flex justify-center py-20">
        <Spinner
          size="lg"
          label="Checking authentication"
        />
      </section>
    );
  }

  if (!token) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-12">

        <Alert
          variant="warning"
          title="Authentication required"
        >
          Please sign in to view your bookings.
        </Alert>

        <Link
          to="/login"
          className="mt-5 inline-flex font-semibold text-primary hover:underline"
        >
          Log in to Ride On
        </Link>

      </section>
    );
  }

  return (
    <MyBookingsContent
      key={token}
      token={token}
    />
  );
}

interface MyBookingsContentProps {
  token: string;
}

function MyBookingsContent({
  token,
}: MyBookingsContentProps) {
  const [bookings, setBookings] =
    useState<BookingDetails[]>([]);

  const [isLoading, setIsLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [successMessage, setSuccessMessage] =
    useState('');

  const [filter, setFilter] =
    useState<BookingFilter>('all');

  const [reloadKey, setReloadKey] =
    useState(0);

  function handleBookingCancelled(message: string) {
    setSuccessMessage(message);
    refreshBookings();
  }

  function refreshBookings() {
    setReloadKey((previous) => previous + 1);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadBookings() {
      setIsLoading(true);
      setError('');

      try {
        const response = await getMyBookings(token);

        if (!cancelled) {
          setBookings(response.data.bookings);
        }

      } catch (error) {
        if (!cancelled) {
          setError(getApiErrorMessage(error));
        }

      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadBookings();

    return () => {
      cancelled = true;
    };

  }, [token, reloadKey]);

  const confirmedCount = bookings.filter(
    (booking) => booking.status === 'confirmed',
  ).length;

  const inProgressCount = bookings.filter(
    (booking) => booking.status === 'in_progress',
  ).length;

  const completedCount = bookings.filter(
    (booking) => booking.status === 'completed',
  ).length;

  const cancelledCount = bookings.filter(
    (booking) => booking.status === 'cancelled',
  ).length;

  const filteredBookings =
    filter === 'all'
      ? bookings
      : bookings.filter(
          (booking) => booking.status === filter,
        );

  const stats = [
    {
      label: 'Total bookings',
      value: bookings.length,
      icon: Ticket,
      color: 'text-primary',
    },
    {
      label: 'Confirmed',
      value: confirmedCount,
      icon: CalendarCheck,
      color: 'text-emerald-600',
    },
    {
      label: 'In progress',
      value: inProgressCount,
      icon: Clock,
      color: 'text-blue-600',
    },
    {
      label: 'Completed',
      value: completedCount,
      icon: CheckCircle,
      color: 'text-slate-600',
    },
    {
      label: 'Cancelled',
      value: cancelledCount,
      icon: XCircle,
      color: 'text-red-600',
    },
  ];

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

      {/* Page heading */}
      <div className="flex flex-wrap items-start justify-between gap-4">

        <div>

          <h1 className="text-3xl font-bold text-heading sm:text-4xl">
            My Bookings
          </h1>

          <p className="mt-2 text-muted">
            Manage your reservations and journey history.
          </p>

        </div>

        <div className="flex flex-wrap gap-3">

          <Button
            variant="outline"
            disabled={isLoading}
            onClick={refreshBookings}
          >
            <RefreshCw
              className="h-4 w-4"
              aria-hidden="true"
            />
            Refresh
          </Button>

          <Link
            to="/rides/find"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            <Search
              className="h-4 w-4"
              aria-hidden="true"
            />
            Find rides
          </Link>

        </div>

      </div>

      {successMessage && (
        <div className="mt-6">
          <Alert
            variant="success"
            title="Cancellation successful"
          >
            {successMessage}
          </Alert>
        </div>
      )}

      {isLoading ? (

        <Card className="mt-8 flex flex-col items-center justify-center gap-4 py-16">

          <Spinner
            size="lg"
            label="Loading bookings"
          />

          <p className="text-sm text-muted">
            Loading your bookings...
          </p>

        </Card>

      ) : error ? (

        <Card className="mt-8 space-y-4">

          <Alert
            variant="error"
            title="Unable to load bookings"
          >
            {error}
          </Alert>

          <Button
            variant="outline"
            onClick={refreshBookings}
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>

        </Card>

      ) : (

        <>

          {/* Booking statistics */}
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">

            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <Card key={stat.label}>

                  <Icon
                    className={`h-6 w-6 ${stat.color}`}
                    aria-hidden="true"
                  />

                  <p className="mt-4 text-3xl font-bold text-heading">
                    {stat.value}
                  </p>

                  <p className="mt-1 text-sm text-muted">
                    {stat.label}
                  </p>

                </Card>
              );
            })}

          </div>

          {/* Booking filters */}
          <div className="mt-8 flex flex-wrap gap-2">

            {filters.map((item) => (

              <button
                key={item.value}
                type="button"
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
                className={`rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                  filter === item.value
                    ? 'bg-primary text-white'
                    : 'border border-slate-200 bg-white text-muted hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>

            ))}

          </div>

          <p className="mt-5 text-sm text-muted">
            Showing {filteredBookings.length} of{' '}
            {bookings.length} bookings
          </p>

          {/* Empty state */}
          {filteredBookings.length === 0 ? (

            <Card className="mt-5 flex flex-col items-center gap-4 py-14 text-center">

              <div className="rounded-full bg-primary-light p-5">

                <Ticket
                  className="h-9 w-9 text-primary"
                  aria-hidden="true"
                />

              </div>

              <h2 className="text-xl font-bold text-heading">
                {bookings.length === 0
                  ? 'No bookings yet'
                  : 'No matching bookings'}
              </h2>

              <p className="max-w-sm text-sm leading-relaxed text-muted">
                {bookings.length === 0
                  ? 'Find an available ride and reserve your first seat.'
                  : 'Try selecting another booking status.'}
              </p>

              {bookings.length === 0 ? (

                <Link
                  to="/rides/find"
                  className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white hover:bg-primary-dark"
                >
                  Find available rides
                </Link>

              ) : (

                <Button
                  variant="outline"
                  onClick={() => setFilter('all')}
                >
                  Show all bookings
                </Button>

              )}

            </Card>

          ) : (

            <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">

              {filteredBookings.map((booking) => (

                <BookingCard
                  key={booking._id}
                  booking={booking}
                  onCancelled={handleBookingCancelled}
                />

              ))}

            </div>

          )}

        </>

      )}

    </section>
  );
}

interface BookingCardProps {
  booking: BookingDetails;
  onCancelled: (message: string) => void;
}

function BookingCard({
  booking,
  onCancelled,
}: BookingCardProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const ride = booking.ride;
  const driver = booking.driver;
  const vehicle = ride?.vehicle;

  const status = statusConfig[booking.status];

  return (
    <Card className="min-w-0 space-y-5">

      {/* Status and price */}
      <div className="flex items-start justify-between gap-4">

        <div>

          <span
            className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${status.className}`}
          >
            {status.label}
          </span>

          <p className="mt-2 text-xs text-muted">
            Booked on {formatDateTime(booking.createdAt)}
          </p>

        </div>

        <div className="text-right">

          <p className="text-2xl font-bold text-primary">
            {formatPrice(booking.price)}
          </p>

          <p className="text-xs text-muted">
            Journey price
          </p>

        </div>

      </div>

      {/* Journey information */}
      {ride ? (

        <div className="space-y-4 rounded-xl bg-slate-50 p-4">

          <div className="flex items-start gap-3">

            <CircleDot
              className="mt-1 h-5 w-5 shrink-0 text-primary"
              aria-hidden="true"
            />

            <div className="min-w-0">

              <p className="text-xs text-muted">
                Pickup location
              </p>

              <p className="mt-1 wrap-break-word font-semibold text-heading">
                {ride.origin.address}
              </p>

            </div>

          </div>

          <div
            className="ml-2.5 h-5 border-l-2 border-dashed border-slate-300"
            aria-hidden="true"
          />

          <div className="flex items-start gap-3">

            <MapPin
              className="mt-1 h-5 w-5 shrink-0 text-red-500"
              aria-hidden="true"
            />

            <div className="min-w-0">

              <p className="text-xs text-muted">
                Destination
              </p>

              <p className="mt-1 wrap-break-word font-semibold text-heading">
                {ride.destination.address}
              </p>

            </div>

          </div>

          <div className="flex items-center gap-2 border-t border-slate-200 pt-4 text-sm text-muted">

            <CalendarDays
              className="h-4 w-4 shrink-0"
              aria-hidden="true"
            />

            {formatDateTime(ride.departureTime)} IST

          </div>

        </div>

      ) : (

        <Alert
          variant="warning"
          title="Ride information unavailable"
        >
          Your booking record is still available.
        </Alert>

      )}

      {/* Driver and vehicle */}
      <div className="grid gap-4 sm:grid-cols-2">

        <div className="flex items-center gap-3">

          <div className="rounded-full bg-primary-light p-3">

            <User
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />

          </div>

          <div className="min-w-0">

            <p className="text-xs text-muted">
              Driver
            </p>

            <p className="wrap-break-word text-sm font-semibold text-heading">
              {driver?.name ?? 'Unavailable'}
            </p>

          </div>

        </div>

        <div className="flex items-center gap-3">

          <div className="rounded-full bg-primary-light p-3">

            <Bike
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />

          </div>

          <div className="min-w-0">

            <p className="text-xs text-muted">
              Vehicle
            </p>

            <p className="wrap-break-word text-sm font-semibold text-heading">
              {vehicle
                ? `${vehicle.brand} ${vehicle.modelName}`
                : 'Unavailable'}
            </p>

            {vehicle && (
              <p className="text-xs capitalize text-muted">
                {vehicle.color}
              </p>
            )}

          </div>

        </div>

      </div>

      {/* Journey timestamps */}
      {(booking.startedAt || booking.completedAt) && (

        <div className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm text-muted">

          {booking.startedAt && (
            <p>
              Started: {formatDateTime(booking.startedAt)}
            </p>
          )}

          {booking.completedAt && (
            <p>
              Completed: {formatDateTime(booking.completedAt)}
            </p>
          )}

        </div>

      )}

      {/* Cancellation information */}
      {booking.status === 'cancelled' && (

        <div className="space-y-2 rounded-lg border border-red-100 bg-red-50 p-4">

          <p className="text-sm font-semibold text-red-700">
            Booking cancelled
          </p>

          {booking.cancelledAt && (
            <p className="text-xs text-muted">
              {formatDateTime(booking.cancelledAt)}
            </p>
          )}

          {booking.cancellationReason && (
            <p className="whitespace-pre-wrap wrap-break-word text-sm text-muted">
              {booking.cancellationReason}
            </p>
          )}

        </div>

      )}

      {/* Booking reference */}
      <div className="border-t border-slate-200 pt-4">

        <p className="text-xs text-muted">
          Booking reference
        </p>

        <p className="mt-1 break-all text-xs font-medium text-heading">
          {booking._id}
        </p>

      </div>

      <div className="flex flex-wrap gap-2">
        <BookingChatButton
          bookingId={booking._id}
          status={booking.status}
          from="passenger"
        />
      </div>

      {driver?._id && (
        <UserReputationLink
          userId={driver._id}
          role="driver"
        />
      )}

      <BookingFeedbackActions
        bookingId={booking._id}
        status={booking.status}
      />

      {/* Passenger cancellation */}
      {booking.status === 'confirmed' &&
        ride &&
        ride.status === 'booked' &&
        new Date(ride.departureTime).getTime() > now && (

          <CancelBookingButton
            bookingId={booking._id}
            onCancelled={onCancelled}
          />

        )}

    </Card>
  );
}