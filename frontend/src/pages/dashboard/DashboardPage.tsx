
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  Bike,
  Search,
  ArrowRight,
  CalendarDays,
  CheckCircle,
  XCircle,
  User,
  Mail,
  Phone,
  ShieldCheck,
  MapPin,
  List,
  RefreshCw,
  Ticket,
} from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';

import { getMyRides } from '../../services/ride.service';

import type { MyRide } from '../../types/ride.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

import Alert from '../../components/ui/Alert';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';

const quickActions = [
  {
    title: 'Find a ride',
    description:
      'Discover people travelling in your direction and find a suitable shared ride.',
    icon: Search,
    path: '/rides/find',
    buttonLabel: 'Search rides',
  },
  {
    title: 'Offer a ride',
    description:
      'Share your available passenger seat and split commuting expenses.',
    icon: Bike,
    path: '/rides/offer',
    buttonLabel: 'Publish a ride',
  },
  {
    title: 'My Rides',
    description:
      'View, edit and cancel your published rides and explore your ride history.',
    icon: List,
    path: '/rides/my',
    buttonLabel: 'Manage rides',
  },
  {
    title: 'My Vehicles',
    description:
      'Register your motorcycle or scooter and manage your vehicles.',
    icon: Bike,
    path: '/vehicles',
    buttonLabel: 'Manage vehicles',
  },

  {
    title: 'My Bookings',
    description:
      'Manage your reserved seats, view journey history and cancel eligible bookings.',
    icon: Ticket,
    path: '/bookings/my',
    buttonLabel: 'View bookings',
  },

  {
    title: 'Driver Bookings',
    description:
      'Manage passenger reservations, start journeys and complete trips.',
    icon: Ticket,
    path: '/bookings/driver',
    buttonLabel: 'Manage bookings',
  },
];

