
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import {
  ArrowLeft,
  Bike,
  CalendarDays,
  CircleDot,
  MapPin,
  Users,
  Info,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

import BookRideButton from '../../components/bookings/BookRideButton';

import JourneyMap from '../../components/maps/JourneyMap';

import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';

import { getRideById } from '../../services/ride.service';

import { useAuth } from '../../hooks/useAuth';
import UserReputationLink from '../../components/reviews/UserReputationLink';

import type {
  PublicRide,
} from '../../types/ride.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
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

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('') || 'U'
  );
}

export default function RideDetailsPage() {
  const { rideId } = useParams<{
    rideId: string;
  }>();

  if (!rideId || !/^[a-fA-F0-9]{24}$/.test(rideId)) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-12">

        <Alert
          variant="error"
          title="Invalid ride"
        >
          The requested ride link is invalid.
        </Alert>

        <Link
          to="/rides/find"
          className="mt-6 inline-flex items-center gap-2 font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Find available rides
        </Link>

      </section>
    );
  }

  return (
    <RideDetailsContent
      key={rideId}
      rideId={rideId}
    />
  );
}

interface RideDetailsContentProps {
  rideId: string;
}

function RideDetailsContent({
  rideId,
}: RideDetailsContentProps) {
  const { user } = useAuth();

  const [ride, setRide] =
    useState<PublicRide | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  const [loadError, setLoadError] =
    useState('');

  const [reloadKey, setReloadKey] =
    useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadRide() {
      setIsLoading(true);
      setLoadError('');

      try {
        const response = await getRideById(rideId);

        if (!cancelled) {
          setRide(response.data.ride);
        }

      } catch (error) {
        if (!cancelled) {
          setRide(null);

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

    void loadRide();

    return () => {
      cancelled = true;
    };

  }, [rideId, reloadKey]);

  const isOwnRide = Boolean(
    user && ride && user.id === ride.driver._id,
  );

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">

      {/* Back navigation */}
      <Link
        to="/rides/find"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft
          className="h-4 w-4"
          aria-hidden="true"
        />

        Back to available rides
      </Link>

      <h1 className="text-3xl font-bold text-heading sm:text-4xl">
        Ride details
      </h1>

      <p className="mt-2 text-muted">
        Review your journey before travelling.
      </p>

      {/* Loading state */}
      {isLoading ? (
        <Card className="mt-8 flex flex-col items-center justify-center gap-4 py-16">

          <Spinner
            size="lg"
            label="Loading ride details"
          />

          <p className="text-sm text-muted">
            Loading ride details...
          </p>

        </Card>
      ) : loadError || !ride ? (

        /* Error state */
        <Card className="mt-8 space-y-5">

          <Alert
            variant="error"
            title="Unable to load ride"
          >
            {loadError ||
              'This ride is no longer available.'}
          </Alert>

          <div className="flex flex-wrap gap-3">

            <Button
              variant="outline"
              onClick={() =>
                setReloadKey((previous) => previous + 1)
              }
            >
              <RefreshCw className="h-4 w-4" />
              Try again
            </Button>

            <Link
              to="/rides/find"
              className="inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              Browse other rides
            </Link>

          </div>

        </Card>
      ) : (

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">

          {/* Main content */}
          <div className="min-w-0 space-y-6">

            {/* Journey information */}
            <Card className="space-y-6">

              <div className="flex flex-wrap items-start justify-between gap-4">

                <div>

                  <div className="flex items-center gap-2 text-sm text-muted">

                    <CalendarDays
                      className="h-4 w-4"
                      aria-hidden="true"
                    />

                    {formatDate(ride.departureTime)}

                  </div>

                  <p className="mt-2 text-3xl font-bold text-heading">
                    {formatTime(ride.departureTime)}
                  </p>

                  <p className="mt-1 text-xs text-muted">
                    Indian Standard Time
                  </p>

                </div>

                <span className="rounded-full bg-primary-light px-3 py-1.5 text-sm font-medium text-primary">
                  {ride.status === 'booked' ? 'Booked' : 'Available'}
                </span>

              </div>

              <div className="rounded-xl bg-slate-50 p-5">

                <div className="flex items-start gap-4">

                  <CircleDot
                    className="mt-1 h-6 w-6 shrink-0 text-primary"
                    aria-hidden="true"
                  />

                  <div className="min-w-0">

                    <p className="text-sm text-muted">
                      Pickup location
                    </p>

                    <p className="mt-1 wrap-break-word text-lg font-semibold text-heading">
                      {ride.origin.address}
                    </p>

                  </div>

                </div>

                <div
                  className="ml-3 h-10 border-l-2 border-dashed border-slate-300"
                  aria-hidden="true"
                />

                <div className="flex items-start gap-4">

                  <MapPin
                    className="mt-1 h-6 w-6 shrink-0 text-red-500"
                    aria-hidden="true"
                  />

                  <div className="min-w-0">

                    <p className="text-sm text-muted">
                      Destination
                    </p>

                    <p className="mt-1 wrap-break-word text-lg font-semibold text-heading">
                      {ride.destination.address}
                    </p>

                  </div>

                </div>

              </div>

            </Card>

            {/* Journey map */}
            <Card className="space-y-4">
              <h2 className="text-xl font-bold text-heading">
                Journey map
              </h2>

              <JourneyMap
                origin={ride.origin}
                destination={ride.destination}
                routeGeometry={ride.routeGeometry}
                routeDistanceMeters={ride.routeDistanceMeters}
                routeDurationSeconds={ride.routeDurationSeconds}
                height={360}
              />
            </Card>

            {/* Driver information */}
            <Card className="space-y-5">

              <h2 className="text-xl font-bold text-heading">
                Meet your driver
              </h2>

              <div className="flex items-center gap-4">

                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-light text-xl font-bold text-primary"
                  aria-hidden="true"
                >
                  {getInitials(ride.driver.name)}
                </div>

                <div className="min-w-0">

                  <p className="wrap-break-word text-lg font-semibold text-heading">
                    {ride.driver.name}
                  </p>

                  <p className="mt-1 text-sm text-muted">
                    Ride On member
                  </p>

                  <UserReputationLink
                    userId={ride.driver._id}
                    role="driver"
                    showRating
                  />

                </div>

              </div>

              <div className="border-t border-slate-200 pt-5">

                <h3 className="font-semibold text-heading">
                  Vehicle information
                </h3>

                <div className="mt-4 flex items-center gap-4 rounded-xl bg-slate-50 p-4">

                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary-light">

                    <Bike
                      className="h-6 w-6 text-primary"
                      aria-hidden="true"
                    />

                  </div>

                  <div className="min-w-0">

                    <p className="wrap-break-word font-semibold text-heading">
                      {ride.vehicle.brand}{' '}
                      {ride.vehicle.modelName}
                    </p>

                    <p className="mt-1 text-sm capitalize text-muted">
                      {ride.vehicle.vehicleType}
                      {' Â· '}
                      {ride.vehicle.color}
                    </p>

                  </div>

                </div>

              </div>

            </Card>

            {/* Ride description */}
            <Card className="space-y-4">

              <h2 className="flex items-center gap-2 text-xl font-bold text-heading">

                <Info
                  className="h-5 w-5 text-primary"
                  aria-hidden="true"
                />

                Additional information

              </h2>

              <p className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed text-muted">
                {ride.description ||
                  'The driver has not provided any additional information.'}
              </p>

            </Card>

          </div>

          {/* Sidebar */}
          <aside className="space-y-6">

            <Card className="space-y-5">

              <div>

                <p className="text-sm text-muted">
                  Price per passenger
                </p>

                <p className="mt-2 text-4xl font-bold text-primary">
                  {formatPrice(ride.price)}
                </p>

              </div>

              <div className="flex items-center justify-between gap-3 border-y border-slate-200 py-4">

                <div className="flex items-center gap-2 text-sm text-muted">

                  <Users
                    className="h-5 w-5"
                    aria-hidden="true"
                  />

                  Available seats

                </div>

                <span className="font-semibold text-primary">
                  {ride.availableSeats}
                </span>

              </div>

              {isOwnRide ? (

                <Alert
                  variant="info"
                  title="Your published ride"
                >
                  You are the driver of this ride.
                  You cannot book your own ride.
                </Alert>

              ) : (

                <BookRideButton
                  ride={ride}
                  onBooked={() => {
                    setRide((previous) =>
                      previous
                        ? {
                            ...previous,
                            status: 'booked',
                            availableSeats: 0,
                          }
                        : previous,
                    );
                  }}
                />

              )}

            </Card>

            {/* Safety information */}
            <Card className="space-y-4">

              <h2 className="flex items-center gap-2 font-bold text-heading">

                <ShieldCheck
                  className="h-5 w-5 text-primary"
                  aria-hidden="true"
                />

                Travel safely

              </h2>

              <ul className="list-disc space-y-3 pl-5 text-sm leading-relaxed text-muted">

                <li>
                  Always wear a helmet.
                </li>

                <li>
                  Meet your driver in a safe public place.
                </li>

                <li>
                  Confirm the vehicle and driver before travelling.
                </li>

                <li>
                  Share your journey information with someone you trust.
                </li>

              </ul>

            </Card>

          </aside>

        </div>

      )}

    </section>
  );
}