function formatDeparture(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

export default function DashboardPage() {
  const { user, token } = useAuth();

  if (!user || !token) {
    return (
      <section className="mx-auto max-w-7xl px-4 py-12">
        <Alert variant="warning">
          Please sign in to access your dashboard.
        </Alert>
      </section>
    );
  }

  return (
    <DashboardContent
      key={token}
      token={token}
    />
  );
}

function DashboardContent({
  token,
}: {
  token: string;
}) {
  const { user } = useAuth();

  const [rides, setRides] =
    useState<MyRide[]>([]);

  const [isLoading, setIsLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [reloadKey, setReloadKey] =
    useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadRides() {
      setIsLoading(true);
      setError('');

      try {
        const response = await getMyRides(token);

        if (!cancelled) {
          setRides(response.data.rides);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            getApiErrorMessage(requestError),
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

  const firstName =
    user?.name.trim().split(/\s+/)[0] ||
    'Rider';

  const initials =
    user?.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) =>
        word.charAt(0).toUpperCase(),
      )
      .join('') || 'RO';

  const upcomingRides = rides
    .filter(
      (ride) =>
        ride.status === 'published' ||
        ride.status === 'booked',
    )
    .sort(
      (first, second) =>
        new Date(first.departureTime).getTime() -
        new Date(second.departureTime).getTime(),
    );

  const statistics = [
    {
      label: 'Rides offered',
      icon: Bike,
      value: rides.length,
      color: 'bg-green-50 text-green-700',
    },
    {
      label: 'Upcoming rides',
      icon: CalendarDays,
      value: upcomingRides.length,
      color: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'Completed rides',
      icon: CheckCircle,
      value: rides.filter(
        (ride) => ride.status === 'completed',
      ).length,
      color: 'bg-purple-50 text-purple-700',
    },
    {
      label: 'Cancelled rides',
      icon: XCircle,
      value: rides.filter(
        (ride) => ride.status === 'cancelled',
      ).length,
      color: 'bg-red-50 text-red-700',
    },
  ];

  const accountDetails = [
    {
      label: 'Full name',
      value: user?.name || 'Not available',
      icon: User,
    },
    {
      label: 'Email address',
      value: user?.email || 'Not available',
      icon: Mail,
    },
    {
      label: 'Phone number',
      value: user?.phone || 'Not provided',
      icon: Phone,
    },
    {
      label: 'Session status',
      value: user ? 'Authenticated' : 'Unavailable',
      icon: ShieldCheck,
    },
  ];

  return (
    <section className="min-h-screen bg-background px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="mx-auto max-w-7xl space-y-8">

        {/* Welcome banner */}
        <div className="relative overflow-hidden rounded-2xl bg-primary-dark p-6 text-white sm:p-10">

          <div className="relative z-10">

            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-green-200">
              Your dashboard
            </p>

            <h1 className="text-3xl font-bold sm:text-4xl">
              Welcome back, {firstName}!
            </h1>

            <p className="mt-3 max-w-xl text-green-100">
              Find a ride, share your available seat
              and manage your commuting activity.
            </p>

          </div>

          <Bike
            className="absolute -bottom-8 -right-5 h-48 w-48 text-white/10 sm:h-64 sm:w-64"
            aria-hidden="true"
          />

        </div>

        {/* Ride statistics */}
        <div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">

            <h2 className="text-xl font-bold text-heading">
              Your ride activity
            </h2>

            <Button
              variant="outline"
              size="sm"
              disabled={isLoading}
              onClick={() =>
                setReloadKey(
                  (previous) => previous + 1,
                )
              }
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>

          </div>

          {error && (
            <div className="mb-4">
              <Alert
                variant="error"
                title="Unable to load ride activity"
              >
                {error}
              </Alert>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">

            {statistics.map(
              ({ label, icon: Icon, value, color }) => (

                <div
                  key={label}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
                >

                  <div
                    className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${color}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>

                  <p className="text-3xl font-bold text-heading">
                    {isLoading || error
                      ? '—'
                      : value}
                  </p>

                  <p className="mt-1 text-sm text-muted">
                    {label}
                  </p>

                </div>

              ),
            )}

          </div>

          <p className="mt-3 text-xs text-muted">
            Statistics are based on rides you have
            offered as a driver.
          </p>

        </div>

        {/* Quick actions */}
        <div>

          <h2 className="mb-4 text-xl font-bold text-heading">
            Quick actions
          </h2>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">

            {quickActions.map(
              ({
                title,
                description,
                icon: Icon,
                path,
                buttonLabel,
              }) => (

                <div
                  key={path}
                  className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
                >

                  <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-primary-light text-primary">
                    <Icon className="h-7 w-7" />
                  </div>

                  <h3 className="text-xl font-bold text-heading">
                    {title}
                  </h3>

                  <p className="mb-6 mt-2 flex-1 text-sm leading-relaxed text-muted">
                    {description}
                  </p>

                  <Link
                    to={path}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-primary px-4 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-light"
                  >
                    {buttonLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                </div>

              ),
            )}

          </div>

        </div>

        {/* Upcoming rides and account */}
        <div className="grid gap-6 lg:grid-cols-3">

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">

            <div className="flex flex-wrap items-center justify-between gap-3">

              <div className="flex items-center gap-3">

                <CalendarDays className="h-5 w-5 text-primary" />

                <h2 className="text-xl font-bold text-heading">
                  Upcoming rides
                </h2>

              </div>

              <Link
                to="/rides/my"
                className="text-sm font-semibold text-primary hover:underline"
              >
                View all rides
              </Link>

            </div>

            {isLoading ? (

              <div className="flex justify-center py-14">
                <Spinner
                  size="lg"
                  label="Loading upcoming rides"
                />
              </div>

            ) : error ? (

              <p className="py-12 text-center text-sm text-muted">
                Ride information is unavailable.
                Use Refresh to try again.
              </p>

            ) : upcomingRides.length === 0 ? (

              <div className="flex flex-col items-center justify-center px-4 py-14 text-center">

                <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
                  <MapPin className="h-9 w-9 text-slate-400" />
                </div>

                <h3 className="text-lg font-semibold text-heading">
                  No upcoming rides
                </h3>

                <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
                  Publish a ride to share your
                  next journey with a passenger.
                </p>

                <Link
                  to="/rides/offer"
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
                >
                  Offer a ride
                  <ArrowRight className="h-4 w-4" />
                </Link>

              </div>

            ) : (

              <div className="mt-6 space-y-4">

                {upcomingRides.slice(0, 3).map(
                  (ride) => (

                    <div
                      key={ride._id}
                      className="rounded-xl border border-slate-200 p-4"
                    >

                      <div className="flex flex-wrap items-center justify-between gap-3">

                        <span className="rounded-full bg-primary-light px-3 py-1 text-xs font-semibold capitalize text-primary">
                          {ride.status}
                        </span>

                        <span className="font-bold text-primary">
                          {ride.price === 0
                            ? 'Free'
                            : `₹${ride.price}`}
                        </span>

                      </div>

                      <p className="mt-3 text-sm text-muted">
                        {formatDeparture(
                          ride.departureTime,
                        )} IST
                      </p>

                      <div className="mt-4 space-y-2">

                        <p className="font-semibold text-heading">
                          {ride.origin.address}
                        </p>

                        <p className="text-xs text-muted">
                          Destination
                        </p>

                        <p className="font-semibold text-heading">
                          {ride.destination.address}
                        </p>

                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">

                        <span className="text-sm text-muted">
                          {ride.vehicle
                            ? `${ride.vehicle.brand} ${ride.vehicle.modelName}`
                            : 'Vehicle unavailable'}
                        </span>

                        <Link
                          to="/rides/my"
                          className="text-sm font-semibold text-primary hover:underline"
                        >
                          Manage ride
                        </Link>

                      </div>

                    </div>

                  ),
                )}

              </div>

            )}

          </div>

          {/* Account information */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">

            <h2 className="text-xl font-bold text-heading">
              Account information
            </h2>

            <div className="my-6 flex flex-col items-center text-center">

              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-light text-2xl font-bold text-primary">
                {initials}
              </div>

              <h3 className="mt-4 font-bold text-heading">
                {user?.name || 'Ride On User'}
              </h3>

              <span className="mt-2 rounded-full bg-green-50 px-3 py-1 text-xs font-medium capitalize text-green-700">
                {user?.role || 'user'}
              </span>

            </div>

            <div className="space-y-5 border-t border-slate-200 pt-5">

              {accountDetails.map(
                ({ label, value, icon: Icon }) => (

                  <div
                    key={label}
                    className="flex items-start gap-3"
                  >

                    <Icon className="mt-1 h-5 w-5 shrink-0 text-slate-400" />

                    <div className="min-w-0">

                      <p className="text-xs text-muted">
                        {label}
                      </p>

                      <p className="mt-1 break-all text-sm font-medium text-heading">
                        {value}
                      </p>

                    </div>

                  </div>

                ),
              )}

            </div>

            <Link
              to="/profile"
              className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
            >
              Manage profile
              <ArrowRight className="h-4 w-4" />
            </Link>

          </div>

        </div>

        {/* Brand message */}
        <div className="rounded-xl border border-green-100 bg-primary-light p-5 text-center">

          <p className="font-semibold text-primary">
            Same direction. Shared journey.
          </p>

          <p className="mt-1 text-sm text-muted">
            Make everyday commuting more affordable,
            convenient and sustainable.
          </p>

        </div>

      </div>
    </section>
  );
}
